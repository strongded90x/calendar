/* Google Calendar, read-only, through the viewer's own claude.ai connector.
   Works only where the page runs as a Claude artifact that declares the `mcp` capability for
   "Google Calendar" (list_calendars, list_events). Everywhere else it stays off and the calendar
   works as before.

   const g = window.GCal({ hidden, onChange });
   g.init()        start (async; safe to call once)
   g.ensure([...]) months to keep live, as 'YYYY-MM'
   g.events        events in the calendar's own shape, plus { g, cal, calId, hex, tint, link, place, desc }
   g.calendars     [{ id, name, hex, on }]
   g.status        off | loading | on | stale | error | not_connected | reauth | denied | blocked | approval | unreadable | held
*/
window.GCal = function GCal(o) {
  'use strict';
  const SERVER = 'Google Calendar';
  const MIN = 60000;
  const PALETTE = { 1: '#7986cb', 2: '#33b679', 3: '#8e24aa', 4: '#e67c73', 5: '#f6bf26', 6: '#f4511e', 7: '#039be5', 8: '#616161', 9: '#3f51b5', 10: '#0b8043', 11: '#d50000' };
  const DENIALS = { needs_reauth: 'reauth', server_not_connected: 'not_connected', selection_required: 'not_connected', server_not_found: 'not_connected', not_in_manifest: 'denied', consent_required: 'denied', blocked_by_policy: 'blocked', approval_required: 'approval', held_export: 'held', not_granted: 'off', capability_disabled: 'off', capability_removed: 'off', user_changed: 'off' };

  const pad = n => String(n).padStart(2, '0');
  const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const addDays = (k, n) => { const [y, m, d] = k.split('-').map(Number); return keyOf(new Date(y, m - 1, d + n)); };
  const isKey = k => /^\d{4}-\d{2}-\d{2}$/.test(k || '');
  const hexOk = h => typeof h === 'string' && /^#[0-9a-f]{6}$/i.test(h);
  const tintOf = h => `rgba(${parseInt(h.slice(1, 3), 16)}, ${parseInt(h.slice(3, 5), 16)}, ${parseInt(h.slice(5, 7), 16)}, .17)`;
  const textOf = html => {
    if (!html) return '';
    // keep line breaks: <br> and block ends become newlines before the markup is read as text
    const marked = String(html).replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h\d)>/gi, '\n');
    try { return (new DOMParser().parseFromString(marked, 'text/html').body.textContent || '').replace(/\n{3,}/g, '\n\n').trim(); } catch (_) { return ''; }
  };
  const str = v => (typeof v === 'string' ? v : v == null ? '' : String(v));

  const G = { status: 'off', message: '', events: [], calendars: [], storedAt: 0, available: false };
  let mcp = null, calUnsub = null, gotCalendars = false;
  const hidden = new Set(o.hidden || []);
  const months = [];               // live months, most recent last
  const watches = new Map();       // key -> unsubscribe
  const data = new Map();          // key -> { events, storedAt }

  /* ---------- reading results whose exact shape may vary ---------- */
  function listFrom(v, keys) {
    if (Array.isArray(v)) return v;
    if (v && typeof v === 'object') {
      for (const k of keys) if (Array.isArray(v[k])) return v[k];
      for (const k in v) if (Array.isArray(v[k]) && v[k].length && v[k][0] && typeof v[k][0] === 'object') return v[k];
      for (const k of ['result', 'data', 'response']) { const inner = listFrom(v[k], keys); if (inner) return inner; }
    }
    return null;
  }
  // -> { list, next, unreadable }
  function rows(result, keys) {
    let p = result && result.payload;
    if (typeof p === 'string') { try { p = JSON.parse(p); } catch (_) { /* text */ } }
    let list = listFrom(p, keys);
    const next = p && typeof p === 'object' && !Array.isArray(p) ? str(p.nextPageToken || p.next_page_token || '') : '';
    if (!list) {
      list = [];
      let any = false;
      for (const b of (result && result.content) || []) {
        if (!b || b.type !== 'text') continue;
        try {
          const j = JSON.parse(b.text);
          any = true;
          const l = listFrom(j, keys);
          if (l) list.push(...l);
          else if (j && typeof j === 'object' && (j.start || j.summary || j.id)) list.push(j);
        } catch (_) { /* not JSON */ }
      }
      // nothing parseable: an empty answer, or a plain sentence such as "No events found", is fine;
      // text that mentions dates but isn't JSON is a reply this page can't read
      const emptyish = p == null || (typeof p === 'object' && !Object.keys(p).some(k => p[k] && typeof p[k] === 'object')) ||
        (typeof p === 'string' && !/\d{4}-\d{2}-\d{2}/.test(p));
      if (!any && !emptyish) return { list: [], next: '', unreadable: true };
    }
    return { list, next, unreadable: false };
  }

  function parseCalendars(result) {
    const { list } = rows(result, ['calendars', 'items']);
    const out = [];
    for (const c of list) {
      if (!c || typeof c !== 'object') continue;
      const id = str(c.id || c.calendarId);
      if (!id || c.deleted || c.hidden) continue;
      const hex = [c.backgroundColor, c.color, c.colorHex].find(hexOk) || PALETTE[c.colorId] || '#3b6cf6';
      out.push({
        id, hex,
        name: str(c.summaryOverride || c.summary || c.name || c.title || id).slice(0, 80),
        primary: !!c.primary,
        on: c.selected !== false && !hidden.has(id)
      });
    }
    out.sort((a, b) => (b.primary - a.primary) || a.name.localeCompare(b.name));
    return out;
  }

  function parseEvent(x, cal) {
    if (!x || typeof x !== 'object' || x.status === 'cancelled') return null;
    const s = x.start, e = x.end;
    const sv = str(typeof s === 'object' && s ? (s.dateTime || s.date) : s || x.startTime || x.start_time);
    const ev = str(typeof e === 'object' && e ? (e.dateTime || e.date) : e || x.endTime || x.end_time);
    if (!sv) return null;
    const allDay = isKey(sv) || x.allDay === true || x.all_day === true;
    const hex = PALETTE[x.colorId] || cal.hex;
    const out = {
      id: 'g:' + (cal.id || 'primary') + ':' + str(x.id || x.iCalUID || sv + str(x.summary)),
      raw: str(x.id), parent: str(x.recurringEventId),
      g: true, title: str(x.summary || x.title || x.name).trim().slice(0, 200), allDay,
      repeat: 'none', color: 0, hex, tint: tintOf(hex),
      cal: cal.name, calId: cal.id,
      link: /^https:\/\//.test(str(x.htmlLink || x.url || x.link)) ? str(x.htmlLink || x.url || x.link) : '',
      place: str(x.location).trim().slice(0, 200),
      desc: textOf(x.description).slice(0, 2000)
    };
    if (allDay) {
      out.date = sv.slice(0, 10);
      if (!isKey(out.date)) return null;
      if (isKey(ev.slice(0, 10))) { const last = addDays(ev.slice(0, 10), -1); if (last > out.date) out.endDate = last; }
    } else {
      const a = new Date(sv);
      if (isNaN(a)) return null;
      out.date = keyOf(a);
      out.start = pad(a.getHours()) + ':' + pad(a.getMinutes());
      const b = ev ? new Date(ev) : null;
      if (b && !isNaN(b) && b > a) {
        if (keyOf(b) === out.date) out.end = pad(b.getHours()) + ':' + pad(b.getMinutes());
        else {
          const lastDay = keyOf(new Date(b - 1)); // ends at midnight -> previous day
          if (lastDay > out.date) out.endDate = lastDay;
          else out.end = '23:59';
        }
      }
    }
    // a recurring "master" (when the connector does not expand instances)
    const rr = Array.isArray(x.recurrence) ? x.recurrence.map(str) : [];
    const rule = rr.find(r => /^RRULE:/i.test(r));
    if (rule && !out.parent && window.ICS && window.ICS.applyRule) {
      window.ICS.applyRule(out, rule);
      const ex = [];
      rr.filter(r => /^EXDATE/i.test(r)).forEach(r => r.slice(r.indexOf(':') + 1).split(',').forEach(v => { const w = window.ICS.when(v); if (w) ex.push(w.key); }));
      if (ex.length) out.ex = ex;
      if (!out.repeat) out.repeat = 'none';
    }
    return out;
  }

  /* ---------- live data ---------- */
  function flatten() {
    const seen = new Set(), parents = new Set(), list = [];
    let oldest = 0;
    data.forEach(d => { d.events.forEach(e => { if (e.parent) parents.add(e.calId + '|' + e.parent); }); });
    data.forEach(d => {
      if (d.storedAt && (!oldest || d.storedAt < oldest)) oldest = d.storedAt;
      d.events.forEach(e => {
        if (e.repeat !== 'none' && parents.has(e.calId + '|' + e.raw)) return; // instances already listed
        const k = e.id + '|' + e.date + '|' + (e.start || '');
        if (seen.has(k)) return;
        seen.add(k);
        list.push(e);
      });
    });
    G.events = list;
    G.storedAt = oldest;
  }
  const changed = () => { flatten(); o.onChange(); };

  function deny(err) {
    const code = (err && err.code) || 'upstream_error';
    G.status = DENIALS[code] || 'error';
    G.message = code === 'held_export' ? str(err.message) : '';
    if (G.status === 'off') G.available = false;
    stopAll();
    data.clear();
    G.calendars = [];
    gotCalendars = false;
    changed();
  }
  function trouble() { // keeps last good data
    G.status = data.size ? 'stale' : 'error';
    o.onChange();
  }
  function stopAll() {
    if (calUnsub) { calUnsub(); calUnsub = null; }
    watches.forEach(u => u());
    watches.clear();
  }

  function range(ym) {
    const [y, m] = ym.split('-').map(Number);
    return { from: addDays(keyOf(new Date(y, m - 1, 1)), -7), to: addDays(keyOf(new Date(y, m, 0)), 15) };
  }
  function input(cal, ym, token) {
    const r = range(ym);
    const i = { startTime: r.from + 'T00:00:00', endTime: r.to + 'T00:00:00', pageSize: 250 };
    if (cal.id) i.calendarId = cal.id;
    if (token) i.pageToken = token;
    return i;
  }

  async function more(cal, ym, token, key, acc) {
    for (let page = 0; token && page < 6; page++) {
      try {
        const res = await mcp.callTool(SERVER, 'list_events', input(cal, ym, token), { cache: { staleTime: 2 * MIN, gcTime: 7 * 24 * 60 * MIN } });
        const r = rows(res, ['events', 'items']);
        r.list.forEach(x => { const e = parseEvent(x, cal); if (e) acc.push(e); });
        token = r.next;
      } catch (_) { break; }
    }
    if (watches.has(key)) { data.set(key, Object.assign({}, data.get(key), { events: acc })); changed(); }
  }

  function watchMonth(cal, ym) {
    const key = cal.id + '|' + ym;
    if (watches.has(key)) return;
    const thisMonth = keyOf(new Date()).slice(0, 7) === ym;
    const unsub = mcp.watchTool(SERVER, 'list_events', input(cal, ym), ev => {
      if (ev.type === 'error') {
        const code = ev.error && ev.error.code;
        if (DENIALS[code]) return deny(ev.error);
        return trouble();
      }
      const r = rows(ev.result, ['events', 'items']);
      if (r.unreadable) { G.status = 'unreadable'; o.onChange(); return; }
      const list = [];
      r.list.forEach(x => { const e = parseEvent(x, cal); if (e) list.push(e); });
      const c = ev.result && ev.result.cache;
      data.set(key, { events: list, storedAt: (c && c.storedAt) || Date.now() });
      G.status = 'on';
      changed();
      if (r.next) more(cal, ym, r.next, key, list.slice());
    }, { cache: { staleTime: 2 * MIN, gcTime: 7 * 24 * 60 * MIN }, refetchInterval: (thisMonth ? 5 : 15) * MIN });
    watches.set(key, unsub);
  }

  function sync() {
    if (!mcp || !gotCalendars) return;
    const want = new Set();
    G.calendars.filter(c => c.on).forEach(c => months.forEach(ym => want.add(c.id + '|' + ym)));
    let dropped = false;
    watches.forEach((u, key) => {
      if (want.has(key)) return;
      u();
      watches.delete(key);
    });
    data.forEach((d, key) => { // a hidden or vanished calendar: drop its events
      if (!G.calendars.some(c => c.on && key.startsWith(c.id + '|'))) { data.delete(key); dropped = true; }
    });
    G.calendars.filter(c => c.on).forEach(c => months.forEach(ym => watchMonth(c, ym)));
    if (dropped) changed();
  }

  function watchCalendars() {
    if (calUnsub) calUnsub();
    calUnsub = mcp.watchTool(SERVER, 'list_calendars', { pageSize: 250 }, ev => {
      if (ev.type === 'error') {
        const code = ev.error && ev.error.code;
        if (DENIALS[code]) return deny(ev.error);
        if (!gotCalendars) { // can't list calendars: show the primary one
          G.calendars = [{ id: '', name: SERVER, hex: '#3b6cf6', primary: true, on: !hidden.has('') }];
          gotCalendars = true;
          sync();
        }
        return;
      }
      const cals = parseCalendars(ev.result);
      if (!cals.length) cals.push({ id: '', name: SERVER, hex: '#3b6cf6', primary: true, on: !hidden.has('') });
      G.calendars = cals;
      gotCalendars = true;
      sync();
      o.onChange();
    }, { cache: { staleTime: 6 * 60 * MIN, gcTime: 7 * 24 * 60 * MIN }, refetchInterval: 60 * MIN });
  }

  G.init = async function () {
    if (mcp || !(window.claude && window.claude.use)) return;
    try { mcp = await window.claude.use('mcp'); } catch (_) { mcp = null; }
    if (!mcp) return;
    G.available = true;
    G.status = 'loading';
    o.onChange();
    watchCalendars();
  };

  G.ensure = function (list) {
    let added = false;
    list.forEach(ym => {
      const i = months.indexOf(ym);
      if (i >= 0) { if (i !== months.length - 1) { months.splice(i, 1); months.push(ym); } return; }
      months.push(ym);
      added = true;
    });
    while (months.length > 6) months.shift(); // fewer live watches; older months keep their last data
    if (added) sync();
  };

  G.setCalendar = function (id, on) {
    if (on) hidden.delete(id); else hidden.add(id);
    G.calendars.forEach(c => { if (c.id === id) c.on = on; });
    sync();
    return Array.from(hidden);
  };

  // Try again after a denial or failure. Called from a button, so a consent prompt can show.
  G.retry = async function () {
    if (!mcp) return;
    G.status = 'loading';
    o.onChange();
    try {
      await mcp.callTool(SERVER, 'list_calendars', { pageSize: 250 }, { cache: { staleTime: 0, gcTime: 7 * 24 * 60 * MIN } });
    } catch (err) {
      const code = err && err.code;
      if (DENIALS[code]) return deny(err);
    }
    stopAll();
    gotCalendars = false;
    watchCalendars();
  };

  G.refresh = function () {
    if (!mcp) return;
    if (G.status !== 'on' && G.status !== 'stale' && G.status !== 'loading') return G.retry();
    Promise.resolve(mcp.invalidate ? mcp.invalidate(SERVER) : null).catch(() => {});
  };

  return G;
};
