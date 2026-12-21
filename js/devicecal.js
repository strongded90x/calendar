/* Calendars on an Android device (Google accounts and others synced to it), read-only, through the
   Android app's bridge (window.AndroidCal). Same interface as js/gcal.js, so the page treats both alike.
   Used only inside the Android app; on the web window.AndroidCal is absent and this stays unused. */
window.DeviceCal = function DeviceCal(o) {
  'use strict';
  const A = window.AndroidCal;
  const pad = n => String(n).padStart(2, '0');
  const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const utcKey = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  const hm = d => pad(d.getHours()) + ':' + pad(d.getMinutes());
  const hexOk = h => typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h);
  const tintOf = h => `rgba(${parseInt(h.slice(1, 3), 16)}, ${parseInt(h.slice(3, 5), 16)}, ${parseInt(h.slice(5, 7), 16)}, .17)`;
  const parse = s => { try { const v = JSON.parse(s); return Array.isArray(v) ? v : []; } catch (_) { return []; } };
  const textOf = html => { // descriptions synced from Google can hold HTML; show it as plain text
    if (!html) return '';
    const marked = String(html).replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d)>/gi, '\n');
    try { return (new DOMParser().parseFromString(marked, 'text/html').body.textContent || '').replace(/\n{3,}/g, '\n\n').trim(); } catch (_) { return ''; }
  };

  const G = { kind: 'device', status: 'off', message: '', events: [], calendars: [], storedAt: 0, available: !!A };
  const hidden = new Set(o.hidden || []);
  const months = [];
  let asked = false, timer = 0;
  const changed = () => { clearTimeout(timer); timer = setTimeout(o.onChange, 0); }; // never re-enter a render

  function range(ym) {
    const [y, m] = ym.split('-').map(Number);
    return { from: new Date(y, m - 1, 1 - 7).getTime(), to: new Date(y, m, 15).getTime() };
  }

  function toEvent(x, cal) {
    const begin = Number(x.begin), end = Number(x.end);
    if (!isFinite(begin)) return null;
    const hex = hexOk(x.color) ? x.color : cal.hex;
    const e = {
      id: 'd:' + x.id + ':' + begin, g: true, dev: true, eventId: String(x.id), beginMs: begin, endMs: end,
      title: String(x.title || '').trim().slice(0, 200), allDay: !!x.allDay, repeat: 'none', color: 0,
      hex, tint: tintOf(hex), cal: cal.name, calId: cal.id, link: '',
      place: String(x.location || '').trim().slice(0, 200), desc: textOf(x.description).slice(0, 2000)
    };
    if (e.allDay) { // all-day instances are stored at UTC midnight, end exclusive
      e.date = utcKey(new Date(begin));
      const last = utcKey(new Date(Math.max(begin, end - 1)));
      if (last > e.date) e.endDate = last;
    } else {
      const s = new Date(begin);
      e.date = keyOf(s);
      e.start = hm(s);
      if (end > begin) {
        const f = new Date(end);
        if (keyOf(f) === e.date) e.end = hm(f);
        else {
          const lastDay = keyOf(new Date(end - 1));
          if (lastDay > e.date) e.endDate = lastDay; else e.end = '23:59';
        }
      }
    }
    return e;
  }

  function load() {
    if (!A) return;
    if (!A.hasCalendarPermission()) {
      G.status = asked ? 'denied' : 'noperm';
      G.events = [];
      G.calendars = [];
      changed();
      return;
    }
    G.calendars = parse(A.calendars()).map(c => ({
      id: String(c.id), name: String(c.name || c.account || '').slice(0, 80), account: String(c.account || ''),
      hex: hexOk(c.color) ? c.color : '#3b6cf6', on: c.visible !== false && !hidden.has(String(c.id))
    }));
    const on = new Map(G.calendars.filter(c => c.on).map(c => [c.id, c]));
    const list = [];
    if (on.size && months.length) {
      let from = Infinity, to = -Infinity;
      months.forEach(ym => { const r = range(ym); from = Math.min(from, r.from); to = Math.max(to, r.to); });
      parse(A.events(from, to)).forEach(x => {
        const cal = on.get(String(x.calendarId));
        const e = cal && toEvent(x, cal);
        if (e) list.push(e);
      });
    }
    G.events = list;
    G.status = 'on';
    G.storedAt = Date.now();
    changed();
  }

  G.init = function () { if (A) load(); };
  G.ensure = function (list) {
    let added = false;
    list.forEach(ym => { if (months.indexOf(ym) < 0) { months.push(ym); added = true; } });
    while (months.length > 8) months.shift();
    if (added && G.status !== 'off') load();
  };
  G.setCalendar = function (id, isOn) {
    if (isOn) hidden.delete(id); else hidden.add(id);
    load();
    return Array.from(hidden);
  };
  G.retry = function () { // from a button: ask Android for calendar access
    if (!A) return;
    if (A.hasCalendarPermission()) return load();
    asked = true;
    A.requestCalendarPermission();
  };
  G.permissionResult = load;
  G.refresh = load;
  return G;
};
