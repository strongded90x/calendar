/* Minimal iCalendar (.ics) reader and writer for the calendar's event shape:
   { id, title, date:'YYYY-MM-DD', endDate?, allDay, start?:'HH:MM', end?, repeat, interval?, days?, until?, ex?, notes?, color } */
window.ICS = (() => {
  'use strict';
  const pad = n => String(n).padStart(2, '0');
  const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const dateOf = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (k, n) => { const d = dateOf(k); d.setDate(d.getDate() + n); return keyOf(d); };
  const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const FREQ = { DAILY: 'daily', WEEKLY: 'weekly', MONTHLY: 'monthly', YEARLY: 'yearly' };

  const unesc = s => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
  const esc = s => String(s).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/[,;]/g, m => '\\' + m);
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };

  // "20261221" or "20261221T093000" or "20261221T093000Z" -> { key, time|null }
  function when(v) {
    const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/.exec(v || '');
    if (!m) return null;
    if (!m[4]) return { key: `${m[1]}-${m[2]}-${m[3]}`, time: null };
    const d = m[7]
      ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5]))
      : new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5]);
    return { key: keyOf(d), time: pad(d.getHours()) + ':' + pad(d.getMinutes()) };
  }

  function parse(text, color = 0, untitled = 'Untitled') {
    const lines = String(text).replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
    const raw = [];
    let cur = null;
    for (const line of lines) {
      if (/^BEGIN:VEVENT/i.test(line)) cur = {};
      else if (/^END:VEVENT/i.test(line)) { if (cur) raw.push(cur); cur = null; }
      else if (cur) {
        const i = line.indexOf(':');
        if (i < 0) continue;
        const name = line.slice(0, i).split(';')[0].toUpperCase();
        const val = line.slice(i + 1);
        if (name === 'EXDATE') (cur.EXDATE = cur.EXDATE || []).push(...val.split(','));
        else cur[name] = val;
      }
    }
    return raw.map(v => toEvent(v, color, untitled)).filter(Boolean);
  }

  function toEvent(v, color, untitled) {
    if (!v.DTSTART || v['RECURRENCE-ID']) return null;
    const s = when(v.DTSTART);
    if (!s) return null;
    const e = v.DTEND && when(v.DTEND);
    const ev = {
      id: 'ics' + hash(v.UID || (v.SUMMARY || '') + v.DTSTART),
      title: unesc(v.SUMMARY || '').trim().slice(0, 140) || untitled,
      date: s.key,
      allDay: !s.time,
      color
    };
    if (ev.allDay) {
      if (e && !e.time) { const last = addDays(e.key, -1); if (last > ev.date) ev.endDate = last; }
    } else {
      ev.start = s.time;
      if (e && e.time && e.key === s.key && e.time > s.time) ev.end = e.time;
    }
    if (v.DESCRIPTION) ev.notes = unesc(v.DESCRIPTION).trim().slice(0, 500) || undefined;
    if (v.RRULE) applyRule(ev, v.RRULE);
    if (v.EXDATE) ev.ex = v.EXDATE.map(x => when(x)).filter(Boolean).map(x => x.key);
    return JSON.parse(JSON.stringify(ev));
  }

  // Apply an RRULE value ("FREQ=WEEKLY;BYDAY=TU,TH;COUNT=6") to an event; rules this calendar can't show are left out.
  function applyRule(ev, rule) {
    {
      const r = {};
      String(rule).replace(/^RRULE:/i, '').split(';').forEach(p => { const [k, x] = p.split('='); if (k) r[k.toUpperCase()] = x; });
      const f = FREQ[r.FREQ];
      const complex = (f === 'monthly' || f === 'yearly') && (r.BYDAY || r.BYSETPOS || r.BYMONTHDAY);
      if (f && !complex) {
        ev.repeat = f;
        const iv = Math.max(1, parseInt(r.INTERVAL, 10) || 1);
        if (iv > 1) ev.interval = iv;
        if (f === 'weekly' && r.BYDAY) {
          const days = r.BYDAY.split(',').map(x => DAYS.indexOf(x.slice(-2).toUpperCase())).filter(x => x >= 0);
          if (days.length) ev.days = days;
        }
        if (r.UNTIL) ev.until = when(r.UNTIL) && when(r.UNTIL).key;
        else if (r.COUNT) {
          const c = Math.max(1, parseInt(r.COUNT, 10) || 1) - 1;
          const d = dateOf(ev.date);
          if (f === 'daily') d.setDate(d.getDate() + c * iv);
          if (f === 'weekly') d.setDate(d.getDate() + Math.ceil((c + 1) / (ev.days ? ev.days.length : 1)) * 7 * iv - 1);
          if (f === 'monthly') d.setMonth(d.getMonth() + c * iv);
          if (f === 'yearly') d.setFullYear(d.getFullYear() + c * iv);
          ev.until = keyOf(d);
        }
      }
    }
    return ev;
  }

  function build(list) {
    const d8 = k => k.replace(/-/g, '');
    const t6 = t => t.replace(':', '') + '00';
    const now = new Date();
    const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}00Z`;
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tablet calendar//EN', 'CALSCALE:GREGORIAN'];
    for (const e of list) {
      L.push('BEGIN:VEVENT', `UID:${e.id}@tablet-calendar`, `DTSTAMP:${stamp}`, `SUMMARY:${esc(e.title)}`);
      if (e.allDay) {
        L.push(`DTSTART;VALUE=DATE:${d8(e.date)}`, `DTEND;VALUE=DATE:${d8(addDays(e.endDate || e.date, 1))}`);
      } else {
        L.push(`DTSTART:${d8(e.date)}T${t6(e.start || '09:00')}`);
        L.push(e.end ? `DTEND:${d8(e.date)}T${t6(e.end)}` : 'DURATION:PT1H');
      }
      if (e.repeat && e.repeat !== 'none') {
        let r = 'FREQ=' + e.repeat.toUpperCase();
        if (e.interval > 1) r += ';INTERVAL=' + e.interval;
        if (e.days && e.days.length) r += ';BYDAY=' + e.days.map(i => DAYS[i]).join(',');
        if (e.until) r += ';UNTIL=' + d8(e.until) + (e.allDay ? '' : 'T235959');
        L.push('RRULE:' + r);
      }
      if (e.ex && e.ex.length) {
        L.push(e.allDay
          ? 'EXDATE;VALUE=DATE:' + e.ex.map(d8).join(',')
          : 'EXDATE:' + e.ex.map(k => d8(k) + 'T' + t6(e.start || '09:00')).join(','));
      }
      if (e.notes) L.push('DESCRIPTION:' + esc(e.notes));
      L.push('END:VEVENT');
    }
    L.push('END:VCALENDAR');
    return L.join('\r\n') + '\r\n';
  }

  return { parse, build, applyRule, when };
})();
