// Soundslinger Tasks - desktop admin app: core (sign-in, server queue, data, task panel, dialogs, bulk actions)
// Views (table, calendar, board) are in admin-views.js; reports and charts in admin-reports.js.
'use strict';

const BUILD = 'BUILD_ID:2026-12-17.5';
const API_URL = window.SSG_API_URL || 'https://script.google.com/macros/s/AKfycbyfgahbomxXh-cEYFgfhe1brFF7jG8qQl62zvIIZZdAtP6mTYRyTM31E-HrYFqfMeqYFw/exec';
const LOC_SEP = ' | ';
const SESSION_MS = 18 * 60 * 60 * 1000;   // same rule as the phone app: sign in again after 18 hours
const PRIORITIES = ['Urgent', 'High', 'Medium', 'Low'];
const RECURRENCES = [['None', 'Never'], ['Daily', 'Daily'], ['Weekly', 'Weekly'], ['Monthly', 'Monthly'], ['Yearly', 'Yearly']];
// Timing sections, in display order. Weeks run Sunday through Saturday; Later also holds tasks with no due date.
const TIMING = [['overdue', 'Overdue'], ['today', 'Today'], ['tomorrow', 'Tomorrow'], ['week', 'This Week'], ['next', 'Next Week'], ['later', 'Later'], ['done', 'Completed']];
const SHARE_BASE = 'https://jmixon12.github.io/ssg-tasks/';
const COLORS = ['#e8615a', '#f1a26b', '#d9a400', '#5da283', '#3fb5ad', '#4573d2', '#8d84e8', '#d35bd3', '#e8608f', '#7a8b99'];

// ─── Small helpers ────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lsGet = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
const lsDel = (k) => { try { localStorage.removeItem(k); } catch (e) {} };
const lsJSON = (k, d) => { try { return JSON.parse(lsGet(k, '')) || d; } catch (e) { return d; } };
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const colorFor = (name) => { let h = 0; const s = String(name || ''); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return COLORS[h % COLORS.length]; };

// Dates are 'yyyy-MM-dd' calendar days; never parse them as UTC
function parseDay(s) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(String(s || ''));
  return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
}
const pad2 = (n) => String(n).padStart(2, '0');
const ymd = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const daysBetween = (a, b) => Math.round((b - a) / 86400000);
const fmtDay = (d, withYear) => d ? d.toLocaleDateString('en-US', withYear || d.getFullYear() !== today().getFullYear() ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', day: 'numeric' }) : '';
function fmtTime(t) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t || ''));
  if (!m) return '';
  const h = +m[1];
  return (h % 12 || 12) + ':' + m[2] + (h < 12 ? ' AM' : ' PM');
}

// ─── Icons (stroke icons, sized by CSS) ───────────────────────────
const ICON = {
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>',
  cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  board: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3.5" y="4" width="5" height="16" rx="1.5"/><rect x="9.5" y="4" width="5" height="11" rx="1.5"/><rect x="15.5" y="4" width="5" height="13" rx="1.5"/></svg>',
  chart: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M11 18.5h2"/></svg>',
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/></svg>',
  pencil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
  map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="m3 6.5 6-2.5 6 2.5 6-2.5v13.5l-6 2.5-6-2.5-6 2.5z"/><path d="M9 4v13.5M15 6.5V20"/></svg>',
  lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  repeat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M17 2l3 3-3 3M4 11V9a4 4 0 0 1 4-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 0 1-4 4H4"/></svg>',
  ext: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  chevL: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m15 5-7 7 7 7"/></svg>',
  chevR: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="m9 5 7 7-7 7"/></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 4v11m-5-5 5 5 5-5M4 20h16"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 11 12 4l8.5 7M6 9.5V20h4.5v-5.5h3V20H18V9.5"/></svg>',
  team: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/></svg>',
  share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3.5M8 7.5l4-4 4 4M8 10.5H5.5v10h13v-10H16"/></svg>',
  print: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M7 9V3.5h10V9M7 17H4.5V9h15v8H17M7 14h10v6.5H7z"/></svg>',
};
const icon = (name) => '<span class="ico" aria-hidden="true">' + (ICON[name] || '') + '</span>';
function paintIcons(root) { (root || document).querySelectorAll('[data-icon]').forEach((e) => { if (!e.firstChild) e.innerHTML = ICON[e.dataset.icon] || ''; e.setAttribute('aria-hidden', 'true'); }); }

// ─── Server requests ──────────────────────────────────────────────
// Requests go out ONE AT A TIME: when several reach Apps Script together, Google sometimes holds one
// for ~30 seconds and answers with a web page instead of data. Reads (and the few changes that are
// harmless to repeat) get a time limit and two quiet retries; other changes are never repeated.
const SAFE_TO_REPEAT = new Set(['signIn', 'whoAmI', 'getBootJSON', 'getTaskDetailsJSON', 'getTasksJSON', 'getTeamAdminJSON',
  'getLoginLogJSON', 'getPlacesJSON', 'getWeeklySummaryJSON', 'completeTask', 'reopenTask', 'toggleSubtask', 'bulkUpdateTasks']);
const queue = [];
let busy = false;
function deviceLabel() { return 'Mac - Admin app' + (matchMedia('(display-mode: standalone)').matches || navigator.standalone ? ' (Dock)' : ''); }
// Resolves with the function's result (parsed from JSON when it is JSON); rejects with an Error
function api(fn, ...args) {
  return new Promise((resolve, reject) => {
    queue.push({ fn, args, resolve, reject, tries: 0, pin: S.pinOverride || getPin() });
    pump();
  });
}
function pump() {
  if (busy || !queue.length) return;
  busy = true;
  send(queue.shift());
}
function send(job) {
  const repeatable = SAFE_TO_REPEAT.has(job.fn);
  const ctrl = new AbortController();
  let settled = false;
  const timer = repeatable ? setTimeout(() => { ctrl.abort(); finish(null, 'No reply from the server'); }, 20000) : null;
  function finish(res, errMsg) {
    if (settled) return;
    settled = true; clearTimeout(timer);
    if (res) {
      busy = false; pump();
      if (res.ok) {
        let out = res.result;
        if (typeof out === 'string') { try { out = JSON.parse(out); } catch (e) {} }
        job.resolve(out);
        return;
      }
      if (res.auth === false && job.fn !== 'signIn') showSignIn(res.error);
      job.reject(new Error(res.error || 'Unknown error'));
      return;
    }
    if (repeatable && job.tries < 2) { job.tries++; setTimeout(() => send(job), 800 * job.tries); return; }
    busy = false; pump();
    job.reject(new Error(repeatable ? 'Could not reach the server (' + errMsg + ')' : 'The server did not confirm this. Check whether it was saved before trying again.'));
  }
  fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: ctrl.signal,
    body: JSON.stringify({ fn: job.fn, args: job.args, pin: job.pin, device: deviceLabel() }) })
    .then((r) => r.text())
    .then((text) => { let res = null; try { res = JSON.parse(text); } catch (e) {} if (res && typeof res === 'object') finish(res); else finish(null, 'unexpected reply'); })
    .catch((err) => finish(null, err && err.message ? err.message : 'network error'));
}
// For handler results shaped { success, error }
function ok(r) { if (r && r.success === false) throw new Error(r.error || 'Error'); return r; }
const isUnknownRequest = (e) => /Unknown request/.test(String(e && e.message || e));

// ─── State ────────────────────────────────────────────────────────
const S = {
  tasks: [], byId: new Map(), team: [], locations: [], places: {}, admins: [], activity: [],
  loaded: false, loadedAt: 0, loading: false,
  view: 'home',   // the app always opens on Home (an update reload returns to the view that was open)
  f: Object.assign({ quick: 'open', assignee: '', location: '', priority: '' }, lsJSON('ssa_filters', {})),
  q: '',
  selected: new Set(),
  panelId: null, details: null, detailsFor: null, dirty: false,
  pinOverride: '',
};
const getPin = () => lsGet('ssa_pin', '');
const myName = () => lsGet('ssa_user', '');

function locsOf(t) {
  if (Array.isArray(t.Locations) && t.Locations.length) return t.Locations.slice();
  return String(t.Location || '').split(LOC_SEP).map((s) => s.trim()).filter(Boolean);
}
function placeUrl(name) {
  const p = S.places[name];
  if (!p) return '';
  if (p.url) return p.url;
  return isFinite(parseFloat(p.lat)) ? 'https://www.google.com/maps/search/?api=1&query=' + p.lat + ',' + p.lng : '';
}
function coordsUrl(lat, lng) {
  const a = parseFloat(lat), b = parseFloat(lng);
  return isFinite(a) && isFinite(b) ? 'https://www.google.com/maps/search/?api=1&query=' + a + ',' + b : '';
}
// Adds the derived fields every view uses (underscore-prefixed, never sent back to the server)
function norm(t) {
  const n = Object.assign({}, t);
  n._id = String(t['Task ID']);
  n._title = t['Title EN'] || t.Title || '(untitled)';
  n._desc = t['Description EN'] || t.Description || '';
  n._due = parseDay(t['Due Date']);
  n._done = t.Status === 'Complete';
  n._created = parseDay(t['Created Date']);
  n._completed = parseDay(t['Completed Date']);
  n._locs = locsOf(t);
  n._private = t.Private === true || t.Private === 'Yes';
  n._subDone = +t['Subtasks Done'] || 0;
  n._subTotal = +t['Subtasks Total'] || 0;
  const d0 = today();
  // One of the TIMING keys: overdue, today, tomorrow, week (after tomorrow through Saturday), next (next Sunday to Saturday), later, done
  if (n._done) n._state = 'done';
  else if (!n._due) n._state = 'later';
  else {
    const dd = daysBetween(d0, n._due), toSat = 6 - d0.getDay();
    n._state = dd < 0 ? 'overdue' : dd === 0 ? 'today' : dd === 1 ? 'tomorrow' : dd <= toSat ? 'week' : dd <= toSat + 7 ? 'next' : 'later';
  }
  return n;
}
function setTasks(list) {
  S.tasks = list.map(norm);
  S.byId = new Map(S.tasks.map((t) => [t._id, t]));
  for (const id of [...S.selected]) if (!S.byId.has(id)) S.selected.delete(id);
}
const taskById = (id) => S.byId.get(String(id));
function stateLabel(t) {
  if (t._state === 'done') return '<span class="pill done">Done' + (t._completed ? ' ' + esc(fmtDay(t._completed)) : '') + '</span>';
  if (t._state === 'overdue') return '<span class="pill overdue">Overdue ' + daysBetween(t._due, today()) + 'd</span>';
  if (t._state === 'today') return '<span class="pill today">Due today</span>';
  return '<span class="pill open">Open</span>';
}

// Tasks + activity + lists in one request (the only way the app loads data)
async function loadAll(quiet) {
  if (S.loading) return;
  S.loading = true;
  setSync('Updating…');
  spinStart();
  try {
    const r = ok(await api('getBootJSON', true));
    setTasks(r.tasks || []);
    S.activity = (r.activity && Array.isArray(r.activity.items)) ? r.activity.items : [];
    const byName = (a, b) => collator.compare(a, b);
    S.team = (r.team || []).slice().sort(byName);
    S.locations = (r.locations || []).slice().sort(byName);
    S.admins = r.admins || [];
    S.places = {};
    (r.places || []).forEach((p) => { if (p && p.name) S.places[p.name] = p; });
    S.loaded = true; S.loadedAt = Date.now();
    setSync('');
    renderAll();
  } catch (e) {
    setSync('Not updated');
    if (!quiet || !S.loaded) toast(e.message);
  } finally { S.loading = false; spinStop(); }
}
// The refresh icon turns while anything is loading. It finishes its current turn before stopping, so a quick reply still shows.
let spinCount = 0, spinAt = 0;
const SPIN_MS = 800;
function spinStart() {
  if (spinCount++ === 0) { spinAt = Date.now(); $('refreshBtn').classList.add('spinning'); $('refreshBtn').setAttribute('aria-busy', 'true'); }
}
function spinStop() {
  if (spinCount === 0 || --spinCount > 0) return;
  const left = SPIN_MS - ((Date.now() - spinAt) % SPIN_MS);
  setTimeout(() => { if (spinCount === 0) { $('refreshBtn').classList.remove('spinning'); $('refreshBtn').removeAttribute('aria-busy'); } }, left);
}
// Refresh button and the R key: tasks, plus the team list when the Team view is open
function refresh() {
  loadAll();
  if (S.view === 'team' && typeof loadMembers === 'function') loadMembers();
}
function setSync(text) {
  const el = $('syncStatus');
  if (text) { el.textContent = text; return; }
  const mins = Math.floor((Date.now() - S.loadedAt) / 60000);
  el.textContent = S.loadedAt ? (mins < 1 ? 'Updated just now' : 'Updated ' + mins + ' min ago') : '';
}

// ─── Sign-in ──────────────────────────────────────────────────────
function showSignIn(msg) {
  ['ssa_pin', 'ssa_user', 'ssa_signed_at'].forEach(lsDel);
  S.tasks = []; S.byId = new Map(); S.loaded = false; S.selected.clear(); S.panelId = null;
  $('shell').hidden = true; $('bulkbar').hidden = true; $('panel').hidden = true; $('shell').classList.remove('panel-open'); S.dirty = false;
  $('signin').hidden = false;
  $('pinMsg').textContent = msg || '';
  $('pinInput').value = '';
  $('pinInput').focus();
}
async function submitPin(ev) {
  ev.preventDefault();
  const pin = $('pinInput').value.trim();
  if (!pin) return;
  $('pinBtn').disabled = true; $('pinMsg').textContent = '';
  S.pinOverride = pin;
  try {
    const member = await api('signIn');
    if (!member || !member.admin) { $('pinMsg').textContent = 'This app is for admins. Use the phone app instead.'; return; }
    lsSet('ssa_pin', pin); lsSet('ssa_user', member.name); lsSet('ssa_signed_at', String(Date.now()));
    startApp();
  } catch (e) {
    $('pinMsg').textContent = e.message; $('pinInput').value = '';
  } finally { S.pinOverride = ''; $('pinBtn').disabled = false; }
}
function sessionExpired() {
  const at = parseInt(lsGet('ssa_signed_at', ''), 10);
  return !at || Date.now() - at > SESSION_MS;
}
function checkSession() {
  if (getPin() && sessionExpired()) { api('signOut').catch(() => {}); showSignIn('For security, you are signed out after 18 hours. Please sign in again.'); return false; }
  return !!getPin();
}
function signOut() { api('signOut').catch(() => {}); showSignIn(''); }

function startApp() {
  $('signin').hidden = true; $('shell').hidden = false;
  $('whoName').textContent = myName();
  switchView(S.view, true);
  loadAll();
  // Picks up a change to this person's admin status since they signed in
  api('whoAmI').then((m) => { if (m && !m.admin) showSignIn('This app is for admins.'); else if (m) { lsSet('ssa_user', m.name); $('whoName').textContent = m.name; } }).catch(() => {});
}

// ─── Updates: reload when a new version is published ──────────────
let updating = false;
function checkForUpdate() {
  if (updating) return;
  fetch(location.pathname + '?check=' + Date.now(), { cache: 'no-store' }).then((r) => r.text()).then((text) => {
    const m = /BUILD_ID:([\w.-]+)/.exec(text);
    if (!m || 'BUILD_ID:' + m[1] === BUILD || S.dirty || $('dlg').open) return;
    try { if (sessionStorage.getItem('ssa_reload_to') === m[1]) return; sessionStorage.setItem('ssa_reload_to', m[1]); } catch (e) { return; }
    updating = true;
    try { sessionStorage.setItem('ssa_view_once', S.view); } catch (e) {}
    location.replace(location.pathname + '?v=' + encodeURIComponent(m[1]));
  }).catch(() => {});
}

// ─── Views ────────────────────────────────────────────────────────
const VIEWS = {};   // filled in by admin-views.js and admin-reports.js: { title, render(), filters() }
function switchView(name, first) {
  if (!VIEWS[name]) name = 'home';
  S.view = name; lsSet('ssa_view', name);
  document.querySelectorAll('.nav[data-view]').forEach((b) => { if (b.dataset.view === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  for (const k of Object.keys(VIEWS)) $('view-' + k).hidden = k !== name;
  $('viewTitle').textContent = VIEWS[name].title;
  renderAll();
}
function renderAll() {
  if (!S.loaded) { $('view-' + S.view).innerHTML = '<div class="empty">Loading…</div>'; $('filters').innerHTML = ''; return; }
  const v = VIEWS[S.view];
  $('filters').innerHTML = v.filters ? v.filters() : '';
  v.render();
  renderBulkbar();
  if (S.panelId) renderPanel();
}
function saveFilters() { lsSet('ssa_filters', JSON.stringify(S.f)); }

// Shared filters (assignee, location, priority, search) used by the table, calendar, and board
function matchesFilters(t, opts) {
  const f = S.f;
  if (f.assignee && t.Assignee !== f.assignee && !(f.assignee === '__none' && !t.Assignee)) return false;
  if (f.location && !(f.location === '__none' ? !t._locs.length : t._locs.includes(f.location))) return false;
  if (f.priority && (t.Priority || 'Medium') !== f.priority) return false;
  if (S.q) {
    const hay = [t._title, t.Title, t._desc, t.Assignee, t._locs.join(' '), t['Created By']].join(' ').toLowerCase();
    if (!S.q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))) return false;
  }
  if (opts && opts.quick) {
    const q = f.quick;
    if (q === 'open' && t._done) return false;
    if (q !== 'open' && q !== 'all' && TIMING.some(([k]) => k === q) && t._state !== q) return false;
  }
  return true;
}
const opt = (v, label, cur) => '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(label) + '</option>';
function personOptions(cur, withAny) {
  let h = withAny ? opt('', 'Anyone', cur) + opt('__none', 'Unassigned', cur) : '';
  // View-only people can't be assigned tasks. The server leaves them out of the team list; S.viewers is a second guard.
  h += opt('Team', 'Team', cur) + S.team.filter((n) => n !== 'Team' && !(S.viewers && S.viewers.has(n))).map((n) => opt(n, n + (S.admins.includes(n) ? ' (admin)' : ''), cur)).join('');
  if (cur && cur !== '__none' && cur !== 'Team' && !S.team.includes(cur)) h += opt(cur, cur, cur);
  return h;
}
function locationOptions(cur, withAny) {
  let h = withAny ? opt('', 'Any location', cur) + opt('__none', 'No location', cur) : opt('', 'No location', cur);
  h += S.locations.map((n) => opt(n, n, cur)).join('');
  if (cur && cur !== '__none' && !S.locations.includes(cur)) h += opt(cur, cur, cur);
  return h;
}
function sharedFilterControls() {
  const f = S.f;
  return '<select class="input" data-filter="assignee" aria-label="Assigned to">' + personOptions(f.assignee, true) + '</select>' +
    '<select class="input" data-filter="location" aria-label="Location">' + locationOptions(f.location, true) + '</select>' +
    '<select class="input" data-filter="priority" aria-label="Priority">' + opt('', 'Any priority', f.priority) + PRIORITIES.map((p) => opt(p, p, f.priority)).join('') + '</select>' +
    (f.assignee || f.location || f.priority ? '<button type="button" class="linkbtn" data-act="clearFilters">Clear filters</button>' : '');
}

// ─── Task panel ───────────────────────────────────────────────────
function openPanel(id) {
  if (S.dirty && S.panelId && S.panelId !== id && !confirm('Discard your unsaved changes to this task?')) return;
  S.panelId = id; S.dirty = false; S.details = null; S.detailsFor = null;
  $('panel').hidden = false; $('shell').classList.add('panel-open');
  renderPanel();
  loadDetails(id);
  document.querySelectorAll('[data-task-row]').forEach((r) => r.classList.toggle('open', r.dataset.taskRow === id));
}
function closePanel() {
  if (S.dirty && !confirm('Discard your unsaved changes to this task?')) return;
  S.panelId = null; S.dirty = false;
  $('panel').hidden = true; $('panel').innerHTML = ''; $('shell').classList.remove('panel-open');
  document.querySelectorAll('[data-task-row].open').forEach((r) => r.classList.remove('open'));
}
async function loadDetails(id) {
  try {
    const r = ok(await api('getTaskDetailsJSON', id));
    if (S.panelId !== id) return;
    S.details = { subs: r.subs || [], photos: r.photos || [], comments: r.comments || [] };
    S.detailsFor = id;
    renderPanelDetails();
  } catch (e) { if (S.panelId === id) $('panelDetails').innerHTML = '<div class="msg">' + esc(e.message) + '</div>'; }
}
// Editable fields for a task (used by the panel and the New task dialog)
function taskFormHtml(t, prefix) {
  const v = (k, d) => (t && t[k] !== undefined && t[k] !== '' ? t[k] : d);
  const locs = t ? t._locs : [];
  const isAdminAssignee = S.admins.includes(v('Assignee', ''));
  return '<label class="field"><span>Description</span><textarea class="input" id="' + prefix + 'Desc" rows="3">' + esc(t ? (t.Description || '') : '') + '</textarea></label>' +
    '<div class="row2"><label class="field"><span>Assigned to</span><select class="input" id="' + prefix + 'Assign">' + (t ? '' : opt('', 'Choose…', '')) + personOptions(v('Assignee', ''), false) + '</select></label>' +
    '<label class="field"><span>Priority</span><select class="input" id="' + prefix + 'Pri">' + PRIORITIES.map((p) => opt(p, p, v('Priority', 'Medium'))).join('') + '</select></label></div>' +
    '<div class="row2"><label class="field"><span>Due date</span><input class="input" type="date" id="' + prefix + 'Due" value="' + esc(v('Due Date', '')) + '"></label>' +
    '<label class="field"><span>Time (optional)</span><input class="input" type="time" id="' + prefix + 'Time" value="' + esc(String(v('Due Time', '')).slice(0, 5)) + '"></label></div>' +
    '<div class="field"><span>Locations' + (locs.length > 1 ? ' (each one is also a subtask)' : '') + '</span><div class="locpick" id="' + prefix + 'Locs">' +
      S.locations.concat(locs.filter((l) => !S.locations.includes(l))).map((l) =>
        '<button type="button" class="chip" data-loc="' + esc(l) + '" aria-pressed="' + locs.includes(l) + '"><span class="swatch" style="background:' + colorFor(l) + '"></span>' + esc(l) + '</button>').join('') +
    '</div></div>' +
    '<div class="row2"><label class="field"><span>Repeats</span><select class="input" id="' + prefix + 'Rec">' + RECURRENCES.map(([k, label]) => opt(k, label, v('Recurrence', 'None'))).join('') + '</select></label>' +
    '<label class="field"><span>Private</span><span class="check"><input type="checkbox" id="' + prefix + 'Priv"' + (t && t._private ? ' checked' : '') + (isAdminAssignee ? '' : ' disabled') + '> Only admins can see it' + (isAdminAssignee ? '' : ' (assign to an admin first)') + '</span></label></div>';
}
function readTaskForm(prefix, titleId) {
  const locs = [...document.querySelectorAll('#' + prefix + 'Locs .chip[aria-pressed="true"]')].map((b) => b.dataset.loc);
  return {
    title: $(titleId).value.trim(), desc: $(prefix + 'Desc').value.trim(), assignee: $(prefix + 'Assign').value,
    pri: $(prefix + 'Pri').value, due: $(prefix + 'Due').value, time: $(prefix + 'Time').value,
    locs, rec: $(prefix + 'Rec').value, priv: $(prefix + 'Priv').checked && !$(prefix + 'Priv').disabled,
  };
}
function validateTask(v) {
  if (!v.title) return 'A title is required.';
  if (!v.assignee) return 'Choose who it is assigned to.';
  if (!v.due) return 'A due date is required.';
  return '';
}
function renderPanel() {
  const t = taskById(S.panelId);
  const p = $('panel');
  if (!t) { p.innerHTML = '<div class="panel-head"><span class="grow"></span><button type="button" class="iconbtn" data-act="closePanel" aria-label="Close">' + icon('close') + '</button></div><div class="empty">This task was deleted or is no longer visible.</div>'; return; }
  if (S.dirty) return;   // never overwrite edits in progress
  const focused = document.activeElement;
  if (focused && p.contains(focused) && /^(INPUT|TEXTAREA|SELECT)$/.test(focused.tagName) && focused.value) return;   // or something being typed
  p.innerHTML =
    '<div class="panel-head">' +
      (t._done ? '<button type="button" class="btn" data-act="reopen">Reopen</button>' : '<button type="button" class="btn primary" data-act="complete">' + icon('check') + 'Mark complete</button>') +
      '<span class="grow"></span>' +
      '<button type="button" class="iconbtn" data-act="shareTask" title="Share a reminder with the team" aria-label="Share">' + icon('share') + '</button>' +
      '<a class="iconbtn" href="./?task=' + encodeURIComponent(t._id) + '" target="_blank" rel="noopener" title="Open in the phone app">' + icon('ext') + '</a>' +
      '<button type="button" class="iconbtn" data-act="duplicate" title="Duplicate" aria-label="Duplicate">' + icon('copy') + '</button>' +
      '<button type="button" class="iconbtn" data-act="deleteOne" title="Delete" aria-label="Delete">' + icon('trash') + '</button>' +
      '<button type="button" class="iconbtn" data-act="closePanel" title="Close (Esc)" aria-label="Close">' + icon('close') + '</button>' +
    '</div>' +
    '<div class="panel-body" id="panelBody">' +
      '<input class="input title-input" id="pTitle" value="' + esc(t.Title || t._title) + '" aria-label="Title">' +
      (t['Title EN'] && t.Title && t['Title EN'] !== t.Title ? '<div class="faint" style="margin:-2px 0 8px">English: ' + esc(t['Title EN']) + '</div>' : '') +
      '<div style="margin:6px 0 12px">' + stateLabel(t) + (t._private ? ' <span class="pill open">' + icon('lock') + 'Private</span>' : '') +
        (t.Recurrence && t.Recurrence !== 'None' ? ' <span class="pill open">' + icon('repeat') + esc(t.Recurrence) + '</span>' : '') + '</div>' +
      taskFormHtml(t, 'p') +
      '<div class="savebar" id="pSavebar" hidden><span class="msg" id="pMsg" style="margin:0;flex:1"></span><button type="button" class="btn" data-act="revert">Cancel</button><button type="button" class="btn primary" data-act="saveTask" id="pSave">Save changes</button></div>' +
      '<div id="panelDetails">' + (S.detailsFor === t._id ? '' : '<div class="faint" style="margin-top:16px">Loading subtasks, photos, and comments…</div>') + '</div>' +
      '<h2>Details</h2><div class="meta">' +
        '<span>Created</span><b>' + esc(fmtDay(t._created, true)) + (t['Created By'] ? ' by ' + esc(t['Created By']) : '') + '</b>' +
        (t._done ? '<span>Completed</span><b>' + esc(fmtDay(t._completed, true)) + (t['Completed By'] ? ' by ' + esc(t['Completed By']) : '') + '</b>' : '') +
        (t['Last Updated Date'] ? '<span>Last updated</span><b>' + esc(fmtDay(parseDay(t['Last Updated Date']), true)) + '</b>' : '') +
        (coordsUrl(t['Photo Latitude'], t['Photo Longitude']) ? '<span>Photo location</span><b><a href="' + esc(coordsUrl(t['Photo Latitude'], t['Photo Longitude'])) + '" target="_blank" rel="noopener">Open map</a></b>' : '') +
      '</div>' +
    '</div>';
  if (S.detailsFor === t._id) renderPanelDetails();
}
function renderPanelDetails() {
  const box = $('panelDetails'), d = S.details, t = taskById(S.panelId);
  if (!box || !d || !t) return;
  const subName = (id) => { const s = d.subs.find((x) => x['Subtask ID'] === id); return s ? (s['Text EN'] || s.Text) : ''; };
  const subs = d.subs.slice().sort((a, b) => (+a.Order || 0) - (+b.Order || 0));
  let h = '<h2>Subtasks <span class="count">' + subs.filter((s) => s.Done === true || s.Done === 'TRUE' || s.Done === 'Yes').length + '/' + subs.length + '</span></h2>';
  h += subs.length ? '<ul class="sublist">' + subs.map((s) => {
    const done = s.Done === true || s.Done === 'TRUE' || s.Done === 'Yes';
    const map = s.Location ? placeUrl(s.Location) : '';
    return '<li class="' + (done ? 'done' : '') + '"><input type="checkbox" data-act="toggleSub" data-arg="' + esc(s['Subtask ID']) + '"' + (done ? ' checked' : '') + ' aria-label="Done">' +
      '<span class="stext">' + esc(s['Text EN'] || s.Text) + (s['Done By'] && done ? ' <span class="faint">· ' + esc(s['Done By']) + '</span>' : '') + '</span>' +
      (map ? '<a class="iconbtn" href="' + esc(map) + '" target="_blank" rel="noopener" title="Map">' + icon('map') + '</a>' : '') +
      (s.Location ? '' : '<button type="button" class="iconbtn" data-act="editSub" data-arg="' + esc(s['Subtask ID']) + '" title="Edit">' + icon('pencil') + '</button>' +
        '<button type="button" class="iconbtn" data-act="deleteSub" data-arg="' + esc(s['Subtask ID']) + '" title="Delete">' + icon('trash') + '</button>') +
      '</li>';
  }).join('') + '</ul>' : '<div class="faint">No subtasks</div>';
  h += '<form class="addline" data-form="addSub"><input class="input" id="newSub" placeholder="Add a subtask" aria-label="New subtask"><button class="btn">Add</button></form>';

  h += '<h2>Photos <span class="count">' + d.photos.length + '</span><span class="faint" id="photoStatus" role="status"></span>' +
    '<label class="linkbtn addphotos">Add photos<input type="file" id="panelPhotos" class="sr-only" accept="' + PHOTO_ACCEPT + '" multiple></label></h2>';
  h += d.photos.length ? '<div class="photos">' + d.photos.map((ph) => {
    const fid = ph['File ID'] || '', big = fid ? 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(fid) + '&sz=w2000' : (ph['File URL'] || '');
    const thumb = fid ? 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(fid) + '&sz=w400' : big;
    const map = coordsUrl(ph.Latitude, ph.Longitude);
    return '<a href="' + esc(big) + '" target="_blank" rel="noopener" title="' + esc((ph['Uploaded By'] || '') + ' ' + (ph['Uploaded Date'] || '')) + '"><img src="' + esc(thumb) + '" alt="Photo" loading="lazy">' +
      (map ? '<span class="pin" data-href="' + esc(map) + '">Map</span>' : '') + '</a>';
  }).join('') + '</div>' : '<div class="faint">No photos yet. Drag one here or click Add photos.</div>';

  const comments = d.comments.slice().sort((a, b) => String(b.Date + b.Time).localeCompare(String(a.Date + a.Time)));
  h += '<h2>Comments <span class="count">' + comments.length + '</span></h2>';
  h += '<form class="addline" data-form="addComment" style="margin:0 0 10px"><input class="input" id="newComment" placeholder="Write a comment" aria-label="New comment"><button class="btn">Post</button></form>';
  h += comments.length ? '<div class="comments">' + comments.map((c) =>
    '<div class="comment"><div class="by"><b>' + esc(c.Author) + '</b> · ' + esc(fmtDay(parseDay(c.Date), true)) + ' ' + esc(fmtTime(c.Time)) +
      (c['Subtask ID'] && subName(c['Subtask ID']) ? ' · about “' + esc(subName(c['Subtask ID'])) + '”' : '') + '</div>' +
      esc(c['Text EN'] || c.Text) + (c['Text EN'] && c.Text && c['Text EN'] !== c.Text ? '<div class="faint" style="margin-top:3px">' + esc(c.Text) + '</div>' : '') + '</div>').join('') + '</div>' : '<div class="faint">No comments yet</div>';
  box.innerHTML = h;
}
function markDirty() {
  if (!S.panelId) return;
  S.dirty = true;
  $('pSavebar').hidden = false;
}
async function saveTask() {
  const t = taskById(S.panelId); if (!t) return;
  const v = readTaskForm('p', 'pTitle');
  const err = validateTask(v);
  if (err) { $('pMsg').textContent = err; return; }
  $('pSave').disabled = true; $('pMsg').textContent = '';
  try {
    ok(await api('updateTask', t._id, v.title, v.desc, v.assignee, v.pri, v.locs.join(LOC_SEP), v.due, v.time, v.rec, '', { locations: v.locs, private: v.priv }));
    S.dirty = false;
    toast('Saved');
    await loadAll(true);
    if (S.panelId === t._id) loadDetails(t._id);   // location subtasks may have changed
  } catch (e) { $('pMsg').textContent = e.message; $('pSave').disabled = false; }
}

// ─── Photos ───────────────────────────────────────────────────────
// Same limits as the phone app and server: images only, 10 MB each, 5 at a time
const PHOTO_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/heic': 'heic', 'image/heif': 'heif', 'image/webp': 'webp' };
const MAX_PHOTO_MB = 10, MAX_PHOTOS = 5;
let picks = [];   // photos chosen in the New task dialog, not uploaded yet: [{ file, url }]
function clearPicks() { picks.forEach((p) => URL.revokeObjectURL(p.url)); picks = []; }
// Returns { files, problems }. Image types the server doesn't take (e.g. a pasted TIFF) become JPEGs.
async function preparePhotos(list) {
  const files = [], problems = [];
  for (const f of list) {
    let file = f, type = (f.type || '').toLowerCase();
    if (!type) {   // some files arrive without a type; go by the extension
      const ext = (/\.([a-z]+)$/i.exec(f.name) || [])[1] || '';
      type = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', heif: 'image/heif', webp: 'image/webp' }[ext.toLowerCase()] || '';
      if (type) file = new File([f], f.name, { type });
    }
    if (!PHOTO_TYPES[type]) {
      try {
        if (!type.startsWith('image/')) throw new Error('not an image');
        const bmp = await createImageBitmap(f), c = document.createElement('canvas');
        c.width = bmp.width; c.height = bmp.height; c.getContext('2d').drawImage(bmp, 0, 0);
        const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
        file = new File([blob], f.name.replace(/\.[^.]*$/, '') + '.jpg', { type: 'image/jpeg' });
      } catch (e) { problems.push(f.name + ' is not a photo (use JPEG, PNG, HEIC, or WebP).'); continue; }
    }
    if (file.size > MAX_PHOTO_MB * 1048576) { problems.push(f.name + ' is too large (' + (file.size / 1048576).toFixed(1) + ' MB; the limit is ' + MAX_PHOTO_MB + ' MB).'); continue; }
    files.push(file);
  }
  return { files, problems };
}
const readBase64 = (file) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(',')[1] || '');
  r.onerror = () => reject(new Error('Could not read ' + file.name));
  r.readAsDataURL(file);
});
// Uploads one at a time and keeps going if one fails. Returns the messages for any that failed.
async function uploadPhotos(taskId, taskTitle, files, onProgress) {
  const failed = [];
  for (let i = 0; i < files.length; i++) {
    if (onProgress) onProgress(i, files.length);
    try { ok(await api('savePhoto', taskId, '', await readBase64(files[i]), files[i].name, files[i].type, '', taskTitle || '', '')); }
    catch (e) { failed.push(files[i].name + ': ' + e.message); }
  }
  if (onProgress) onProgress(files.length, files.length);
  return failed;
}
const PHOTO_ACCEPT = 'image/jpeg,image/png,image/heic,image/heif,image/webp,.heic,.heif';
function photoPickerHtml() {
  return '<div class="field"><span>Photos (optional)</span><div class="dropzone" id="nDrop"><div class="picks" id="nPicks"></div>' +
    '<label class="btn">' + icon('plus') + 'Add photos<input type="file" id="nPhotos" class="sr-only" accept="' + PHOTO_ACCEPT + '" multiple></label>' +
    '<span class="faint">or drag them here, or paste with ⌘V</span></div></div>';
}
function renderPicks() {
  const box = $('nPicks'); if (!box) return;
  box.innerHTML = picks.map((p, i) => '<span class="pick"><img src="' + p.url + '" alt="' + esc(p.file.name) + '" title="' + esc(p.file.name) + '">' +
    '<button type="button" data-act="removePick" data-arg="' + i + '" aria-label="Remove ' + esc(p.file.name) + '">' + icon('close') + '</button></span>').join('');
}
async function addPicks(list) {
  const { files, problems } = await preparePhotos(list);
  if (!$('nPicks')) return;   // the dialog was closed meanwhile
  const room = MAX_PHOTOS - picks.length;
  if (files.length > room) problems.push('Up to ' + MAX_PHOTOS + ' photos per task here. You can add more after it’s created.');
  files.slice(0, room).forEach((file) => picks.push({ file, url: URL.createObjectURL(file) }));
  $('dlgMsg').textContent = problems.join(' ');
  renderPicks();
}
// Add photos to the task that's open in the panel: uploads right away
async function addPanelPhotos(list) {
  const t = taskById(S.panelId); if (!t || S.uploading) return;
  const { files, problems } = await preparePhotos(list);
  if (files.length > MAX_PHOTOS) problems.push('Only the first ' + MAX_PHOTOS + ' were added. Add the rest next.');
  S.uploading = true;
  let failed = [];
  try {
    failed = await uploadPhotos(t._id, t.Title, files.slice(0, MAX_PHOTOS), (n, total) => { const s = $('photoStatus'); if (s && S.panelId === t._id) s.textContent = n < total ? 'Uploading ' + (n + 1) + ' of ' + total + '…' : ''; });
  } finally { S.uploading = false; }
  const msgs = problems.concat(failed);
  if (msgs.length) toast(msgs.join(' ')); else if (files.length) toast(files.length === 1 ? 'Photo added' : files.length + ' photos added');
  if (files.length && S.panelId === t._id) await loadDetails(t._id);
  if (files.length) loadAll(true);   // a new photo can give the task a map location
}

// ─── Dialog ───────────────────────────────────────────────────────
// One reusable modal. onOk(form) may throw to show an error and keep the dialog open.
let dlgOnOk = null;
function openDialog({ title, body, okText = 'OK', danger = false, wide = false, onOk, hideCancel = false }) {
  const d = $('dlg');
  $('dlgTitle').textContent = title;
  $('dlgBody').innerHTML = body;
  $('dlgMsg').textContent = '';
  $('dlgOk').textContent = okText;
  $('dlgOk').className = 'btn ' + (danger ? 'danger solid' : 'primary');
  $('dlgOk').disabled = false;
  $('dlgCancel').hidden = hideCancel;
  d.classList.toggle('wide', wide);
  dlgOnOk = onOk;
  paintIcons(d);
  d.showModal();
  const first = d.querySelector('#dlgBody [autofocus]') || (danger ? $('dlgCancel') : d.querySelector('#dlgBody input, #dlgBody select, #dlgBody textarea') || $('dlgOk'));
  if (first) first.focus();
}
async function dialogSubmit(ev) {
  ev.preventDefault();
  if (!dlgOnOk) { $('dlg').close(); return; }
  $('dlgOk').disabled = true; $('dlgMsg').textContent = '';
  try {
    const keepOpen = await dlgOnOk($('dlgForm'));
    if (!keepOpen) $('dlg').close();
  } catch (e) { $('dlgMsg').textContent = e.message; }
  finally { $('dlgOk').disabled = false; }
}
function setProgress(done, total, what) {
  let bar = $('dlgProgress');
  if (!bar) { $('dlgBody').insertAdjacentHTML('beforeend', '<div class="progress"><i id="dlgProgress"></i></div><div class="faint" id="dlgProgressText" style="margin-top:6px"></div>'); bar = $('dlgProgress'); }
  bar.style.width = Math.round((done / Math.max(total, 1)) * 100) + '%';
  $('dlgProgressText').textContent = done + ' of ' + total + (what ? ' ' + what : '');
}

// ─── Share a task reminder ────────────────────────────────────────
// Same message as the "Share Task" shortcut. WhatsApp shows *text* in bold.
function shareLink(id) {
  const m = /^([0-9a-f]{8})-/i.exec(String(id));
  return SHARE_BASE + (m ? '?t=' + m[1] : '?task=' + encodeURIComponent(id));
}
function shareText(t) {
  const lines = ['*Ver la traducción al español en la app de tareas:* ' + shareLink(t._id), '', '*Task reminder:* ' + t._title];
  // Overdue: a first line (Spanish, then English) saying it must be marked complete if it's already done
  if (t._state === 'overdue') lines.unshift("*Esta tarea está atrasada.* Si ya está terminada, debe marcarse como 'Completa' en la app de tareas.",
    "*This task is overdue.* If it is already complete, it needs to be marked 'Complete' in the task app.", '');
  if (t._desc) lines.push('*Description:* ' + t._desc);
  if (t._due) lines.push('*Due:* ' + t._due.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) + (t._state === 'overdue' ? ' (overdue)' : ''));
  lines.push('*Assigned to:* ' + (t.Assignee || 'Unassigned'), '', '*Debe marcar esta tarea como \'Completa\' en la app cuando esté terminada.*');
  return lines.join('\n');
}
function copyText(text) {
  const done = () => toast('Message copied.');
  const fallback = () => {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(ta); ta.select();
    let copied = false;
    try { copied = document.execCommand('copy'); } catch (e) {}
    ta.remove();
    toast(copied ? 'Message copied.' : 'Couldn’t copy the message.');
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
}
// The macOS share sheet when there is one; otherwise (or if it fails for a reason other than Cancel) the message is copied
// Weekly WhatsApp summary: the server writes it (Spanish, then English). It's shown in a dialog first, so
// Share is a fresh click (browsers only open the share sheet right after a click).
async function weeklySummary() {
  toast('Making the weekly summary…');
  let r;
  try { r = await api('getWeeklySummaryJSON'); }
  catch (e) { toast(/Unknown request/.test(e.message) ? 'The server code needs to be updated for the weekly summary.' : e.message); return; }
  if (!r || r.success === false || !r.text) { toast((r && r.error) || 'Couldn’t make the summary.'); return; }
  S.summaryText = r.text;
  $('toast').classList.remove('on');
  openDialog({
    title: 'Weekly Summary', wide: true, okText: 'Share',
    body: '<p class="faint" style="margin:0 0 8px">Spanish, then English. Click Share and pick the crew’s WhatsApp group, or copy it.</p>' +
      '<pre class="summary">' + esc(r.text) + '</pre><button type="button" class="btn" data-act="copySummary">Copy</button>',
    onOk: () => {
      const text = S.summaryText;
      if (navigator.share) navigator.share({ text }).catch((e) => { if (!e || e.name !== 'AbortError') copyText(text); });
      else copyText(text);
      return true;   // keep the dialog open
    }
  });
}
function shareTask(id) {
  const t = taskById(typeof id === 'string' && id ? id : S.panelId); if (!t) return;
  const text = shareText(t);
  if (navigator.share) navigator.share({ text }).catch((e) => { if (!e || e.name !== 'AbortError') copyText(text); });
  else copyText(text);
}

// ─── Toast ────────────────────────────────────────────────────────
let toastTimer = null, toastFn = null;
function toast(msg, actionLabel, action) {
  $('toastMsg').textContent = msg;
  $('toastBtn').hidden = !action; $('toastBtn').textContent = actionLabel || '';
  toastFn = action || null;
  $('toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').classList.remove('on'); toastFn = null; }, action ? 7000 : 3500);
}

// ─── Changes ──────────────────────────────────────────────────────
// Same fields on many tasks: one quick request with the v14 server; on an older server, one full
// update per task (slower, because each one re-translates the title).
async function bulkUpdate(changes, onProgress) {
  try {
    const r = ok(await api('bulkUpdateTasks', changes));
    if (onProgress) onProgress(changes.length, changes.length);
    return r;
  } catch (e) {
    if (!isUnknownRequest(e)) throw e;
  }
  let n = 0;
  for (const ch of changes) {
    const t = taskById(ch.id); if (!t) continue;
    const locs = ch.locations !== undefined ? ch.locations : t._locs;
    ok(await api('updateTask', t._id, t.Title, t.Description || '', ch.assignee !== undefined ? ch.assignee : t.Assignee, ch.priority || t.Priority || 'Medium',
      locs.join(LOC_SEP), ch.dueDate || t['Due Date'], ch.dueTime !== undefined ? ch.dueTime : String(t['Due Time'] || '').slice(0, 5), t.Recurrence || 'None', '',
      { locations: locs, private: t._private }));
    if (onProgress) onProgress(++n, changes.length);
  }
  return { success: true, updated: n };
}
// Completes tasks one by one. Tasks with open subtasks need a reason (admins can "complete anyway").
async function completeMany(ids, reason, onProgress) {
  const blocked = [];
  let n = 0, done = 0;
  for (const id of ids) {
    try {
      const r = await api('completeTask', id, '', reason ? { override: true, reason } : undefined);
      if (r && r.success === false) { if (r.code === 'OPEN_SUBTASKS') blocked.push(id); else throw new Error(r.error); }
      else done++;
    } finally { if (onProgress) onProgress(++n, ids.length); }
  }
  return { done, blocked };
}
async function forEachTask(ids, fn, onProgress) {
  let n = 0;
  for (const id of ids) { ok(await api(fn, id)); if (onProgress) onProgress(++n, ids.length); }
}
async function completeFlow(ids) {
  const r = await completeMany(ids);
  if (r.done && window.ssgCelebrate) window.ssgCelebrate();   // J.D. dances (celebrate.js)
  if (!r.blocked.length) { toast(r.done === 1 ? 'Task completed' : r.done + ' tasks completed', ids.length === 1 ? 'Undo' : '', ids.length === 1 ? () => reopenFlow(ids) : null); await loadAll(true); return; }
  await loadAll(true);
  openDialog({
    title: r.blocked.length === 1 ? 'This Task Still Has Open Subtasks' : r.blocked.length + ' Tasks Still Have Open Subtasks',
    body: (r.done ? '<p>' + r.done + ' task(s) were completed.</p>' : '') +
      '<p>' + r.blocked.map((id) => esc((taskById(id) || {})._title || id)).join('<br>') + '</p>' +
      '<label class="field"><span>To complete anyway, give a reason (required)</span><textarea class="input" id="ovReason" rows="2" autofocus></textarea></label>',
    okText: 'Complete anyway',
    onOk: async () => {
      const reason = $('ovReason').value.trim();
      if (!reason) throw new Error('A reason is required.');
      const r2 = await completeMany(r.blocked, reason, setProgress);
      toast(r2.done + ' completed');
      await loadAll(true);
    },
  });
}
async function reopenFlow(ids) {
  try { await forEachTask(ids, 'reopenTask'); toast(ids.length === 1 ? 'Reopened' : ids.length + ' tasks reopened'); }
  catch (e) { toast(e.message); }
  await loadAll(true);
}
function deleteFlow(ids) {
  const names = ids.slice(0, 6).map((id) => '• ' + esc((taskById(id) || {})._title || id)).join('<br>') + (ids.length > 6 ? '<br>…and ' + (ids.length - 6) + ' more' : '');
  openDialog({
    title: ids.length === 1 ? 'Delete This Task?' : 'Delete ' + ids.length + ' Tasks?',
    body: '<p>' + names + '</p><p class="muted">Their comments and subtasks are deleted too. Photos stay in Google Drive. This can’t be undone.</p>',
    okText: 'Delete', danger: true,
    onOk: async () => {
      await forEachTask(ids, 'deleteTask', setProgress);
      ids.forEach((id) => S.selected.delete(id));
      if (ids.includes(S.panelId)) { S.dirty = false; closePanel(); }
      toast(ids.length === 1 ? 'Task deleted' : ids.length + ' tasks deleted');
      await loadAll(true);
    },
  });
}
function newTaskDialog(from) {
  clearPicks();
  const t = from ? Object.assign({}, from, { 'Due Date': from['Due Date'] }) : null;
  openDialog({
    title: from ? 'Duplicate Task' : 'New Task', wide: true, okText: 'Create',
    body: '<label class="field"><span>Title</span><input class="input" id="nTitle" value="' + esc(from ? from.Title || from._title : '') + '" autofocus></label>' + taskFormHtml(t, 'n') + photoPickerHtml(),
    onOk: async () => {
      const v = readTaskForm('n', 'nTitle');
      const err = validateTask(v); if (err) throw new Error(err);
      const r = ok(await api('createTask', v.title, v.desc, v.assignee, v.pri, v.locs.join(LOC_SEP), v.due, v.time, v.rec, '', { locations: v.locs, private: v.priv }));
      // The task exists from here on, so a photo problem must not leave the dialog open (that would invite a second copy)
      let failed = [];
      if (picks.length && r.taskId) failed = await uploadPhotos(String(r.taskId), v.title, picks.map((p) => p.file), (n, total) => { if ($('nPicks')) setProgress(n, total, 'photos uploaded'); });
      clearPicks();
      toast((from ? 'Task duplicated' : 'Task created') + (failed.length ? ', but a photo didn’t upload. ' + failed.join(' ') : ''));
      await loadAll(true);
      if (r.taskId) openPanel(String(r.taskId));
    },
  });
}

// ─── Bulk action bar (Tasks view) ─────────────────────────────────
function renderBulkbar() {
  const n = S.view === 'tasks' ? S.selected.size : 0;
  const bar = $('bulkbar');
  bar.hidden = !n;
  if (!n) return;
  bar.innerHTML = '<span class="count">' + n + ' selected</span><span class="divider"></span>' +
    '<button type="button" class="btn" data-act="bulkAssign">Assign…</button>' +
    '<button type="button" class="btn" data-act="bulkDue">Due date…</button>' +
    '<button type="button" class="btn" data-act="bulkPri">Priority…</button>' +
    '<button type="button" class="btn" data-act="bulkLoc">Location…</button>' +
    '<span class="divider"></span>' +
    '<button type="button" class="btn" data-act="bulkComplete">' + icon('check') + 'Complete</button>' +
    '<button type="button" class="btn" data-act="bulkReopen">Reopen</button>' +
    '<button type="button" class="btn danger" data-act="bulkDelete">' + icon('trash') + 'Delete</button>' +
    '<span class="divider"></span><button type="button" class="linkbtn" data-act="clearSel">Clear</button>';
}
function selectedIds() { return [...S.selected].filter((id) => taskById(id)); }
function bulkFieldDialog(title, body, build) {
  const ids = selectedIds();
  openDialog({
    title: title + ' (' + ids.length + ' Task' + (ids.length === 1 ? '' : 's') + ')', body, okText: 'Apply',
    onOk: async () => {
      const ch = build(); if (!ch) throw new Error('Choose a value first.');
      await bulkUpdate(ids.map((id) => Object.assign({ id }, typeof ch === 'function' ? ch(taskById(id)) : ch)), setProgress);
      toast('Updated ' + ids.length + ' task' + (ids.length === 1 ? '' : 's'));
      await loadAll(true);
    },
  });
}
const BULK = {
  bulkAssign: () => bulkFieldDialog('Assign To', '<label class="field"><span>Assigned to</span><select class="input" id="bAssign" autofocus>' + opt('', 'Choose…', '') + personOptions('', false) + '</select></label>',
    () => $('bAssign').value ? { assignee: $('bAssign').value } : null),
  bulkDue: () => bulkFieldDialog('Change Due Date',
    '<div class="seg" role="group" aria-label="How"><button type="button" aria-pressed="true" data-duemode="set">Set a date</button><button type="button" aria-pressed="false" data-duemode="shift">Move by days</button></div>' +
    '<div style="margin-top:12px" id="dueSet"><label class="field"><span>New due date</span><input class="input" type="date" id="bDue" autofocus></label><label class="field"><span>Time (optional; blank keeps each task’s time)</span><input class="input" type="time" id="bTime"></label></div>' +
    '<div style="margin-top:12px" id="dueShift" hidden><label class="field"><span>Move each due date by this many days (negative moves earlier)</span><input class="input" type="number" id="bShift" value="7" step="1"></label></div>',
    () => {
      if (!$('dueShift').hidden) {
        const n = parseInt($('bShift').value, 10); if (!n) return null;
        return (t) => ({ dueDate: ymd(addDays(t._due || today(), n)) });
      }
      if (!$('bDue').value) return null;
      const ch = { dueDate: $('bDue').value }; if ($('bTime').value) ch.dueTime = $('bTime').value;
      return ch;
    }),
  bulkPri: () => bulkFieldDialog('Set Priority', '<label class="field"><span>Priority</span><select class="input" id="bPri" autofocus>' + PRIORITIES.map((p) => opt(p, p, 'Medium')).join('') + '</select></label>',
    () => ({ priority: $('bPri').value })),
  bulkLoc: () => bulkFieldDialog('Set Location',
    '<div class="seg" role="group" aria-label="How"><button type="button" aria-pressed="true" data-locmode="replace">Replace with</button><button type="button" aria-pressed="false" data-locmode="add">Add</button><button type="button" aria-pressed="false" data-locmode="remove">Remove</button></div>' +
    '<div class="locpick" id="bLocs" style="margin-top:12px">' + S.locations.map((l) => '<button type="button" class="chip" data-loc="' + esc(l) + '" aria-pressed="false"><span class="swatch" style="background:' + colorFor(l) + '"></span>' + esc(l) + '</button>').join('') + '</div>' +
    '<p class="faint">Replace with nothing selected clears the location. Two or more locations become one subtask each.</p>',
    () => {
      const picked = [...document.querySelectorAll('#bLocs .chip[aria-pressed="true"]')].map((b) => b.dataset.loc);
      const mode = document.querySelector('[data-locmode][aria-pressed="true"]').dataset.locmode;
      if (mode !== 'replace' && !picked.length) return null;
      return (t) => ({ locations: mode === 'replace' ? picked : mode === 'add' ? t._locs.concat(picked.filter((l) => !t._locs.includes(l))) : t._locs.filter((l) => !picked.includes(l)) });
    }),
  bulkComplete: () => { const ids = selectedIds().filter((id) => !taskById(id)._done); if (!ids.length) { toast('Those tasks are already complete'); return; }
    openDialog({ title: 'Complete ' + ids.length + ' Task' + (ids.length === 1 ? '' : 's') + '?', body: '<p class="muted">Recurring tasks create their next occurrence, the same as on the phone.</p>', okText: 'Complete',
      onOk: async () => { S.selected.clear(); $('dlg').close(); await completeFlow(ids); return true; } }); },
  bulkReopen: () => { const ids = selectedIds().filter((id) => taskById(id)._done); if (!ids.length) { toast('None of those tasks are complete'); return; }
    openDialog({ title: 'Reopen ' + ids.length + ' Task' + (ids.length === 1 ? '' : 's') + '?', body: '', okText: 'Reopen', onOk: async () => { S.selected.clear(); $('dlg').close(); await reopenFlow(ids); return true; } }); },
  bulkDelete: () => deleteFlow(selectedIds()),
};

// ─── Events ───────────────────────────────────────────────────────
const ACT = Object.assign({
  closePanel, complete: () => completeFlow([S.panelId]), reopen: () => reopenFlow([S.panelId]),
  deleteOne: () => deleteFlow([S.panelId]), duplicate: () => newTaskDialog(taskById(S.panelId)),
  revert: () => { S.dirty = false; renderPanel(); },
  saveTask, shareTask, weeklySummary, copySummary: () => copyText(S.summaryText || ''),
  removePick: (i) => { const p = picks.splice(+i, 1)[0]; if (p) URL.revokeObjectURL(p.url); renderPicks(); $('dlgMsg').textContent = ''; },
  clearSel: () => { S.selected.clear(); renderAll(); },
  clearFilters: () => { Object.assign(S.f, { assignee: '', location: '', priority: '' }); saveFilters(); renderAll(); },
  toggleSub: async (id, el) => {
    const want = el.checked;
    try { ok(await api('toggleSubtask', id, want)); await loadDetails(S.panelId); loadAll(true); }
    catch (e) { el.checked = !want; toast(e.message); }
  },
  editSub: (id) => {
    const s = S.details.subs.find((x) => x['Subtask ID'] === id); if (!s) return;
    openDialog({ title: 'Edit Subtask', body: '<label class="field"><span>Subtask</span><input class="input" id="eSub" value="' + esc(s.Text) + '" autofocus></label>', okText: 'Save',
      onOk: async () => { const v = $('eSub').value.trim(); if (!v) throw new Error('Text is required.'); ok(await api('updateSubtask', id, v)); await loadDetails(S.panelId); } });
  },
  deleteSub: (id) => openDialog({ title: 'Delete This Subtask?', body: '', okText: 'Delete', danger: true,
    onOk: async () => { ok(await api('deleteSubtask', id)); await loadDetails(S.panelId); loadAll(true); } }),
}, BULK);

function wireEvents() {
  $('signinForm').addEventListener('submit', submitPin);
  $('dlgForm').addEventListener('submit', dialogSubmit);
  $('dlgCancel').addEventListener('click', () => $('dlg').close());
  $('signOutBtn').addEventListener('click', signOut);
  $('refreshBtn').addEventListener('click', refresh);
  $('newTaskBtn').addEventListener('click', () => newTaskDialog());
  $('toastBtn').addEventListener('click', () => { const f = toastFn; $('toast').classList.remove('on'); toastFn = null; if (f) f(); });
  $('searchInput').addEventListener('input', (e) => {
    S.q = e.target.value.trim();
    if (S.view === 'reports') return;
    if ((S.view === 'home' || S.view === 'team') && S.q) { switchView('tasks'); return; }   // searching from Home or Team shows the matching tasks
    VIEWS[S.view].render(); renderBulkbar();
  });
  document.querySelectorAll('.nav[data-view]').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.view)));
  document.querySelectorAll('[data-theme-set]').forEach((b) => b.addEventListener('click', () => { lsSet('ssa_theme', b.dataset.themeSet); applyTheme(); }));

  document.addEventListener('click', (e) => {
    const pin = e.target.closest('.photos .pin[data-href]');
    if (pin) { e.preventDefault(); window.open(pin.dataset.href, '_blank', 'noopener'); return; }
    const chip = e.target.closest('.chip[data-loc]');
    if (chip) { chip.setAttribute('aria-pressed', chip.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); if (chip.closest('#pLocs')) markDirty(); return; }
    const segBtn = e.target.closest('[data-duemode],[data-locmode]');
    if (segBtn) {
      segBtn.parentElement.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === segBtn)));
      if (segBtn.dataset.duemode) { $('dueSet').hidden = segBtn.dataset.duemode !== 'set'; $('dueShift').hidden = segBtn.dataset.duemode !== 'shift'; }
      return;
    }
    const el = e.target.closest('[data-act]');
    if (el && ACT[el.dataset.act] && !(el.tagName === 'INPUT')) { e.preventDefault(); ACT[el.dataset.act](el.dataset.arg, el, e); }
  });
  document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.id === 'nPhotos') { const l = [...el.files]; el.value = ''; addPicks(l); return; }
    if (el.id === 'panelPhotos') { const l = [...el.files]; el.value = ''; addPanelPhotos(l); return; }
    if (el.matches('[data-act="toggleSub"]')) { ACT.toggleSub(el.dataset.arg, el); return; }
    if (el.dataset.filter) { S.f[el.dataset.filter] = el.value; saveFilters(); renderAll(); return; }
    if (el.closest('#panelBody') && el.id && el.id.startsWith('p')) {
      markDirty();
      if (el.id === 'pAssign') { const pv = $('pPriv'), adm = S.admins.includes(el.value); pv.disabled = !adm; if (!adm) pv.checked = false; }
    }
    if (el.id === 'nAssign') { const pv = $('nPriv'), adm = S.admins.includes(el.value); pv.disabled = !adm; if (!adm) pv.checked = false; }
  });
  document.addEventListener('input', (e) => { if (e.target instanceof Element && e.target.closest('#panelBody') && /^p(Title|Desc|Due|Time)$/.test(e.target.id)) markDirty(); });
  document.addEventListener('submit', async (e) => {
    const form = e.target.closest('[data-form]'); if (!form) return;
    e.preventDefault();
    const id = S.panelId, btn = form.querySelector('button');
    try {
      btn.disabled = true;
      if (form.dataset.form === 'addSub') { const v = $('newSub').value.trim(); if (!v) return; ok(await api('addSubtask', id, v)); }
      if (form.dataset.form === 'addComment') { const v = $('newComment').value.trim(); if (!v) return; ok(await api('addComment', id, '', v, '')); }
      await loadDetails(id); loadAll(true);
    } catch (err) { toast(err.message); } finally { btn.disabled = false; }
  });
  document.addEventListener('keydown', (e) => {
    const tgt = e.target instanceof Element ? e.target : document.body;
    const typing = tgt.closest('input, textarea, select, [contenteditable]');
    if (e.key === 'Escape' && !$('dlg').open) {
      if (typing && tgt.id === 'searchInput' && tgt.value) { tgt.value = ''; S.q = ''; renderAll(); return; }
      if (S.panelId && !typing) { closePanel(); return; }
      if (S.selected.size && !typing) { S.selected.clear(); renderAll(); }
      return;
    }
    if (typing || e.metaKey || e.ctrlKey || e.altKey || $('dlg').open || $('shell').hidden) return;
    if (e.key === '/') { e.preventDefault(); $('searchInput').focus(); }
    else if (e.key === 'n' || e.key === 'N') { e.preventDefault(); newTaskDialog(); }
    else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); refresh(); }
    else if (['1', '2', '3', '4', '5', '6'].includes(e.key)) switchView(['home', 'tasks', 'calendar', 'board', 'reports', 'team'][+e.key - 1]);
  });
  // Photos dragged in from Finder or Photos go to the New task dialog if it's open, else to the open task.
  // Anywhere else the drop is ignored, so a stray drop can't replace the app with the picture.
  const hasFiles = (e) => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  const photoTarget = () => $('dlg').open ? ($('nDrop') ? $('dlg') : null) : S.panelId && S.details ? $('panel') : null;
  const unmark = () => document.querySelectorAll('.filedrop').forEach((x) => x.classList.remove('filedrop'));
  document.addEventListener('dragover', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    const box = photoTarget(), hit = box && box.contains(e.target);
    e.dataTransfer.dropEffect = hit ? 'copy' : 'none';
    if (hit) box.classList.add('filedrop'); else unmark();
  });
  document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) unmark(); });
  document.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault(); unmark();
    const box = photoTarget(); if (!box || !box.contains(e.target)) return;
    const list = [...e.dataTransfer.files];
    if (box.id === 'dlg') addPicks(list); else addPanelPhotos(list);
  });
  // ⌘V in the New task dialog adds a copied picture. Copied text still pastes as text.
  document.addEventListener('paste', (e) => {
    if (!$('dlg').open || !$('nDrop') || !e.clipboardData) return;
    const list = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'));
    if (!list.length || e.clipboardData.getData('text/plain')) return;
    e.preventDefault(); addPicks(list);
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && checkSession()) { checkForUpdate(); if (Date.now() - S.loadedAt > 60000) loadAll(true); } });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  // Quiet refresh every 2 minutes while visible; skipped while a dialog is open or a task has unsaved edits
  setInterval(() => { if (document.visibilityState === 'visible' && checkSession() && !$('dlg').open && !S.dirty) loadAll(true); setSync(''); }, 120000);
}
function applyTheme() {
  const pref = lsGet('ssa_theme', 'auto');
  const t = pref === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : pref;
  document.documentElement.setAttribute('data-theme', t);
  document.querySelectorAll('[data-theme-set]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.themeSet === pref)));
  if (S.loaded && S.view === 'reports') VIEWS.reports.render();   // charts read theme colors when drawn
}

// Start once every script has registered its views
window.addEventListener('DOMContentLoaded', () => {
  paintIcons();
  applyTheme();
  wireEvents();
  if (/[?&]v=/.test(location.search)) history.replaceState(null, '', location.pathname);
  try { const v = sessionStorage.getItem('ssa_view_once'); if (v) { S.view = v; sessionStorage.removeItem('ssa_view_once'); } } catch (e) {}
  if (getPin() && checkSession()) startApp(); else if (!getPin()) showSignIn('');
  checkForUpdate();
});
