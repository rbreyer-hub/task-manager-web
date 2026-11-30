/* ── Quick add: turn "Fix gate tomorrow 3pm !high #Garden" into task fields ──
   Pure function, no DOM and no Firestore, so it can be tested on its own.

   parseQuickAdd(text, { projects: [{id, name}], today: 'YYYY-MM-DD', ignore: Set<key> })
   → { title, projectId?, priority?, due?, dueTime?, unknownProject?, tokens: [{ key, type, raw }] }

   Recognised (case-insensitive, anywhere in the text):
     #Project name          longest project name that follows the #, spaces allowed
     !low !med !high !crit  also !1 (critical) … !4 (low)
     today, tonight, tomorrow, tmrw, next week, next month, weekend, in 3 days / 2 weeks / 1 month
     monday … sunday        (mon … sun only after on/due/by/next/this, so "Fix sat dish" stays literal)
     dec 5, 5 dec, december 5th 2027, 2026-12-05   (a past month-day rolls over to next year)
     3pm, 3:30 pm, at 15:00, noon
   Each recognised piece is a token with a `key`; putting that key in `ignore` keeps the words in the title. */
(function (root) {
  'use strict';

  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return ymd(d); };
  const addMonths = (s, n) => {
    const d = parseDate(s), day = d.getDate();
    d.setDate(1); d.setMonth(d.getMonth() + n);
    d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
    return ymd(d);
  };
  const norm = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '');

  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const MONTH_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
  const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const DAY_FULL = '(sunday|monday|tuesday|wednesday|thursday|friday|saturday)';
  const DAY_ABBR = '(sun|mon|tues?|wed|thu(?:rs?)?|fri|sat)';
  const END = '(?=$|[\\s,.;:!?)])';
  const PRE = '(?:(?:on|due|by)\\s+)?';

  function dayIndex(word) {
    const w = word.toLowerCase();
    return DAYS.findIndex(d => d.startsWith(w.slice(0, 3)));
  }
  /* Next date that falls on weekday `idx`: 0–6 days ahead, or 1–7 when `strictlyAfter` */
  function nextWeekday(today, idx, strictlyAfter) {
    const cur = parseDate(today).getDay();
    let diff = (idx - cur + 7) % 7;
    if (strictlyAfter && diff === 0) diff = 7;
    return addDays(today, diff);
  }
  function monthDay(today, monWord, dayNum, yearNum) {
    const m = MONTHS.indexOf(monWord.toLowerCase().slice(0, 3));
    const d = Number(dayNum);
    if (m < 0 || d < 1) return null;
    let y = yearNum ? Number(yearNum) : parseDate(today).getFullYear();
    if (d > new Date(y, m + 1, 0).getDate()) return null;
    let out = ymd(new Date(y, m, d));
    if (!yearNum && out < today) {   // "jan 5" in December means next January
      y += 1;
      if (d > new Date(y, m + 1, 0).getDate()) return null;
      out = ymd(new Date(y, m, d));
    }
    return out;
  }

  /* Date rules, tried in order; the first unignored match wins */
  const DATE_RULES = [
    { re: '(\\d{4})-(\\d{2})-(\\d{2})', fn: (t, m) => {
        const d = new Date(+m[1], +m[2] - 1, +m[3]);
        return d.getMonth() === +m[2] - 1 ? ymd(d) : null;
      } },
    { re: PRE + '(today|tonight)', fn: t => t },
    { re: PRE + '(tomorrow|tmrw|tmr)', fn: t => addDays(t, 1) },
    { re: PRE + 'next\\s+week', fn: t => addDays(t, 7) },
    { re: PRE + 'next\\s+month', fn: t => addMonths(t, 1) },
    { re: PRE + '(?:this\\s+)?weekend', fn: t => nextWeekday(t, 6, false) },
    { re: PRE + 'in\\s+(\\d{1,3})\\s+(days?|weeks?|months?)', fn: (t, m) => {
        const n = Number(m[1]), u = m[2].toLowerCase();
        return u.startsWith('day') ? addDays(t, n) : u.startsWith('week') ? addDays(t, 7 * n) : addMonths(t, n);
      } },
    { re: PRE + 'next\\s+' + DAY_FULL, fn: (t, m) => nextWeekday(t, dayIndex(m[1]), true) },
    { re: PRE + 'next\\s+' + DAY_ABBR, fn: (t, m) => nextWeekday(t, dayIndex(m[1]), true) },
    { re: '(?:on|due|by|this)\\s+' + DAY_ABBR, fn: (t, m) => nextWeekday(t, dayIndex(m[1]), false) },
    { re: PRE + '(?:this\\s+)?' + DAY_FULL, fn: (t, m) => nextWeekday(t, dayIndex(m[1]), false) },
    { re: PRE + MONTH_RE + '\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(\\d{4}))?', fn: (t, m) => monthDay(t, m[1], m[2], m[3]) },
    { re: PRE + '(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?' + MONTH_RE + '(?:,?\\s+(\\d{4}))?', fn: (t, m) => monthDay(t, m[2], m[1], m[3]) }
  ];
  const TIME_RULES = [
    { re: '(?:at\\s+)?(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)', fn: m => {
        let h = Number(m[1]); const min = Number(m[2] || 0), ap = m[3].toLowerCase();
        if (h < 1 || h > 12 || min > 59) return null;
        if (ap === 'pm' && h !== 12) h += 12;
        if (ap === 'am' && h === 12) h = 0;
        return `${pad(h)}:${pad(min)}`;
      } },
    { re: 'at\\s+(\\d{1,2}):(\\d{2})', fn: m => (Number(m[1]) < 24 && Number(m[2]) < 60 ? `${pad(Number(m[1]))}:${m[2]}` : null) },
    { re: '(?:at\\s+)?noon', fn: () => '12:00' }
  ];
  const PRIORITY = {
    low: 'low', lo: 'low', l: 'low', 4: 'low',
    med: 'medium', medium: 'medium', m: 'medium', 3: 'medium',
    high: 'high', hi: 'high', h: 'high', 2: 'high',
    crit: 'critical', critical: 'critical', urgent: 'critical', 1: 'critical'
  };

  /* First match of `body` (at a word start) whose key isn't ignored and whose value is valid */
  function find(text, body, type, ignore, value) {
    const re = new RegExp('(^|\\s)' + body + END, 'gi');
    let m;
    while ((m = re.exec(text))) {
      const raw = m[0].slice(m[1].length);
      const key = type + ':' + raw.toLowerCase().replace(/\s+/g, ' ').trim();
      const v = ignore.has(key) ? null : value(m);   // m[1] is the word-start group; the rule's own groups follow
      if (v != null) return { start: m.index + m[1].length, end: m.index + m[0].length, raw, key, value: v };
      if (re.lastIndex === m.index) re.lastIndex++;
    }
    return null;
  }
  const cut = (text, hit) => text.slice(0, hit.start) + ' ' + text.slice(hit.end);

  function parseQuickAdd(text, opts) {
    opts = opts || {};
    const today = opts.today, ignore = opts.ignore || new Set();
    const projects = (opts.projects || []).filter(p => p && p.name);
    let s = ' ' + String(text || '') + ' ';
    const out = { tokens: [] };

    // #Project: the longest project name that follows a "#" at a word start
    const byLength = projects.slice().sort((a, b) => b.name.length - a.name.length);
    const hashRe = /(^|\s)#/g;
    let hm;
    while ((hm = hashRe.exec(s))) {
      const at = hm.index + hm[1].length, rest = s.slice(at + 1), lower = rest.toLowerCase();
      let hit = null;
      for (const p of byLength) {
        const n = p.name.toLowerCase();
        if (lower.startsWith(n) && (rest.length === n.length || /[\s,.;:!?)]/.test(rest[n.length]))) { hit = { p, len: n.length }; break; }
      }
      const word = (rest.match(/^[^\s#!,.;:?)]+/) || [''])[0];
      if (!hit && word) {
        const p = projects.find(x => norm(x.name) === norm(word) && norm(word));
        if (p) hit = { p, len: word.length };
      }
      if (hit) {
        const raw = '#' + rest.slice(0, hit.len), key = 'project:' + raw.toLowerCase();
        if (ignore.has(key)) continue;
        out.projectId = hit.p.id;
        out.tokens.push({ key, type: 'project', raw });
        s = s.slice(0, at) + ' ' + s.slice(at + 1 + hit.len);
        break;
      }
      if (word && out.unknownProject === undefined) out.unknownProject = word;
    }

    // !priority
    const pr = find(s, '!(low|lo|l|med|medium|m|high|hi|h|crit|critical|urgent|[1-4])', 'priority', ignore, m => PRIORITY[m[2].toLowerCase()] || null);
    if (pr) { out.priority = pr.value; out.tokens.push({ key: pr.key, type: 'priority', raw: pr.raw }); s = cut(s, pr); }

    // time
    for (const r of TIME_RULES) {
      const hit = find(s, r.re, 'time', ignore, m => r.fn(m.slice(1)));
      if (hit) { out.dueTime = hit.value; out.tokens.push({ key: hit.key, type: 'time', raw: hit.raw }); s = cut(s, hit); break; }
    }

    // date
    if (today) for (const r of DATE_RULES) {
      const hit = find(s, r.re, 'date', ignore, m => r.fn(today, m.slice(1)));
      if (hit) { out.due = hit.value; out.tokens.push({ key: hit.key, type: 'date', raw: hit.raw }); s = cut(s, hit); break; }
    }

    out.title = s.replace(/\s+/g, ' ').trim().replace(/^[,;:\-–—\s]+|[,;:\-–—\s]+$/g, '').trim();
    return out;
  }

  root.parseQuickAdd = parseQuickAdd;
})(typeof window !== 'undefined' ? window : this);
