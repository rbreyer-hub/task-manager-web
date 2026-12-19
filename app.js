/* ── Task Board — projects, tasks, due dates, reminders (Firestore-backed) ── */
(function () {
  'use strict';

  const auth = firebase.auth();
  const db   = firebase.firestore();
  const FV = firebase.firestore.FieldValue;
  db.enablePersistence({ synchronizeTabs: true }).catch(() => {});

  /* ── Constants ── */
  const STATUSES = [
    { id: 'todo',    label: 'Not started',   color: '#797e93' },
    { id: 'working', label: 'Working on it', color: '#fdab3d' },
    { id: 'stuck',   label: 'Stuck',         color: '#e2445c' },
    { id: 'done',    label: 'Done',          color: '#00c875' }
  ];
  const STATUS_DEFAULTS = STATUSES.map(s => ({ ...s }));
  const PRIORITIES = [
    { id: '',       label: 'None',   color: '' },
    { id: 'low',    label: 'Low',    color: '#579bfc' },
    { id: 'medium', label: 'Medium', color: '#5559df' },
    { id: 'high',     label: 'High',     color: '#401694' },
    { id: 'critical', label: 'Critical', color: '#b0122b', alert: true }
  ];
  const PROJECT_COLORS = [
    '#579bfc', '#a25ddc', '#00c875', '#fdab3d', '#e2445c',
    '#ff158a', '#037f4c', '#784bd1', '#ff642e', '#66ccff', '#7f5347', '#9aadbd'
  ];
  const SMART_VIEWS = [
    { id: 'dashboard', label: 'Home', icon: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>' },
    { id: 'today',     label: 'Today',     icon: '<svg viewBox="0 0 24 24" width="16" height="16"><rect x="3" y="5" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' },
    { id: 'upcoming',  label: 'Upcoming',  icon: '<svg viewBox="0 0 24 24" width="16" height="16"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3 2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' },
    { id: 'overdue',   label: 'Overdue',   icon: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 3l10 18H2L12 3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 10v4M12 17.5v.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' },
    { id: 'all',       label: 'All tasks', icon: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' },
    { id: 'completed', label: 'Completed', icon: '<svg viewBox="0 0 24 24" width="16" height="16"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 12l3 3 5-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' }
  ];
  const NOTES_ICON = '<svg viewBox="0 0 24 24" width="14" height="14"><path d="M4 5h16v11H8l-4 4V5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
  const IMAGE_ICON = '<svg viewBox="0 0 24 24" width="14" height="14"><rect x="3" y="4" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 18l5-6 4 4 3-3 4 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
  const BELL_ICON  = '<svg viewBox="0 0 24 24" width="14" height="14"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const CARET_ICON = '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const DOTS_ICON  = '<svg viewBox="0 0 24 24" width="16" height="16"><circle cx="5" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="19" cy="12" r="1.8" fill="currentColor"/></svg>';
  const CHECKLIST_ICON = '<svg viewBox="0 0 24 24" width="14" height="14"><rect x="3" y="3" width="18" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 12l3 3 5-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const X_ICON = '<svg viewBox="0 0 24 24" width="14" height="14"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  const GRIP_ICON = '<svg viewBox="0 0 24 24" width="14" height="14"><circle cx="9" cy="6" r="1.6" fill="currentColor"/><circle cx="15" cy="6" r="1.6" fill="currentColor"/><circle cx="9" cy="12" r="1.6" fill="currentColor"/><circle cx="15" cy="12" r="1.6" fill="currentColor"/><circle cx="9" cy="18" r="1.6" fill="currentColor"/><circle cx="15" cy="18" r="1.6" fill="currentColor"/></svg>';
  const PREFS_KEY = 'taskBoard.prefs';
  const NO_PROJECT = { id: null, name: 'No project', color: '#9aadbd' };

  /* ── State ── */
  let user = null;
  let projects = [];
  let tasks = [];
  let syncGen = 0;
  let unsubs = [];
  let loaded = { projects: false, tasks: false };
  let search = '';
  let editingTaskId = null;
  let editingProjectId = null;
  let draft = null;          // task being edited in the drawer
  let addingSubFor = null;
  let rowDrag = null;        // in-progress table drag (see "Table row reordering")   // task id whose table row shows an "add subtask" input with no subtasks yet
  let colDrag = null;        // in-progress Kanban category column drag
  let conversion = '';       // restoring categories: '', 'busy', 'done' or 'failed'
  let synced = { projects: false, tasks: false };   // true once the server has confirmed what we hold
  let prefs = loadPrefs();   // { view, mode, collapsed: {}, subsCollapsed: {} }

  function loadPrefs() {
    const def = { view: { kind: 'smart', id: 'dashboard' }, mode: 'table', collapsed: {}, subsCollapsed: {}, projCollapsed: {} };
    try { const p = Object.assign({}, def, JSON.parse(localStorage.getItem(PREFS_KEY)) || {}); p.view = { kind: 'smart', id: 'dashboard' }; return p; }   // the app always opens on Home
    catch (_) { return def; }
  }
  function savePrefs() {
    try { localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); } catch (_) {}
  }

  /* ── Helpers ── */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* Turn http(s)/www URLs in already-escaped text into clickable links. */
  const linkify = s => esc(s).replace(/\b((?:https?:\/\/|www\.)[^\s<]*[^\s<.,;:!?)\]'"])/gi, m => {
    const href = (m.startsWith('www.') ? 'https://' : '') + m.replace(/&amp;/g, '&');
    return `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer" class="auto-link">${m}</a>`;
  });
  const urlsIn = s => [...new Set(String(s || '').match(/\b(?:https?:\/\/|www\.)[^\s<]*[^\s<.,;:!?)\]'"]/gi) || [])];
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const todayStr = () => ymd(new Date());
  const addDays = (str, n) => { const d = parseDate(str); d.setDate(d.getDate() + n); return ymd(d); };
  const parseDate = str => { const [y, m, d] = str.split('-').map(Number); return new Date(y, m - 1, d); };
  const statusOf = id => STATUSES.find(s => s.id === id) || STATUSES[0];
  const priorityOf = id => PRIORITIES.find(p => p.id === (id || '')) || PRIORITIES[0];
  const projectOf = id => projects.find(p => p.id === id) || null;

  /* ── Project tree: `parentId` + `order` on each project doc. `projects` is kept in depth-first
     order, so anything iterating it shows parents followed by their children. ── */
  let projMeta = {};   // id → { depth, kids }
  const projCmp = (a, b) => (a.order ?? a.createdAt ?? 0) - (b.order ?? b.createdAt ?? 0) || (a.createdAt || 0) - (b.createdAt || 0);
  function orderTree(list) {
    const ids = new Set(list.map(p => p.id)), kids = {};
    list.forEach(p => { const k = p.parentId && p.parentId !== p.id && ids.has(p.parentId) ? p.parentId : ''; (kids[k] ||= []).push(p); });
    const out = [], seen = new Set(); projMeta = {};
    const walk = (key, depth) => (kids[key] || []).sort(projCmp).forEach(p => {
      if (seen.has(p.id)) return;
      seen.add(p.id); projMeta[p.id] = { depth, kids: (kids[p.id] || []).length };
      out.push(p); walk(p.id, depth + 1);
    });
    walk('', 0);
    list.forEach(p => { if (!seen.has(p.id)) { projMeta[p.id] = { depth: 0, kids: 0 }; out.push(p); } });   // cycle safety
    return out;
  }
  const projDepth = p => projMeta[p.id]?.depth || 0;
  const childrenOf = id => projects.filter(p => (projMeta[p.id] && p.parentId === id && p.id !== id));
  const isUnder = (id, ancestorId) => { for (let p = projectOf(id), n = 0; p && n < 50; p = projectOf(p.parentId), n++) { if (p.id === ancestorId) return true; } return false; };
  /* Projects in tree order, minus the children of collapsed parents */
  function visibleProjects() {
    const out = []; let hideBelow = null;
    projects.forEach(p => {
      const d = projDepth(p);
      if (hideBelow !== null && d > hideBelow) return;
      hideBelow = null; out.push(p);
      if (prefs.projCollapsed[p.id] && projMeta[p.id]?.kids) hideBelow = d;
    });
    return out;
  }
  /* A project plus everything nested under it; tasks of sub-projects roll up into their parents */
  function subtreeIds(id) {
    const out = new Set([id]), stack = [id];
    while (stack.length) { const cur = stack.pop(); projects.forEach(p => { if (p.parentId === cur && !out.has(p.id)) { out.add(p.id); stack.push(p.id); } }); }
    return out;
  }
  function projCounts(list) {   // project id → number of tasks in `list` in it or any sub-project
    const m = {};
    list.forEach(t => { for (let p = projectOf(t.projectId), n = 0; p && n < 50; p = projectOf(p.parentId), n++) m[p.id] = (m[p.id] || 0) + 1; });
    return m;
  }
  /* Parent projects hold no tasks: anything aimed at one goes to its first sub-project (and on down) */
  const isParent = id => childrenOf(id).length > 0;
  function leafOf(id) {
    const seen = new Set();
    while (id && !seen.has(id) && isParent(id)) { seen.add(id); id = childrenOf(id)[0].id; }
    return id;
  }
  const uncatOf = p => catsOf(p).find(c => c.id === 'uncat' || ['to do', 'uncategorized'].includes(c.name.trim().toLowerCase())) || null;
  const newUncat = () => ({ id: 'uncat', name: 'To Do', color: UNCAT_COLOR });
  /* Id of the project's "To Do" (unfiled) category, adding one at the top if it has none */
  function ensureUncat(id) {
    const p = projectOf(id);
    let c = uncatOf(p);
    if (!c) {
      c = newUncat();
      p.categories = [c, ...catsOf(p)];
      projCol().doc(p.id).update({ categories: p.categories, updatedAt: Date.now() }).catch(fail);
    }
    return c.id;
  }
  /* A task patch re-aimed at a sub-project if it points at a parent; the parent's category doesn't apply there */
  const toLeaf = data => data.projectId && isParent(data.projectId) ? { ...data, projectId: leafOf(data.projectId), categoryId: '' } : data;
  const indentName = p => '\u00a0\u00a0'.repeat(projDepth(p)) + (projDepth(p) ? '↳ ' : '') + p.name;
  const isDone = t => t.status === 'done';
  const ALERT_ICON = '<span class="alert-mark" aria-hidden="true">!</span>';
  const labelHtml = o => (o.alert ? ALERT_ICON : '') + esc(o.label);
  const subsOf = t => Array.isArray(t.subtasks) ? t.subtasks : [];
  const commentsOf = t => Array.isArray(t.comments) ? t.comments : [];
  const newSubId = () => Math.random().toString(36).slice(2, 10);
  const catsOf = p => Array.isArray(p?.categories)
    ? p.categories.map(c => c.id === 'uncat' && c.name === 'Uncategorized' ? { ...c, name: 'To Do' } : c) : [];
  const categoryOf = t => catsOf(projectOf(t.projectId)).find(c => c.id === t.categoryId) || null;
  const UNCAT_COLOR = '#9aadbd';

  let calSelected = todayStr();            // day whose tasks list beside the grid
  let calMonth = calSelected.slice(0, 7);  // 'YYYY-MM' shown in the calendar

  const userDoc = () => db.collection('users').doc(user.uid);
  const projCol = () => userDoc().collection('projects');
  const taskCol = () => userDoc().collection('tasks');
  /* Renamed / recolored statuses: { todo: { label, color }, ... }. Ids never change, only how they look. */
  const statusDoc = () => userDoc().collection('settings').doc('statuses');
  let customStatuses = {};
  function applyStatuses(custom) {
    customStatuses = custom || {};
    STATUSES.forEach((s, i) => Object.assign(s, STATUS_DEFAULTS[i], customStatuses[s.id]));
  }
  function saveStatus(id, patch) {
    const next = { ...customStatuses };
    if (patch) next[id] = { ...next[id], ...patch }; else delete next[id];
    applyStatuses(next);
    statusDoc().set(next).catch(fail);
    renderBody();
  }

  function dueMillis(t) {
    if (!t.due) return null;
    const [h, m] = (t.dueTime || '23:59').split(':').map(Number);
    const d = parseDate(t.due); d.setHours(h, m, 0, 0);
    return d.getTime();
  }
  function isOverdue(t) {
    if (isDone(t) || !t.due) return false;
    if (t.due < todayStr()) return true;
    return t.due === todayStr() && !!t.dueTime && dueMillis(t) < Date.now();
  }

  function fmtTime(hhmm) {
    const [h, m] = hhmm.split(':').map(Number);
    const ap = h >= 12 ? 'pm' : 'am';
    return `${((h + 11) % 12) + 1}${m ? ':' + pad(m) : ''}${ap}`;
  }
  function fmtDue(t) {
    if (!t.due) return '';
    const today = todayStr();
    let label;
    if (t.due === today) label = 'Today';
    else if (t.due === addDays(today, 1)) label = 'Tomorrow';
    else if (t.due === addDays(today, -1)) label = 'Yesterday';
    else {
      const d = parseDate(t.due);
      const sameYear = d.getFullYear() === new Date().getFullYear();
      label = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
    }
    return t.dueTime ? `${label}, ${fmtTime(t.dueTime)}` : label;
  }
  function fmtReminder(ms) {
    const d = new Date(ms);
    const ds = ymd(d), today = todayStr();
    const day = ds === today ? 'Today' : ds === addDays(today, 1) ? 'Tomorrow'
      : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return `${day}, ${fmtTime(`${pad(d.getHours())}:${pad(d.getMinutes())}`)}`;
  }

  /* Reminder time from mode + due date. Untimed due dates remind at 9am. */
  function computeReminderAt(mode, due, dueTime, customValue) {
    if (mode === 'none') return null;
    if (mode === 'custom') return customValue ? new Date(customValue).getTime() : null;
    if (!due) return null;
    const [h, m] = (dueTime || '09:00').split(':').map(Number);
    const base = parseDate(due); base.setHours(h, m, 0, 0);
    const offset = { atdue: 0, '15m': 15 * 60e3, '1h': 60 * 60e3, '1d': 24 * 60 * 60e3 }[mode] ?? 0;
    return base.getTime() - offset;
  }
  function toLocalInput(ms) {
    const d = new Date(ms);
    return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  /* ── Toast ── */
  let toastTimer;
  function toast(msg, opts = {}) {
    const el = $('#toast'), btn = $('#toastAction');
    $('#toastMsg').textContent = msg;
    btn.hidden = !opts.action;
    if (opts.action) {
      btn.textContent = opts.action;
      btn.onclick = () => { el.classList.remove('show'); opts.onAction(); };
    }
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), opts.duration || (opts.action ? 6000 : 2600));
  }

  /* ── Firestore writes ── */
  function fail(e) { console.error(e); toast('Couldn\'t save: ' + (e.code || e.message)); }

  /* A new task in a child project with no category of its own goes under "To Do" */
  const fileInChild = data => projectOf(data.projectId)?.parentId && !data.categoryId
    ? { ...data, categoryId: ensureUncat(data.projectId) } : data;
  function createTask(data) {
    const now = Date.now();
    return taskCol().add(Object.assign({
      title: '', notes: '', projectId: null, categoryId: '', status: 'todo', priority: '',
      due: '', dueTime: '', reminderMode: 'none', reminderAt: null, reminded: false,
      completedAt: null, createdAt: now, updatedAt: now, order: now
    }, fileInChild(toLeaf(data)))).catch(fail);
  }
  /* Tasks added from Home (the dashboard) land in a "General Tasks" project, created on first use. */
  const GENERAL_NAME = 'General Tasks';
  const generalProject = () => projects.find(p => !p.parentId && p.name.trim().toLowerCase() === GENERAL_NAME.toLowerCase()) || null;
  function ensureGeneralProject() {
    let p = generalProject();
    if (p) return leafOf(p.id);
    if (!loaded.projects) return null;   // not synced yet: don't risk creating a duplicate
    const ref = projCol().doc(), now = Date.now();
    const data = { name: GENERAL_NAME, color: '#579bfc', categories: [], parentId: null, order: now, createdAt: now, updatedAt: now };
    ref.set(data).catch(e => { projects = orderTree(projects.filter(x => x.id !== ref.id)); render(); fail(e); });
    projects = orderTree([...projects, { id: ref.id, ...data }]);
    return ref.id;
  }
  function updateTask(id, patch) {
    return taskCol().doc(id).update(Object.assign({}, toLeaf(patch), { updatedAt: Date.now() })).catch(fail);
  }
  const imgCol = () => db.collection('users').doc(user.uid).collection('images');
  const imagesOf = t => (t && Array.isArray(t.images) ? t.images : []);
  function deleteTask(id) {
    const t = tasks.find(x => x.id === id);
    if (!t) return;
    const { id: _, ...data } = t;
    dropTasksLocal([id]); render();
    taskCol().doc(id).delete().catch(fail);
    // Image docs outlive the task until the Undo toast is gone
    const col = imgCol();
    const purge = setTimeout(() => imagesOf(t).forEach(im => col.doc(im.id).delete().catch(console.error)), 8000);
    toast(`Deleted "${t.title}"`, { action: 'Undo', onAction: () => {
      clearTimeout(purge);
      const back = { ...data, updatedAt: Date.now() };
      taskMap.set(id, { id, ...back }); setTasksLocal(); render();
      taskCol().doc(id).set(back).catch(fail);
    } });
  }
  function setStatus(t, status) {
    const patch = { status };
    if (status === 'done' && !isDone(t)) { patch.completedAt = Date.now(); patch.prevStatus = t.status; }
    if (status !== 'done') patch.completedAt = null;
    updateTask(t.id, patch);
  }
  function toggleDone(t) {
    if (isDone(t)) setStatus(t, t.prevStatus && t.prevStatus !== 'done' ? t.prevStatus : 'todo');
    else { setStatus(t, 'done'); toast('Nice work — task completed', { action: 'Undo', onAction: () => setStatus({ ...t, status: 'done' }, t.status) }); }
  }
  /* Subtasks live on the task doc as [{ id, title, done, due?, notes? }].
     Like comments, they are never written back as a whole list from a possibly stale copy:
     - edits/deletes run a transaction that re-reads the latest server copy and applies the same
       id-based change to it, so another device's changes aren't overwritten;
     - adds use arrayUnion (merged server-side, works offline);
     - the screen updates right away and is rolled back with a toast if the write is rejected. */
  const setSub = (id, patch) => list => list.map(st => st.id === id ? { ...st, ...patch } : st);
  const dropSub = id => list => list.filter(st => st.id !== id);
  function refreshSubUI(t) {
    renderBody();
    if (draft && editingTaskId === t.id) { draft.subtasks = subsOf(t).map(st => ({ ...st })); renderDrawerSubs(); }
  }
  function mutateSubtasks(t, fn) {
    const before = subsOf(t);
    t.subtasks = fn(before);
    renderBody();
    const ref = taskCol().doc(t.id);
    return db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists) return;
      tx.update(ref, { subtasks: fn(subsOf(snap.data())), updatedAt: Date.now() });
    }).catch(err => { t.subtasks = before; refreshSubUI(t); fail(err); });
  }
  function appendSubtask(t, sub) {
    t.subtasks = [...subsOf(t), sub];
    renderBody();
    return taskCol().doc(t.id).update({ subtasks: FV.arrayUnion(sub), updatedAt: Date.now() }).catch(err => {
      t.subtasks = subsOf(t).filter(st => st.id !== sub.id); refreshSubUI(t); fail(err);
    });
  }
  function toggleSubtask(t, subId) {
    const cur = subsOf(t).find(st => st.id === subId); if (!cur) return;
    const done = !cur.done;
    mutateSubtasks(t, setSub(subId, { done }));
    const subs = subsOf(t);
    if (done && !isDone(t) && subs.length > 1 && subs.every(st => st.done)) {
      toast('All subtasks checked off', { action: 'Complete task', onAction: () => setStatus(t, 'done') });
    }
  }
  function addSubtask(t, title) {
    return appendSubtask(t, { id: newSubId(), title, done: false });
  }
  function renameSubtask(t, subId, title) {
    if (!title) return removeSubtask(t, subId);
    mutateSubtasks(t, setSub(subId, { title }));
  }
  function setSubtaskNotes(t, subId, notes) {
    mutateSubtasks(t, setSub(subId, { notes }));
  }
  function startSubNoteEdit(el, t, subId) {
    const cur = subsOf(t).find(st => st.id === subId)?.notes || '';
    const inp = document.createElement('input');
    inp.className = 's-edit s-note-edit'; inp.value = cur; inp.maxLength = 500; inp.placeholder = 'Add a note…';
    el.replaceWith(inp);
    inp.focus(); inp.select();
    let done = false;
    const finish = save => {
      if (done) return; done = true;
      const v = inp.value.trim();
      if (save && v !== cur) setSubtaskNotes(t, subId, v);
      else renderBody();
    };
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      if (e.key === 'Escape') { e.stopPropagation(); finish(false); }
    });
    inp.addEventListener('blur', () => finish(true));
  }
  function removeSubtask(t, subId) {
    mutateSubtasks(t, dropSub(subId));
  }

  /* Categories live on the project doc as [{ id, name, color }] in display order;
     a task points at one with `categoryId`. Removing a category un-files its tasks. */
  function nextCatColor(p, cats = catsOf(p)) {
    const used = [p.color, ...cats.map(c => c.color)];
    return PROJECT_COLORS.find(c => !used.includes(c)) || PROJECT_COLORS[cats.length % PROJECT_COLORS.length];
  }
  function saveCategories(p, cats, extra = {}) {
    const gone = catsOf(p).filter(c => !cats.some(n => n.id === c.id)).map(c => c.id);
    p.categories = cats;   // local copy, so the groups redraw right away
    const now = Date.now(), batch = db.batch();
    batch.update(projCol().doc(p.id), Object.assign({ categories: cats, updatedAt: now }, extra));
    tasks.filter(t => t.projectId === p.id && t.categoryId && gone.includes(t.categoryId)).forEach(t => {
      t.categoryId = '';
      batch.update(taskCol().doc(t.id), { categoryId: '', updatedAt: now });
    });
    return batch.commit().catch(fail);
  }
  function addCategory(p, name) {
    const c = { id: newSubId(), name, color: nextCatColor(p) };
    saveCategories(p, [...catsOf(p), c]);
    return c;
  }

  /* Move tasks that sit directly on a parent project (made before the rule, or left behind when a project
     gets its first sub-project) into that first sub-project. A category the task had is matched by name
     there, or copied over. Only runs on server-confirmed data, so a stale cache can't undo newer edits.
     Each task is written on its own: one that was deleted on another device mustn't block the rest.
     `movedFrom` records where it came from. */
  let sweepFailed = false;
  function sweepParentTasks() {
    if (sweepFailed || conversion !== 'done' || !synced.projects || !synced.tasks) return;
    const stuck = tasks.filter(t => projectOf(t.projectId) && isParent(t.projectId));
    if (!stuck.length) return;
    const now = Date.now(), newCats = new Set();
    const failed = e => { if (e.code !== 'not-found') { sweepFailed = true; fail(e); } };
    const moves = stuck.map(t => {
      const to = projectOf(leafOf(t.projectId)), cat = categoryOf(t);
      let categoryId;
      if (!cat) categoryId = ensureUncat(to.id);
      else {
        let match = catsOf(to).find(c => c.name.trim().toLowerCase() === cat.name.trim().toLowerCase());
        if (!match) { match = { ...cat }; to.categories = [...catsOf(to), match]; newCats.add(to); }
        categoryId = match.id;
      }
      const patch = { projectId: to.id, categoryId, movedFrom: t.projectId, updatedAt: now };
      Object.assign(t, patch);   // t is the cached object, so this won't be picked up again
      return [t.id, patch];
    });
    newCats.forEach(p => projCol().doc(p.id).update({ categories: p.categories, updatedAt: now }).catch(failed));
    moves.forEach(([id, patch]) => taskCol().doc(id).update(patch).catch(failed));
    saveTaskCache();
    toast(`Moved ${moves.length} task${moves.length === 1 ? '' : 's'} from parent projects into sub-projects`, { duration: 5000 });
  }

  /* Undo of the short-lived "categories become child projects" conversion (Dec 2026), which wasn't wanted.
     Removes the projects it made (`fromCategory`), puts their tasks and the old categories back, and does
     nothing once none are left. It also leaves the old flag set, so a stale tab can't convert again.
     Projects are deleted last, so an interrupted run is simply repeated. */
  async function restoreCategories() {
    if (conversion || !synced.projects || !synced.tasks) return;
    const made = projects.filter(p => p.fromCategory);
    conversion = 'busy';
    const gen = syncGen, now = Date.now(), flag = userDoc().collection('settings').doc('migrations');
    try {
      const madeIds = new Set(made.map(p => p.id));
      const owners = projects.filter(p => p.formerCategories);
      const batch = db.batch();
      owners.forEach(p => {
        const cats = [...p.formerCategories, ...catsOf(p).filter(c => !p.formerCategories.some(o => o.id === c.id))];
        batch.update(projCol().doc(p.id), { categories: cats, formerCategories: null, updatedAt: now });
        p.categories = cats; p.formerCategories = null;
      });
      batch.set(flag, { categoriesToProjects: now }, { merge: true });
      await batch.commit();

      const moves = [];
      tasks.forEach(t => {
        const kid = made.find(k => k.id === t.projectId), moved = typeof t.movedFromCategory === 'string';
        let patch = null;
        if (moved && (kid || projectOf(t.projectId)?.parentId === t.movedFrom)) patch = { projectId: t.movedFrom, categoryId: t.movedFromCategory };
        else if (kid) patch = { projectId: kid.parentId, categoryId: kid.id.slice(kid.parentId.length + 1) };   // added since
        else if (made.length && t.categoryId === 'uncat') patch = { categoryId: '' };
        if (patch) moves.push([t, { ...patch, movedFromCategory: null, updatedAt: now }]);
      });
      await Promise.all(moves.map(([t, patch]) => taskCol().doc(t.id).update(patch)
        .catch(e => { if (e.code !== 'not-found') throw e; })));   // deleted on another device

      if (made.length) {
        const clean = db.batch();
        projects.filter(p => !madeIds.has(p.id)).forEach(p => {
          const patch = {};
          if (catsOf(p).some(c => c.id === 'uncat')) patch.categories = catsOf(p).filter(c => c.id !== 'uncat');
          if (madeIds.has(p.parentId)) patch.parentId = projectOf(p.parentId).parentId;
          if (Object.keys(patch).length) { clean.update(projCol().doc(p.id), { ...patch, updatedAt: now }); Object.assign(p, patch); }
        });
        made.forEach(p => clean.delete(projCol().doc(p.id)));
        await clean.commit();
      }
      if (gen !== syncGen) return;
      moves.forEach(([t, patch]) => Object.assign(taskMap.get(t.id) || {}, patch));
      setTasksLocal(); saveTaskCache();
      projects = orderTree(projects.filter(p => !madeIds.has(p.id)));
      conversion = 'done';
      render();
      if (made.length) toast('Your categories are back the way they were', { duration: 8000 });
    } catch (e) { conversion = 'failed'; fail(e); }   // tries again on the next load
  }

  /* Renaming the built-in "To Do" group makes it a real category (id 'uncat') holding the
     unfiled tasks; new unfiled tasks keep landing in it under its new name. */
  function nameUncategorized(p, name) {
    if (name.trim().toLowerCase() === 'to do' || uncatOf(p)) return;
    const loose = tasks.filter(t => t.projectId === p.id && !catsOf(p).some(c => c.id === t.categoryId));
    saveCategories(p, [{ ...newUncat(), name }, ...catsOf(p)]);
    const now = Date.now();
    loose.forEach(t => {   // one write each: a task deleted on another device mustn't block the rest
      t.categoryId = 'uncat';
      taskCol().doc(t.id).update({ categoryId: 'uncat', updatedAt: now }).catch(e => { if (e.code !== 'not-found') fail(e); });
    });
    saveTaskCache();
    renderBody();
  }

  /* Keep reminder in sync when the due date changes inline */
  function setDue(t, due) {
    const patch = { due };
    if (t.reminderMode && t.reminderMode !== 'none' && t.reminderMode !== 'custom') {
      patch.reminderAt = computeReminderAt(t.reminderMode, due, t.dueTime);
      patch.reminded = false;
      if (!due) patch.reminderMode = 'none';
    }
    updateTask(t.id, patch);
  }

  /* ── Subscriptions ── */
  function subscribe() {
    unsubscribe();
    unsubs.push(statusDoc().onSnapshot(snap => {
      applyStatuses(snap.data());
      if (loaded.projects && loaded.tasks) renderBody();
    }, e => console.error(e)));
    unsubs.push(projCol().orderBy('createdAt').onSnapshot({ includeMetadataChanges: true }, snap => {
      const was = synced.projects;
      synced.projects = !snap.metadata.fromCache;
      if (loaded.projects && !snap.docChanges().length && was === synced.projects) return;
      projects = orderTree(snap.docs.map(d => ({ id: d.id, ...d.data() })));
      loaded.projects = true;
      onData();
    }, e => { console.error(e); toast('Sync error: ' + e.code); }));
    subscribeTasks();
  }
  /* ── Task sync: cache + delta listener ──
     Firestore bills one read per document every time a listener (re)attaches to the whole
     collection, so listening to every task burned the daily quota on page loads, reconnects and
     auto-update reloads. Instead: tasks are cached on this device, and the listener only asks for
     tasks changed since the last sync (updatedAt > since) - a few reads per load, not hundreds.
     Every task write must therefore set updatedAt. Deletes made on another device are picked up by
     a full reconcile at most once a week (or via the Backup/Refresh path). */
  const RECONCILE_MS = 7 * 864e5, SYNC_SLACK = 5 * 60e3;
  let taskMap = new Map(), taskSince = 0, lastFull = 0, cacheTimer = 0;
  const taskCacheKey = () => 'taskBoard.tasks.v2.' + (user ? user.uid : '');
  function saveTaskCache() {
    clearTimeout(cacheTimer);
    cacheTimer = setTimeout(() => {
      try { localStorage.setItem(taskCacheKey(), JSON.stringify({ since: taskSince, lastFull, tasks: [...taskMap.values()] })); } catch (_) {}
    }, 500);
  }
  function setTasksLocal() { tasks = [...taskMap.values()]; }
  function dropTasksLocal(ids) { ids.forEach(id => taskMap.delete(id)); setTasksLocal(); saveTaskCache(); }
  function applyTaskDocs(changes, full) {
    if (full) taskMap = new Map();
    changes.forEach(c => {
      if (c.removed) { taskMap.delete(c.id); return; }
      taskMap.set(c.id, c.data);
      if (typeof c.data.updatedAt === 'number' && c.data.updatedAt > taskSince) taskSince = c.data.updatedAt;
    });
    setTasksLocal();
    // Critical briefly shipped as a status; it's a priority now
    tasks.filter(t => t.status === 'critical' && !migrated.has(t.id)).forEach(t => {
      migrated.add(t.id);
      const status = t.prevStatus && t.prevStatus !== 'critical' && t.prevStatus !== 'done' ? t.prevStatus : 'todo';
      t.status = status; t.priority = 'critical';
      updateTask(t.id, { status, priority: 'critical' });
    });
    loaded.tasks = true;
    saveTaskCache();
    onData();
  }
  async function subscribeTasks() {
    const uid = user && user.uid, gen = ++syncGen;
    let cached = null;
    try { cached = JSON.parse(localStorage.getItem(taskCacheKey())); } catch (_) {}
    const stale = !cached || !Array.isArray(cached.tasks) || Date.now() - (cached.lastFull || 0) > RECONCILE_MS;
    if (cached && Array.isArray(cached.tasks)) {
      taskMap = new Map(cached.tasks.map(t => [t.id, t]));
      taskSince = cached.since || 0; lastFull = cached.lastFull || 0;
      if (!stale) { setTasksLocal(); loaded.tasks = true; onData(); }   // show the cached board immediately
    } else { taskMap = new Map(); taskSince = 0; lastFull = 0; }
    if (stale) {   // first run on this device (or weekly): one full read to (re)build the cache
      try {
        const snap = await taskCol().get();
        if (gen !== syncGen || !user || user.uid !== uid) return;
        lastFull = Date.now(); taskSince = 0;
        applyTaskDocs(snap.docs.map(d => ({ id: d.id, data: { id: d.id, ...d.data() } })), true);
      } catch (e) {
        console.error(e); toast('Sync error: ' + (e.code || e.message));
        if (!loaded.tasks) return;   // nothing cached either: leave the loading screen, user can reload later
      }
    }
    if (gen !== syncGen) return;
    const since = Math.max(0, taskSince - SYNC_SLACK);
    unsubs.push(taskCol().where('updatedAt', '>', since).onSnapshot({ includeMetadataChanges: true }, snap => {
      const ch = snap.docChanges(), was = synced.tasks;
      synced.tasks = !snap.metadata.fromCache;
      if (!ch.length && loaded.tasks && was === synced.tasks) return;
      applyTaskDocs(ch.map(c => ({ id: c.doc.id, removed: c.type === 'removed', data: { id: c.doc.id, ...c.doc.data() } })), false);
    }, e => { console.error(e); toast('Sync error: ' + (e.code || e.message)); }));
  }
  function unsubscribe() {
    syncGen++;
    unsubs.forEach(u => u());
    unsubs = [];
    loaded = { projects: false, tasks: false };
    synced = { projects: false, tasks: false };
    sweepFailed = false;
    conversion = '';
  }
  function onData() {
    if (!loaded.projects || !loaded.tasks) return;
    $('#loading').hidden = true;
    $('#app').hidden = false; document.body.classList.add('is-app');
    if (prefs.view.kind === 'project' && !projectOf(prefs.view.id)) prefs.view = { kind: 'smart', id: 'dashboard' };
    render();
    if (editingTaskId) {   // new task just got created, or a comment arrived from another device
      const t = tasks.find(x => x.id === editingTaskId);
      if (t && draft && !$('#subList').contains(document.activeElement) && JSON.stringify(draft.subtasks) !== JSON.stringify(subsOf(t))) {
        draft.subtasks = subsOf(t).map(st => ({ ...st })); renderDrawerSubs();   // changed on another device
      }
      if (t && ($('#imageAddRow').hidden || $('#imageList').children.length !== imagesOf(t).length)) renderImages();
      if (t && ($('#commentAddRow').hidden || $('#commentList').children.length !== commentsOf(t).length)) renderComments();
    }
    backfillCreated();
    checkReminders();
  }
  /* Tasks with no creation time get one (best guess: manual order, else last update) so they sort
     and show a "Created" note. Once per task per session; writes bump updatedAt so they sync. */
  const backfilled = new Set();
  function backfillCreated() {
    tasks.filter(t => !t.createdAt && !backfilled.has(t.id)).forEach(t => {
      backfilled.add(t.id);
      const at = t.order || t.updatedAt || Date.now();
      taskCol().doc(t.id).update({ createdAt: at, updatedAt: Date.now() }).catch(e => { if (e.code !== 'not-found') fail(e); });
    });
  }

  /* ── Auth ── */
  auth.onAuthStateChanged(u => {
    user = u;
    const chip = $('#authUserChip');
    if (u) {
      $('#authSignIn').hidden = true;
      $('#landing').hidden = true;
      $('#searchWrap').hidden = false;
      $('#backupBtn').hidden = false;
      $('#settingsBtn').hidden = false;
      chip.hidden = false;
      $('#authUserName').textContent = u.displayName || u.email.split('@')[0];
      const av = $('#authUserAvatar');
      av.hidden = !u.photoURL;
      if (u.photoURL) av.src = u.photoURL;
      $('#loading').hidden = false;
      updateNotifBtn();
      subscribe();
    } else {
      unsubscribe();
      projects = []; tasks = [];
      applyStatuses({});
      closeDrawer();
      chip.hidden = true;
      $('#notifBtn').hidden = true;
      $('#searchWrap').hidden = true;
      $('#backupBtn').hidden = true;
      $('#settingsBtn').hidden = true;
      $('#app').hidden = true; document.body.classList.remove('is-app', 'side-open');
      $('#loading').hidden = true;
      $('#landing').hidden = false;
    }
  });
  /* ── Backup: every project and task document, every field, as one JSON file (read-only) ── */
  async function downloadBackup() {
    if (!user) return;
    toast('Preparing backup…');
    const read = async col => {
      try { return await col.get({ source: 'server' }); }
      catch (_) { return col.get(); }   // offline: fall back to this device's synced copy
    };
    try {
      const [ps, ts, is] = await Promise.all([read(projCol()), read(taskCol()), read(imgCol())]);
      const doc = d => ({ id: d.id, ...d.data() });
      const data = {
        app: 'Task Board', format: 1, exportedAt: new Date().toISOString(),
        fromServer: !ps.metadata.fromCache && !ts.metadata.fromCache && !is.metadata.fromCache,
        counts: { projects: ps.size, tasks: ts.size, images: is.size, completed: ts.docs.filter(d => d.data().status === 'done').length },
        projects: ps.docs.map(doc), tasks: ts.docs.map(doc), images: is.docs.map(doc)
      };
      const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url; a.download = `task-board-backup-${todayStr()}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      toast(`Backup saved: ${ps.size} projects, ${ts.size} tasks${data.fromServer ? '' : ' (offline copy)'}`, { duration: 5000 });
    } catch (e) { console.error(e); toast('Backup failed: ' + (e.code || e.message)); }
  }
  $('#backupBtn').addEventListener('click', downloadBackup);

  function signIn() {
    auth.signInWithPopup(new firebase.auth.GoogleAuthProvider())
      .catch(e => { if (e.code !== 'auth/popup-closed-by-user') toast('Sign-in failed: ' + e.message); });
  }

  /* ── View selection ── */
  /* "Hide completed" applies everywhere except the Completed view itself */
  const hidingDone = () => !!prefs.hideDone && !(prefs.view.kind === 'smart' && prefs.view.id === 'completed');
  function viewTasks(opts = {}) {
    const v = prefs.view, today = todayStr();
    let list = tasks;
    if (v.kind === 'project') { const ids = subtreeIds(v.id); list = list.filter(t => ids.has(t.projectId)); }
    else if (v.id === 'today')     list = list.filter(t => !isDone(t) && t.due && t.due <= today);
    else if (v.id === 'upcoming')  list = list.filter(t => !isDone(t) && t.due && t.due > today);
    else if (v.id === 'overdue')   list = list.filter(isOverdue);
    else if (v.id === 'completed') list = list.filter(isDone);
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(t => t.title.toLowerCase().includes(q) || (t.notes || '').toLowerCase().includes(q) ||
        subsOf(t).some(st => st.title.toLowerCase().includes(q)) ||
        commentsOf(t).some(c => c.text.toLowerCase().includes(q)));
    }
    if (hidingDone() && !opts.withDone) list = list.filter(t => !isDone(t));
    return list;
  }
  function sortOpen(a, b) {
    const da = dueMillis(a), dbm = dueMillis(b);
    if (da !== dbm) return da === null ? 1 : dbm === null ? -1 : da - dbm;
    return (b.createdAt || 0) - (a.createdAt || 0);
  }
  const sortDone = (a, b) => (b.completedAt || 0) - (a.completedAt || 0);
  /* Manual order: tasks dragged in the table carry their own `order`. Never-dragged ones
     (no order, or order still equal to createdAt) sort newest first. */
  const orderOf = t => t.order == null || t.order === t.createdAt ? -(t.createdAt || 0) : t.order;
  const sortManual = (a, b) => orderOf(a) - orderOf(b);

  /* Groups for the table: by project in smart views, open/done inside a project */
  function buildGroups(list) {
    const v = prefs.view;
    if (v.kind === 'project') {
      const p = projectOf(v.id), cats = catsOf(p);
      const done = { key: `p:${p.id}:done`, name: 'Completed', color: '#00c875', projectId: p.id, tasks: list.filter(isDone).sort(sortDone), canAdd: false, defaultCollapsed: true, done: true };
      if (isParent(p.id)) {
        const groups = projects.filter(d => d.id !== p.id && !isParent(d.id) && subtreeIds(p.id).has(d.id))
          .map(d => ({ key: `p:${p.id}:sub:${d.id}`, name: d.name, color: d.color, projectId: d.id, link: true,
            tasks: list.filter(t => !isDone(t) && t.projectId === d.id).sort(sortManual), canAdd: true, reorder: false }))
          .filter(g => g.tasks.length || !search);
        if (!hidingDone()) groups.push(done);
        return groups;
      }
      const open = list.filter(t => !isDone(t) && t.projectId === p.id).sort(sortManual);
      const filed = t => cats.some(c => c.id === t.categoryId);
      const unc = uncatOf(p);   // a real "To Do" category takes the unfiled tasks too
      const loose = unc ? [] : open.filter(t => !filed(t));
      const groups = [];
      // Without categories the project is one "To do" list; with them, unfiled tasks sit on top
      if (!cats.length || loose.length) groups.push({ key: `p:${p.id}:open`, name: 'To Do', color: cats.length ? UNCAT_COLOR : p.color,
        projectId: p.id, categoryId: '', tasks: loose, canAdd: true, reorder: !search, renamable: cats.length > 0 });
      cats.forEach(c => {
        const ct = open.filter(t => t.categoryId === c.id || (c === unc && !filed(t)));
        if (search && !ct.length) return;
        groups.push({ key: `p:${p.id}:c:${c.id}`, name: c.name, color: c.color, projectId: p.id, categoryId: c.id, category: true, tasks: ct, canAdd: true, reorder: !search });
      });
      if (!hidingDone()) groups.push(done);
      return groups;
    }
    const showEmpty = v.id === 'all' && !search;
    const groups = [...projects, NO_PROJECT].map(p => ({
      key: `${v.id}:${p.id}`, name: p.name, color: p.color, projectId: p.id, link: !!p.id,
      tasks: list.filter(t => (t.projectId || null) === p.id && projectOf(t.projectId) === (p.id ? p : null))
        .sort(v.id === 'completed' ? sortDone : v.id === 'all' ? (a, b) => (isDone(a) - isDone(b)) || sortManual(a, b) : (a, b) => (isDone(a) - isDone(b)) || sortOpen(a, b)),
      canAdd: v.id !== 'completed',
      reorder: v.id === 'all' && !search
    }));
    // Orphans (project deleted on another device) fall into "No project"
    const orphans = list.filter(t => t.projectId && !projectOf(t.projectId));
    const loose = groups[groups.length - 1];
    if (orphans.length) { loose.tasks.push(...orphans); loose.reorder = false; }
    return groups.filter(g => g.tasks.length || (showEmpty && g.projectId && !isParent(g.projectId)));
  }

  /* Each project keeps its own layout (saved on the project doc, so it follows you across devices);
     the My Work views share one layout kept in local prefs. */
  const isDash = v => !!v && v.kind === 'smart' && v.id === 'dashboard';
  function currentMode() {
    const v = prefs.view;
    if (isDash(v) && !search) return 'dashboard';
    if (v.kind === 'project' && isParent(v.id) && !search) return 'parent';   // links to children, no task lists
    return v.kind === 'project' ? (projectOf(v.id)?.layout || 'table') : prefs.mode;
  }

  /* ── Render ── */
  function render() {
    if (prefs.view.kind === 'project' && !projectOf(prefs.view.id)) prefs.view = { kind: 'smart', id: 'dashboard' };
    restoreCategories();
    sweepParentTasks();
    renderSidebar();
    renderHeader();
    renderBody();
  }

  function renderSidebar() {
    const today = todayStr();
    const open = tasks.filter(t => !isDone(t));
    const counts = {
      today: open.filter(t => t.due && t.due <= today).length,
      upcoming: open.filter(t => t.due && t.due > today).length,
      overdue: open.filter(isOverdue).length,
      all: open.length,
      completed: tasks.length - open.length
    };
    const v = prefs.view;
    $('#smartNav').innerHTML = SMART_VIEWS.map(s => `
      <button class="nav-item ${v.kind === 'smart' && v.id === s.id ? 'active' : ''}" data-smart="${s.id}">
        <span class="nav-icon">${s.icon}</span>
        <span class="nav-name">${s.label}</span>
        <span class="nav-count ${s.id === 'overdue' && counts.overdue ? 'alert' : ''}">${counts[s.id] || ''}</span>
      </button>`).join('');
    renderBottomNav();
    const pc = projCounts(open);
    $('#projectNav').innerHTML = projects.length ? visibleProjects().map(p => {
      const kids = projMeta[p.id]?.kids, shut = prefs.projCollapsed[p.id];
      return `
      <button class="nav-item proj-item ${v.kind === 'project' && v.id === p.id ? 'active' : ''}" data-project="${p.id}" draggable="true" style="padding-left:${10 + projDepth(p) * 16}px">
        <span class="proj-caret ${kids ? '' : 'none'} ${shut ? 'shut' : ''}" data-caret="${p.id}" role="button" aria-label="${shut ? 'Expand' : 'Collapse'}">${kids ? '▾' : ''}</span>
        <span class="proj-dot" style="background:${esc(p.color)}"></span>
        <span class="nav-name">${esc(p.name)}</span>
        <span class="proj-add" data-addsub="${p.id}" role="button" title="Add sub-project" aria-label="Add sub-project">+</span>
        <span class="nav-count">${pc[p.id] || ''}</span>
      </button>`; }).join('')
      : `<div class="side-empty">No projects yet</div>`;
  }

  /* Mobile bottom tab bar: Home, Today, +, Search, Menu. Menu slides in the same sidebar used on desktop,
     so there is one list of views and projects on every device. */
  const BN_ICONS = {
    search: '<svg viewBox="0 0 24 24" width="22" height="22"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-3.5-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    menu: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    dashboard: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
    today: '<svg viewBox="0 0 24 24" width="22" height="22"><rect x="3" y="5" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    add: '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>',
    all: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/></svg>',
    projects: '<svg viewBox="0 0 24 24" width="22" height="22"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>'
  };
  function renderBottomNav() {
    const v = prefs.view, today = todayStr();
    const dueN = tasks.filter(t => !isDone(t) && t.due && t.due <= today).length;
    const smart = (id, label) => `<button class="bn-item ${v.kind === 'smart' && v.id === id ? 'active' : ''}" data-smart="${id}">${BN_ICONS[id]}<span>${label}</span>${id === 'today' && dueN ? `<i class="bn-badge">${dueN}</i>` : ''}</button>`;
    const onOther = !(v.kind === 'smart' && (v.id === 'dashboard' || v.id === 'today'));
    const overdueN = tasks.filter(isOverdue).length;
    $('#bottomNav').innerHTML =
      smart('dashboard', 'Home') + smart('today', 'Today') +
      `<button class="bn-item bn-add" data-bn="add" aria-label="Add a task">${BN_ICONS.add}</button>` +
      `<button class="bn-item" data-bn="search">${BN_ICONS.search}<span>Search</span></button>` +
      `<button class="bn-item ${onOther ? 'active' : ''}" data-bn="menu" aria-label="Menu: lists and projects">${BN_ICONS.menu}<span>Menu</span>${overdueN ? '<i class="bn-badge dot"></i>' : ''}</button>`;
  }
  $('#bottomNav').addEventListener('click', e => {
    const sm = e.target.closest('[data-smart]'), bn = e.target.closest('[data-bn]');
    if (sm) return setView({ kind: 'smart', id: sm.dataset.smart });
    if (!bn) return;
    const k = bn.dataset.bn;
    if (k === 'add') { document.body.classList.remove('side-open'); focusQuickAdd(); }
    else if (k === 'search') { document.body.classList.remove('side-open'); openJump(); }
    else if (k === 'menu') document.body.classList.toggle('side-open');
  });

  function renderHeader() {
    const v = prefs.view;
    const p = v.kind === 'project' ? projectOf(v.id) : null;
    const smart = SMART_VIEWS.find(s => s.id === v.id);
    $('#mainTitle').textContent = p ? p.name : smart.label;
    $('#titleDot').style.background = p ? p.color : 'transparent';
    $('#titleDot').hidden = !p;
    $('#editProjectBtn').hidden = !p;
    const list = viewTasks({ withDone: true });
    const open = list.filter(t => !isDone(t)).length;
    const scope = currentMode() === 'calendar' ? calendarTasks({ withDone: true }) : list;
    const doneCount = scope.filter(isDone).length;
    const tgl = $('#hideDoneBtn');
    const parentPage = currentMode() === 'parent';
    const dash = currentMode() === 'dashboard' || parentPage;   // neither has layouts or filters
    $('.tabs').hidden = dash;
    $('.toolbar').classList.toggle('dash', dash);
    const cas = $('#cascadeBtn');
    cas.hidden = v.kind !== 'project' || projects.length < 2;
    cas.setAttribute('aria-checked', String(!!prefs.cascade));
    tgl.hidden = dash || (v.kind === 'smart' && v.id === 'completed');
    tgl.setAttribute('aria-checked', String(!!prefs.hideDone));
    $('#hideDoneCount').textContent = prefs.hideDone && doneCount ? doneCount : '';
    tgl.title = prefs.hideDone ? `${doneCount} completed task${doneCount === 1 ? '' : 's'} hidden` : 'Hide completed tasks';
    const subs = {
      dashboard: new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }),
      today: 'Tasks due today, plus anything overdue',
      upcoming: 'Everything scheduled after today',
      overdue: 'Past their due date and not done yet',
      all: 'Every task across all projects',
      completed: 'Finished tasks, most recent first'
    };
    $('#mainSub').textContent = parentPage
      ? `${childrenOf(p.id).length} child project${childrenOf(p.id).length === 1 ? '' : 's'}`
      : p
      ? `${open} open · ${list.length - open} completed`
      : currentMode() === 'calendar' ? 'Every task with a due date. Click a day to see what\'s due.' : subs[v.id];
    $$('.tab').forEach(tb => tb.classList.toggle('active', tb.dataset.mode === currentMode()));
    $('.toolbar').hidden = dash;

    // Where you are: Home › Parent › This project
    const crumbs = $('#crumbs');
    const trail = [];
    for (let a = p && projectOf(p.parentId), n = 0; a && n < 50; a = projectOf(a.parentId), n++) trail.unshift(a);
    crumbs.hidden = !p;
    crumbs.innerHTML = p ? [
      `<button class="crumb" data-action="goto" data-kind="smart" data-id="dashboard">Home</button>`,
      ...trail.map(a => `<button class="crumb" data-action="goto" data-kind="project" data-id="${a.id}"><span class="proj-dot" style="background:${esc(a.color)}"></span>${esc(a.name)}</button>`),
      `<span class="crumb here" aria-current="page">${esc(p.name)}</span>`
    ].join('<span class="crumb-sep" aria-hidden="true">›</span>') : '';

    // Sub-projects one tap away
    const kids = p ? childrenOf(p.id) : [];
    const chips = $('#subChips');
    chips.hidden = !p || parentPage;   // a parent page lists its children in the body
    if (p) {
      const pc = projCounts(tasks.filter(t => !isDone(t)));
      chips.innerHTML = kids.map(k => `<button class="sub-chip" data-action="goto" data-kind="project" data-id="${k.id}">
          <span class="proj-dot" style="background:${esc(k.color)}"></span>${esc(k.name)}<span class="sub-chip-n">${pc[k.id] || ''}</span></button>`).join('') +
        `<button class="sub-chip add" data-action="add-subproject" data-id="${p.id}">+ Sub-project</button>`;
    }

    // Active list filter (set from Search › "Show matches in this list")
    const fb = $('#filterBar');
    fb.hidden = !search;
    fb.innerHTML = search ? `<span>Showing tasks matching <b>“${esc(search)}”</b></span><button type="button" class="link-btn" data-action="clear-filter">Clear</button>` : '';

    updateQuickAddHint();
  }

  /* Snapshots re-render the body while someone may be typing in an add box;
     put the caret back where it was so rapid entry keeps working. */
  const ADD_ATTRS = ['data-add-sub', 'data-add-project', 'data-add-status', 'data-add-date', 'data-add-category'];
  /* Redrawing replaces the scrolling boxes, so without this a phone swiped to another Kanban column
     (or across a wide table) snaps back to the start when a task is ticked off. */
  const scrollKey = el => el.matches('.board') ? 'board'
    : el.matches('.column-body') ? 'col:' + (el.parentElement.dataset.status ?? el.parentElement.dataset.category)
    : 'table:' + el.closest('.group')?.dataset.group;
  const scrollBoxes = body => $$('.board, .column-body, .table-scroll', body);
  let drawnView = '';
  /* A redraw (sync, resume) must not land while a finger is on the screen, or mid-swipe it makes the
     page jump or lose its scrolling. It waits for the finger to lift. */
  let touching = false, renderWaiting = false;
  const touchState = e => {
    const was = touching;
    touching = e.touches.length > 0;
    if (was && !touching && renderWaiting) setTimeout(() => { if (!touching && renderWaiting) renderBody(); }, 250);
  };
  ['touchstart', 'touchend', 'touchcancel'].forEach(n => document.addEventListener(n, touchState, { passive: true }));
  function renderBody() {
    if (rowDrag) { rowDrag.pendingRender = true; return; }
    if (colDrag) { colDrag.pendingRender = true; return; }
    if (touching) { renderWaiting = true; return; }
    renderWaiting = false;
    const body = $('#mainBody');
    const a = document.activeElement;
    const attr = a && body.contains(a) && ADD_ATTRS.find(n => a.hasAttribute(n));
    const keep = attr && { sel: `[${attr}="${CSS.escape(a.getAttribute(attr))}"]` + (a.hasAttribute('data-add-cat') ? `[data-add-cat="${CSS.escape(a.dataset.addCat)}"]` : ''), value: a.value, pos: a.selectionStart };
    const handleOf = a && body.contains(a) && a.matches('[data-drag]') && a.closest('.trow.task')?.dataset.id;
    const view = `${prefs.view.kind}:${prefs.view.id}:${currentMode()}`;
    const same = view === drawnView, pageY = window.scrollY;
    const spots = new Map(same ? scrollBoxes(body).map(el => [scrollKey(el), [el.scrollLeft, el.scrollTop]]) : []);
    if (same) body.style.minHeight = body.offsetHeight + 'px';   // keep the page as tall while it's rebuilt, so the browser doesn't clamp the scroll position
    renderBodyInner(body);
    drawnView = view;
    scrollBoxes(body).forEach(el => { const at = spots.get(scrollKey(el)); if (at) [el.scrollLeft, el.scrollTop] = at; });
    if (same && window.scrollY !== pageY) window.scrollTo(window.scrollX, pageY);
    body.style.minHeight = '';
    if (handleOf) $(`.trow.task[data-id="${handleOf}"] [data-drag]`, body)?.focus({ preventScroll: true });
    if (keep) {
      const el = $(keep.sel, body);
      if (el) { el.value = keep.value; el.focus({ preventScroll: true }); el.setSelectionRange(keep.pos, keep.pos); }
    }
  }
  function renderBodyInner(body) {
    if (currentMode() === 'dashboard') { body.innerHTML = renderDashboard(); return; }
    if (currentMode() === 'parent') { body.innerHTML = renderParent(projectOf(prefs.view.id)); return; }
    const list = viewTasks();
    if (currentMode() === 'board') { body.innerHTML = renderBoard(list); return; }
    if (currentMode() === 'calendar') { body.innerHTML = renderCalendar(); return; }

    const groups = buildGroups(list);
    if (!groups.length) { body.innerHTML = renderEmpty(); return; }
    const html = groups.map(renderGroup);
    if (prefs.view.kind === 'project' && !isParent(prefs.view.id) && !search) {
      const at = groups.findIndex(g => g.done);
      html.splice(at < 0 ? html.length : at, 0, `
      <div class="add-category">
        <input data-add-category="${prefs.view.id}" placeholder="+ Add category" maxlength="60" aria-label="New category name">
      </div>`);
    }
    body.innerHTML = html.join('');
  }


  /* A parent project's page: just its child projects */
  function renderParent(p) {
    const pc = projCounts(tasks.filter(t => !isDone(t)));
    return `<div class="metrics">${childrenOf(p.id).map(k => `
      <button class="metric" data-action="goto" data-kind="project" data-id="${k.id}">
        <span class="metric-n">${pc[k.id] || 0}</span>
        <span class="metric-l"><span class="proj-dot" style="background:${esc(k.color)}"></span> ${esc(k.name)}</span>
      </button>`).join('')}
      <button class="metric" data-action="add-subproject" data-id="${p.id}">
        <span class="metric-n">+</span><span class="metric-l">Sub-project</span>
      </button>
    </div>`;
  }

  /* ── Dashboard (home) ── */
  function renderDashboard() {
    if (!tasks.length && !projects.length) return renderEmpty();
    const today = todayStr(), weekEnd = addDays(today, 7);
    const open = tasks.filter(t => !isDone(t));
    const overdue = open.filter(isOverdue);
    const dueToday = open.filter(t => t.due === today);
    const soon = open.filter(t => t.due && t.due > today && t.due <= weekEnd).sort(sortOpen);
    const doneWeek = tasks.filter(t => isDone(t) && (t.completedAt || 0) >= Date.now() - 7 * 864e5).length;
    const attention = [...new Set([...overdue, ...dueToday])].sort(sortOpen);
    const card = (n, label, view, cls = '') => `
      <button class="metric ${cls}" data-action="goto" data-kind="smart" data-id="${view}">
        <span class="metric-n">${n}</span><span class="metric-l">${label}</span>
      </button>`;
    const g = { color: '#579bfc', projectId: undefined, reorder: false };
    const table = (list, color) => `
      <div class="table-scroll"><div class="table">
        <div class="trow thead">
          <div class="bar" style="background:${color}"></div><div class="c-check"></div><div class="c-title">Task</div>
          <div>Status</div><div>Priority</div><div>Due date</div><div>Reminder</div><div></div>
        </div>
        ${list.map(t => renderRow(t, { ...g, color })).join('')}
      </div></div>`;
    const section = (title, list, color, empty, more) => `
      <section class="group dash-section" style="--gc:${color}">
        <div class="group-head"><span class="group-name" style="color:${color}">${title}</span><span class="group-count">${list.length}</span></div>
        ${list.length ? table(list.slice(0, more || 50), color) : `<p class="dash-empty">${empty}</p>`}
      </section>`;
    const projRows = projects.map(p => {
      const ids = subtreeIds(p.id), pt = tasks.filter(t => ids.has(t.projectId)), done = pt.filter(isDone).length;
      return `<button class="dash-proj" data-action="goto" data-kind="project" data-id="${p.id}">
        <span class="proj-dot" style="background:${esc(p.color)}"></span>
        <span class="dash-proj-name">${esc(indentName(p))}</span>
        <span class="dash-proj-bar"><span style="width:${pt.length ? done / pt.length * 100 : 0}%;background:${esc(p.color)}"></span></span>
        <span class="dash-proj-n">${done}/${pt.length}</span>
      </button>`;
    }).join('');
    return `
    <div class="metrics">
      ${card(dueToday.length, 'Due today', 'today')}
      ${card(overdue.length, 'Overdue', 'overdue', overdue.length ? 'alert' : '')}
      ${card(soon.length, 'Next 7 days', 'upcoming')}
      ${card(open.length, 'Open tasks', 'all')}
      ${card(doneWeek, 'Done this week', 'completed')}
    </div>
    ${section('Needs attention', attention, '#e2445c', 'Nothing due today or overdue. 🎉')}
    ${section('Coming up', soon, '#579bfc', 'Nothing due in the next 7 days.', 8)}
    ${projects.length ? `<section class="group dash-section"><div class="group-head"><span class="group-name">Projects</span><span class="group-count">${projects.length}</span></div><div class="dash-projects">${projRows}</div></section>` : ''}`;
  }

  function renderEmpty() {
    const v = prefs.view;
    if (search) return `<div class="empty-state"><h3>No matches</h3><p>No tasks match “${esc(search)}”.</p></div>`;
    if (!projects.length && !tasks.length) return `
      <div class="empty-state">
        <h3>Welcome to your Task Board</h3>
        <p>Start by creating a project, then add tasks with due dates and reminders.</p>
        <button class="btn btn-primary" data-action="new-project">Create your first project</button>
      </div>`;
    const hiddenDone = hidingDone() ? viewTasks({ withDone: true }).filter(isDone).length : 0;
    if (hiddenDone) return `<div class="empty-state"><h3>All done here</h3>
      <p>${hiddenDone} completed task${hiddenDone === 1 ? ' is' : 's are'} hidden.</p>
      <button class="btn btn-ghost" data-action="show-done">Show completed</button></div>`;
    const msg = {
      today: ['You\'re all caught up', 'Nothing due today. Enjoy it.'],
      upcoming: ['Nothing scheduled', 'Tasks with future due dates show up here.'],
      overdue: ['No overdue tasks', 'Everything is on track.'],
      all: ['No tasks yet', 'Add a task to get started.'],
      completed: ['Nothing completed yet', 'Check off a task and it lands here.']
    }[v.id] || ['No tasks', ''];
    return `<div class="empty-state"><h3>${msg[0]}</h3><p>${msg[1]}</p>
      <button class="btn btn-primary" data-action="new-task">New task</button></div>`;
  }

  function renderGroup(g) {
    const collapsed = prefs.collapsed[g.key] ?? !!g.defaultCollapsed;
    const total = g.tasks.length;
    return `
    <section class="group ${collapsed ? 'collapsed' : ''} ${g.reorder ? 'reorderable' : ''}" data-group="${esc(g.key)}" data-group-project="${g.projectId ?? ''}"${g.categoryId !== undefined ? ` data-group-category="${esc(g.categoryId)}"` : ''} style="--gc:${esc(g.color)}">
      <div class="group-head">
        <button class="group-toggle" data-action="toggle-group" style="color:${esc(g.color)}" aria-label="Collapse group">${CARET_ICON}</button>
        <button class="group-name ${g.link ? 'link' : ''}" ${g.link ? `data-project="${g.projectId}"` : ''} style="color:${esc(g.color)}">${esc(g.name)}</button>
        <span class="group-count">${total} ${total === 1 ? 'task' : 'tasks'}</span>
        ${g.category ? `<button class="icon-btn sm group-more" data-action="cat-menu" data-cat="${esc(g.categoryId)}" aria-label="Category options">${DOTS_ICON}</button>` : g.renamable ? `<button class="icon-btn sm group-more" data-action="cat-menu" data-cat="" aria-label="Category options">${DOTS_ICON}</button>` : ''}
      </div>
      <div class="table-scroll"><div class="table">
        <div class="trow thead">
          <div class="bar" style="background:${esc(g.color)}"></div>
          <div class="c-check"></div>
          <div class="c-title">Task</div>
          <div>Status</div><div>Priority</div><div>Due date</div><div>Reminder</div><div></div>
        </div>
        ${g.canAdd ? `
        <div class="trow add-row">
          <div class="bar" style="background:${esc(g.color)};opacity:.5"></div>
          <div class="c-check"></div>
          <div class="c-title"><input data-add-project="${g.projectId ?? ''}"${g.categoryId !== undefined ? ` data-add-cat="${esc(g.categoryId)}"` : ''} placeholder="+ Add task" maxlength="200"></div>
          <div></div><div></div><div></div><div></div><div></div>
        </div>` : ''}
        ${g.tasks.map(t => renderRow(t, g)).join('')}
      </div></div>
    </section>`;
  }

  function renderRow(t, g) {
    const st = statusOf(t.status), pr = priorityOf(t.priority);
    const proj = projectOf(t.projectId);
    const showProj = g.projectId !== (t.projectId || null) && proj;
    const dueCls = isOverdue(t) ? 'overdue' : t.due === todayStr() && !isDone(t) ? 'today' : '';
    const hasRem = t.reminderAt && t.reminderMode !== 'none';
    const subs = subsOf(t);
    const subsOpen = subs.length ? !prefs.subsCollapsed[t.id] : addingSubFor === t.id;
    const subsDone = subs.filter(st => st.done).length;
    const cat = categoryOf(t), showCat = cat && g.categoryId !== cat.id;
    return `
    <div class="trow task ${isDone(t) ? 'done' : ''} ${subsOpen ? 'subs-open' : ''}" data-id="${t.id}">
      <div class="bar" style="background:${esc(g.color)}"></div>
      <div class="c-check">
        ${!isDone(t) ? `<button class="drag-handle" data-drag aria-label="${g.reorder ? 'Drag to reorder or onto a project (or focus and use arrow keys)' : 'Drag onto a project'}" title="${g.reorder ? 'Drag to reorder or onto a project' : 'Drag onto a project'}">${GRIP_ICON}</button>` : '<span class="drag-spacer"></span>'}
        <input type="checkbox" data-action="toggle-done" ${isDone(t) ? 'checked' : ''} aria-label="Mark complete">
      </div>
      <div class="c-title" data-action="open">
        ${subs.length
          ? `<button class="sub-caret" data-action="toggle-subs" aria-label="${subsOpen ? 'Hide' : 'Show'} subtasks" aria-expanded="${subsOpen}">${CARET_ICON}</button>`
          : '<span class="sub-caret-spacer"></span>'}
        <span class="t-text">${esc(t.title)}</span>
        ${subs.length ? `<button class="t-subs ${subsDone === subs.length ? 'all' : ''}" data-action="toggle-subs" title="Subtasks">${CHECKLIST_ICON}${subsDone}/${subs.length}</button>` : ''}
        ${t.notes ? `<span class="t-notes" title="Has notes">${NOTES_ICON}</span>` : ''}
        ${commentsOf(t).length ? `<span class="t-notes t-comments" title="${commentsOf(t).length} comment(s)">${NOTES_ICON}<b>${commentsOf(t).length}</b></span>` : ''}
        ${imagesOf(t).length ? `<span class="t-notes t-comments" title="${imagesOf(t).length} image(s)">${IMAGE_ICON}<b>${imagesOf(t).length}</b></span>` : ''}
        ${showProj ? `<span class="t-proj">${esc(proj.name)}</span>` : ''}
        ${showCat ? `<span class="t-cat" style="--cc:${esc(cat.color)}">${esc(cat.name)}</span>` : ''}
        <span class="t-open">Open</span>
      </div>
      <div><button class="pill" data-action="status" style="background:${st.color}">${labelHtml(st)}</button></div>
      <div><button class="pill ${pr.id ? '' : 'empty'}" data-action="priority" style="${pr.id ? `background:${pr.color}` : ''}">${pr.id ? labelHtml(pr) : ''}</button></div>
      <div class="c-due" data-action="due">
        <span class="due-label ${t.due ? dueCls : 'empty'}">${t.due ? esc(fmtDue(t)) : '—'}</span>
      </div>
      <div class="c-remind ${hasRem ? (t.reminded ? 'fired' : 'on') : ''}" data-action="open" title="${hasRem ? (t.reminded ? 'Reminder sent' : 'Reminder set') : 'Add reminder'}">
        ${hasRem ? `${BELL_ICON}<span>${esc(fmtReminder(t.reminderAt))}</span>` : '<span>—</span>'}
      </div>
      <div class="c-more"><button class="icon-btn sm" data-action="more" aria-label="More">${DOTS_ICON}</button></div>
    </div>
    ${subsOpen ? subs.map(st => `
    <div class="trow sub ${st.done ? 'done' : ''}" data-id="${t.id}" data-sub="${esc(st.id)}">
      <div class="bar" style="background:${esc(g.color)}"></div>
      <div class="c-check"></div>
      <div class="c-sub">
        <input type="checkbox" data-action="sub-toggle" ${st.done ? 'checked' : ''} aria-label="Mark subtask complete">
        <span class="s-text" data-action="sub-edit" title="Click to rename">${esc(st.title)}</span>
        <span class="s-notes ${st.notes ? '' : 'empty'}" data-action="sub-note" title="${st.notes ? esc(st.notes) : 'Add a note'}">${NOTES_ICON}<span>${st.notes ? linkify(st.notes) : 'Add note'}</span></span>
        <span class="s-due ${st.due ? (st.due < todayStr() && !st.done ? 'overdue' : st.due === todayStr() && !st.done ? 'today' : '') : 'empty'}" data-action="sub-due" title="Set due date">
          <span class="due-label">${st.due ? esc(fmtDue(st)) : '+ Due'}</span>
        </span>
        <button class="icon-btn sm s-del" data-action="sub-delete" aria-label="Delete subtask">${X_ICON}</button>
      </div>
    </div>`).join('') + `
    <div class="trow sub add-sub" data-id="${t.id}">
      <div class="bar" style="background:${esc(g.color)};opacity:.5"></div>
      <div class="c-check"></div>
      <div class="c-sub"><input data-add-sub="${t.id}" placeholder="+ Add subtask" maxlength="200"></div>
    </div>` : ''}`;
  }

  const statusMenuButton = id => `<button class="col-more" data-action="status-menu" data-status-id="${id}" aria-label="Status options">${DOTS_ICON}</button>`;
  const newestFirst = () => prefs.boardSort !== 'manual';
  const byNewest = (a, b) => (b.createdAt || b.order || 0) - (a.createdAt || a.order || 0);
  function renderBoard(list) {
    if (!list.length && !projects.length) return renderEmpty();
    const v = prefs.view;
    // A project with categories can show them as columns, mirroring the table's groups
    const hasCats = v.kind === 'project' && !isParent(v.id) && catsOf(projectOf(v.id)).length > 0;
    const byCat = hasCats && prefs.boardBy !== 'status';
    const sortBtn = `<button class="board-sort ${newestFirst() ? 'sel' : ''}" data-action="board-sort" aria-pressed="${newestFirst()}" title="Show the most recently created tasks at the top of each column">Newest first</button>`;
    const picker = `<div class="board-by" role="group" aria-label="Kanban options">${hasCats ? `Columns:
      ${[['category', 'Category'], ['status', 'Status']].map(([id, label]) => {
        const on = byCat === (id === 'category');
        return `<button class="${on ? 'sel' : ''}" data-action="board-by" data-by="${id}" aria-pressed="${on}">${label}</button>`;
      }).join('')}<span class="board-by-gap"></span>` : ''}Sort: ${sortBtn}</div>`;
    const addCol = v.kind === 'project' && !isParent(v.id) && !search
      ? `<div class="board-add-cat"><input data-add-category="${v.id}" placeholder="+ Add category" maxlength="60" aria-label="New category name"></div>` : '';
    if (byCat) return picker + `<div class="board">${buildGroups(list).map(g => (newestFirst() && g.tasks.sort(byNewest), g)).map(g => `
      <div class="column" ${g.done ? 'data-status="done"' : g.categoryId !== undefined ? `data-category="${esc(g.categoryId)}"` : ''}>
        <div class="column-head" style="background:${esc(g.color)}">${g.category && !search ? `<button class="col-grip" data-col-drag aria-label="Drag to reorder ${esc(g.name)} (or use left and right arrow keys)">${GRIP_ICON}</button>` : ''}<span class="col-name">${esc(g.name)}</span><span>${g.tasks.length}</span>${g.category ? `<button class="col-more" data-action="cat-menu" data-cat="${esc(g.categoryId)}" aria-label="Category options">${DOTS_ICON}</button>` : g.renamable ? `<button class="col-more" data-action="cat-menu" data-cat="" aria-label="Category options">${DOTS_ICON}</button>` : g.done ? statusMenuButton('done') : ''}</div>
        ${g.canAdd ? `<div class="column-add"><input data-add-project="${g.projectId}" data-add-cat="${esc(g.categoryId)}" placeholder="+ Add task" maxlength="200"></div>` : ''}
        <div class="column-body">${g.tasks.map(t => renderCard(t, true)).join('')}</div>
      </div>`).join('')}${addCol}</div>`;
    return picker + `<div class="board">${STATUSES.map(s => {
      const col = list.filter(t => (t.status || 'todo') === s.id).sort(newestFirst() ? byNewest : s.id === 'done' ? sortDone : sortOpen);
      return `
      <div class="column" data-status="${s.id}">
        <div class="column-head" style="background:${s.color}"><span class="col-name">${labelHtml(s)}</span><span>${col.length}</span>${statusMenuButton(s.id)}</div>
        ${v.id !== 'completed' || v.kind === 'project' ? `<div class="column-add"><input data-add-status="${s.id}" placeholder="+ Add task" maxlength="200"></div>` : ''}
        <div class="column-body">${col.map(t => renderCard(t)).join('')}${s.id === 'done' && hidingDone() ? `<div class="col-hidden">Completed tasks hidden<br><button class="link-btn" data-action="show-done">Show them</button></div>` : ''}</div>
      </div>`;
    }).join('')}${addCol}</div>`;
  }

  /* ── Calendar ──
     Ignores the Today/Upcoming/Overdue filters so every dated task shows up;
     a project view still narrows it to that project. */
  function calendarTasks(opts = {}) {
    const v = prefs.view;
    let list = tasks.filter(t => t.due && !(hidingDone() && !opts.withDone && isDone(t)));
    if (v.kind === 'project') { const ids = subtreeIds(v.id); list = list.filter(t => ids.has(t.projectId)); }
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(t => t.title.toLowerCase().includes(q) || (t.notes || '').toLowerCase().includes(q) ||
        commentsOf(t).some(c => c.text.toLowerCase().includes(q)));
    }
    return list;
  }
  function renderCalendar() {
    const byDay = {};
    calendarTasks().forEach(t => (byDay[t.due] ||= []).push(t));
    Object.values(byDay).forEach(l => l.sort((a, b) => (isDone(a) - isDone(b)) || sortOpen(a, b)));

    const [y, m] = calMonth.split('-').map(Number);
    const first = new Date(y, m - 1, 1);
    const start = new Date(y, m - 1, 1 - first.getDay());   // weeks start Sunday
    const weeks = Math.ceil((first.getDay() + new Date(y, m, 0).getDate()) / 7);
    const today = todayStr();
    const dows = [...Array(7)].map((_, i) => new Date(2026, 0, 4 + i).toLocaleDateString(undefined, { weekday: 'short' }));

    let cells = '';
    for (let i = 0; i < weeks * 7; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const ds = ymd(d), list = byDay[ds] || [];
      const open = list.filter(t => !isDone(t));
      const late = ds < today && open.length;
      cells += `
      <button class="cal-day ${d.getMonth() !== m - 1 ? 'other' : ''} ${ds === today ? 'today' : ''} ${ds === calSelected ? 'sel' : ''}"
        data-action="cal-day" data-date="${ds}" aria-label="${d.toDateString()}, ${list.length} due">
        <span class="cal-num">${d.getDate()}</span>
        ${list.length ? `<span class="cal-badge ${late ? 'late' : ''}">${open.length || '✓'}</span>` : ''}
        <span class="cal-chips">
          ${list.slice(0, 3).map(t => {
            const p = projectOf(t.projectId);
            return `<span class="cal-chip ${isDone(t) ? 'done' : ''} ${isOverdue(t) ? 'late' : ''}" style="--cc:${p ? esc(p.color) : '#9aadbd'}">${esc(t.title)}</span>`;
          }).join('')}
          ${list.length > 3 ? `<span class="cal-more">+${list.length - 3} more</span>` : ''}
        </span>
      </button>`;
    }
    return `
    <div class="calendar">
      <div class="cal-main">
        <div class="cal-head">
          <button class="icon-btn" data-action="cal-prev" aria-label="Previous month"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M15 6l-6 6 6 6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
          <h3>${first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h3>
          <button class="icon-btn" data-action="cal-next" aria-label="Next month"><svg viewBox="0 0 24 24" width="18" height="18"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
          <button class="btn btn-ghost" data-action="cal-today">Today</button>
        </div>
        <div class="cal-grid">
          ${dows.map(w => `<div class="cal-dow">${w}</div>`).join('')}
          ${cells}
        </div>
      </div>
      ${renderDayPanel(byDay[calSelected] || [])}
    </div>`;
  }
  function renderDayPanel(list) {
    const d = parseDate(calSelected), today = todayStr();
    const rel = calSelected === today ? 'Today' : calSelected === addDays(today, 1) ? 'Tomorrow' : calSelected === addDays(today, -1) ? 'Yesterday' : '';
    return `
    <aside class="day-panel">
      <div class="day-head">
        <div class="day-rel">${rel}</div>
        <h3>${d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}</h3>
        <div class="day-count">${list.length ? `${list.filter(t => !isDone(t)).length} open · ${list.filter(isDone).length} done` : 'Nothing due'}</div>
      </div>
      <input class="day-add" data-add-date="${calSelected}" placeholder="+ Add task on this day" maxlength="200">
      <ul class="day-list">
        ${list.map(t => {
          const st = statusOf(t.status), p = projectOf(t.projectId), subs = subsOf(t);
          return `
          <li class="day-item ${isDone(t) ? 'done' : ''}" data-id="${t.id}" style="--cc:${p ? esc(p.color) : '#9aadbd'}">
            <input type="checkbox" data-action="toggle-done" ${isDone(t) ? 'checked' : ''} aria-label="Mark complete">
            <div class="day-body" data-action="open">
              <div class="day-title">${esc(t.title)}</div>
              <div class="day-meta">
                ${p ? `<span><i class="proj-dot" style="background:${esc(p.color)}"></i>${esc(p.name)}${categoryOf(t) ? ` · ${esc(categoryOf(t).name)}` : ''}</span>` : ''}
                ${t.dueTime ? `<span>${fmtTime(t.dueTime)}</span>` : ''}
                ${subs.length ? `<span>${CHECKLIST_ICON}${subs.filter(x => x.done).length}/${subs.length}</span>` : ''}
                ${t.reminderAt && !t.reminded ? `<span>${BELL_ICON}</span>` : ''}
              </div>
            </div>
            <button class="mini-pill status-chip" data-action="status" style="background:${st.color}">${labelHtml(st)}</button>
          </li>`;
        }).join('')}
      </ul>
    </aside>`;
  }
  function shiftMonth(n) {
    const [y, m] = calMonth.split('-').map(Number);
    const d = new Date(y, m - 1 + n, 1);
    calMonth = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    renderBody();
  }

  function renderCard(t, byCat) {
    const st = statusOf(t.status);
    const proj = projectOf(t.projectId), pr = priorityOf(t.priority);
    const dueCls = isOverdue(t) ? 'overdue' : t.due === todayStr() && !isDone(t) ? 'today' : '';
    return `
    <div class="card ${isDone(t) ? 'done' : ''}" draggable="true" data-id="${t.id}" data-action="open" style="--card-color:${proj ? esc(proj.color) : 'transparent'}">
      <div class="card-head">
        <label class="card-check" data-action="card-check"><input type="checkbox" data-action="toggle-done" ${isDone(t) ? 'checked' : ''} aria-label="Mark complete"></label>
        <div class="card-title">${esc(t.title)}</div>
      </div>
      <div class="card-meta">
        ${proj && prefs.view.kind !== 'project' ? `<span>${esc(proj.name)}</span>` : ''}
        ${byCat && st.id !== 'todo' && st.id !== 'done' ? `<span class="mini-pill" style="background:${st.color}">${labelHtml(st)}</span>` : ''}
        ${!byCat && categoryOf(t) ? `<span class="t-cat" style="--cc:${esc(categoryOf(t).color)}">${esc(categoryOf(t).name)}</span>` : ''}
        ${t.due ? `<span class="due-label ${dueCls}">${esc(fmtDue(t))}</span>` : ''}
        ${pr.id ? `<span class="mini-pill" style="background:${pr.color}">${labelHtml(pr)}</span>` : ''}
        ${t.reminderAt && !t.reminded ? `<span title="Reminder ${esc(fmtReminder(t.reminderAt))}">${BELL_ICON}</span>` : ''}
        ${t.notes ? `<span>${NOTES_ICON}</span>` : ''}
        ${imagesOf(t).length ? `<span title="${imagesOf(t).length} image(s)">${IMAGE_ICON}</span>` : ''}
        ${subsOf(t).length ? `<span class="card-subs" title="Subtasks">${CHECKLIST_ICON}${subsOf(t).filter(st => st.done).length}/${subsOf(t).length}</span>` : ''}
      </div>
      ${urlsIn(t.notes).length ? `<div class="card-links">${urlsIn(t.notes).slice(0, 3).map(u => `<a class="auto-link" href="${esc(/^www\./i.test(u) ? 'https://' + u : u.replace(/&amp;/g, '&'))}" target="_blank" rel="noopener noreferrer" draggable="false" title="${esc(u)}">${esc(u.replace(/^(https?:\/\/)?(www\.)?/i, ''))}</a>`).join('')}${urlsIn(t.notes).length > 3 ? `<span class="muted">+${urlsIn(t.notes).length - 3} more</span>` : ''}</div>` : ''}
      ${subsOf(t).length ? `<div class="card-progress"><span style="width:${subsOf(t).filter(st => st.done).length / subsOf(t).length * 100}%"></span></div>` : ''}
    </div>`;
  }

  /* ── Pop menu (status / priority / row actions) ── */
  function openMenu(anchor, html, onPick) {
    const menu = $('#popMenu');
    menu.innerHTML = html;
    menu.hidden = false;
    const r = anchor.getBoundingClientRect();
    const mw = menu.offsetWidth, mh = menu.offsetHeight;
    let left = r.left + r.width / 2 - mw / 2;
    left = Math.max(8, Math.min(left, window.innerWidth - mw - 8));
    let top = r.bottom + 6;
    if (top + mh > window.innerHeight - 8) top = r.top - mh - 6;
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
    menu.onclick = e => {
      const b = e.target.closest('[data-val]');
      if (!b) return;
      closeMenu();
      onPick(b.dataset.val);
    };
  }
  function closeMenu() { $('#popMenu').hidden = true; }
  const optList = (opts, cur) => opts.map(o =>
    `<button class="pop-opt ${o.color ? '' : 'none'}" data-val="${o.id}" style="${o.color ? `background:${o.color}` : ''}">${o.id === cur ? '✓ ' : ''}${labelHtml(o)}</button>`).join('');

  /* ── Event wiring ── */
  document.addEventListener('click', e => {
    if (!$('#popMenu').hidden && !e.target.closest('#popMenu') && !e.target.closest('[data-action="status"],[data-action="priority"],[data-action="due"],[data-action="more"],[data-action="cat-menu"],[data-action="status-menu"]')) closeMenu();
  });

  $('#authSignIn').addEventListener('click', signIn);
  $('#landingSignIn').addEventListener('click', signIn);
  $('#authSignOut').addEventListener('click', () => {
    if (confirm('Sign out of Task Board?')) auth.signOut().then(() => toast('Signed out'));
  });
  $('#menuBtn').addEventListener('click', () => document.body.classList.toggle('side-open'));
  $('#scrim').addEventListener('click', () => document.body.classList.remove('side-open'));

  /* The in-list filter (`search`) is set from the Search box ("Show matches in this list") and cleared from the filter bar */
  function setFilter(q) {
    search = (q || '').trim();
    renderHeader(); renderBody();
  }
  $('#searchWrap').addEventListener('click', () => openJump());

  /* ── Drag & drop projects in the sidebar: drop on the top/bottom edge of a row to reorder,
     or on its middle to nest underneath it as a sub-project ── */
  let dragProj = null;
  const nav = $('#projectNav');
  const clearNavMarks = () => $$('.drop-before,.drop-after,.drop-into', nav).forEach(el => el.classList.remove('drop-before', 'drop-after', 'drop-into'));
  function dropZone(e, row) {
    const r = row.getBoundingClientRect(), y = (e.clientY - r.top) / r.height;
    return y < 0.28 ? 'before' : y > 0.72 ? 'after' : 'into';
  }
  function clearDropMarks() { $$('.drop-before,.drop-after,.drop-into,.dragging', nav).forEach(el => el.classList.remove('drop-before', 'drop-after', 'drop-into', 'dragging')); }
  nav.addEventListener('dragstart', e => {
    const row = e.target.closest('[data-project]'); if (!row) return;
    dragProj = row.dataset.project;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragProj);
    setTimeout(() => row.classList.add('dragging'), 0);
  });
  nav.addEventListener('dragover', e => {
    if (!dragProj && dragId) {   // a Kanban card
      const row = e.target.closest('[data-project]');
      clearNavMarks();
      if (row) { e.preventDefault(); row.classList.add('drop-into'); }
      return;
    }
    if (!dragProj) return;
    const row = e.target.closest('[data-project]');
    $$('.drop-before,.drop-after,.drop-into', nav).forEach(el => el.classList.remove('drop-before', 'drop-after', 'drop-into'));
    if (!row || row.dataset.project === dragProj || isUnder(row.dataset.project, dragProj)) return;   // not onto itself or its own descendants
    e.preventDefault();
    row.classList.add('drop-' + dropZone(e, row));
  });
  nav.addEventListener('dragleave', e => { if (!nav.contains(e.relatedTarget)) $$('.drop-before,.drop-after,.drop-into', nav).forEach(el => el.classList.remove('drop-before', 'drop-after', 'drop-into')); });
  nav.addEventListener('dragend', () => { dragProj = null; clearDropMarks(); });
  nav.addEventListener('drop', e => {
    const row = e.target.closest('[data-project]');
    if (!dragProj && dragId && row) {
      e.preventDefault();
      const t = tasks.find(x => x.id === dragId);
      dragId = null; clearNavMarks();
      if (t) moveTaskToProject(t, row.dataset.project);
      return;
    }
    if (!dragProj || !row) return;
    e.preventDefault();
    const zone = dropZone(e, row), target = projectOf(row.dataset.project), moved = projectOf(dragProj);
    dragProj = null; clearDropMarks();
    if (!target || !moved || target === moved || isUnder(target.id, moved.id)) return;
    moveProject(moved, target, zone);
  });
  function moveProject(moved, target, zone) {
    const newParent = zone === 'into' ? target.id : (target.parentId || null);
    const sibs = childrenOf(newParent || null).filter(p => p !== moved);
    let idx = zone === 'into' ? sibs.length : sibs.indexOf(target) + (zone === 'after' ? 1 : 0);
    sibs.splice(idx, 0, moved);
    const batch = db.batch(); let n = 0; const undo = [];
    sibs.forEach((p, i) => {
      if (p.order === i && (p.parentId || null) === (newParent || null)) return;
      undo.push([p, p.order, p.parentId]);
      p.order = i; p.parentId = newParent || null;
      batch.update(projCol().doc(p.id), { order: i, parentId: newParent || null, updatedAt: Date.now() }); n++;
    });
    if (zone === 'into') { delete prefs.projCollapsed[target.id]; savePrefs(); }
    projects = orderTree(projects);
    render();
    if (n) batch.commit().catch(e => {   // not saved: put everything back as it was
      undo.forEach(([p, o, par]) => { p.order = o; p.parentId = par; });
      projects = orderTree(projects); render(); fail(e);
    });
  }

  $('#sidebar').addEventListener('click', e => {
    const caret = e.target.closest('[data-caret]'), addSub = e.target.closest('[data-addsub]');
    if (caret) {
      const id = caret.dataset.caret;
      if (prefs.projCollapsed[id]) delete prefs.projCollapsed[id]; else prefs.projCollapsed[id] = true;
      savePrefs(); renderSidebar(); return;
    }
    if (addSub) return openProjectModal(null, addSub.dataset.addsub);
    const s = e.target.closest('[data-smart]'), p = e.target.closest('[data-project]');
    if (s) setView({ kind: 'smart', id: s.dataset.smart });
    else if (p) setView({ kind: 'project', id: p.dataset.project });
  });
  $('#brandHome').addEventListener('click', e => {
    e.preventDefault();
    if (!$('#app').hidden) setView({ kind: 'smart', id: 'dashboard' });
  });
  function setView(v, fromHistory) {
    document.body.classList.remove('side-open');
    if (!fromHistory) {
      // Every view change is its own history entry, so Back returns to the page you came from
      const same = prefs.view.kind === v.kind && prefs.view.id === v.id;
      if (!same) history.pushState({ view: v }, '');
      navState = history.state;
    }
    if (prefs.view.kind !== v.kind || prefs.view.id !== v.id) search = '';   // a list filter belongs to the list it was set on
    prefs.view = v; savePrefs();
    render();
    window.scrollTo(0, 0);
  }

  /* ── Back navigation (browser back, Android back gesture, edge swipe) ──
     Each view change is a history entry. Back first closes whatever is open
     (menu, dialog, drawer, sidebar), then steps to the previous view. */
  history.replaceState({ view: prefs.view }, '');
  function closeTransient() {
    let closed = false;
    const dlg = document.querySelector('dialog[open]');
    if (dlg) { dlg.close(); closed = true; }
    if (!$('#popMenu').hidden) { closeMenu(); closed = true; }
    if ($('#drawer').classList.contains('open')) { closeDrawer(); closed = true; }
    if (document.body.classList.contains('side-open')) { document.body.classList.remove('side-open'); closed = true; }
    return closed;
  }
  let navState = history.state;
  window.addEventListener('popstate', e => {
    if (closeTransient()) {
      // Back only dismissed an overlay: stay on the current view
      history.pushState(navState, '');
      return;
    }
    navState = e.state;
    const v = e.state && e.state.view;
    if (v && (v.kind !== prefs.view.kind || v.id !== prefs.view.id)) setView(v, true);
  });
  // Swipe right from the left screen edge = back (for installed/standalone use, where there is no browser gesture)
  (() => {
    let sx = 0, sy = 0, tracking = false;
    document.addEventListener('touchstart', e => {
      const t = e.touches[0];
      tracking = e.touches.length === 1 && t.clientX <= 40 && !e.target.closest('[data-col-drag]');
      sx = t.clientX; sy = t.clientY;
    }, { passive: true });
    document.addEventListener('touchend', e => {
      if (!tracking) return;
      tracking = false;
      const t = e.changedTouches[0], dx = t.clientX - sx, dy = Math.abs(t.clientY - sy);
      if (dx > 60 && dx > dy * 1.5) { if (!closeTransient()) history.back(); }
    }, { passive: true });
    document.addEventListener('touchcancel', () => { tracking = false; }, { passive: true });
  })();

  $$('.tab').forEach(tb => tb.addEventListener('click', () => {
    const mode = tb.dataset.mode, v = prefs.view;
    if (v.kind === 'project') {
      const p = projectOf(v.id);
      if (p && (p.layout || 'table') !== mode) {
        p.layout = mode;   // local copy, so the switch is instant
        projCol().doc(p.id).update({ layout: mode }).catch(fail);
      }
      if (prefs.cascade) cascadeLayout(mode);
    } else { prefs.mode = mode; savePrefs(); }
    renderHeader(); renderBody();
  }));
  /* "Apply to all projects": push one layout (table / kanban / calendar) onto every project at once. */
  function cascadeLayout(mode, announce) {
    const todo = projects.filter(p => (p.layout || 'table') !== mode);
    if (!todo.length) return;
    const batch = db.batch();
    todo.forEach(p => { p.layout = mode; batch.update(projCol().doc(p.id), { layout: mode }); });
    batch.commit().catch(fail);
    if (announce) toast(`${LAYOUT_NAMES[mode] || mode} layout applied to ${todo.length} other project${todo.length === 1 ? '' : 's'}`);
  }
  const LAYOUT_NAMES = { table: 'Table', board: 'Kanban', calendar: 'Calendar' };
  $('#cascadeBtn').addEventListener('click', () => {
    prefs.cascade = !prefs.cascade; savePrefs();
    if (prefs.cascade) cascadeLayout(currentMode(), true);
    renderHeader();
  });
  $('#settingsBtn').addEventListener('click', () => {
    $('#setCascade').checked = !!prefs.cascade;
    $('#settingsModal').showModal();
  });
  $('#setCascade').addEventListener('change', e => {
    prefs.cascade = e.target.checked; savePrefs();
    renderHeader();
  });
  function setHideDone(on) {
    prefs.hideDone = on; savePrefs();
    renderHeader(); renderBody();
  }
  $('#hideDoneBtn').addEventListener('click', () => setHideDone(!prefs.hideDone));
  $('#addProjectBtn').addEventListener('click', () => openProjectModal(null));
  $('#editProjectBtn').addEventListener('click', () => openProjectModal(prefs.view.id));

  const body = $('#mainBody');
  body.addEventListener('click', e => {
    if (e.target.closest("a.auto-link")) return;   // let real links open instead of triggering row actions
    const actEl = e.target.closest('[data-action]');
    const projLink = e.target.closest('.group-name[data-project]');
    if (projLink) { setView({ kind: 'project', id: projLink.dataset.project }); return; }
    if (!actEl) return;
    const action = actEl.dataset.action;
    if (action === 'new-project') return openProjectModal(null);
    if (action === 'new-task') return openDrawer(null);
    if (action === 'show-done') return setHideDone(false);
    if (action === 'board-sort') { prefs.boardSort = newestFirst() ? 'manual' : 'newest'; savePrefs(); return renderBody(); }
    if (action === 'board-by') { prefs.boardBy = actEl.dataset.by; savePrefs(); return renderBody(); }
    if (action === 'cal-prev') return shiftMonth(-1);
    if (action === 'cal-next') return shiftMonth(1);
    if (action === 'cal-today') { calSelected = todayStr(); calMonth = calSelected.slice(0, 7); return renderBody(); }
    if (action === 'cal-day') {
      calSelected = actEl.dataset.date;
      if (calSelected.slice(0, 7) !== calMonth) calMonth = calSelected.slice(0, 7);
      renderBody();
      if (window.innerWidth <= 860) $('.day-panel', body)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (action === 'goto') return setView({ kind: actEl.dataset.kind, id: actEl.dataset.id });
    if (action === 'add-subproject') return openProjectModal(null, actEl.dataset.id);
    if (action === 'cat-menu') return openCategoryMenu(actEl);
    if (action === 'status-menu') return openStatusMenu(actEl);
    if (action === 'toggle-group') {
      const g = actEl.closest('.group'), key = g.dataset.group;
      const now = !g.classList.contains('collapsed');
      g.classList.toggle('collapsed', now);
      prefs.collapsed[key] = now; savePrefs();
      return;
    }
    const row = actEl.closest('[data-id]');
    const t = row && tasks.find(x => x.id === row.dataset.id);
    if (!t) return;
    const subId = actEl.closest('[data-sub]')?.dataset.sub;
    switch (action) {
      case 'toggle-subs':
        e.stopPropagation();
        prefs.subsCollapsed[t.id] = !prefs.subsCollapsed[t.id];
        if (!prefs.subsCollapsed[t.id]) delete prefs.subsCollapsed[t.id];
        savePrefs(); renderBody(); return;
      case 'sub-toggle': toggleSubtask(t, subId); return;
      case 'sub-delete': removeSubtask(t, subId); return;
      case 'sub-edit': startSubRename(actEl, t, subId); return;
      case 'sub-note': startSubNoteEdit(actEl, t, subId); return;
      case 'sub-due': {
        const cur = subsOf(t).find(st => st.id === subId)?.due || '';
        openDueMenu(actEl, cur, val => mutateSubtasks(t, setSub(subId, { due: val || null })));
        return;
      }
      case 'toggle-done': toggleDone(t); break;
      case 'open': openDrawer(t.id); break;
      case 'status':
        openMenu(actEl, optList(STATUSES, t.status), val => setStatus(t, val)); break;
      case 'priority':
        openMenu(actEl, optList(PRIORITIES, t.priority || ''), val => updateTask(t.id, { priority: val })); break;
      case 'due': openDueMenu(actEl, t.due || '', val => setDue(t, val)); break;
      case 'more':
        openMenu(actEl, `
          <button class="pop-item" data-val="edit">Edit task</button>
          <button class="pop-item" data-val="add-sub">Add subtask</button>
          <button class="pop-item" data-val="dup">Duplicate</button>
          ${t.due ? '<button class="pop-item" data-val="clear-due">Clear due date</button>' : ''}
          <button class="pop-item danger" data-val="delete">Delete</button>`, val => {
          if (val === 'edit') openDrawer(t.id);
          if (val === 'add-sub') {
            if (subsOf(t).length) delete prefs.subsCollapsed[t.id], savePrefs();
            else addingSubFor = t.id;
            renderBody();
            $(`[data-add-sub="${t.id}"]`, body)?.focus();
          }
          if (val === 'dup') { const { id, ...d } = t; createTask({ ...d, title: d.title + ' (copy)', status: 'todo', completedAt: null, reminded: false, createdAt: Date.now(), order: null, subtasks: subsOf(t).map(st => ({ ...st, id: newSubId(), done: false })) }); }
          if (val === 'clear-due') setDue(t, '');
          if (val === 'delete') deleteTask(t.id);
        });
        break;
    }
  });
  function startSubRename(span, t, subId) {
    const inp = document.createElement('input');
    inp.className = 's-edit'; inp.value = span.textContent; inp.maxLength = 200;
    span.replaceWith(inp);
    inp.focus(); inp.select();
    let done = false;
    const finish = save => {
      if (done) return; done = true;
      const v = inp.value.trim();
      if (save && v !== span.textContent) renameSubtask(t, subId, v);
      else inp.replaceWith(span);
    };
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      if (e.key === 'Escape') { e.stopPropagation(); finish(false); }
    });
    inp.addEventListener('blur', () => finish(true));
  }
  /* Category group menu: rename, color, reorder, delete */
  function openCategoryMenu(btn) {
    const p = projectOf(prefs.view.id), cats = catsOf(p);
    if (p && btn.dataset.cat === '') return openMenu(btn, '<button class="pop-item" data-val="rename">Rename</button>', () =>
      startHeaderRename(btn.closest('.group, .column'), 'To Do', UNCAT_COLOR, name => nameUncategorized(p, name)));
    const i = cats.findIndex(c => c.id === btn.dataset.cat);
    if (!p || i < 0) return;
    const c = cats[i];
    openMenu(btn, `
      <button class="pop-item" data-val="rename">Rename</button>
      <div class="pop-swatches">${PROJECT_COLORS.map(col =>
        `<button class="swatch sm ${col === c.color ? 'sel' : ''}" data-val="color:${col}" style="background:${col}" aria-label="Color ${col}"></button>`).join('')}</div>
      ${i > 0 ? `<button class="pop-item" data-val="up">Move ${btn.closest('.column') ? 'left' : 'up'}</button>` : ''}
      ${i < cats.length - 1 ? `<button class="pop-item" data-val="down">Move ${btn.closest('.column') ? 'right' : 'down'}</button>` : ''}
      <button class="pop-item danger" data-val="delete">Delete category</button>`, val => {
      const next = cats.map(x => ({ ...x }));
      if (val === 'rename') return startHeaderRename(btn.closest('.group, .column'), c.name, c.color,
        name => saveCategories(p, catsOf(p).map(x => x.id === c.id ? { ...x, name } : x)));
      if (val.startsWith('color:')) next[i].color = val.slice(6);
      if (val === 'up' || val === 'down') { const j = val === 'up' ? i - 1 : i + 1; [next[i], next[j]] = [next[j], next[i]]; }
      if (val === 'delete') {
        const n = tasks.filter(t => t.projectId === p.id && t.categoryId === c.id).length;
        if (n && !confirm(`Delete category "${c.name}"?\n\nIts ${n} task${n === 1 ? '' : 's'} will move to To Do.`)) return;
        next.splice(i, 1);
      }
      saveCategories(p, next);
      renderBody();
    });
  }
  function openStatusMenu(btn) {
    const s = statusOf(btn.dataset.statusId);
    openMenu(btn, `
      <button class="pop-item" data-val="rename">Rename</button>
      <div class="pop-swatches">${PROJECT_COLORS.map(col =>
        `<button class="swatch sm ${col === s.color ? 'sel' : ''}" data-val="color:${col}" style="background:${col}" aria-label="Color ${col}"></button>`).join('')}</div>
      ${customStatuses[s.id] ? '<button class="pop-item" data-val="reset">Reset to default</button>' : ''}`, val => {
      if (val === 'rename') return startHeaderRename(btn.closest('.column'), s.label, s.color, label => saveStatus(s.id, { label }));
      saveStatus(s.id, val === 'reset' ? null : { color: val.slice(6) });
    });
  }
  function startHeaderRename(headerOwner, current, color, onSave) {
    const nameEl = $('.group-name, .col-name', headerOwner);
    const inp = document.createElement('input');
    inp.className = 'group-name-edit'; inp.value = current; inp.maxLength = 60;
    inp.style.color = color;
    nameEl.replaceWith(inp);
    inp.focus(); inp.select();
    let done = false;
    const finish = save => {
      if (done) return; done = true;
      const v = inp.value.trim();
      if (save && v && v !== current) onSave(v);
      renderBody();
    };
    inp.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      if (e.key === 'Escape') { e.stopPropagation(); finish(false); }
    });
    inp.addEventListener('blur', () => finish(true));
  }
  body.addEventListener('focusout', e => {
    if (e.target.matches('[data-add-sub]') && !e.target.value.trim() && addingSubFor === e.target.dataset.addSub) {
      addingSubFor = null;
      setTimeout(renderBody, 0);
    }
  });

  function openDueMenu(anchor, cur, onSet) {
    const today = todayStr();
    openMenu(anchor, `
      <button class="pop-item" data-val="${today}">Today</button>
      <button class="pop-item" data-val="${addDays(today, 1)}">Tomorrow</button>
      <button class="pop-item" data-val="${addDays(today, 7)}">Next week</button>
      <div class="pop-date"><input type="date" id="popDue" value="${esc(cur)}" aria-label="Pick a date"><button class="pop-item" data-val="__pick">Set</button></div>
      ${cur ? '<button class="pop-item" data-val="">Clear</button>' : ''}`, val => {
      if (val === '__pick') val = $('#popDue').value;
      if (val !== cur) onSet(val);
    });
  }
  body.addEventListener('keydown', e => {
    const inp = e.target;
    if (e.key === 'Enter' && inp.matches('[data-add-date]')) {
      const title = inp.value.trim(); if (!title) return;
      const v = prefs.view;
      createTask({ title, due: inp.dataset.addDate, projectId: v.kind === 'project' ? v.id : null });
      inp.value = '';
      return;
    }
    if (e.key === 'Enter' && inp.matches('[data-add-category]')) {
      const p = projectOf(inp.dataset.addCategory), name = inp.value.trim();
      if (!p || !name) return;
      inp.value = '';
      const c = addCategory(p, name);
      if (inp.closest('.board')) { prefs.boardBy = 'category'; savePrefs(); }   // show the new column
      renderBody();
      $(`[data-add-cat="${c.id}"]`, body)?.focus();   // ready to add its first task
      return;
    }
    if (e.key === 'Enter' && inp.matches('[data-add-sub]')) {
      const t = tasks.find(x => x.id === inp.dataset.addSub), title = inp.value.trim();
      if (!t || !title) return;
      addingSubFor = null;
      delete prefs.subsCollapsed[t.id];
      inp.value = '';
      addSubtask(t, title);
      renderBody();
      return;
    }
    if (e.key !== 'Enter' || !(inp.matches('[data-add-project]') || inp.matches('[data-add-status]'))) return;
    const title = inp.value.trim();
    if (!title) return;
    const v = prefs.view;
    const data = { title };
    if (inp.matches('[data-add-project]')) {
      data.projectId = inp.dataset.addProject || null;
      if (inp.dataset.addCat) data.categoryId = inp.dataset.addCat;
    }
    else {
      data.status = inp.dataset.addStatus;
      if (data.status === 'done') data.completedAt = Date.now();
      if (v.kind === 'project') data.projectId = v.id;
    }
    if (v.kind === 'smart' && (v.id === 'today' || v.id === 'overdue')) data.due = todayStr();
    if (v.kind === 'smart' && v.id === 'upcoming') data.due = addDays(todayStr(), 1);
    createTask(data);
    inp.value = '';
  });

  /* ── Table row reordering ──
     Pointer events (not HTML5 drag) so it also works on touch screens.
     Order values are spaced numbers; a drop takes the midpoint of its new neighbours,
     and a group is renumbered only when two neighbours get too close. */
  function groupTaskIds(groupEl, exceptId) {
    return $$('.trow.task', groupEl).map(r => r.dataset.id).filter(id => id !== exceptId);
  }
  function moveTask(t, groupEl, index) {
    const ids = groupTaskIds(groupEl, t.id);
    const list = ids.map(id => tasks.find(x => x.id === id)).filter(x => x && !isDone(x));
    index = Math.max(0, Math.min(index, list.length));
    const before = list[index - 1], after = list[index];
    let order;
    if (before && after) order = (orderOf(before) + orderOf(after)) / 2;
    else if (before) order = orderOf(before) + 1024;
    else if (after) order = orderOf(after) - 1024;
    else order = Date.now();
    const patch = { order };
    const target = groupEl.dataset.groupProject || null, targetCat = groupEl.dataset.groupCategory;
    if (prefs.view.kind !== 'project' && (t.projectId || null) !== target) { patch.projectId = target; patch.categoryId = ''; }
    if (targetCat !== undefined && (t.categoryId || '') !== targetCat) patch.categoryId = targetCat;

    const tooClose = before && after && Math.abs(orderOf(after) - orderOf(before)) < 1e-6;
    if (tooClose) {
      const seq = [...list]; seq.splice(index, 0, t);
      const batch = db.batch();
      seq.forEach((x, i) => {
        x.order = (i + 1) * 1024;
        batch.update(taskCol().doc(x.id), x === t ? { ...patch, order: x.order, updatedAt: Date.now() } : { order: x.order, updatedAt: Date.now() });
      });
      Object.assign(t, patch, { order: t.order });
      batch.commit().catch(fail);
    } else {
      Object.assign(t, patch);   // optimistic, so the row lands without waiting for the snapshot
      updateTask(t.id, patch);
    }
    if (patch.projectId !== undefined) {
      const p = projectOf(patch.projectId);
      toast(`Moved to ${p ? p.name : 'No project'}`);
    } else if (patch.categoryId !== undefined) {
      toast(`Moved to ${categoryOf(t)?.name || 'To Do'}`);
    }
  }

  function clearDropMarks() { $$('.drop-before, .drop-after, .drop-into', body).forEach(el => el.classList.remove('drop-before', 'drop-after', 'drop-into')); }

  /* Dropping a task on a sidebar project moves it there (a parent hands it to its first child).
     It keeps a category of the same name, else goes to the destination's To Do. */
  const navRowAt = (x, y) => document.elementFromPoint(x, y)?.closest('#projectNav [data-project]') || null;
  function moveTaskToProject(t, id) {
    const dest = projectOf(leafOf(id));
    if (!dest || dest.id === t.projectId) return;
    const cat = categoryOf(t), before = { projectId: t.projectId || null, categoryId: t.categoryId || '' };
    const match = cat && catsOf(dest).find(c => c.name.trim().toLowerCase() === cat.name.trim().toLowerCase());
    const patch = { projectId: dest.id, categoryId: match?.id || uncatOf(dest)?.id || '' };
    Object.assign(t, patch);   // optimistic
    updateTask(t.id, patch);
    render();
    toast(`Moved to ${dest.name}`, { action: 'Undo', onAction: () => { Object.assign(t, before); updateTask(t.id, before); render(); } });
  }

  /* Where to draw the drop line for "end of the group": under the last task (or last open task) and its subtasks */
  function endMark(groupEl, openOnly) {
    const rows = $$('.trow.task:not(.dragging)', groupEl).filter(r => !openOnly || !r.classList.contains('done'));
    const last = rows[rows.length - 1];
    if (!last) return { mark: $('.add-row', groupEl), side: 'into' };
    const subs = $$(`.trow.sub[data-id="${last.dataset.id}"]`, groupEl);
    return { mark: subs[subs.length - 1] || last, side: 'after' };
  }
  function findDrop(x, y) {
    const el = document.elementFromPoint(x, y);
    const groupEl = el?.closest('.group.reorderable');
    if (!groupEl || groupEl.classList.contains('collapsed')) return null;
    let row = el.closest('.trow.task, .trow.sub, .trow.add-row');
    if (!row) {
      // Over the group header or the summary row: top or end of the group
      const head = el.closest('.group-head, .thead');
      return head ? { groupEl, index: 0, mark: $('.add-row', groupEl) || $('.trow.task:not(.dragging)', groupEl), side: $('.add-row', groupEl) ? 'into' : 'before' }
        : { groupEl, index: groupTaskIds(groupEl, rowDrag.id).length, ...endMark(groupEl, false) };
    }
    if (row.classList.contains('add-row')) return { groupEl, index: 0, mark: row, side: 'into' };
    // A subtask row counts as the bottom half of its parent task
    let after = true;
    if (row.classList.contains('task')) {
      const r = row.getBoundingClientRect();
      after = y > r.top + r.height / 2;
    } else {
      const id = row.dataset.id;
      const subs = $$(`.trow.sub[data-id="${id}"]`, groupEl);
      row = subs[subs.length - 1];
    }
    const taskId = row.dataset.id;
    if (taskId === rowDrag.id) return null;
    const ids = groupTaskIds(groupEl, rowDrag.id);
    const i = ids.indexOf(taskId);
    if (i < 0) return null;
    const task = tasks.find(x => x.id === taskId);
    if (task && isDone(task)) return { groupEl, index: ids.filter(id => !isDone(tasks.find(x => x.id === id))).length, ...endMark(groupEl, true) };
    return { groupEl, index: after ? i + 1 : i, mark: row, side: after ? 'after' : 'before' };
  }

  body.addEventListener('pointerdown', e => {
    const handle = e.target.closest('[data-drag]');
    if (!handle || e.button !== 0) return;
    e.preventDefault();
    const row = handle.closest('.trow.task');
    const t = tasks.find(x => x.id === row.dataset.id);
    if (!t) return;
    const rect = row.getBoundingClientRect();
    const ghost = row.cloneNode(true);
    ghost.classList.add('drag-ghost');
    ghost.style.width = rect.width + 'px';
    ghost.style.left = rect.left + 'px';
    ghost.style.top = rect.top + 'px';
    document.body.appendChild(ghost);
    rowDrag = { id: t.id, t, row, ghost, rect, project: null, lastX: e.clientX, offsetY: e.clientY - rect.top, startY: e.clientY, drop: null, lastY: e.clientY, pendingRender: false };
    row.classList.add('dragging');
    $$(`.trow.sub[data-id="${t.id}"]`, body).forEach(r => r.classList.add('dragging'));
    document.body.classList.add('row-dragging');
    handle.setPointerCapture(e.pointerId);
    rowDrag.scroller = setInterval(() => {
      if (!rowDrag) return;
      const y = rowDrag.lastY, edge = 70;
      const side = $('#sidebar'), r = side.getBoundingClientRect();
      if (rowDrag.lastX < r.right) {   // over the sidebar: scroll the project list, not the page
        if (y < r.top + 40) side.scrollTop -= 10; else if (y > r.bottom - 40) side.scrollTop += 10;
        return;
      }
      if (y < edge + 56) window.scrollBy(0, -12);
      else if (y > innerHeight - edge) window.scrollBy(0, 12);
    }, 16);
  });
  body.addEventListener('pointermove', e => {
    if (!rowDrag) return;
    rowDrag.lastY = e.clientY;
    rowDrag.ghost.style.top = (e.clientY - rowDrag.offsetY) + 'px';
    clearDropMarks(); clearNavMarks();
    rowDrag.lastX = e.clientX;
    const navRow = navRowAt(e.clientX, e.clientY);
    const overSide = e.clientX < $('#sidebar').getBoundingClientRect().right;
    rowDrag.project = navRow?.dataset.project || null;
    navRow?.classList.add('drop-into');
    // Over the sidebar the ghost shrinks and trails the pointer, so the target stays visible
    rowDrag.ghost.classList.toggle('over-nav', overSide);
    rowDrag.ghost.style.left = (overSide ? e.clientX + 14 : rowDrag.rect.left) + 'px';
    rowDrag.ghost.style.width = (overSide ? 260 : rowDrag.rect.width) + 'px';
    rowDrag.drop = overSide ? null : findDrop(e.clientX, e.clientY);
    const d = rowDrag.drop;
    if (d?.mark) d.mark.classList.add('drop-' + d.side);
  });
  function endRowDrag(commit) {
    if (!rowDrag) return;
    const { t, ghost, drop, project, scroller, pendingRender, startY, lastY } = rowDrag;
    clearNavMarks();
    clearInterval(scroller);
    ghost.remove();
    clearDropMarks();
    document.body.classList.remove('row-dragging');
    rowDrag = null;
    if (commit && project) moveTaskToProject(t, project);
    else if (commit && drop && Math.abs(lastY - startY) > 3) moveTask(t, drop.groupEl, drop.index);
    renderBody();
    if (!commit && pendingRender) renderBody();
  }
  body.addEventListener('pointerup', () => endRowDrag(true));
  body.addEventListener('pointercancel', () => endRowDrag(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && rowDrag) endRowDrag(false); });

  // Keyboard: focus the handle, then ArrowUp / ArrowDown
  body.addEventListener('keydown', e => {
    const handle = e.target.closest?.('[data-drag]');
    if (!handle || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const row = handle.closest('.trow.task'), groupEl = row.closest('.group');
    if (!groupEl.classList.contains('reorderable')) return;
    const t = tasks.find(x => x.id === row.dataset.id);
    const ids = groupTaskIds(groupEl, null).filter(id => !isDone(tasks.find(x => x.id === id)));
    const i = ids.indexOf(t.id) + (e.key === 'ArrowUp' ? -1 : 1);
    if (i < 0 || i >= ids.length) return;
    moveTask(t, groupEl, i);
    renderBody();
    $(`.trow.task[data-id="${t.id}"] [data-drag]`, body)?.focus();
  });

  /* Kanban category reordering: drag a column header. Pointer events, so it works with touch;
     on touch only the grip starts a drag, which leaves the rest of the header free for swiping. */
  const catCols = board => $$('.column[data-category]', board).filter(c => c.dataset.category);
  function saveColumnOrder(board) {
    const p = projectOf(prefs.view.id);
    const ids = catCols(board).map(c => c.dataset.category);
    const cats = catsOf(p), queue = ids.map(id => cats.find(c => c.id === id)).filter(Boolean);
    const next = cats.map(c => ids.includes(c.id) ? queue.shift() : c);
    if (next.some((c, i) => c !== cats[i])) saveCategories(p, next);
  }
  body.addEventListener('pointerdown', e => {
    const head = e.target.closest('.column-head');
    if (!head || !$('[data-col-drag]', head) || e.button !== 0 || colDrag) return;
    const onGrip = e.target.closest('[data-col-drag]');
    if (!onGrip && (e.pointerType !== 'mouse' || e.target.closest('button, input'))) return;
    e.preventDefault();
    const col = head.parentElement;
    colDrag = { col, board: col.parentElement, x: e.clientX, pointer: e.pointerId, pendingRender: false };
    col.classList.add('col-dragging');
    colDrag.scroller = setInterval(() => {
      const r = colDrag.board.getBoundingClientRect();
      const step = colDrag.x < r.left + 50 ? -12 : colDrag.x > r.right - 50 ? 12 : 0;
      if (step) { colDrag.board.scrollLeft += step; placeColumn(); }
    }, 16);
  });
  function placeColumn() {
    const { col, board, x } = colDrag;
    const cols = catCols(board), from = cols.indexOf(col);
    const to = cols.findIndex(c => { const r = c.getBoundingClientRect(); return x >= r.left && x <= r.right; });
    if (to < 0 || to === from) return;
    board.insertBefore(col, to > from ? cols[to].nextSibling : cols[to]);
  }
  window.addEventListener('pointermove', e => {
    if (!colDrag || e.pointerId !== colDrag.pointer) return;
    colDrag.x = e.clientX;
    placeColumn();
  });
  function endColumnDrag(e) {
    if (!colDrag || e.pointerId !== colDrag.pointer) return;
    const { col, board, scroller, pendingRender } = colDrag;
    clearInterval(scroller);
    col.classList.remove('col-dragging');
    colDrag = null;
    if (e.type === 'pointerup') saveColumnOrder(board);
    if (pendingRender || e.type !== 'pointerup') renderBody();
  }
  window.addEventListener('pointerup', endColumnDrag);
  window.addEventListener('pointercancel', endColumnDrag);
  body.addEventListener('keydown', e => {
    const grip = e.target.closest('[data-col-drag]');
    const dir = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!grip || !dir) return;
    e.preventDefault();
    const col = grip.closest('.column'), board = col.parentElement, id = col.dataset.category;
    const cols = catCols(board), to = cols[cols.indexOf(col) + dir];
    if (!to) return;
    board.insertBefore(col, dir > 0 ? to.nextSibling : to);
    saveColumnOrder(board);
    renderBody();
    $(`.column[data-category="${CSS.escape(id)}"] [data-col-drag]`, body)?.focus();
  });

  /* Kanban drag & drop */
  let dragId = null;
  body.addEventListener('dragstart', e => {
    const card = e.target.closest('.card');
    if (!card) return;
    dragId = card.dataset.id;
    card.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragId);
  });
  body.addEventListener('dragend', e => { dragId = null; clearNavMarks(); e.target.closest('.card')?.classList.remove('dragging'); $$('.column.drag-over').forEach(c => c.classList.remove('drag-over')); });
  body.addEventListener('dragover', e => {
    const col = e.target.closest('.column');
    if (!col || !dragId) return;
    e.preventDefault();
    $$('.column.drag-over').forEach(c => c !== col && c.classList.remove('drag-over'));
    col.classList.add('drag-over');
  });
  body.addEventListener('drop', e => {
    const col = e.target.closest('.column');
    if (!col || !dragId) return;
    e.preventDefault();
    const t = tasks.find(x => x.id === dragId);
    dragId = null;
    col.classList.remove('drag-over');
    if (!t) return;
    const { status, category } = col.dataset;
    if (status) { if (t.status !== status) setStatus(t, status); return; }
    if (category === undefined) return;   // sub-project columns aren't drop targets
    if (isDone(t)) toggleDone(t);
    updateTask(t.id, { categoryId: category, projectId: prefs.view.id });
  });

  /* ── Task drawer ── */
  function openDrawer(id, preset) {   // preset: fields carried over from the quick-add bar ("Details")
    const t = id ? tasks.find(x => x.id === id) : null;
    editingTaskId = id; drawerToken++;
    const v = prefs.view;
    draft = t ? { ...t } : Object.assign({
      title: '', notes: '', status: 'todo', priority: '',
      projectId: v.kind === 'project' ? v.id : isDash(v) ? generalProject()?.id || null : null, categoryId: '',
      due: currentMode() === 'calendar' ? calSelected : v.kind === 'smart' && v.id === 'today' ? todayStr() : '', dueTime: '',
      reminderMode: 'none', reminderAt: null, subtasks: []
    }, preset || {});
    draft.subtasks = subsOf(draft).map(st => ({ ...st }));
    if (!t) draft.projectId = leafOf(draft.projectId);
    $('#fTitle').value = draft.title;
    $('#fNotes').value = draft.notes || '';
    renderNoteLinks();
    $('#fProject').innerHTML = `<option value="">No project</option>` +
      projects.map(p => `<option value="${p.id}" ${isParent(p.id) ? 'disabled' : ''}>${esc(indentName(p))}</option>`).join('');
    $('#fProject').value = draft.projectId || '';
    renderCategorySelect(draft.categoryId);
    $('#fDue').value = draft.due || '';
    $('#fDueTime').value = draft.dueTime || '';
    $('#fReminder').value = draft.reminderMode || 'none';
    $('#fReminderAt').value = draft.reminderAt ? toLocalInput(draft.reminderAt) : '';
    renderPickers();
    renderDrawerSubs();
    renderComments();
    renderImages();
    syncReminderUI();
    $('#deleteTaskBtn').hidden = !t;
    $('#taskMeta').textContent = t
      ? `Created ${t.createdAt ? new Date(t.createdAt).toLocaleString() : 'date unknown'}${t.completedAt ? ' · Completed ' + new Date(t.completedAt).toLocaleString() : ''}`
      : '';
    $('#drawer').classList.add('open');
    $('#drawer').setAttribute('aria-hidden', 'false');
    $('#drawerScrim').classList.add('open');
    setTimeout(() => { if (!t) $('#fTitle').focus(); }, 50);
    if (!t && preset && preset.title) scheduleSave();   // carried-over title counts as typed, so it autosaves
  }
  /* Clickable list of URLs found in the notes (a textarea can't hold live links). */
  function renderNoteLinks() {
    const box = $('#noteLinks'), urls = urlsIn($('#fNotes').value);
    box.hidden = !urls.length;
    box.innerHTML = urls.map(u => `<a href="${esc(/^www\./i.test(u) ? 'https://' + u : u)}" target="_blank" rel="noopener noreferrer" class="auto-link">${esc(u)}</a>`).join('');
  }
  $('#fNotes').addEventListener('input', renderNoteLinks);
  /* ── Comments (saved immediately, separate from the autosaved draft) ── */
  function renderComments() {
    const t = editingTaskId && tasks.find(x => x.id === editingTaskId);
    const list = t ? commentsOf(t) : [];
    $('#commentAddRow').hidden = !t;
    $('#commentHint').hidden = !!t;
    $('#commentCount').textContent = list.length ? String(list.length) : '';
    $('#commentList').innerHTML = list.map(c => `
      <li class="comment" data-cid="${esc(c.id)}">
        <div class="comment-head"><b>${esc(c.author || 'You')}</b>
          <span>${new Date(c.at).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}${c.edited ? ' · edited' : ''}</span>
          <span class="spacer"></span>
          <button type="button" class="link-btn" data-c="edit">Edit</button>
          <button type="button" class="link-btn" data-c="del">Delete</button></div>
        <div class="comment-text">${linkify(c.text)}</div>
      </li>`).join('');
  }
  /* Writes go straight to Firestore and the screen is rolled back (with a toast) if one is rejected,
     so a comment that isn't really saved never lingers on screen. Adding uses arrayUnion, which merges
     server-side and works offline, so two devices adding comments can't overwrite each other. Edit/delete
     re-read the latest server copy inside a transaction for the same reason. */
  function postComment() {
    const inp = $('#commentInput'), text = inp.value.trim();
    const t = editingTaskId && tasks.find(x => x.id === editingTaskId);
    if (!t || !text) return;
    const c = { id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), text, author: user?.displayName || '', at: Date.now() };
    const before = commentsOf(t);
    inp.value = '';
    t.comments = [...before, c]; renderComments();
    taskCol().doc(t.id).update({ comments: FV.arrayUnion(c), updatedAt: Date.now() }).catch(err => {
      t.comments = commentsOf(t).filter(x => x.id !== c.id);
      if (editingTaskId === t.id) { if (!inp.value) inp.value = text; renderComments(); }
      fail(err);
    });
  }
  function mutateComments(t, fn) {
    const before = commentsOf(t);
    t.comments = fn(before); renderComments();
    const ref = taskCol().doc(t.id);
    return db.runTransaction(async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists) return;
      tx.update(ref, { comments: fn(commentsOf(snap.data())), updatedAt: Date.now() });
    }).catch(err => { t.comments = before; renderComments(); fail(err); });
  }
  $('#commentPost').addEventListener('click', postComment);
  $('#commentInput').addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); postComment(); } });
  $('#commentList').addEventListener('click', e => {
    const act = e.target.dataset.c; if (!act) return;
    const t = tasks.find(x => x.id === editingTaskId), li = e.target.closest('[data-cid]');
    const cid = li.dataset.cid, c = t && commentsOf(t).find(x => x.id === cid); if (!c) return;
    if (act === 'del') {
      if (confirm('Delete this comment?')) mutateComments(t, list => list.filter(x => x.id !== cid));
    } else if (act === 'edit') {
      const box = li.querySelector('.comment-text');
      box.innerHTML = `<textarea rows="3" maxlength="2000"></textarea><div class="comment-edit-actions"><button type="button" class="btn btn-primary" data-c="save">Save</button><button type="button" class="btn" data-c="cancel">Cancel</button></div>`;
      box.querySelector('textarea').value = c.text; box.querySelector('textarea').focus();
    } else if (act === 'save') {
      const text = li.querySelector('textarea').value.trim();
      if (text) mutateComments(t, list => list.map(x => x.id === cid ? { ...x, text, edited: true } : x));
    } else if (act === 'cancel') renderComments();
  });
  /* ── Images ──
     Bytes live in users/{uid}/images/{id} as a compressed JPEG data URL (Firestore docs cap at 1 MiB);
     the task only lists [{ id, name }], so the task cache and delta sync stay small. They're
     fetched when a task is opened, from the local Firestore cache when possible. */
  const IMG_MAX_CHARS = 900e3;
  const imgData = new Map();   // id → data URL (images never change once written)
  async function loadImage(id) {
    if (imgData.has(id)) return imgData.get(id);
    const ref = imgCol().doc(id);
    let snap = await ref.get({ source: 'cache' }).catch(() => null);
    if (!snap || !snap.exists) snap = await ref.get();
    if (!snap.exists) throw new Error('missing');
    imgData.set(id, snap.data().data);
    return snap.data().data;
  }
  async function compressImage(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const c = document.createElement('canvas'), g = c.getContext('2d');
      for (let side = 1600; side >= 400; side = Math.round(side * 0.75)) {
        const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
        c.width = Math.max(1, Math.round(img.naturalWidth * k));
        c.height = Math.max(1, Math.round(img.naturalHeight * k));
        g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);   // JPEG has no transparency
        g.drawImage(img, 0, 0, c.width, c.height);
        for (const q of [0.82, 0.65]) {
          const out = c.toDataURL('image/jpeg', q);
          if (out.length <= IMG_MAX_CHARS) return out;
        }
      }
      throw new Error('too large');
    } finally { URL.revokeObjectURL(url); }
  }
  function renderImages() {
    const t = editingTaskId && tasks.find(x => x.id === editingTaskId);
    const list = imagesOf(t);
    $('#imageAddRow').hidden = !t;
    $('#imageHint').hidden = !!t;
    $('#imageCount').textContent = list.length ? String(list.length) : '';
    $('#imageList').innerHTML = list.map(im => `
      <li class="image-item" data-img="${esc(im.id)}">
        <button type="button" class="thumb" aria-label="View ${esc(im.name)}" title="${esc(im.name)}">…</button>
        <button type="button" class="del" data-img-del aria-label="Delete ${esc(im.name)}">${X_ICON}</button>
      </li>`).join('');
    $$('#imageList [data-img]').forEach(li => {
      const slot = $('.thumb', li);
      loadImage(li.dataset.img).then(src => {
        const el = new Image(); el.src = src; el.alt = '';
        slot.replaceChildren(el);
      }, () => { slot.textContent = 'Unavailable'; });
    });
  }
  async function addImages(files) {
    const id = editingTaskId;
    if (!files.length || !id) return;
    toast(files.length === 1 ? 'Adding image…' : `Adding ${files.length} images…`);
    for (const file of files) {
      let data;
      try { data = await compressImage(file); }
      catch (e) { console.error(e); toast(`Couldn't read ${file.name || 'that image'}. Try a JPEG or PNG.`, { duration: 5000 }); continue; }
      const t = tasks.find(x => x.id === id);
      if (!t || !user) return;   // task was deleted while compressing
      const ref = imgCol().doc(), meta = { id: ref.id, name: file.name || 'image' };
      imgData.set(ref.id, data);
      t.images = [...imagesOf(t), meta];
      if (editingTaskId === id) renderImages();
      renderBody();
      // Not awaited: while offline the commit only resolves after reconnecting
      const batch = db.batch();
      batch.set(ref, { taskId: id, name: meta.name, data, createdAt: Date.now() });
      batch.update(taskCol().doc(id), { images: FV.arrayUnion(meta), updatedAt: Date.now() });
      batch.commit().catch(err => {
        const cur = tasks.find(x => x.id === id);
        if (cur) cur.images = imagesOf(cur).filter(x => x.id !== meta.id);
        if (editingTaskId === id) renderImages();
        renderBody(); fail(err);
      });
    }
  }
  function removeImage(t, meta) {
    t.images = imagesOf(t).filter(x => x.id !== meta.id);
    renderImages(); renderBody();
    const batch = db.batch();
    batch.delete(imgCol().doc(meta.id));
    batch.update(taskCol().doc(t.id), { images: FV.arrayRemove(meta), updatedAt: Date.now() });
    batch.commit().catch(err => {
      const cur = tasks.find(x => x.id === t.id);
      if (cur && !imagesOf(cur).some(x => x.id === meta.id)) cur.images = [...imagesOf(cur), meta];
      if (editingTaskId === t.id) renderImages();
      renderBody(); fail(err);
    });
  }
  $('#imageAddBtn').addEventListener('click', () => $('#imageInput').click());
  $('#imageInput').addEventListener('change', e => {
    const files = [...e.target.files];
    e.target.value = '';
    addImages(files);
  });
  document.addEventListener('paste', e => {
    if (!$('#drawer').classList.contains('open') || !editingTaskId) return;
    const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
    if (!files.length) return;
    e.preventDefault();
    addImages(files);
  });
  $('#imageList').addEventListener('click', e => {
    const li = e.target.closest('[data-img]'); if (!li) return;
    const t = tasks.find(x => x.id === editingTaskId);
    const meta = imagesOf(t).find(x => x.id === li.dataset.img); if (!meta) return;
    if (e.target.closest('[data-img-del]')) {
      if (confirm('Delete this image?')) removeImage(t, meta);
    } else if (imgData.has(meta.id)) {
      $('#lightboxImg').src = imgData.get(meta.id);
      $('#lightboxImg').alt = meta.name;
      $('#lightbox').showModal();
    }
  });
  $('#lightbox').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
  function closeDrawer(skipSave) {
    if (skipSave !== true) flushSave();
    clearTimeout(saveTimer);
    $('#drawer').classList.remove('open');
    $('#drawer').setAttribute('aria-hidden', 'true');
    $('#drawerScrim').classList.remove('open');
    editingTaskId = null; draft = null;
  }
  /* Category dropdown follows the chosen project */
  function renderCategorySelect(selected) {
    const p = projectOf($('#fProject').value), sel = $('#fCategory');
    $('#fCategoryRow').hidden = sel.hidden = !p;
    if (!p) { sel.innerHTML = ''; return; }
    const cats = catsOf(p);
    const unc = uncatOf(p);
    sel.innerHTML = (unc ? '' : `<option value="">${cats.length ? 'To Do' : 'No category'}</option>`) +
      cats.map(c => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('') +
      `<option value="__new">+ New category…</option>`;
    sel.value = cats.some(c => c.id === selected) ? selected : unc?.id || '';
    sel.dataset.prev = sel.value;
  }
  $('#fProject').addEventListener('change', () => renderCategorySelect(''));
  $('#fCategory').addEventListener('change', e => {
    const sel = e.target;
    if (sel.value !== '__new') { sel.dataset.prev = sel.value; return; }
    const p = projectOf($('#fProject').value);
    const name = (prompt(`New category in "${p.name}"`) || '').trim();
    if (!name) { sel.value = sel.dataset.prev || ''; return; }
    renderCategorySelect(addCategory(p, name).id);
  });
  function renderPickers() {
    $('#fStatus').innerHTML = STATUSES.map(s =>
      `<button type="button" class="pick ${draft.status === s.id ? 'sel' : ''}" data-status="${s.id}" style="background:${s.color}">${labelHtml(s)}</button>`).join('');
    $('#fPriority').innerHTML = PRIORITIES.map(p =>
      `<button type="button" class="pick ${p.color ? '' : 'none'} ${(draft.priority || '') === p.id ? 'sel' : ''}" data-priority="${p.id}" style="${p.color ? `background:${p.color}` : ''}">${labelHtml(p)}</button>`).join('');
  }
  /* Drawer checklist. Changes to an existing task save immediately, like checking a box should;
     a new task keeps them in the draft until Save. */
  const subLinksHtml = notes => urlsIn(notes).map(u => `<a href="${esc(/^www\./i.test(u) ? 'https://' + u : u.replace(/&amp;/g, '&'))}" target="_blank" rel="noopener noreferrer" class="auto-link">${esc(u)}</a>`).join('');
  $('#subList').addEventListener('input', e => {
    if (!e.target.classList.contains('sub-notes')) return;
    const box = e.target.closest('[data-sub]').querySelector('.sub-links');
    box.innerHTML = subLinksHtml(e.target.value); box.hidden = !box.innerHTML;
  });
  function renderDrawerSubs() {
    const subs = draft.subtasks, done = subs.filter(st => st.done).length;
    $('#subProgress').hidden = !subs.length;
    $('#subCount').textContent = subs.length ? `${done}/${subs.length}` : '';
    $('#subProgress span').style.width = subs.length ? `${done / subs.length * 100}%` : '0';
    $('#subList').innerHTML = subs.map(st => `
      <li class="sub-item ${st.done ? 'done' : ''}" data-sub="${esc(st.id)}">
        <input type="checkbox" ${st.done ? 'checked' : ''} aria-label="Mark subtask complete">
        <input class="sub-title" value="${esc(st.title)}" maxlength="200" aria-label="Subtask">
        <input type="date" class="sub-due" value="${esc(st.due || '')}" aria-label="Subtask due date" title="Due date">
        <button type="button" class="today-btn" data-sub-today>Today</button>
        <button type="button" class="icon-btn sm" data-sub-del aria-label="Delete subtask">${X_ICON}</button>
        <input class="sub-notes" value="${esc(st.notes || '')}" maxlength="500" placeholder="Add notes…" aria-label="Subtask notes">
        <div class="sub-links" ${urlsIn(st.notes).length ? '' : 'hidden'}>${subLinksHtml(st.notes)}</div>
      </li>`).join('');
  }
  /* fn is an id-based change to the list. It's applied to the draft copy here, and to the task's
     latest server copy by mutateSubtasks. A task that isn't saved yet just keeps it in the draft. */
  function commitDrawerSubs(fn) {
    draft.subtasks = fn(draft.subtasks);
    renderDrawerSubs();
    const t = editingTaskId && tasks.find(x => x.id === editingTaskId);
    if (t) mutateSubtasks(t, fn);
    else scheduleSave();
  }
  $('#subList').addEventListener('change', e => {
    const li = e.target.closest('[data-sub]'); if (!li) return;
    const id = li.dataset.sub;
    if (e.target.type === 'checkbox') commitDrawerSubs(setSub(id, { done: e.target.checked }));
    else if (e.target.classList.contains('sub-due')) commitDrawerSubs(setSub(id, { due: e.target.value || null }));
    else if (e.target.classList.contains('sub-notes')) commitDrawerSubs(setSub(id, { notes: e.target.value.trim() }));
    else {
      const v = e.target.value.trim();
      commitDrawerSubs(v ? setSub(id, { title: v }) : dropSub(id));
    }
  });
  $('#subList').addEventListener('click', e => {
    const tb = e.target.closest('[data-sub-today]');
    if (tb) return commitDrawerSubs(setSub(tb.closest('[data-sub]').dataset.sub, { due: todayStr() }));
    const del = e.target.closest('[data-sub-del]'); if (!del) return;
    commitDrawerSubs(dropSub(del.closest('[data-sub]').dataset.sub));
  });
  $('#subList').addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.target.classList.contains('sub-title') || e.target.classList.contains('sub-notes'))) { e.preventDefault(); e.target.blur(); }
  });
  $('#subAdd').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const title = e.target.value.trim(); if (!title) return;
    const sub = { id: newSubId(), title, done: false };
    e.target.value = '';
    const t = editingTaskId && tasks.find(x => x.id === editingTaskId);
    if (t) { draft.subtasks.push(sub); renderDrawerSubs(); appendSubtask(t, sub); }
    else commitDrawerSubs(list => [...list, sub]);
  });

  function syncReminderUI() {
    const mode = $('#fReminder').value;
    const due = $('#fDue').value, time = $('#fDueTime').value;
    const custom = $('#fReminderAt');
    custom.hidden = mode !== 'custom';
    if (mode === 'custom' && !custom.value) {
      const guess = computeReminderAt('atdue', due, time) || Date.now() + 60 * 60e3;
      custom.value = toLocalInput(guess);
    }
    $$('#fReminder option').forEach(o => {
      if (!['none', 'custom'].includes(o.value)) o.disabled = !due;
    });
    const at = computeReminderAt(mode, due, time, custom.value);
    const hint = $('#reminderHint');
    if (mode === 'none') hint.textContent = due ? '' : 'Set a due date to use relative reminders.';
    else if (!at) hint.textContent = 'Set a due date first.';
    else {
      const perm = 'Notification' in window ? Notification.permission : 'unsupported';
      hint.textContent = `Reminds you ${fmtReminder(at)}${at < Date.now() ? ' (in the past)' : ''}` +
        (perm === 'granted' ? '' : ' · Enable notifications with the bell in the top bar.') +
        (!time && mode !== 'custom' ? ' · Untimed due dates use 9am.' : '');
    }
  }

  $('#fStatus').addEventListener('click', e => {
    const b = e.target.closest('[data-status]'); if (!b) return;
    draft.status = b.dataset.status; renderPickers(); scheduleSave();
  });
  $('#fPriority').addEventListener('click', e => {
    const b = e.target.closest('[data-priority]'); if (!b) return;
    draft.priority = b.dataset.priority; renderPickers(); scheduleSave();
  });
  $('#fDueToday').addEventListener('click', () => {
    $('#fDue').value = todayStr();
    $('#fDue').dispatchEvent(new Event('input', { bubbles: true }));   // reminder sync + autosave
  });
  ['#fReminder', '#fDue', '#fDueTime', '#fReminderAt'].forEach(s => $(s).addEventListener('input', () => {
    if (s === '#fDue' && !$('#fDue').value && !['none', 'custom'].includes($('#fReminder').value)) $('#fReminder').value = 'none';
    syncReminderUI();
  }));
  $('#drawerClose').addEventListener('click', () => closeDrawer());
  $('#drawerScrim').addEventListener('click', () => closeDrawer());
  $('#deleteTaskBtn').addEventListener('click', () => {
    if (!editingTaskId) return;
    const id = editingTaskId;
    closeDrawer(true);
    deleteTask(id);
  });
  /* Autosave: edits in the drawer save themselves shortly after you stop typing (and on close),
     so there's no need to hunt for the Save button on a phone. */
  let saveTimer, saveChain = Promise.resolve(), drawerToken = 0;
  function collectDrawer() {
    const title = $('#fTitle').value.trim();
    if (!title) return null;
    const mode = $('#fReminder').value;
    const due = $('#fDue').value, dueTime = due ? $('#fDueTime').value : '';
    const reminderAt = computeReminderAt(mode, due, dueTime, $('#fReminderAt').value);
    return {
      title,
      notes: $('#fNotes').value.trim(),
      projectId: $('#fProject').value || null,
      categoryId: $('#fProject').value && $('#fCategory').value !== '__new' ? $('#fCategory').value : '',
      status: draft.status,
      priority: draft.priority || '',
      due, dueTime,
      reminderMode: reminderAt ? mode : 'none',
      reminderAt,
      // Existing tasks save subtasks separately (see mutateSubtasks) so a stale draft can't overwrite them
      ...(editingTaskId ? {} : { subtasks: draft.subtasks.map(st => ({ ...st })) })
    };
  }
  function flushSave() {
    clearTimeout(saveTimer);
    if (!draft) return;
    const data = collectDrawer();
    if (!data) return;
    const token = drawerToken, id0 = editingTaskId;
    const reminderAt = data.reminderAt;
    saveChain = saveChain.then(async () => {
      const id = id0 || (drawerToken === token ? editingTaskId : null);
      const prev = id ? tasks.find(x => x.id === id) : null;
      if (!prev || prev.reminderAt !== reminderAt) data.reminded = false;
      if (data.status === 'done' && (!prev || !isDone(prev))) { data.completedAt = Date.now(); if (prev) data.prevStatus = prev.status; }
      if (data.status !== 'done') data.completedAt = null;
      let ok;
      if (id) ok = await updateTask(id, data).then(() => true, () => false);
      else {
        const ref = await createTask(data);
        ok = !!ref;
        if (ref && drawerToken === token && draft) { editingTaskId = ref.id; $('#deleteTaskBtn').hidden = false; }
      }
      if (ok) toast('Saved ✓', { duration: 1200 });
    });
    if (reminderAt && 'Notification' in window && Notification.permission === 'default') requestNotif();
  }
  function scheduleSave() {
    if (!draft) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flushSave, 700);
  }
  $('#taskForm').addEventListener('input', scheduleSave);
  $('#taskForm').addEventListener('change', scheduleSave);
  $('#taskForm').addEventListener('submit', e => {
    e.preventDefault();
    if (!$('#fTitle').value.trim()) { $('#fTitle').focus(); return; }
    closeDrawer();
  });
  /* Enter = Done while setting a task's options. Text areas keep Enter for new lines (Ctrl/⌘+Enter
     is Done in notes), and subtask inputs, links and other buttons keep their own Enter. */
  document.addEventListener('keydown', e => {
    if (e.key !== 'Enter' || e.defaultPrevented || e.isComposing || e.repeat || e.shiftKey || e.altKey) return;
    if (!$('#drawer').classList.contains('open') || !$('#popMenu').hidden || document.querySelector('dialog[open]')) return;
    const el = e.target, mod = e.ctrlKey || e.metaKey;
    const option = el === document.body || el === $('#drawer') ||
      el.matches('#fTitle, #fProject, #fCategory, #fReminder, #fReminderAt, #fDue, #fDueTime, #fDueToday') ||
      el.closest('#fStatus, #fPriority');
    if (!(mod ? el.id === 'fNotes' : option)) return;
    e.preventDefault();
    if (el.id === 'fDueToday') el.click();
    $('#taskForm').requestSubmit();
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if ($('#lightbox').open) return;
      if (!$('#popMenu').hidden) closeMenu();
      else if ($('#drawer').classList.contains('open')) closeDrawer();
    }
    const free = user && !$('#app').hidden && !e.target.closest('input,textarea,select,[contenteditable]') &&
      !$('#drawer').classList.contains('open') && !document.querySelector('dialog[open]');
    if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey) && user && !$('#app').hidden) {
      e.preventDefault();
      if ($('#jump').open) closeJump(); else openJump();
      return;
    }
    if (!free || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'n') { e.preventDefault(); focusQuickAdd(); }        // N: type a new task
    else if (e.key === 'N') { e.preventDefault(); openDrawer(null); }  // Shift+N: full task form
    else if (e.key === '/') { e.preventDefault(); openJump(); }
  });

  /* ── Project modal ── */
  let pickedColor = PROJECT_COLORS[0];
  let modalCats = [];   // categories being edited; saved with the project
  function renderModalCats() {
    $('#pCats').innerHTML = modalCats.map(c => `
      <li class="sub-item cat-item" data-cat="${esc(c.id)}">
        <button type="button" class="cat-dot" data-cat-color style="background:${esc(c.color)}" aria-label="Change color" title="Change color"></button>
        <input class="sub-title" value="${esc(c.name)}" maxlength="60" aria-label="Category name">
        <button type="button" class="icon-btn sm" data-cat-del aria-label="Delete category">${X_ICON}</button>
      </li>`).join('');
  }
  $('#pCats').addEventListener('click', e => {
    const li = e.target.closest('[data-cat]'); if (!li) return;
    const c = modalCats.find(x => x.id === li.dataset.cat);
    if (e.target.closest('[data-cat-del]')) { modalCats = modalCats.filter(x => x !== c); renderModalCats(); }
    if (e.target.closest('[data-cat-color]')) {
      c.color = PROJECT_COLORS[(PROJECT_COLORS.indexOf(c.color) + 1) % PROJECT_COLORS.length];
      renderModalCats();
    }
  });
  $('#pCats').addEventListener('input', e => {
    const li = e.target.closest('[data-cat]');
    if (li) modalCats.find(x => x.id === li.dataset.cat).name = e.target.value;
  });
  $('#pCats').addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault(); });
  $('#pCatAdd').addEventListener('keydown', e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const name = e.target.value.trim(); if (!name) return;
    modalCats.push({ id: newSubId(), name, color: nextCatColor({ color: pickedColor }, modalCats) });
    e.target.value = '';
    renderModalCats();
  });
  function openProjectModal(id, parentId) {
    const p = id ? projectOf(id) : null;
    editingProjectId = id;
    $('#projectModalTitle').textContent = p ? 'Edit project' : 'New project';
    $('#pName').value = p ? p.name : '';
    const pp = p ? p.parentId : parentId;
    $('#pParent').innerHTML = `<option value="">None (top level)</option>` +
      projects.filter(x => !p || (x.id !== p.id && !isUnder(x.id, p.id))).map(x => `<option value="${x.id}">${esc(indentName(x))}</option>`).join('');
    $('#pParent').value = pp && projectOf(pp) ? pp : '';
    pickedColor = p ? p.color : PROJECT_COLORS[projects.length % PROJECT_COLORS.length];
    modalCats = catsOf(p).map(c => ({ ...c }));
    const holdsNone = !!p && isParent(p.id);   // parent projects have no tasks, so no categories either
    [$('#pCats'), $('#pCats').previousElementSibling, $('#pCatAdd')].forEach(el => { el.hidden = holdsNone; });
    $('#pCatAdd').value = '';
    renderSwatches();
    renderModalCats();
    $('#deleteProjectBtn').hidden = !p;
    $('#projectModal').showModal();
    $('#pName').focus();
  }
  function renderSwatches() {
    $('#pColors').innerHTML = PROJECT_COLORS.map(c =>
      `<button type="button" class="swatch ${c === pickedColor ? 'sel' : ''}" data-color="${c}" style="background:${c}" aria-label="Color ${c}"></button>`).join('');
  }
  $('#pColors').addEventListener('click', e => {
    const b = e.target.closest('[data-color]'); if (!b) return;
    pickedColor = b.dataset.color; renderSwatches();
  });
  $('#cancelProjectBtn').addEventListener('click', () => $('#projectModal').close());
  $('#projectForm').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('#pName').value.trim();
    if (!name) return;
    const pending = $('#pCatAdd').value.trim();   // typed but never pressed Enter
    if (pending) modalCats.push({ id: newSubId(), name: pending, color: nextCatColor({ color: pickedColor }, modalCats) });
    const categories = modalCats.map(c => ({ ...c, name: c.name.trim() })).filter(c => c.name);
    if (editingProjectId) {
      const p = projectOf(editingProjectId);
      const parentId = $('#pParent').value || null, moved = (p.parentId || null) !== parentId;
      const extra = moved ? { parentId, order: Date.now() } : {};
      Object.assign(p, { name, color: pickedColor }, extra);
      if (moved) projects = orderTree(projects);
      saveCategories(p, categories, { name, color: pickedColor, ...extra });
      render();
    } else {
      const ref = projCol().doc();
      const data = { name, color: pickedColor, categories, parentId: $('#pParent').value || null, order: Date.now(), createdAt: Date.now(), updatedAt: Date.now() };
      if (prefs.cascade && ['table', 'board', 'calendar'].includes(prefs.view.kind === 'project' ? currentMode() : '')) data.layout = currentMode();   // new projects follow "Apply to all"; else they open as a table
      ref.set(data).catch(e => { projects = orderTree(projects.filter(p => p.id !== ref.id)); render(); fail(e); });
      // Show it right away; the snapshot listener replaces this with the stored copy
      if (!projectOf(ref.id)) projects = orderTree([...projects, { id: ref.id, ...data }]);
      $('#projectModal').close();
      setView({ kind: 'project', id: ref.id });
      return;
    }
    $('#projectModal').close();
  });
  $('#deleteProjectBtn').addEventListener('click', async () => {
    const p = projectOf(editingProjectId);
    if (!p) return;
    const owned = tasks.filter(t => t.projectId === p.id);
    const ok = confirm(`Delete "${p.name}"${owned.length ? ` and its ${owned.length} task${owned.length === 1 ? '' : 's'}` : ''}?\n\nThis can't be undone.`);
    if (!ok) return;
    $('#projectModal').close();
    setView({ kind: 'smart', id: 'dashboard' });
    // Firestore batches cap at 500 writes
    const refs = [projCol().doc(p.id), ...owned.map(t => taskCol().doc(t.id)),
      ...owned.flatMap(t => imagesOf(t).map(im => imgCol().doc(im.id)))];
    childrenOf(p.id).forEach(c => { c.parentId = p.parentId || null; projCol().doc(c.id).update({ parentId: p.parentId || null }).catch(fail); });   // sub-projects move up a level
    dropTasksLocal(owned.map(t => t.id));
    try {
      for (let i = 0; i < refs.length; i += 450) {
        const batch = db.batch();
        refs.slice(i, i + 450).forEach(r => batch.delete(r));
        await batch.commit();
      }
      toast(`Deleted project "${p.name}"`);
    } catch (err) { fail(err); }
  });

  /* ── Reminders ──
     Fire while any tab is open; offline tabs catch up on next load.
     The notification tag is the task id, so several open tabs collapse into one. */
  function updateNotifBtn() {
    const btn = $('#notifBtn');
    btn.hidden = !('Notification' in window) || Notification.permission !== 'default';
  }
  function requestNotif() {
    if (!('Notification' in window)) return;
    Notification.requestPermission().then(p => {
      updateNotifBtn();
      toast(p === 'granted' ? 'Reminders will pop up as notifications' : 'Reminders will show in the app only');
    });
  }
  $('#notifBtn').addEventListener('click', requestNotif);

  /* ── Theme: system → light → dark ── */
  const THEME_KEY = 'taskBoard.theme';
  const THEME_TITLES = { system: 'Theme: match system', light: 'Theme: light', dark: 'Theme: dark' };
  function applyTheme(mode) {
    if (mode === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = mode;
    const btn = $('#themeBtn');
    btn.dataset.mode = mode;
    btn.title = THEME_TITLES[mode];
  }
  let theme = 'system';
  try { theme = localStorage.getItem(THEME_KEY) || 'system'; } catch (_) {}
  applyTheme(theme);
  $('#themeBtn').addEventListener('click', () => {
    theme = { system: 'light', light: 'dark', dark: 'system' }[theme] || 'system';
    try { localStorage.setItem(THEME_KEY, theme); } catch (_) {}
    applyTheme(theme);
    toast(THEME_TITLES[theme]);
  });

  const remindTried = new Set(), migrated = new Set();
  function checkReminders() {
    if (!user) return;
    const now = Date.now();
    tasks.filter(t => !isDone(t) && t.reminderAt && !t.reminded && t.reminderAt <= now && !remindTried.has(t.id)).forEach(t => {
      remindTried.add(t.id);   // once per session: a rejected write must not retrigger on every snapshot/tick
      updateTask(t.id, { reminded: true });
      const proj = projectOf(t.projectId);
      const body = [t.due ? 'Due ' + fmtDue(t) : '', proj ? proj.name : ''].filter(Boolean).join(' · ');
      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          const n = new Notification('⏰ ' + t.title, { body, tag: t.id, icon: 'icon.svg' });
          n.onclick = () => { window.focus(); openDrawer(t.id); n.close(); };
        } catch (_) {}
      }
      toast(`⏰ Reminder: ${t.title}`, { action: 'Open', onAction: () => openDrawer(t.id), duration: 10000 });
    });
  }
  setInterval(checkReminders, 15000);

  /* Re-render when the day rolls over so Today/Overdue stay accurate */
  let lastDay = todayStr();
  setInterval(() => {
    if (todayStr() !== lastDay) { lastDay = todayStr(); if (user && !$('#app').hidden) render(); }
  }, 60000);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && user && !$('#app').hidden) { render(); checkReminders(); }
  });

  /* ── Header links: path, sub-projects, filter bar ── */
  $('.main-head').addEventListener('click', e => {
    const a = e.target.closest('[data-action]');
    if (!a) return;
    const act = a.dataset.action;
    if (act === 'goto') setView({ kind: a.dataset.kind, id: a.dataset.id });
    else if (act === 'add-subproject') openProjectModal(null, a.dataset.id);
    else if (act === 'clear-filter') setFilter('');
  });

  /* ── Quick add ──
     One line at the top of every page. Defaults come from the page you're on (its project, or the day
     for Today / Upcoming / Calendar); anything typed (#project, !priority, a date or time) overrides them.
     Chips under the box show what will be saved; × on a chip keeps those words in the title instead. */
  const qaInput = $('#qaInput');
  let qaIgnore = new Set();
  let qaSuggest = { items: [], idx: 0, from: -1 };

  function quickDefaults() {
    const v = prefs.view, today = todayStr();
    const d = { projectId: v.kind === 'project' ? v.id : isDash(v) ? (generalProject()?.id || null) : null, due: '' };
    d.projectId = leafOf(d.projectId);
    if (currentMode() === 'calendar') d.due = calSelected;
    else if (v.kind === 'smart' && (v.id === 'today' || v.id === 'overdue')) d.due = today;
    else if (v.kind === 'smart' && v.id === 'upcoming') d.due = addDays(today, 1);
    return d;
  }
  function quickParse() {
    const r = parseQuickAdd(qaInput.value, { projects: projects.map(p => ({ id: p.id, name: p.name })), today: todayStr(), ignore: qaIgnore });
    const d = quickDefaults();
    const typedProject = r.projectId !== undefined;
    return {
      ...r,
      typedProject,
      projectId: typedProject ? leafOf(r.projectId) : d.projectId,
      due: r.due || d.due || (r.dueTime ? todayStr() : ''),
      typedDue: !!r.due
    };
  }
  function updateQuickAddHint() {
    const v = prefs.view, p = v.kind === 'project' ? projectOf(v.id) : null;
    qaInput.placeholder = p ? `Add a task to ${p.name}…`
      : v.kind === 'smart' && v.id === 'today' ? 'Add a task due today…'
      : v.kind === 'smart' && v.id === 'upcoming' ? 'Add a task due tomorrow…'
      : 'Add a task…   try: Call plumber tomorrow 3pm !high #House';
    renderQuickChips();
  }
  function renderQuickChips() {
    const box = $('#qaChips');
    if (!qaInput.value.trim()) {
      box.innerHTML = document.activeElement === qaInput
        ? `<span class="qa-help">Dates: <b>today</b>, <b>fri</b>, <b>dec 5</b>, <b>next week</b> · Time: <b>3pm</b> · Priority: <b>!high</b> · Project: <b>#</b>name</span>`
        : '';
      return;
    }
    const r = quickParse(), chips = [];
    const x = key => key ? `<button type="button" class="qa-x" data-ignore="${esc(key)}" aria-label="Keep these words in the title">×</button>` : '';
    const tok = type => r.tokens.find(k => k.type === type);
    const proj = projectOf(r.projectId);
    if (proj || r.typedProject) chips.push(`<span class="qa-chip ${r.typedProject ? 'typed' : ''}"><span class="proj-dot" style="background:${esc(proj ? proj.color : NO_PROJECT.color)}"></span>${esc(proj ? proj.name : NO_PROJECT.name)}${x(tok('project')?.key)}</span>`);
    else chips.push(`<span class="qa-chip muted">No project</span>`);
    if (r.due) chips.push(`<span class="qa-chip ${r.typedDue ? 'typed' : ''}">📅 ${esc(fmtDue({ due: r.due, dueTime: r.dueTime }))}${x(tok('date')?.key)}${tok('time') && !tok('date') ? x(tok('time').key) : ''}</span>`);
    if (r.priority) { const pr = priorityOf(r.priority); chips.push(`<span class="qa-chip typed" style="--pc:${pr.color}"><i class="qa-pr"></i>${labelHtml(pr)}${x(tok('priority')?.key)}</span>`); }
    if (r.unknownProject && !r.typedProject && $('#qaSuggest').hidden) chips.push(`<span class="qa-chip warn">No project named “${esc(r.unknownProject)}”</span>`);
    if (!r.title) chips.push(`<span class="qa-chip warn">Add a task name</span>`);
    box.innerHTML = chips.join('');
  }
  $('#qaChips').addEventListener('mousedown', e => { if (e.target.closest('.qa-x')) e.preventDefault(); });   // keep focus in the box
  $('#qaChips').addEventListener('click', e => {
    const b = e.target.closest('[data-ignore]');
    if (!b) return;
    qaIgnore.add(b.dataset.ignore);
    renderQuickChips(); qaInput.focus();
  });

  /* "#" suggestions while typing a project name */
  function updateSuggest() {
    const pos = qaInput.selectionStart ?? qaInput.value.length;
    const m = qaInput.value.slice(0, pos).match(/(^|\s)#([^#!]{0,40})$/);
    const box = $('#qaSuggest');
    if (!m || !projects.length) { qaSuggest.items = []; box.hidden = true; return; }
    const q = m[2].toLowerCase(), qn = q.replace(/[^a-z0-9]+/g, '');
    // "#Kitchen " already names a project exactly: stop suggesting, so Enter adds the task
    if (/\s$/.test(q) && projects.some(p => p.name.toLowerCase() === q.trim())) { qaSuggest.items = []; box.hidden = true; return; }
    const scored = projects.map(p => {
      const n = p.name.toLowerCase(), nn = n.replace(/[^a-z0-9]+/g, '');
      return { p, s: n.startsWith(q) ? 0 : nn.startsWith(qn) ? 1 : n.includes(q) ? 2 : -1 };
    }).filter(x => x.s >= 0 && !(x.p.name.toLowerCase() === q.trimEnd() && q.endsWith(' '))).sort((a, b) => a.s - b.s).slice(0, 6);
    if (!scored.length || (q.includes(' ') && scored[0].s !== 0)) { qaSuggest.items = []; box.hidden = true; return; }
    qaSuggest = { items: scored.map(x => x.p), idx: Math.min(qaSuggest.idx, scored.length - 1), from: pos - m[2].length - 1 };
    box.innerHTML = qaSuggest.items.map((p, i) => `<button type="button" role="option" class="qa-opt ${i === qaSuggest.idx ? 'on' : ''}" data-i="${i}" aria-selected="${i === qaSuggest.idx}">
        <span class="proj-dot" style="background:${esc(p.color)}"></span><span>${esc(p.name)}</span><small>${esc(pathOf(p))}</small></button>`).join('');
    box.hidden = false;
  }
  function pickSuggest(i) {
    const p = qaSuggest.items[i]; if (!p) return;
    const pos = qaInput.selectionStart ?? qaInput.value.length, v = qaInput.value;
    const next = v.slice(0, qaSuggest.from) + '#' + p.name + ' ' + v.slice(pos).replace(/^\s+/, '');
    qaInput.value = next;
    const caret = qaSuggest.from + p.name.length + 2;
    qaInput.setSelectionRange(caret, caret);
    qaSuggest = { items: [], idx: 0, from: -1 }; $('#qaSuggest').hidden = true;
    renderQuickChips(); qaInput.focus();
  }
  $('#qaSuggest').addEventListener('mousedown', e => e.preventDefault());
  $('#qaSuggest').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) pickSuggest(Number(b.dataset.i)); });

  qaInput.addEventListener('input', () => {
    if (!qaInput.value.trim()) qaIgnore = new Set();
    updateSuggest(); renderQuickChips();
  });
  qaInput.addEventListener('focus', renderQuickChips);
  qaInput.addEventListener('blur', () => setTimeout(() => { $('#qaSuggest').hidden = true; if (document.activeElement !== qaInput) renderQuickChips(); }, 120));
  qaInput.addEventListener('keydown', e => {
    const open = !$('#qaSuggest').hidden && qaSuggest.items.length;
    if (open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      e.preventDefault();
      qaSuggest.idx = (qaSuggest.idx + (e.key === 'ArrowDown' ? 1 : -1) + qaSuggest.items.length) % qaSuggest.items.length;
      updateSuggest(); return;
    }
    if (open && (e.key === 'Enter' || e.key === 'Tab')) { e.preventDefault(); pickSuggest(qaSuggest.idx); return; }
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (open) { $('#qaSuggest').hidden = true; qaSuggest.items = []; }
      else if (qaInput.value) { qaInput.value = ''; qaIgnore = new Set(); renderQuickChips(); }
      else qaInput.blur();
    }
  });
  $('#quickAdd').addEventListener('submit', e => {
    e.preventDefault();
    const r = quickParse();
    if (!r.title) { renderQuickChips(); qaInput.focus(); return; }
    const data = { title: r.title, projectId: projectOf(r.projectId) ? r.projectId : null };
    if (!data.projectId && !r.typedProject && isDash(prefs.view)) data.projectId = ensureGeneralProject();
    if (r.due) data.due = r.due;
    if (r.due && r.dueTime) data.dueTime = r.dueTime;
    if (r.priority) data.priority = r.priority;
    const saving = createTask(data);
    const where = projectOf(data.projectId)?.name || NO_PROJECT.name;
    toast(`Added to ${where}${data.due ? ' · ' + fmtDue(data) : ''}`, { action: 'Open', onAction: () => saving.then(ref => ref && openDrawer(ref.id)) });
    qaInput.value = ''; qaIgnore = new Set();
    renderQuickChips(); qaInput.focus();
  });
  $('#qaMore').addEventListener('click', () => {
    const r = quickParse();
    const preset = { projectId: projectOf(r.projectId) ? r.projectId : (!r.typedProject && isDash(prefs.view) ? ensureGeneralProject() : null), due: r.due || '', dueTime: r.due ? (r.dueTime || '') : '' };
    if (r.title) preset.title = r.title;
    if (r.priority) preset.priority = r.priority;
    qaInput.value = ''; qaIgnore = new Set(); renderQuickChips();
    openDrawer(null, preset);
  });
  function focusQuickAdd() {
    if ($('#drawer').classList.contains('open')) closeDrawer();
    window.scrollTo(0, 0);
    qaInput.focus();
  }

  /* ── Search / jump to (Ctrl+K, "/", or Search on phones) ── */
  function pathOf(p) {
    const names = [];
    for (let a = projectOf(p.parentId), n = 0; a && n < 50; a = projectOf(a.parentId), n++) names.unshift(a.name);
    return names.join(' › ');
  }
  let jump = { items: [], idx: 0 };
  function openJump() {
    const d = $('#jump');
    if (!d.open) d.showModal();
    $('#jumpInput').value = '';
    jump.idx = 0;
    renderJump();
    $('#jumpInput').focus();
  }
  function closeJump() { if ($('#jump').open) $('#jump').close(); }
  function taskMatch(t, q) {
    if (t.title.toLowerCase().includes(q)) return 'title';
    if ((t.notes || '').toLowerCase().includes(q)) return 'notes';
    if (subsOf(t).some(st => (st.title || '').toLowerCase().includes(q) || (st.notes || '').toLowerCase().includes(q))) return 'a subtask';
    if (commentsOf(t).some(c => (c.text || '').toLowerCase().includes(q))) return 'a comment';
    return null;
  }
  function renderJump() {
    const q = $('#jumpInput').value.trim().toLowerCase();
    const today = todayStr(), open = tasks.filter(t => !isDone(t));
    const counts = { today: open.filter(t => t.due && t.due <= today).length, upcoming: open.filter(t => t.due && t.due > today).length,
      overdue: open.filter(isOverdue).length, all: open.length, completed: tasks.length - open.length };
    const pc = projCounts(open);
    const items = [], html = [];
    const head = label => html.push(`<div class="jump-head">${label}</div>`);
    const add = (item, inner) => { item.i = items.length; items.push(item); html.push(`<button type="button" role="option" class="jump-item" data-i="${item.i}">${inner}</button>`); };

    const views = SMART_VIEWS.filter(s => !q || s.label.toLowerCase().includes(q));
    const projs = projects.filter(p => !q || p.name.toLowerCase().includes(q));
    if (q) {
      const v = prefs.view, here = v.kind === 'project' ? projectOf(v.id)?.name : SMART_VIEWS.find(s => s.id === v.id)?.label;
      const hits = tasks.map(t => ({ t, where: taskMatch(t, q) })).filter(x => x.where)
        .sort((a, b) => (isDone(a.t) - isDone(b.t)) || ((a.where === 'title' ? 0 : 1) - (b.where === 'title' ? 0 : 1)) || sortOpen(a.t, b.t));
      head(`Tasks · ${hits.length}`);
      hits.slice(0, 30).forEach(({ t, where }) => {
        const p = projectOf(t.projectId), st = statusOf(t.status);
        add({ kind: 'task', id: t.id }, `<span class="jump-status" style="background:${st.color}" title="${esc(st.label)}"></span>
          <span class="jump-main"><span class="jump-title ${isDone(t) ? 'done' : ''}">${esc(t.title)}</span>
          <small>${[p ? (pathOf(p) ? pathOf(p) + ' › ' : '') + p.name : NO_PROJECT.name, t.due ? fmtDue(t) : '', where !== 'title' ? 'matched in ' + where : ''].filter(Boolean).map(esc).join(' · ')}</small></span>`);
      });
      if (!hits.length) html.push(`<p class="jump-empty">No tasks match “${esc(q)}”.</p>`);
      if (hits.length) add({ kind: 'filter', q }, `<span class="jump-icon">⌕</span><span class="jump-main">Show matches in ${esc(here || 'this list')}<small>Filters the page you're on</small></span>`);
    }
    if (views.length) {
      head('Lists');
      views.forEach(s => add({ kind: 'smart', id: s.id }, `<span class="jump-icon">${s.icon}</span><span class="jump-main">${esc(s.label)}</span><span class="jump-n">${counts[s.id] || ''}</span>`));
    }
    if (projs.length) {
      head('Projects');
      projs.forEach(p => add({ kind: 'project', id: p.id }, `<span class="proj-dot" style="background:${esc(p.color)}"></span>
        <span class="jump-main">${esc(p.name)}${pathOf(p) ? `<small>${esc(pathOf(p))}</small>` : ''}</span><span class="jump-n">${pc[p.id] || ''}</span>`));
    }
    jump.items = items;
    jump.idx = Math.min(jump.idx, Math.max(0, items.length - 1));
    $('#jumpList').innerHTML = html.join('');
    markJump();
  }
  function markJump() {
    $$('.jump-item', $('#jumpList')).forEach(b => {
      const on = Number(b.dataset.i) === jump.idx;
      b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on));
      if (on) b.scrollIntoView({ block: 'nearest' });
    });
  }
  function pickJump(i) {
    const it = jump.items[i]; if (!it) return;
    closeJump();
    if (it.kind === 'smart' || it.kind === 'project') setView({ kind: it.kind, id: it.id });
    else if (it.kind === 'task') openDrawer(it.id);
    else if (it.kind === 'filter') setFilter(it.q);
  }
  $('#jumpInput').addEventListener('input', () => { jump.idx = 0; renderJump(); });
  $('#jumpInput').addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = jump.items.length; if (!n) return;
      jump.idx = (jump.idx + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; markJump();
    } else if (e.key === 'Enter') { e.preventDefault(); pickJump(jump.idx); }
  });
  $('#jumpList').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) pickJump(Number(b.dataset.i)); });
  $('#jumpClose').addEventListener('click', closeJump);
  $('#jump').addEventListener('click', e => { if (e.target === $('#jump')) closeJump(); });   // backdrop
  try { if (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) $('#searchKbd').textContent = '⌘K'; } catch (_) {}

  /* ── Auto-update ──
     A home-screen shortcut on iOS keeps serving cached files for ages. Whenever the app comes back
     to the foreground (and every few minutes while open), peek at index.html uncached; if the
     script/style version tags changed, reload to pick up the new deploy. Waits while a task is
     being edited so nothing typed is lost. */
  const tagsOf = html => ['app.js', 'styles.css'].map(f => (html.match(new RegExp(f.replace('.', '\\.') + '\\?v=([\\w.-]+)')) || [])[1] || '').join('|');
  const runningTags = tagsOf(document.documentElement.outerHTML);
  let updateReady = false, lastCheck = 0;
  async function checkForUpdate() {
    if (document.hidden || updateReady || Date.now() - lastCheck < 2000) return;
    lastCheck = Date.now();
    try {
      const res = await fetch('index.html?_=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) return;
      const tags = tagsOf(await res.text());
      if (tags !== '|' && tags !== runningTags) { updateReady = true; applyUpdate(tags); }
    } catch (_) { /* offline: try again next time */ }
  }
  function applyUpdate(tags) {
    if (draft) { setTimeout(() => applyUpdate(tags), 3000); return; }   // task drawer open: wait until it closes
    // Loop guard: if we already tried to jump to this exact version and still got the old files, stop.
    const key = 'taskBoard.updateTried';
    try { if (sessionStorage.getItem(key) === tags) return; sessionStorage.setItem(key, tags); } catch (_) {}
    toast('Updating…', { duration: 1500 });
    // location.reload() on an iOS home-screen app can be served from the HTTP cache (GitHub Pages
    // sends max-age=600), bringing back the old index.html. Navigating to a never-seen URL forces
    // a fresh fetch of the page, which then pulls the new ?v= tagged app.js / styles.css.
    const v = tags.split('|')[0].replace(/[^\w.-]/g, '') || Date.now();
    setTimeout(() => location.replace(location.pathname + '?v=' + v + location.hash), 400);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(); });
  window.addEventListener('pageshow', checkForUpdate);   // incl. restores from the back/forward cache
  window.addEventListener('focus', checkForUpdate);
  window.addEventListener('online', checkForUpdate);
  setInterval(checkForUpdate, 5 * 60e3);
  setTimeout(checkForUpdate, 1500);
})();
