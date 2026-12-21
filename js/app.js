/* Tablet calendar widget. Plain script, no build step.
   The widget measures itself and picks one of five layouts:
     mini  – tiny tile: today's date, clock and next event
     strip – wide and short: date tile + this week + what's next
     card  – medium square: month grid with dots
     stack – portrait: date band, month grid, agenda
     split – landscape: date tile + agenda on the left, month grid with event chips on the right
   Events live in localStorage; inside Claude they also sync to the viewer's account (db capability). */
{
  'use strict';

  /* ---------- small helpers ---------- */
  const $ = s => document.querySelector(s);
  const $$ = s => Array.from(document.querySelectorAll(s));
  const app = $('#app');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const pad = n => String(n).padStart(2, '0');
  const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const dateOf = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const dayNo = k => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const addDays = (k, n) => { const d = dateOf(k); d.setDate(d.getDate() + n); return keyOf(d); };
  const isKey = k => /^\d{4}-\d{2}-\d{2}$/.test(k || '');
  const isTime = t => /^\d{2}:\d{2}$/.test(t || '');
  const mins = t => { const [h, m] = (t || '0:0').split(':').map(Number); return h * 60 + m; };
  const hhmm = m => pad(Math.floor(m / 60) % 24) + ':' + pad(m % 60);
  const uid = () => 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const clean = o => JSON.parse(JSON.stringify(o));
  const repeats = e => !!e.repeat && e.repeat !== 'none';

  const LS = {
    get(k, d) { try { const v = localStorage.getItem('tabcal.' + k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem('tabcal.' + k, JSON.stringify(v)); } catch (_) { /* storage unavailable */ } }
  };

  /* ---------- words ---------- */
  const STR = {
    en: {
      today: 'Today', tomorrow: 'Tomorrow', yesterday: 'Yesterday', add: 'New event', edit: 'Edit event',
      titlePh: 'What’s happening?', allDay: 'All day', date: 'Date', endDate: 'Last day', start: 'Starts', end: 'Ends',
      repeat: 'Repeat', never: 'Never', daily: 'Every day', weekly: 'Every week', monthly: 'Every month', yearly: 'Every year',
      color: 'Colour', notes: 'Notes', save: 'Save', cancel: 'Cancel', delete: 'Delete', deleteOne: 'Delete this one',
      nothing: 'Nothing planned.', plan: 'Add something', comingUp: 'Coming up', noUpcoming: 'Nothing in the next few weeks.',
      next: 'Next', settings: 'Settings', weekStart: 'Week starts on', auto: 'Automatic', clock: 'Clock', lang: 'Language',
      h24: '24-hour', h12: '12-hour', weekNums: 'Show week numbers', wake: 'Keep screen awake',
      fullscreen: 'Full screen', exitFullscreen: 'Exit full screen', import: 'Import .ics', export: 'Export .ics',
      sample: 'Sample events, shown until you add your own.', hideSamples: 'Hide them', samplesHidden: 'Samples hidden', week: 'Week', more: '+{n}',
      local: 'Events are saved in this browser on this device.', cloud: 'Events are saved to your Claude account and follow you to other devices.',
      imported: 'Imported {n} events', importNone: 'No events found in that file', copied: 'Calendar copied as .ics text',
      deleted: 'Event deleted', undo: 'Undo', untitled: 'Untitled', close: 'Close',
      prev: 'Previous month', nextM: 'Next month', prevYear: 'Previous year', nextYear: 'Next year',
      google: 'Google Calendar', gShow: 'Show Google Calendar', gUpdated: 'Google Calendar · updated {n}',
      gLoading: 'Loading Google Calendar…', gNotConnected: 'Google Calendar isn’t connected. Add it on claude.ai under Settings → Connectors, then tap Try again.',
      gReauth: 'Google Calendar needs to be reconnected on claude.ai under Settings → Connectors.', gDenied: 'Google Calendar is turned off for this page.',
      gBlocked: 'Google Calendar isn’t available here.', gApproval: 'Google Calendar needs your approval.',
      gStale: 'Couldn’t refresh Google Calendar. Showing what it sent {n}.', gError: 'Couldn’t reach Google Calendar.',
      gUnread: 'Google Calendar answered in a form this page can’t read.', allow: 'Allow', tryAgain: 'Try again', refresh: 'Refresh',
      openG: 'Open in Google Calendar', busy: '(No title)', readOnly: 'From Google Calendar. Change it there.',
      dTitle: 'Calendars on this device', dShow: 'Show device calendars', dAsk: 'Show events from this tablet’s calendars, including Google Calendar?',
      dDenied: 'Calendar access is off. Turn it on in Android Settings → Apps → Calendar → Permissions.',
      dInfo: 'Events from the accounts synced on this device. They’re read-only here.', openDev: 'Open in Calendar app',
      dReadOnly: 'From a calendar on this device. Change it in your Calendar app.', saved: 'Saved', saveFailed: 'Couldn’t save the file'
    },
    ru: {
      today: 'Сегодня', tomorrow: 'Завтра', yesterday: 'Вчера', add: 'Новое событие', edit: 'Изменить событие',
      titlePh: 'Что запланировано?', allDay: 'Весь день', date: 'Дата', endDate: 'Последний день', start: 'Начало', end: 'Конец',
      repeat: 'Повтор', never: 'Никогда', daily: 'Каждый день', weekly: 'Каждую неделю', monthly: 'Каждый месяц', yearly: 'Каждый год',
      color: 'Цвет', notes: 'Заметки', save: 'Сохранить', cancel: 'Отмена', delete: 'Удалить', deleteOne: 'Удалить только это',
      nothing: 'Ничего не запланировано.', plan: 'Добавить', comingUp: 'Скоро', noUpcoming: 'Ближайшие недели свободны.',
      next: 'Далее', settings: 'Настройки', weekStart: 'Начало недели', auto: 'Автоматически', clock: 'Часы', lang: 'Язык',
      h24: '24 часа', h12: '12 часов', weekNums: 'Номера недель', wake: 'Не гасить экран',
      fullscreen: 'Во весь экран', exitFullscreen: 'Выйти из полноэкранного', import: 'Импорт .ics', export: 'Экспорт .ics',
      sample: 'Это примеры событий — они исчезнут, когда вы добавите свои.', hideSamples: 'Скрыть', samplesHidden: 'Примеры скрыты', week: 'Неделя', more: '+{n}',
      local: 'События хранятся в этом браузере на этом устройстве.', cloud: 'События сохраняются в вашем аккаунте Claude и доступны на других устройствах.',
      imported: 'Импортировано событий: {n}', importNone: 'В файле нет событий', copied: 'Календарь скопирован как текст .ics',
      deleted: 'Событие удалено', undo: 'Вернуть', untitled: 'Без названия', close: 'Закрыть',
      prev: 'Предыдущий месяц', nextM: 'Следующий месяц', prevYear: 'Предыдущий год', nextYear: 'Следующий год',
      google: 'Google Календарь', gShow: 'Показывать Google Календарь', gUpdated: 'Google Календарь · обновлено {n}',
      gLoading: 'Загружаю Google Календарь…', gNotConnected: 'Google Календарь не подключён. Добавьте его на claude.ai в «Settings → Connectors» и нажмите «Повторить».',
      gReauth: 'Переподключите Google Календарь на claude.ai в «Settings → Connectors».', gDenied: 'Google Календарь отключён для этой страницы.',
      gBlocked: 'Google Календарь здесь недоступен.', gApproval: 'Google Календарю нужно ваше разрешение.',
      gStale: 'Не удалось обновить Google Календарь. Показаны данные, полученные {n}.', gError: 'Не удалось связаться с Google Календарём.',
      gUnread: 'Google Календарь ответил в формате, который страница не может прочитать.', allow: 'Разрешить', tryAgain: 'Повторить', refresh: 'Обновить',
      openG: 'Открыть в Google Календаре', busy: '(Без названия)', readOnly: 'Из Google Календаря. Изменить можно там.',
      dTitle: 'Календари на устройстве', dShow: 'Показывать календари устройства', dAsk: 'Показывать события из календарей планшета, включая Google Календарь?',
      dDenied: 'Доступ к календарю выключен. Включите его в настройках Android: Приложения → Календарь → Разрешения.',
      dInfo: 'События из аккаунтов, синхронизированных на устройстве. Здесь их можно только смотреть.', openDev: 'Открыть в приложении «Календарь»',
      dReadOnly: 'Из календаря на устройстве. Изменить можно в приложении «Календарь».', saved: 'Сохранено', saveFailed: 'Не удалось сохранить файл'
    },
    uz: {
      today: 'Bugun', tomorrow: 'Ertaga', yesterday: 'Kecha', add: 'Yangi tadbir', edit: 'Tadbirni tahrirlash',
      titlePh: 'Nima rejalashtirilgan?', allDay: 'Kun bo‘yi', date: 'Sana', endDate: 'Oxirgi kun', start: 'Boshlanishi', end: 'Tugashi',
      repeat: 'Takrorlash', never: 'Hech qachon', daily: 'Har kuni', weekly: 'Har hafta', monthly: 'Har oy', yearly: 'Har yili',
      color: 'Rang', notes: 'Izoh', save: 'Saqlash', cancel: 'Bekor qilish', delete: 'O‘chirish', deleteOne: 'Faqat shuni o‘chirish',
      nothing: 'Reja yo‘q.', plan: 'Qo‘shish', comingUp: 'Yaqinda', noUpcoming: 'Yaqin haftalarda tadbir yo‘q.',
      next: 'Keyingi', settings: 'Sozlamalar', weekStart: 'Hafta boshlanishi', auto: 'Avtomatik', clock: 'Soat', lang: 'Til',
      h24: '24 soatlik', h12: '12 soatlik', weekNums: 'Hafta raqamlari', wake: 'Ekran o‘chmasin',
      fullscreen: 'To‘liq ekran', exitFullscreen: 'To‘liq ekrandan chiqish', import: '.ics import', export: '.ics eksport',
      sample: 'Bular namuna tadbirlar — o‘zingiznikini qo‘shsangiz, yo‘qoladi.', hideSamples: 'Yashirish', samplesHidden: 'Namunalar yashirildi', week: 'Hafta', more: '+{n}',
      local: 'Tadbirlar shu qurilmadagi brauzerda saqlanadi.', cloud: 'Tadbirlar Claude hisobingizda saqlanadi va boshqa qurilmalarda ham ko‘rinadi.',
      imported: '{n} ta tadbir import qilindi', importNone: 'Faylda tadbir topilmadi', copied: 'Kalendar .ics matni sifatida nusxalandi',
      deleted: 'Tadbir o‘chirildi', undo: 'Qaytarish', untitled: 'Nomsiz', close: 'Yopish',
      prev: 'Oldingi oy', nextM: 'Keyingi oy', prevYear: 'Oldingi yil', nextYear: 'Keyingi yil',
      google: 'Google Taqvim', gShow: 'Google Taqvimni ko‘rsatish', gUpdated: 'Google Taqvim · {n} yangilandi',
      gLoading: 'Google Taqvim yuklanmoqda…', gNotConnected: 'Google Taqvim ulanmagan. Uni claude.ai saytida Settings → Connectors bo‘limida qo‘shing va «Qayta urinish»ni bosing.',
      gReauth: 'Google Taqvimni claude.ai saytida Settings → Connectors bo‘limida qayta ulang.', gDenied: 'Google Taqvim bu sahifa uchun o‘chirilgan.',
      gBlocked: 'Google Taqvim bu yerda mavjud emas.', gApproval: 'Google Taqvim uchun ruxsatingiz kerak.',
      gStale: 'Google Taqvimni yangilab bo‘lmadi. {n} olingan ma’lumot ko‘rsatilmoqda.', gError: 'Google Taqvimga ulanib bo‘lmadi.',
      gUnread: 'Google Taqvim javobini bu sahifa o‘qiy olmadi.', allow: 'Ruxsat berish', tryAgain: 'Qayta urinish', refresh: 'Yangilash',
      openG: 'Google Taqvimda ochish', busy: '(Nomsiz)', readOnly: 'Google Taqvimdan. U yerda o‘zgartiring.',
      dTitle: 'Qurilmadagi taqvimlar', dShow: 'Qurilma taqvimlarini ko‘rsatish', dAsk: 'Planshet taqvimlaridagi tadbirlarni, jumladan Google Taqvimni ko‘rsataymi?',
      dDenied: 'Taqvimga ruxsat o‘chirilgan. Uni Android sozlamalarida yoqing: Ilovalar → Taqvim → Ruxsatlar.',
      dInfo: 'Qurilmada sinxronlangan hisoblardagi tadbirlar. Bu yerda faqat ko‘rish mumkin.', openDev: 'Taqvim ilovasida ochish',
      dReadOnly: 'Qurilmadagi taqvimdan. Uni Taqvim ilovasida o‘zgartiring.', saved: 'Saqlandi', saveFailed: 'Faylni saqlab bo‘lmadi'
    }
  };

  const settings = Object.assign({ weekStart: 'auto', clock: 'auto', lang: 'auto', weekNums: false, wake: false, gcal: true, gcalHidden: [] }, LS.get('settings', {}));
  let lang = 'en', loc = 'en';
  const t = (k, n) => String((STR[lang] && STR[lang][k]) || STR.en[k] || k).replace('{n}', n);
  const cap = s => s ? s.charAt(0).toLocaleUpperCase(loc) + s.slice(1) : s;

  function setupLocale() {
    const nav = (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || 'en']).map(String);
    let code = settings.lang;
    if (!STR[code]) code = (nav.map(l => l.slice(0, 2).toLowerCase()).find(c => STR[c])) || 'en';
    lang = code;
    loc = nav.find(l => l.toLowerCase().startsWith(code)) || code;
    try { new Intl.DateTimeFormat(loc); } catch (_) { loc = code; }
    document.documentElement.lang = lang;
  }

  let FM = {};
  function makeFormatters() {
    const hc = settings.clock === '24' ? { hourCycle: 'h23' } : settings.clock === '12' ? { hourCycle: 'h12' } : {};
    const mk = o => new Intl.DateTimeFormat(loc, o);
    FM = {
      time: mk(Object.assign({ hour: settings.clock === '24' ? '2-digit' : 'numeric', minute: '2-digit' }, hc)),
      month: mk({ month: 'long' }),
      monthShort: mk({ month: 'short' }),
      wd: mk({ weekday: 'long' }),
      wdShort: mk({ weekday: 'short' }),
      wdNarrow: mk({ weekday: 'narrow' }),
      dayLong: mk({ day: 'numeric', month: 'long' }),
      dayLongY: mk({ day: 'numeric', month: 'long', year: 'numeric' }),
      dayShort: mk({ weekday: 'short', day: 'numeric' })
    };
    if (lang === 'uz' && !intlKnows('uz')) Object.assign(FM, uzNames());
  }

  // Some engines (Chromium, Android WebView) ship no Uzbek date names and print "M12" or English; use our own then.
  function intlKnows(code) {
    try { return new Intl.DateTimeFormat(code, { month: 'long' }).resolvedOptions().locale.split('-')[0] === code && !/^M\d/.test(new Intl.DateTimeFormat(code, { month: 'long' }).format(new Date(2026, 11, 1))); } catch (_) { return false; }
  }
  function uzNames() {
    const M = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
    const MS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
    const W = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'];
    const WS = ['Yak', 'Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan'];
    const WN = ['Y', 'D', 'S', 'C', 'P', 'J', 'S'];
    const f = fn => ({ format: fn });
    return {
      month: f(d => M[d.getMonth()]),
      monthShort: f(d => MS[d.getMonth()]),
      wd: f(d => W[d.getDay()]),
      wdShort: f(d => WS[d.getDay()]),
      wdNarrow: f(d => WN[d.getDay()]),
      dayLong: f(d => d.getDate() + '-' + M[d.getMonth()]),
      dayLongY: f(d => d.getFullYear() + '-yil ' + d.getDate() + '-' + M[d.getMonth()]),
      dayShort: f(d => WS[d.getDay()] + ', ' + d.getDate())
    };
  }

  function weekInfo() {
    try {
      const l = new Intl.Locale(loc);
      const w = (l.getWeekInfo && l.getWeekInfo()) || l.weekInfo;
      if (w && w.firstDay) return { first: w.firstDay % 7, weekend: (w.weekend || [6, 7]).map(d => d % 7) };
    } catch (_) { /* older engines */ }
    const sunday = /^(en-US|en-CA|en-PH|ja|ko|zh-TW|he|pt-BR|hi|th)/i.test(loc) || loc === 'en';
    return { first: sunday ? 0 : 1, weekend: [6, 0] };
  }
  const weekStart = () => settings.weekStart === 'auto' ? weekInfo().first : +settings.weekStart;
  const isWeekend = d => weekInfo().weekend.indexOf(d.getDay()) >= 0;

  function isoWeek(d) {
    const x = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const day = x.getUTCDay() || 7;
    x.setUTCDate(x.getUTCDate() + 4 - day);
    return Math.ceil(((x - Date.UTC(x.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
  }

  const tfmt = hm => FM.time.format(new Date(2000, 0, 1, ...hm.split(':').map(Number)));
  function clockHtml(d) {
    return FM.time.formatToParts(d).map(p => p.type === 'dayPeriod' ? `<small>${esc(p.value)}</small>` : esc(p.value)).join('');
  }
  function relDay(k) {
    const diff = dayNo(k) - dayNo(S.today);
    if (diff === 0) return t('today');
    if (diff === 1) return t('tomorrow');
    if (diff === -1) return t('yesterday');
    return cap(FM.wd.format(dateOf(k)));
  }
  const longDate = k => { const d = dateOf(k); return d.getFullYear() === dateOf(S.today).getFullYear() ? FM.dayLong.format(d) : FM.dayLongY.format(d); };
  function ago(ms) {
    if (!ms) return '';
    let rtf;
    try { rtf = new Intl.RelativeTimeFormat(loc, { numeric: 'auto' }); } catch (_) { return ''; }
    const m = Math.round((ms - Date.now()) / 60000);
    if (Math.abs(m) < 60) return rtf.format(m, 'minute');
    const h = Math.round(m / 60);
    return Math.abs(h) < 24 ? rtf.format(h, 'hour') : rtf.format(Math.round(h / 24), 'day');
  }

  /* ---------- state ---------- */
  const now0 = new Date();
  const S = { today: keyOf(now0), sel: keyOf(now0), view: { y: now0.getFullYear(), m: now0.getMonth() }, layout: '' };

  /* ---------- events store (localStorage, plus the Claude db when available) ---------- */
  const Store = {
    list: LS.get('events', []).filter(e => e && e.id && isKey(e.date)),
    pending: LS.get('pending', {}),
    cloud: null,
    keep() { LS.set('events', this.list); LS.set('pending', this.pending); },
    get(id) { return this.list.find(e => e.id === id); },
    put(ev) {
      ev = clean(ev);
      const i = this.list.findIndex(e => e.id === ev.id);
      if (i < 0) this.list.push(ev); else this.list[i] = ev;
      this.write(ev.id, ev);
    },
    del(id) {
      this.list = this.list.filter(e => e.id !== id);
      this.write(id, null);
    },
    write(id, ev) {
      if (this.cloud) this.send(id, ev);
      else if (window.claude && window.claude.use) this.pending[id] = 1;
      this.keep();
    },
    send(id, ev) {
      try {
        const ref = this.cloud.db.doc(this.cloud.base + '/' + id);
        Promise.resolve(ev ? ref.set(ev) : ref.delete()).catch(() => { this.pending[id] = 1; this.keep(); });
      } catch (_) { this.pending[id] = 1; }
    }
  };

  async function connectCloud() {
    if (!(window.claude && window.claude.use)) return;
    try {
      const [db, user] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
      if (!db || !user || !user.id) return;
      const me = await user.id();
      if (!me) return;
      const base = 'data/users/' + me;
      let ready = false;
      db.collection(base).onSnapshot(snap => {
        if (!ready && snap.metadata && snap.metadata.fromCache) return;
        const map = new Map();
        snap.docs.forEach(d => { const v = Object.assign({}, d.data()); if (v && v.id && isKey(v.date)) map.set(v.id, v); });
        if (!ready) {
          ready = true;
          Store.cloud = { db, base };
          Object.keys(Store.pending).forEach(id => {
            const local = Store.get(id);
            if (local) map.set(id, local); else map.delete(id);
            Store.send(id, local || null);
          });
          Store.pending = {};
        }
        Store.list = Array.from(map.values());
        Store.keep();
        renderAll();
      }, () => { /* keep the local copy */ });
    } catch (_) { /* stay local */ }
  }

  /* sample events: never saved, shown only while the calendar is empty */
  const SAMPLE_TEXT = {
    en: ['Team stand-up', 'Lunch with Sam', 'Yoga', 'Book club', 'Dentist', 'Mum’s birthday', 'Weekend in the mountains', 'Rent due', 'Piano lesson', 'Flight to Lisbon', 'Noodle place on the corner', 'Bring the insurance card'],
    ru: ['Планёрка', 'Обед с Сашей', 'Йога', 'Книжный клуб', 'Стоматолог', 'День рождения мамы', 'Выходные в горах', 'Оплата аренды', 'Урок фортепиано', 'Рейс в Лиссабон', 'Лапшичная на углу', 'Взять страховой полис'],
    uz: ['Jamoa yig‘ilishi', 'Sardor bilan tushlik', 'Yoga', 'Kitob klubi', 'Tish shifokori', 'Onamning tug‘ilgan kuni', 'Tog‘da dam olish', 'Ijara to‘lovi', 'Fortepiano darsi', 'Lissabonga parvoz', 'Burchakdagi oshxona', 'Sug‘urta kartasini olish']
  };
  function samples() {
    const at = n => addDays(S.today, n);
    const w = SAMPLE_TEXT[lang] || SAMPLE_TEXT.en;
    return [
      { id: 's1', title: w[0], date: at(-21), start: '09:30', end: '09:45', repeat: 'weekly', color: 0 },
      { id: 's2', title: w[1], date: at(0), start: '13:00', end: '14:00', color: 1, notes: w[10] },
      { id: 's3', title: w[2], date: at(-12), start: '18:30', end: '19:30', repeat: 'weekly', color: 5 },
      { id: 's4', title: w[3], date: at(1), start: '19:00', end: '21:00', color: 4 },
      { id: 's5', title: w[4], date: at(3), start: '11:15', end: '12:00', color: 6, notes: w[11] },
      { id: 's6', title: w[5], date: at(5), allDay: true, repeat: 'yearly', color: 4 },
      { id: 's7', title: w[6], date: at(8), endDate: at(10), allDay: true, color: 2 },
      { id: 's8', title: w[7], date: at(-18), allDay: true, repeat: 'monthly', color: 3 },
      { id: 's9', title: w[8], date: at(-2), start: '17:00', end: '18:00', color: 3 },
      { id: 's10', title: w[9], date: at(15), start: '07:40', end: '11:05', color: 0 }
    ].map(e => Object.assign({ allDay: false, repeat: 'none', sample: true }, e));
  }
  let sampleCache = { day: '', list: [] };
  let hiddenSamples = LS.get('hiddenSamples', []);
  function hideSamples(ids) { hiddenSamples = ids; LS.set('hiddenSamples', ids); }
  /* Google Calendar (read-only, only inside Claude): see js/gcal.js */
  const AC = window.AndroidCal || null; // the Android app's bridge (android/), absent on the web
  const gcal = AC && window.DeviceCal ? window.DeviceCal({ hidden: settings.gcalHidden, onChange: onGoogle })
    : window.GCal ? window.GCal({ hidden: settings.gcalHidden, onChange: onGoogle })
    : { events: [], calendars: [], status: 'off', available: false, init() {}, ensure() {} };
  const isDev = () => gcal.kind === 'device';
  const gEvents = () => (settings.gcal !== false ? gcal.events : []);
  const gUsed = () => gcal.available && settings.gcal !== false && (gcal.events.length > 0 || LS.get('gcalSeen', false));

  function all() {
    const g = gEvents();
    if (Store.list.length || g.length) return g.length ? (Store.list.length ? Store.list.concat(g) : g) : Store.list;
    if (gUsed()) return Store.list;
    if (sampleCache.day !== S.today + lang) sampleCache = { day: S.today + lang, list: samples() };
    return hiddenSamples.length ? sampleCache.list.filter(e => hiddenSamples.indexOf(e.id) < 0) : sampleCache.list;
  }
  const showingSamples = () => !Store.list.length && !gEvents().length && !gUsed() && all().length > 0;
  const findEvent = id => all().find(e => e.id === id);

  /* ---------- recurrence ---------- */
  function startsOn(e, s) {
    const iv = Math.max(1, e.interval || 1);
    const a = dateOf(e.date), b = dateOf(s);
    const dd = dayNo(s) - dayNo(e.date);
    switch (e.repeat) {
      case 'daily': return dd % iv === 0;
      case 'weekly':
        if (e.days && e.days.length) return e.days.indexOf(b.getDay()) >= 0 && Math.floor((dd + a.getDay()) / 7) % iv === 0;
        return dd % (7 * iv) === 0;
      case 'monthly': {
        const mm = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
        return b.getDate() === a.getDate() && mm % iv === 0;
      }
      case 'yearly': return b.getDate() === a.getDate() && b.getMonth() === a.getMonth() && (b.getFullYear() - a.getFullYear()) % iv === 0;
    }
    return false;
  }
  function occurs(e, k) {
    if (k < e.date) return false;
    const span = e.allDay && e.endDate > e.date ? Math.min(dayNo(e.endDate) - dayNo(e.date), 366) : 0;
    if (!repeats(e)) return dayNo(k) - dayNo(e.date) <= span;
    for (let o = 0; o <= span; o++) {
      const s = o ? addDays(k, -o) : k;
      if (s < e.date) break;
      if (e.until && s > e.until) continue;
      if (e.ex && e.ex.indexOf(s) >= 0) continue;
      if (startsOn(e, s)) return true;
    }
    return false;
  }
  const byTime = (a, b) => (b.allDay - a.allDay) || (a.allDay ? 0 : mins(a.start) - mins(b.start)) || String(a.title).localeCompare(String(b.title));
  const eventsOn = k => all().filter(e => occurs(e, k)).sort(byTime);

  function upcoming(n, from = S.today, days = 60) {
    const out = [], seen = new Set();
    const now = new Date(), nowM = now.getHours() * 60 + now.getMinutes();
    for (let i = 0; i < days && out.length < n; i++) {
      const k = addDays(from, i);
      for (const e of eventsOn(k)) {
        const sk = repeats(e) ? e.id + k : e.id;
        if (seen.has(sk)) continue;
        if (k === S.today && !e.allDay && (e.end ? mins(e.end) : mins(e.start) + 60) <= nowM) continue;
        seen.add(sk);
        out.push({ k, e });
        if (out.length >= n) break;
      }
    }
    return out;
  }

  /* ---------- layout ---------- */
  function pickLayout(w, h) {
    if (Math.min(w, h) < 240 && w < 420) return 'mini';
    if (h < 300) return 'strip';
    if (w >= 640 && w / h >= 1.15) return 'split';
    if (w < 640 && h < 680) return 'card';
    return 'stack';
  }
  function layout() {
    const w = app.clientWidth, h = app.clientHeight;
    const L = pickLayout(w, h);
    app.style.setProperty('--sq', Math.round(Math.min(h, w * 0.46)) + 'px');
    if (L !== S.layout) { S.layout = L; app.dataset.layout = L; return true; }
    return false;
  }

  /* ---------- rendering ---------- */
  const grid = $('#grid');

  function renderToday() {
    const now = new Date();
    $('#tNum').textContent = now.getDate();
    $('#tWd').textContent = cap(FM.wd.format(now));
    $('#tMon').textContent = cap(FM.month.format(now)) + ' ' + now.getFullYear();
    $('#tClock').innerHTML = clockHtml(now);
    $('#tWeek').textContent = t('week') + ' ' + isoWeek(now);
    const nx = upcoming(1)[0];
    let line = '';
    if (nx) {
      const when = nx.k === S.today ? (nx.e.allDay ? t('today') : tfmt(nx.e.start)) : relDay(nx.k) + (nx.e.allDay ? '' : ' ' + tfmt(nx.e.start));
      line = `<b>${esc(when)}</b>${esc(titleOf(nx.e))}`;
    }
    $('#tNext').innerHTML = line;
    $('#today').setAttribute('aria-label', `${t('today')}: ${cap(FM.wd.format(now))}, ${longDate(S.today)}`);
  }

  // colour: one of the seven palette classes, or a Google calendar's own colour (validated hex in gcal.js)
  const cc = e => (e.hex ? '' : ` c${e.color | 0}`);
  const cs = e => (e.hex ? ` style="--c:${e.hex};--t:${e.tint}"` : '');
  const titleOf = e => e.title || t(e.g ? 'busy' : 'untitled');
  const dotsHtml = evs => `<span class="dots">${evs.slice(0, 3).map(e => `<i class="${cc(e)}"${cs(e)}></i>`).join('')}</span>`;
  function chipHtml(e) {
    return e.allDay
      ? `<span class="chip ad${cc(e)}"${cs(e)} data-id="${esc(e.id)}"><span>${esc(titleOf(e))}</span></span>`
      : `<span class="chip${cc(e)}"${cs(e)} data-id="${esc(e.id)}"><b>${esc(tfmt(e.start))}</b><span>${esc(titleOf(e))}</span></span>`;
  }

  function renderMonth(dir) {
    const { y, m } = S.view;
    const ws = weekStart();
    const first = new Date(y, m, 1);
    const offset = (first.getDay() - ws + 7) % 7;
    const dim = new Date(y, m + 1, 0).getDate();
    const rows = Math.ceil((offset + dim) / 7);
    const wn = !!settings.weekNums;

    const ymOf = d => d.getFullYear() + '-' + pad(d.getMonth() + 1);
    const td = dateOf(S.today);
    gcal.ensure([ymOf(new Date(td.getFullYear(), td.getMonth() + 1, 1)), ymOf(new Date(td.getFullYear(), td.getMonth() + 2, 1)), ymOf(td), ymOf(first)]);

    $('#mName').textContent = cap(FM.month.format(first));
    $('#mYear').textContent = y;

    const cols = (wn ? '2.1em ' : '') + 'repeat(7, minmax(0, 1fr))';
    const gw = grid.clientWidth, gh = grid.clientHeight;
    const cellW = (gw - (wn ? 34 : 0)) / 7, cellH = gh / rows;
    const narrow = cellW < 64;
    const chips = cellW >= 78 && cellH >= 58 ? Math.max(0, Math.floor((cellH - 38) / 22)) : 0;

    const dows = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(2024, 0, 7 + ((ws + i) % 7)); // 7 Jan 2024 was a Sunday
      dows.push(`<span class="${isWeekend(d) ? 'we' : ''}">${esc(cap((narrow ? FM.wdNarrow : FM.wdShort).format(d)).replace(/\.$/, ''))}</span>`);
    }
    const dow = $('#dow');
    dow.style.gridTemplateColumns = cols;
    dow.innerHTML = (wn ? '<span class="wk">#</span>' : '') + dows.join('');

    grid.style.gridTemplateColumns = cols;
    grid.style.gridTemplateRows = `repeat(${rows}, minmax(0, 1fr))`;
    grid.classList.toggle('compact', !chips);

    let html = '';
    for (let i = 0; i < rows * 7; i++) {
      const d = new Date(y, m, 1 - offset + i);
      const k = keyOf(d);
      if (wn && i % 7 === 0) html += `<span class="wkn" aria-hidden="true">${isoWeek(new Date(y, m, 1 - offset + i + (4 - ws + 7) % 7))}</span>`;
      const evs = eventsOn(k);
      const cls = ['day'];
      if (d.getMonth() !== m) cls.push('out');
      if (k === S.today) cls.push('now');
      if (k === S.sel) cls.push('sel');
      if (isWeekend(d)) cls.push('we');
      let body = '', more = '';
      if (chips) {
        const shown = evs.slice(0, chips);
        body = shown.map(chipHtml).join('');
        if (evs.length > shown.length) more = `<span class="more">${esc(t('more', evs.length - shown.length))}</span>`;
      } else if (evs.length) {
        body = dotsHtml(evs);
      }
      const label = `${cap(FM.wd.format(d))}, ${longDate(k)}${evs.length ? ', ' + evs.map(titleOf).join(', ') : ''}`;
      html += `<div class="${cls.join(' ')}" role="gridcell" tabindex="${k === S.sel ? 0 : -1}" data-k="${k}" aria-selected="${k === S.sel}" aria-label="${esc(label)}"><div class="hd"><span class="n">${d.getDate()}</span>${more}</div>${body}</div>`;
    }
    const hadFocus = grid.contains(document.activeElement);
    grid.innerHTML = html;
    if (hadFocus) { const s = grid.querySelector('.sel'); if (s) s.focus({ preventScroll: true }); }
    if (dir) {
      grid.classList.remove('l', 'r');
      void grid.offsetWidth;
      grid.classList.add(dir > 0 ? 'r' : 'l');
    }
  }

  function itemHtml(e, k, withDay) {
    let when;
    if (withDay) {
      when = `<span class="d">${esc(relDayShort(k))}</span>${e.allDay ? '' : esc(tfmt(e.start))}`;
    } else {
      when = e.allDay ? esc(t('allDay')) : esc(tfmt(e.start)) + (e.end ? `<small>${esc(tfmt(e.end))}</small>` : '');
    }
    const sub = e.g ? (e.place || e.desc.split('\n')[0] || e.cal) : e.notes;
    return `<li><button type="button" class="ev${cc(e)}"${cs(e)} data-id="${esc(e.id)}" data-k="${k}">` +
      `<span class="when">${when}</span>` +
      `<span class="what"><b>${esc(titleOf(e))}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span></button></li>`;
  }
  function relDayShort(k) {
    const diff = dayNo(k) - dayNo(S.today);
    if (diff === 0) return t('today');
    if (diff === 1) return t('tomorrow');
    return cap(FM.dayShort.format(dateOf(k)));
  }
  const emptyHtml = k => `<li class="empty">${esc(t('nothing'))}<button type="button" data-add="${k}">${esc(t('plan'))}</button></li>`;

  function renderAgenda() {
    const k = S.sel;
    $('#agHead').innerHTML = `<h2>${esc(relDay(k))}</h2><p>${esc(longDate(k))}</p>`;
    const evs = eventsOn(k);
    $('#agList').innerHTML = evs.length ? evs.map(e => itemHtml(e, k)).join('') : emptyHtml(k);
    const up = upcoming(6, addDays(S.today, 1));
    $('#upList').innerHTML = up.length ? up.map(x => itemHtml(x.e, x.k, true)).join('') : `<li class="empty">${esc(t('noUpcoming'))}</li>`;
    $('#sampleNote').hidden = !showingSamples();
    renderGNote();
  }

  /* ---------- Google Calendar status ---------- */
  function gText() {
    const s = gcal.status;
    if (isDev()) return t({ on: 'dInfo', noperm: 'dAsk', denied: 'dDenied' }[s] || 'gError');
    if (s === 'on') return t('gUpdated', ago(gcal.storedAt));
    if (s === 'stale') return t('gStale', ago(gcal.storedAt));
    if (s === 'held' && gcal.message) return gcal.message;
    return t({ loading: 'gLoading', not_connected: 'gNotConnected', reauth: 'gReauth', denied: 'gDenied', blocked: 'gBlocked', approval: 'gApproval', unreadable: 'gUnread' }[s] || 'gError');
  }
  function gAction() {
    const s = gcal.status;
    if (isDev()) return s === 'noperm' ? 'allow' : '';
    if (s === 'approval' || s === 'denied') return 'allow';
    if (s === 'not_connected' || s === 'reauth' || s === 'error' || s === 'stale' || s === 'unreadable') return 'tryAgain';
    return '';
  }
  // freshness goes at the foot of the agenda; problems go at its top, with a dot on the settings button
  function renderGNote() {
    const show = gcal.available && settings.gcal !== false && gcal.status !== 'off';
    const fine = gcal.status === 'on' || gcal.status === 'loading';
    const act = gAction();
    const html = `<span>${esc(gText())}</span>` + (act ? ` <button type="button" data-g="${act}">${esc(t(act))}</button>` : '');
    $('#gNote').hidden = !(show && fine) || isDev(); // device calendars sync themselves: no freshness line
    $('#gWarn').hidden = !(show && !fine);
    $(fine ? '#gNote' : '#gWarn').innerHTML = show ? html : '';
    $('#menuBtn').classList.toggle('alert', show && !fine);
  }
  function renderGSettings() {
    const box = $('#gSet');
    box.hidden = !gcal.available;
    if (!gcal.available) return;
    $('#setGcal').checked = settings.gcal !== false;
    $('#gSet h3').textContent = t(isDev() ? 'dTitle' : 'google');
    $('#setGcal').previousElementSibling.textContent = t(isDev() ? 'dShow' : 'gShow');
    const act = gAction();
    $('#gStatus').innerHTML = `<span>${esc(gText())}</span>` + (act ? ` <button type="button" data-g="${act}">${esc(t(act))}</button>` : '');
    $('#gCals').hidden = settings.gcal === false || !gcal.calendars.length;
    $('#gCals').innerHTML = gcal.calendars.map((c, i) =>
      `<label class="switch gc"><span><i style="--c:${c.hex}"></i>${esc(c.name)}</span><input type="checkbox" id="gCal${i}" data-cal="${esc(c.id)}"${c.on ? ' checked' : ''}><i></i></label>`).join('');
    $('#gRefresh').hidden = !(gcal.status === 'on' || gcal.status === 'stale') || settings.gcal === false || isDev();
  }
  function onGoogle() {
    if (gcal.events.length) LS.set('gcalSeen', true);
    if (!FM.time) return; // not started yet
    renderAll();
    if (menu.open) renderGSettings();
    if (gev.open && gevEvent && !findEvent(gevEvent.id)) gev.close();
  }

  function renderWeek() {
    if (S.layout !== 'strip') return;
    const off = (dateOf(S.today).getDay() - weekStart() + 7) % 7;
    let html = '';
    for (let i = 0; i < 7; i++) {
      const k = addDays(S.today, i - off), d = dateOf(k), evs = eventsOn(k);
      html += `<button type="button" class="wd${k === S.today ? ' now' : ''}${isWeekend(d) ? ' we' : ''}" data-k="${k}" aria-label="${esc(cap(FM.wd.format(d)) + ', ' + longDate(k))}">` +
        `<small>${esc(cap(FM.wdShort.format(d)).replace(/\.$/, ''))}</small><b>${d.getDate()}</b>` +
        dotsHtml(evs) + '</button>';
    }
    $('#weekRow').innerHTML = html;
    const up = upcoming(3);
    $('#wkList').innerHTML = up.length ? up.map(x => itemHtml(x.e, x.k, true)).join('') : `<li class="empty">${esc(t('noUpcoming'))}</li>`;
  }

  function applyText() {
    $$('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
    $$('[data-tp]').forEach(el => { el.placeholder = t(el.dataset.tp); });
    $$('[data-ta]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.ta === 'next' ? 'nextM' : el.dataset.ta)); });
    const opts = $('#setWeekStart').options; // Monday, Sunday, Saturday in Jan 2024
    opts[1].textContent = cap(FM.wd.format(new Date(2024, 0, 1)));
    opts[2].textContent = cap(FM.wd.format(new Date(2024, 0, 7)));
    opts[3].textContent = cap(FM.wd.format(new Date(2024, 0, 6)));
  }

  function renderAll() {
    renderToday();
    renderMonth();
    renderAgenda();
    renderWeek();
    if ($('#day').open) renderDaySheet();
    pushWidget();
  }

  /* the Android home-screen widget reads device calendars itself; it gets this page's own events from here */
  const HEX = ['#3b6cf6', '#12a17a', '#f0a020', '#8b5cf6', '#ec4f8c', '#0ea5c6', '#6b7280'];
  let widgetTimer = 0;
  function pushWidget() {
    if (!AC || !AC.setWidgetData) return;
    clearTimeout(widgetTimer);
    widgetTimer = setTimeout(() => {
      const td = dateOf(S.today);
      const from = addDays(keyOf(new Date(td.getFullYear(), td.getMonth(), 1)), -7);
      const local = [];
      for (let i = 0; i < 75 && local.length < 2000; i++) {
        const k = addDays(from, i);
        Store.list.forEach(e => {
          if (!occurs(e, k)) return;
          const o = { d: k, a: e.allDay ? 1 : 0, t: String(e.title || ''), c: HEX[e.color | 0] || HEX[0] };
          if (!e.allDay) { o.s = e.start; if (e.end) o.e = e.end; }
          local.push(o);
        });
      }
      try {
        AC.setWidgetData(JSON.stringify({ local, deviceOn: settings.gcal !== false, hiddenCals: (settings.gcalHidden || []).join(',') }));
      } catch (_) { /* older app */ }
    }, 400);
  }

  /* ---------- navigation ---------- */
  function go(y, m, dir) {
    const d = new Date(y, m, 1);
    S.view = { y: d.getFullYear(), m: d.getMonth() };
    renderMonth(dir);
  }
  const shift = n => go(S.view.y, S.view.m + n, n);
  function select(k) {
    const d = dateOf(k);
    const prev = S.sel;
    S.sel = k;
    if (d.getFullYear() !== S.view.y || d.getMonth() !== S.view.m) go(d.getFullYear(), d.getMonth(), Math.sign(dayNo(k) - dayNo(prev)));
    else renderMonth();
    renderAgenda();
  }
  function goToday() { select(S.today); }
  const hasPanel = () => S.layout === 'split' || S.layout === 'stack';

  /* ---------- toast ---------- */
  let toastTimer = 0;
  function toast(msg, action, fn) {
    const el = $('#toast');
    el.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button type="button">${esc(action)}</button>` : '');
    if (action) el.querySelector('button').onclick = () => { el.hidden = true; fn(); };
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, action ? 6000 : 3200);
  }

  /* ---------- event editor ---------- */
  const dlg = $('#dlg'), form = $('#evForm');
  const F = {
    title: $('#evTitle'), allDay: $('#evAllDay'), date: $('#evDate'), endDate: $('#evEndDate'),
    start: $('#evStart'), end: $('#evEnd'), repeat: $('#evRepeat'), notes: $('#evNotes')
  };
  $('#swatches').innerHTML = [0, 1, 2, 3, 4, 5, 6].map(i =>
    `<label class="c${i}"><input type="radio" name="evColor" id="evColor${i}" value="${i}" aria-label="${i + 1}"><i></i></label>`).join('');
  let editing = null;

  function defaultStart(k) {
    if (k !== S.today) return '09:00';
    const d = new Date();
    return hhmm(Math.min(23 * 60, (d.getHours() + 1) * 60));
  }
  function openEditor(ev, k, draft) {
    editing = { id: ev ? ev.id : null, key: k, sample: !!(ev && ev.sample) };
    const v = draft || {
      title: ev ? ev.title : '',
      allDay: ev ? !!ev.allDay : false,
      date: ev ? ev.date : k,
      endDate: (ev && ev.endDate) || (ev ? ev.date : k),
      start: (ev && ev.start) || defaultStart(k),
      end: (ev && ev.end) || '',
      repeat: (ev && ev.repeat) || 'none',
      color: ev ? (ev.color | 0) : LS.get('lastColor', 0),
      notes: (ev && ev.notes) || ''
    };
    if (!v.end && isTime(v.start)) v.end = hhmm(Math.min(mins(v.start) + 60, 23 * 60 + 59));
    $('#dlgTitle').textContent = t(ev ? 'edit' : 'add');
    F.title.value = v.title; F.allDay.checked = v.allDay; F.date.value = v.date; F.endDate.value = v.endDate;
    F.start.value = v.start; F.end.value = v.end; F.repeat.value = v.repeat; F.notes.value = v.notes;
    const sw = $('#evColor' + (v.color | 0)); if (sw) sw.checked = true;
    form.classList.toggle('allday', v.allDay);
    $('#evDel').hidden = !ev;
    $('#evDelOne').hidden = !(ev && repeats(ev));
    if (!dlg.open) dlg.showModal();
    if (!ev) setTimeout(() => F.title.focus(), 30);
  }
  function readDraft() {
    const c = form.querySelector('input[name=evColor]:checked');
    return {
      title: F.title.value, allDay: F.allDay.checked, date: F.date.value, endDate: F.endDate.value,
      start: F.start.value, end: F.end.value, repeat: F.repeat.value, color: c ? +c.value : 0, notes: F.notes.value
    };
  }
  function saveEditor() {
    const v = readDraft();
    const date = isKey(v.date) ? v.date : editing.key;
    const old = editing.id && !editing.sample ? Store.get(editing.id) : null;
    const ev = Object.assign({}, old || {}, {
      id: old ? old.id : uid(),
      title: v.title.trim().slice(0, 140) || t('untitled'),
      allDay: v.allDay,
      date,
      endDate: v.allDay && isKey(v.endDate) && v.endDate > date ? v.endDate : undefined,
      start: v.allDay ? undefined : (isTime(v.start) ? v.start : '09:00'),
      end: undefined,
      repeat: v.repeat,
      color: v.color,
      notes: v.notes.trim().slice(0, 1000) || undefined,
      sample: undefined
    });
    if (!v.allDay && isTime(v.end) && v.end > ev.start) ev.end = v.end;
    if (!repeats(ev)) { delete ev.interval; delete ev.days; delete ev.until; delete ev.ex; }
    Store.put(ev);
    LS.set('lastColor', v.color);
    dlg.close();
    if (!old) S.sel = date;
    const d = dateOf(S.sel);
    S.view = { y: d.getFullYear(), m: d.getMonth() };
    renderAll();
  }
  function deleteEditor(onlyThis) {
    const ev = editing && findEvent(editing.id);
    dlg.close();
    if (!ev) return;
    if (ev.sample) { // samples are never saved: deleting one just hides it
      const was = hiddenSamples.slice();
      hideSamples(was.concat(ev.id));
      renderAll();
      toast(t('deleted'), t('undo'), () => { hideSamples(was); renderAll(); });
      return;
    }
    const before = clean(ev);
    if (onlyThis) Store.put(Object.assign({}, ev, { ex: (ev.ex || []).concat(editing.key) }));
    else Store.del(ev.id);
    renderAll();
    toast(t('deleted'), t('undo'), () => { Store.put(before); renderAll(); });
  }

  form.addEventListener('submit', e => { e.preventDefault(); saveEditor(); });
  F.allDay.addEventListener('change', () => form.classList.toggle('allday', F.allDay.checked));
  F.date.addEventListener('change', () => { if (F.endDate.value < F.date.value) F.endDate.value = F.date.value; });
  F.start.addEventListener('change', () => {
    if (isTime(F.start.value) && (!isTime(F.end.value) || F.end.value <= F.start.value)) F.end.value = hhmm(Math.min(mins(F.start.value) + 60, 23 * 60 + 59));
  });
  $('#evDel').addEventListener('click', () => deleteEditor(false));
  $('#evDelOne').addEventListener('click', () => deleteEditor(true));

  /* ---------- Google event details (read-only) ---------- */
  const gev = $('#gev');
  let gevEvent = null;
  function openGoogle(e, k) {
    gevEvent = e;
    $('#gevT').textContent = titleOf(e);
    let when = relDay(k) + ', ' + longDate(k);
    if (e.allDay) {
      when += ' · ' + t('allDay');
      if (e.endDate) when += ' – ' + longDate(e.endDate);
    } else {
      when += ' · ' + tfmt(e.start) + (e.end ? ' – ' + tfmt(e.end) : '');
      if (e.endDate) when += ' (' + longDate(e.endDate) + ')';
    }
    $('#gevW').textContent = when;
    $('#gevCal').innerHTML = `<i style="--c:${e.hex}"></i>${esc(e.cal)}`;
    $('#gevPlace').textContent = e.place;
    $('#gevPlace').hidden = !e.place;
    $('#gevDesc').textContent = e.desc;
    $('#gevDesc').hidden = !e.desc;
    const a = $('#gevLink');
    $('#gev .note').textContent = t(e.dev ? 'dReadOnly' : 'readOnly');
    if (e.dev) {
      a.hidden = !(AC && AC.openEvent);
      a.href = '#';
      a.textContent = t('openDev');
      a.onclick = ev => { ev.preventDefault(); AC.openEvent(e.eventId, e.beginMs, e.endMs); };
    } else {
      a.hidden = !e.link;
      if (e.link) a.href = e.link;
      a.textContent = t('openG');
      a.onclick = null;
    }
    if (!gev.open) gev.showModal();
  }
  function openEvent(e, k) {
    if (e.g) openGoogle(e, k); else openEditor(e, k);
  }

  /* ---------- day sheet (small layouts) ---------- */
  const daySheet = $('#day');
  let sheetKey = S.today;
  function renderDaySheet() {
    $('#dayH').textContent = relDay(sheetKey);
    $('#dayP').textContent = longDate(sheetKey);
    const evs = eventsOn(sheetKey);
    $('#dayList').innerHTML = evs.length ? evs.map(e => itemHtml(e, sheetKey)).join('') : `<li class="empty">${esc(t('nothing'))}</li>`;
  }
  function openDay(k) { sheetKey = k; renderDaySheet(); if (!daySheet.open) daySheet.showModal(); }
  $('#dayAdd').addEventListener('click', () => { daySheet.close(); openEditor(null, sheetKey); });

  /* ---------- month picker ---------- */
  const mp = $('#mp');
  let mpYear = S.view.y;
  function renderPicker() {
    const now = dateOf(S.today);
    $('#mpYear').textContent = mpYear;
    $('#mpGrid').innerHTML = Array.from({ length: 12 }, (_, i) => {
      const cls = (mpYear === S.view.y && i === S.view.m ? 'on ' : '') + (mpYear === now.getFullYear() && i === now.getMonth() ? 'now' : '');
      return `<button type="button" data-m="${i}" class="${cls}">${esc(cap(FM.monthShort.format(new Date(2000, i, 1))).replace(/\.$/, ''))}</button>`;
    }).join('');
  }
  $('#title').addEventListener('click', () => { mpYear = S.view.y; renderPicker(); mp.showModal(); });
  $('#mpPrev').addEventListener('click', () => { mpYear--; renderPicker(); });
  $('#mpNext').addEventListener('click', () => { mpYear++; renderPicker(); });
  $('#mpGrid').addEventListener('click', e => {
    const b = e.target.closest('button[data-m]');
    if (!b) return;
    const m = +b.dataset.m, dir = Math.sign((mpYear - S.view.y) * 12 + m - S.view.m);
    mp.close();
    go(mpYear, m, dir);
  });
  $('#mpToday').addEventListener('click', () => { mp.close(); goToday(); });

  /* ---------- settings ---------- */
  const menu = $('#menu');
  const SET = { weekStart: $('#setWeekStart'), clock: $('#setClock'), lang: $('#setLang'), weekNums: $('#setWeekNums'), wake: $('#setWake') };
  function syncSettingsForm() {
    SET.weekStart.value = String(settings.weekStart);
    SET.clock.value = settings.clock;
    SET.lang.value = settings.lang;
    SET.weekNums.checked = !!settings.weekNums;
    SET.wake.checked = !!settings.wake;
    $('#wakeRow').hidden = !AC && !('wakeLock' in navigator);
    const fsOk = !!(AC || document.fullscreenEnabled || document.webkitFullscreenEnabled);
    $('#fsBtn').hidden = !fsOk;
    const fsOn = AC ? AC.isFullscreen() : !!(document.fullscreenElement || document.webkitFullscreenElement);
    $('#fsBtn').textContent = t(fsOn ? 'exitFullscreen' : 'fullscreen');
    $('#storeNote').textContent = (Store.cloud ? t('cloud') : t('local')) + (showingSamples() ? ' ' + t('sample') : '');
  }
  Object.keys(SET).forEach(k => SET[k].addEventListener('change', () => {
    settings[k] = SET[k].type === 'checkbox' ? SET[k].checked : SET[k].value;
    LS.set('settings', settings);
    if (k === 'lang') setupLocale();
    if (k === 'wake') keepAwake();
    makeFormatters();
    applyText();
    syncSettingsForm();
    renderAll();
  }));
  $('#menuBtn').addEventListener('click', () => { syncSettingsForm(); renderGSettings(); menu.showModal(); });
  $('#setGcal').addEventListener('change', () => {
    settings.gcal = $('#setGcal').checked;
    LS.set('settings', settings);
    renderGSettings();
    renderAll();
  });
  $('#gCals').addEventListener('change', e => {
    const box = e.target.closest('input[data-cal]');
    if (!box) return;
    settings.gcalHidden = gcal.setCalendar(box.dataset.cal, box.checked);
    LS.set('settings', settings);
  });
  $('#gRefresh').addEventListener('click', () => gcal.refresh());
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-g]');
    if (b) gcal.retry();
  });

  $('#fsBtn').addEventListener('click', () => {
    if (AC) { AC.setFullscreen(!AC.isFullscreen()); setTimeout(syncSettingsForm, 250); return; }
    const d = document, el = d.documentElement;
    const p = (d.fullscreenElement || d.webkitFullscreenElement)
      ? (d.exitFullscreen || d.webkitExitFullscreen).call(d)
      : (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
    Promise.resolve(p).catch(() => {}).then(() => setTimeout(syncSettingsForm, 300));
  });

  let lock = null;
  async function keepAwake() {
    if (AC) { AC.keepAwake(!!settings.wake); return; }
    if (!settings.wake || !('wakeLock' in navigator)) {
      if (lock) { try { lock.release(); } catch (_) { /* already released */ } lock = null; }
      return;
    }
    try { lock = await navigator.wakeLock.request('screen'); } catch (_) { lock = null; }
  }

  $('#icsInBtn').addEventListener('click', () => $('#icsIn').click());
  $('#icsIn').addEventListener('change', async e => {
    const file = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const list = window.ICS.parse(await file.text(), LS.get('lastColor', 0), t('untitled'));
      list.forEach(ev => Store.put(ev));
      menu.close();
      renderAll();
      toast(list.length ? t('imported', list.length) : t('importNone'));
    } catch (_) { toast(t('importNone')); }
  });
  $('#icsOut').addEventListener('click', async () => {
    const text = window.ICS.build(Store.list);
    if (AC) { AC.saveFile('calendar.ics', text); return; }
    const inClaude = !!(window.claude && window.claude.use);
    if (!inClaude) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
      a.download = 'calendar.ics';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      return;
    }
    try { await navigator.clipboard.writeText(text); toast(t('copied')); } catch (_) { toast('Copy failed'); }
  });

  /* close buttons and backdrop taps for every dialog */
  $$('dialog').forEach(d => {
    d.addEventListener('click', e => {
      if (e.target === d) d.close();
      if (e.target.closest('[data-close]')) d.close();
    });
  });

  /* ---------- interactions ---------- */
  $('#prev').addEventListener('click', () => shift(-1));
  $('#next').addEventListener('click', () => shift(1));
  $('#todayBtn').addEventListener('click', goToday);
  $('#addBtn').addEventListener('click', () => openEditor(null, S.sel));
  $('#today').addEventListener('click', () => { if (hasPanel()) goToday(); else openDay(S.today); });
  $('#today').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#today').click(); } });

  /* event rows anywhere open the editor; "Add something" opens a blank one */
  document.addEventListener('click', e => {
    const add = e.target.closest('[data-add]');
    if (add) { openEditor(null, add.dataset.add); return; }
    const ev = e.target.closest('.ev[data-id]');
    if (!ev) return;
    const found = findEvent(ev.dataset.id);
    if (!found) return;
    if (daySheet.open) daySheet.close();
    openEvent(found, ev.dataset.k);
  });
  $('#hideSamples').addEventListener('click', () => {
    const was = hiddenSamples.slice();
    hideSamples(sampleCache.list.map(e => e.id));
    renderAll();
    toast(t('samplesHidden'), t('undo'), () => { hideSamples(was); renderAll(); });
  });
  $('#weekRow').addEventListener('click', e => { const b = e.target.closest('.wd'); if (b) openDay(b.dataset.k); });

  /* month grid: tap, long-press to add, swipe to change month */
  let press = null, swallow = false;
  grid.addEventListener('pointerdown', e => {
    swallow = false; // a swipe may end without a click, so never carry this into a new press
    const cell = e.target.closest('.day');
    press = { x: e.clientX, y: e.clientY, cell, moved: false, timer: 0 };
    if (cell) press.timer = setTimeout(() => {
      if (press && !press.moved) { swallow = true; select(cell.dataset.k); openEditor(null, cell.dataset.k); }
    }, 560);
  });
  grid.addEventListener('pointermove', e => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) { press.moved = true; clearTimeout(press.timer); }
  });
  const endPress = e => {
    if (!press) return;
    clearTimeout(press.timer);
    const dx = e.clientX - press.x, dy = e.clientY - press.y;
    if (press.moved && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) { swallow = true; shift(dx < 0 ? 1 : -1); }
    else if (press.moved) swallow = true;
    press = null;
  };
  grid.addEventListener('pointerup', endPress);
  grid.addEventListener('pointercancel', () => { if (press) clearTimeout(press.timer); press = null; });
  grid.addEventListener('contextmenu', e => e.preventDefault());
  grid.addEventListener('click', e => {
    if (swallow) { swallow = false; return; }
    const chip = e.target.closest('.chip');
    const cell = e.target.closest('.day');
    if (!cell) return;
    if (chip) { const ev = findEvent(chip.dataset.id); if (ev) { select(cell.dataset.k); openEvent(ev, cell.dataset.k); return; } }
    select(cell.dataset.k);
    if (!hasPanel()) openDay(cell.dataset.k);
  });
  grid.addEventListener('dblclick', e => { const cell = e.target.closest('.day'); if (cell && hasPanel()) openEditor(null, cell.dataset.k); });
  grid.addEventListener('wheel', e => {
    if (Math.abs(e.deltaX) > 40 && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 2) { e.preventDefault(); if (!grid._w) { grid._w = 1; shift(e.deltaX > 0 ? 1 : -1); setTimeout(() => { grid._w = 0; }, 450); } }
  }, { passive: false });

  document.addEventListener('keydown', e => {
    if ($$('dialog').some(d => d.open)) return;
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || e.metaKey || e.ctrlKey || e.altKey) return;
    const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (moves[e.key] && (grid.contains(e.target) || e.target === document.body)) {
      e.preventDefault();
      select(addDays(S.sel, moves[e.key]));
      const s = grid.querySelector('.sel'); if (s) s.focus({ preventScroll: true });
    } else if (e.key === 'PageUp') { e.preventDefault(); shift(-1); }
    else if (e.key === 'PageDown') { e.preventDefault(); shift(1); }
    else if (e.key === 't' || e.key === 'T') goToday();
    else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); openEditor(null, S.sel); }
    else if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('day')) {
      e.preventDefault();
      if (hasPanel()) openEditor(null, S.sel); else openDay(S.sel);
    }
  });

  /* ---------- resize, clock, day roll-over ---------- */
  let raf = 0;
  const onResize = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => { layout(); renderMonth(); renderWeek(); });
  };
  const ro = new ResizeObserver(onResize);
  ro.observe(app);

  function tick() {
    const now = new Date(), k = keyOf(now);
    if (k !== S.today) {
      const followToday = S.sel === S.today;
      S.today = k;
      if (followToday) { S.sel = k; S.view = { y: now.getFullYear(), m: now.getMonth() }; }
      renderAll();
    } else {
      renderToday();
      renderGNote();
      if (S.layout === 'strip') renderWeek();
    }
  }
  (function loop() { setTimeout(() => { tick(); loop(); }, 60000 - (Date.now() % 60000) + 40); })();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); keepAwake(); } });
  document.addEventListener('fullscreenchange', syncSettingsForm);

  /* ---------- Android app hooks (android/MainActivity calls these) ---------- */
  if (AC) {
    window.__androidTheme = mode => { document.documentElement.dataset.theme = mode === 'dark' ? 'dark' : 'light'; };
    try { window.__androidTheme(AC.night() ? 'dark' : 'light'); } catch (_) { /* older app */ }
    window.__androidBack = () => {
      const open = $$('dialog').filter(d => d.open);
      if (open.length) { open[open.length - 1].close(); return true; }
      if (S.sel !== S.today || S.view.y !== dateOf(S.today).getFullYear() || S.view.m !== dateOf(S.today).getMonth()) { goToday(); return true; }
      return false;
    };
    window.__androidOpenDate = k => {
      if (!isKey(k)) return;
      $$('dialog').forEach(d => { if (d.open) d.close(); });
      select(k);
      if (!hasPanel()) openDay(k);
    };
    window.__androidCal = type => {
      if (type === 'permission') { gcal.permissionResult(); return; }
      tick();
      gcal.refresh();
    };
    window.__androidSaved = ok => toast(t(ok ? 'saved' : 'saveFailed'));
  }

  /* ---------- boot ---------- */
  const hot = window.claude && window.claude.hot;
  if (hot && hot.snapshot) {
    hot.snapshot(() => ({ view: S.view, sel: S.sel, draft: dlg.open && editing ? { id: editing.id, key: editing.key, v: readDraft() } : null }));
  }

  function start(d) {
    d = d || {};
    setupLocale();
    makeFormatters();
    applyText();
    if (d.view && Number.isInteger(d.view.y) && Number.isInteger(d.view.m)) S.view = d.view;
    if (isKey(d.sel)) S.sel = d.sel;
    layout();
    renderAll();
    if (d.draft && isKey(d.draft.key)) openEditor(d.draft.id ? findEvent(d.draft.id) : null, d.draft.key, d.draft.v);
    keepAwake();
    connectCloud();
    gcal.init();
    if (!(window.claude && window.claude.use)) {
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
        navigator.serviceWorker.register('sw.js').catch(() => {});
      }
    }
  }

  if (hot && hot.ready) hot.ready(start);
  else start(hot && hot.data);

  if (document.fonts && document.fonts.ready) document.fonts.ready.then(onResize);
}
