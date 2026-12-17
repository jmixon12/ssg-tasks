// Soundslinger Tasks - desktop admin app: Home, Tasks table, Calendar, Board, and Team
'use strict';

const PRI_RANK = { Urgent: 0, High: 1, Medium: 2, Low: 3 };
const STATE_RANK = { overdue: 0, today: 1, tomorrow: 2, week: 3, next: 4, later: 5, done: 6 };

// CSV that opens cleanly in Excel and Google Sheets (BOM so accents survive)
function downloadCSV(filename, header, rows) {
  const cell = (v) => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const text = '﻿' + [header].concat(rows).map((r) => r.map(cell).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
const stamp = () => ymd(new Date());
function locHtml(t) {
  return t._locs.length ? '<span class="loclist">' + t._locs.map((l) => {
    const u = placeUrl(l), inner = '<span class="swatch" style="background:' + colorFor(l) + '"></span>' + esc(l);
    return u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener" data-stop>' + inner + '</a>' : '<span>' + inner + '</span>';
  }).join('') + '</span>' : '<span class="faint">—</span>';
}
function dueHtml(t) {
  if (!t._due) return '<span class="faint">No date</span>';
  const cls = t._state === 'overdue' ? ' style="color:var(--red);font-weight:600"' : t._state === 'today' ? ' style="color:var(--amber);font-weight:600"' : '';
  return '<span' + cls + '>' + esc(fmtDay(t._due)) + '</span>' + (t['Due Time'] ? ' <span class="faint opt">' + esc(fmtTime(t['Due Time'])) + '</span>' : '');
}

// ─── Tasks table ──────────────────────────────────────────────────
S.sort = lsJSON('ssa_sort', { key: 'due', dir: 'ascending' });
S.lastClicked = null;
S.group = lsGet('ssa_group', 'timing');   // 'timing' (sections from Overdue to Completed) or 'none'
const COLS = [
  { key: 'title', label: 'Task', type: 'text', val: (t) => t._title },
  { key: 'assignee', label: 'Assigned to', type: 'text', val: (t) => t.Assignee || '' },
  { key: 'location', label: 'Location', type: 'text', val: (t) => t._locs.join(', ') },
  { key: 'priority', label: 'Priority', type: 'number', val: (t) => PRI_RANK[t.Priority || 'Medium'] ?? 2 },
  { key: 'due', label: 'Due', type: 'number', val: (t) => t._due ? +t._due : 8.64e15 },
  { key: 'status', label: 'Status', type: 'number', val: (t) => STATE_RANK[t._state] * 1e13 + (t._due ? +t._due / 1e3 : 0) },
  { key: 'subtasks', opt: true, label: 'Subtasks', type: 'number', val: (t) => t._subTotal ? t._subDone / t._subTotal : -1 },
  { key: 'createdBy', opt: true, label: 'Created by', type: 'text', val: (t) => t['Created By'] || '' },
  { key: 'created', opt: true, label: 'Created', type: 'number', val: (t) => t._created ? +t._created : 0 },
  { key: 'completed', opt: true, label: 'Completed', type: 'number', val: (t) => t._completed ? +t._completed : 0 },
];
function sortTasks(list) {
  const col = COLS.find((c) => c.key === S.sort.key) || COLS[4];
  const f = S.sort.dir === 'ascending' ? 1 : -1;
  return list.slice().sort((a, b) => {
    const x = col.val(a), y = col.val(b);
    const c = col.type === 'number' ? x - y : collator.compare(x, y);
    return f * c || collator.compare(a._title, b._title);
  });
}
function tableTasks() { return S.tasks.filter((t) => matchesFilters(t, { quick: true })); }
function rowHtml(t) {
  const sel = S.selected.has(t._id);
  return '<tr data-task-row="' + esc(t._id) + '" class="' + (sel ? 'selected ' : '') + (t._done ? 'done ' : '') + (S.panelId === t._id ? 'open' : '') + '">' +
    '<td class="cb"><input type="checkbox" data-sel="' + esc(t._id) + '"' + (sel ? ' checked' : '') + ' aria-label="Select ' + esc(t._title) + '"></td>' +
    '<td class="t-title"><span class="ttl">' +
      (t._private || (t.Recurrence && t.Recurrence !== 'None') ? '<span class="badges" title="' + (t._private ? 'Private' : '') + (t._private && t.Recurrence !== 'None' ? ', ' : '') + (t.Recurrence && t.Recurrence !== 'None' ? 'Repeats ' + esc(t.Recurrence.toLowerCase()) : '') + '">' + (t._private ? icon('lock') : '') + (t.Recurrence && t.Recurrence !== 'None' ? icon('repeat') : '') + '</span>' : '') +
      esc(t._title) + '</span></td>' +
    '<td class="nowrap">' + esc(t.Assignee || '—') + '</td>' +
    '<td>' + locHtml(t) + '</td>' +
    '<td><span class="pri ' + esc(t.Priority || 'Medium') + '">' + esc(t.Priority || 'Medium') + '</span></td>' +
    '<td class="nowrap">' + dueHtml(t) + '</td>' +
    '<td>' + stateLabel(t) + '</td>' +
    '<td class="num opt">' + (t._subTotal ? t._subDone + '/' + t._subTotal : '<span class="faint">—</span>') + '</td>' +
    '<td class="nowrap opt">' + esc(t['Created By'] || '') + '</td>' +
    '<td class="nowrap opt">' + esc(fmtDay(t._created)) + '</td>' +
    '<td class="nowrap opt">' + esc(fmtDay(t._completed)) + '</td>' +
  '</tr>';
}
VIEWS.tasks = {
  title: 'Tasks',
  filters() {
    const quick = [['open', 'Open']].concat(TIMING, [['all', 'All']]);
    return '<div class="seg" role="group" aria-label="Show">' + quick.map(([k, l]) => '<button type="button" data-quick="' + k + '" aria-pressed="' + (S.f.quick === k) + '">' + l + '</button>').join('') + '</div>' +
      sharedFilterControls() + '<span class="sep"></span>' +
      '<label class="check faint">Group by <select class="input" id="groupBy" style="width:auto;min-width:0">' + opt('timing', 'Timing', S.group) + opt('none', 'None', S.group) + '</select></label>' +
      '<button type="button" class="btn" data-act="exportTasks">' + icon('download') + 'Export CSV</button>';
  },
  render() {
    const list = sortTasks(tableTasks());
    const shown = new Set(list.map((t) => t._id));
    const allSel = list.length > 0 && list.every((t) => S.selected.has(t._id));
    const someSel = list.some((t) => S.selected.has(t._id));
    $('view-tasks').innerHTML = '<div class="tablewrap"><table class="tasks" id="taskTable"><caption>' + list.length + ' task' + (list.length === 1 ? '' : 's') +
      ([...S.selected].some((id) => !shown.has(id)) ? ' · some selected tasks are hidden by filters' : '') + '</caption><thead><tr>' +
      '<th class="cb" scope="col"><input type="checkbox" id="selAll" aria-label="Select all shown"' + (allSel ? ' checked' : '') + '></th>' +
      COLS.map((c) => '<th scope="col"' + (c.opt ? ' class="opt"' : '') + (S.sort.key === c.key ? ' aria-sort="' + S.sort.dir + '"' : '') + '><button type="button" data-sort="' + c.key + '" aria-description="Sortable">' + c.label + '</button></th>').join('') +
      '</tr></thead><tbody>' + (list.length ? groupedRows(list) : '<tr><td colspan="11" class="empty">No tasks match. Try “All” or clear the filters.</td></tr>') + '</tbody></table></div>';
    const sa = $('selAll'); if (sa) sa.indeterminate = someSel && !allSel;
  },
};
// Rows under a heading row per timing section (empty sections are left out), each section in the chosen sort order
function groupedRows(list) {
  if (S.group !== 'timing') return list.map(rowHtml).join('');
  return TIMING.map(([k, label]) => {
    const items = list.filter((t) => t._state === k);
    return items.length ? '<tr class="grp"><th colspan="11" scope="colgroup">' + esc(label) + ' <span class="n">' + items.length + '</span></th></tr>' + items.map(rowHtml).join('') : '';
  }).join('');
}
// Sorting moves the existing rows (keeps checkboxes and focus); it doesn't rebuild the table.
// Grouped by timing, the table is redrawn instead, and focus goes back to the column's button.
function sortBy(key) {
  S.sort = { key, dir: S.sort.key === key && S.sort.dir === 'ascending' ? 'descending' : 'ascending' };
  lsSet('ssa_sort', JSON.stringify(S.sort));
  const table = $('taskTable'); if (!table) return;
  if (S.group === 'timing') {
    VIEWS.tasks.render();
    const b = document.querySelector('#taskTable [data-sort="' + key + '"]');
    if (b) { b.focus(); $('srStatus').textContent = 'Sorted by ' + b.textContent + ', ' + S.sort.dir; }
    return;
  }
  for (const th of table.tHead.rows[0].cells) th.removeAttribute('aria-sort');
  const btn = table.querySelector('[data-sort="' + key + '"]');
  btn.closest('th').setAttribute('aria-sort', S.sort.dir);
  const tbody = table.tBodies[0];
  const rows = new Map([...tbody.rows].map((r) => [r.dataset.taskRow, r]));
  for (const t of sortTasks(tableTasks())) { const r = rows.get(t._id); if (r) tbody.appendChild(r); }
  $('srStatus').textContent = 'Sorted by ' + btn.textContent + ', ' + S.sort.dir;
}
ACT.exportTasks = () => {
  const list = sortTasks(tableTasks());
  downloadCSV('ssg-tasks-' + stamp() + '.csv',
    ['Task', 'Original title', 'Description', 'Assigned to', 'Locations', 'Priority', 'Due date', 'Due time', 'Status', 'Subtasks done', 'Subtasks total', 'Repeats', 'Private', 'Created by', 'Created', 'Completed', 'Completed by', 'Task ID'],
    list.map((t) => [t._title, t.Title, t._desc, t.Assignee, t._locs.join('; '), t.Priority || 'Medium', t['Due Date'], String(t['Due Time'] || '').slice(0, 5),
      t._done ? 'Complete' : t._state === 'overdue' ? 'Overdue' : 'Open', t._subDone, t._subTotal, t.Recurrence || 'None', t._private ? 'Yes' : '',
      t['Created By'], t['Created Date'], t['Completed Date'], t['Completed By'], t._id]));
  toast('Exported ' + list.length + ' tasks');
};
document.addEventListener('click', (e) => {
  if (S.view !== 'tasks') return;
  const q = e.target.closest('[data-quick]');
  if (q) { S.f.quick = q.dataset.quick; saveFilters(); renderAll(); return; }
  const sb = e.target.closest('[data-sort]');
  if (sb) { sortBy(sb.dataset.sort); return; }
  if (e.target.id === 'selAll') {
    const list = tableTasks();
    if (e.target.checked) list.forEach((t) => S.selected.add(t._id)); else list.forEach((t) => S.selected.delete(t._id));
    VIEWS.tasks.render(); renderBulkbar(); return;
  }
  const cb = e.target.closest('[data-sel]');
  if (cb) {
    const id = cb.dataset.sel;
    // Shift-click selects everything between the last clicked row and this one
    if (e.shiftKey && S.lastClicked) {
      const ids = [...document.querySelectorAll('#taskTable tbody [data-task-row]')].map((r) => r.dataset.taskRow);
      const a = ids.indexOf(S.lastClicked), b = ids.indexOf(id);
      if (a !== -1 && b !== -1) ids.slice(Math.min(a, b), Math.max(a, b) + 1).forEach((x) => cb.checked ? S.selected.add(x) : S.selected.delete(x));
    } else if (cb.checked) S.selected.add(id); else S.selected.delete(id);
    S.lastClicked = id;
    VIEWS.tasks.render(); renderBulkbar(); return;
  }
  if (e.target.closest('a[data-stop], td.cb')) return;
  const row = e.target.closest('[data-task-row]');
  if (row) openPanel(row.dataset.taskRow);
});

// ─── Calendar ─────────────────────────────────────────────────────
S.calMonth = (() => { const d = today(); return new Date(d.getFullYear(), d.getMonth(), 1); })();
S.calDone = lsGet('ssa_cal_done', '') === '1';
function chipHtml(t) {
  const cls = t._done ? 'done' : t._state === 'overdue' ? 'overdue' : '';
  return '<div role="button" tabindex="0" class="card-mini ' + cls + '" data-open="' + esc(t._id) + '"' + (t._done ? '' : ' draggable="true" data-drag="' + esc(t._id) + '"') +
    ' style="border-left-color:' + (cls ? '' : colorFor(t.Assignee || '')) + '" title="' + esc(t._title + ' · ' + (t.Assignee || 'Unassigned') + (t._locs.length ? ' · ' + t._locs.join(', ') : '')) + '">' +
    (t.Priority === 'Urgent' ? '⚠️ ' : '') + esc(t._title) + '</div>';
}
VIEWS.calendar = {
  title: 'Calendar',
  filters() {
    return sharedFilterControls() + '<label class="check"><input type="checkbox" id="calDone"' + (S.calDone ? ' checked' : '') + '> Show completed</label>' +
      '<span class="sep"></span><span class="faint">Drag a task to another day to change its due date. Colors show who it’s assigned to.</span>';
  },
  render() {
    const m = S.calMonth, start = addDays(m, -m.getDay()), t0 = today();
    const list = S.tasks.filter((t) => matchesFilters(t) && (S.calDone || !t._done));
    const byDay = new Map();
    list.forEach((t) => { if (!t._due) return; const k = ymd(t._due); if (!byDay.has(k)) byDay.set(k, []); byDay.get(k).push(t); });
    let cells = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => '<div class="dow">' + d + '</div>').join('');
    const weeks = Math.ceil((daysBetween(start, new Date(m.getFullYear(), m.getMonth() + 1, 1))) / 7);
    for (let i = 0; i < weeks * 7; i++) {
      const d = addDays(start, i), k = ymd(d);
      const items = (byDay.get(k) || []).sort((a, b) => (a._done - b._done) || (PRI_RANK[a.Priority] ?? 2) - (PRI_RANK[b.Priority] ?? 2) || collator.compare(a._title, b._title));
      cells += '<div class="day' + (d.getMonth() !== m.getMonth() ? ' other' : '') + (+d === +t0 ? ' today' : '') + '" data-day="' + k + '">' +
        '<span class="dnum">' + d.getDate() + '</span><div class="items">' + items.map(chipHtml).join('') + '</div></div>';
    }
    const nodue = list.filter((t) => !t._due && !t._done);
    const earlier = list.filter((t) => t._state === 'overdue' && t._due < start).length;
    $('view-calendar').innerHTML =
      '<div class="cal-head"><button type="button" class="iconbtn" data-cal="-1" aria-label="Previous month">' + icon('chevL') + '</button>' +
      '<button type="button" class="iconbtn" data-cal="1" aria-label="Next month">' + icon('chevR') + '</button>' +
      '<h2>' + m.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) + '</h2>' +
      '<button type="button" class="btn" data-cal="0">Today</button>' +
      (earlier ? '<span class="pill overdue" style="margin-left:8px">' + earlier + ' overdue in earlier months</span>' : '') + '</div>' +
      '<div class="cal">' + cells + '</div>' +
      (nodue.length ? '<div class="nodue"><h2 style="font-size:14px">No Due Date (' + nodue.length + ')</h2><div class="items">' + nodue.map(chipHtml).join('') + '</div></div>' : '');
  },
};

// ─── Board ────────────────────────────────────────────────────────
function boardCard(t) {
  return '<div role="button" tabindex="0" class="bcard" draggable="true" data-drag="' + esc(t._id) + '" data-open="' + esc(t._id) + '">' +
    '<span class="bt">' + (t.Priority === 'Urgent' ? '⚠️ ' : '') + esc(t._title) + (t._private ? ' ' + icon('lock') : '') + '</span>' +
    '<span class="bm">' + (t._due ? (t._state === 'overdue' ? '<span class="pill overdue">' + esc(fmtDay(t._due)) + '</span>' : t._state === 'today' ? '<span class="pill today">Today</span>' : '<span>' + esc(fmtDay(t._due)) + '</span>') : '<span class="faint">No date</span>') +
      (t._locs.length ? '<span>' + t._locs.map((l) => '<span class="swatch" style="background:' + colorFor(l) + '"></span>' + esc(l)).join(', ') + '</span>' : '') +
      (t._subTotal ? '<span>☑ ' + t._subDone + '/' + t._subTotal + '</span>' : '') +
      (t.Priority && t.Priority !== 'Medium' ? '<span class="pri ' + esc(t.Priority) + '">' + esc(t.Priority) + '</span>' : '') + '</span></div>';
}
VIEWS.board = {
  title: 'Board',
  filters() {
    return sharedFilterControls() + '<span class="sep"></span><span class="faint">Open tasks. Drag a card to another column to reassign it.</span>';
  },
  render() {
    const list = S.tasks.filter((t) => !t._done && matchesFilters(t));
    const cols = ['Team'].concat(S.team.filter((n) => n !== 'Team'));
    list.forEach((t) => { if (t.Assignee && !cols.includes(t.Assignee)) cols.push(t.Assignee); });
    if (list.some((t) => !t.Assignee)) cols.push('');
    const sorted = (arr) => arr.sort((a, b) => STATE_RANK[a._state] - STATE_RANK[b._state] || (a._due ? +a._due : 9e15) - (b._due ? +b._due : 9e15) || (PRI_RANK[a.Priority] ?? 2) - (PRI_RANK[b.Priority] ?? 2));
    $('view-board').innerHTML = '<div class="board">' + cols.map((name) => {
      const items = sorted(list.filter((t) => (t.Assignee || '') === name));
      const od = items.filter((t) => t._state === 'overdue').length;
      return '<section class="col" data-col="' + esc(name) + '" aria-label="' + esc(name || 'Unassigned') + '">' +
        '<div class="col-head"><span class="swatch" style="background:' + colorFor(name) + '"></span>' + esc(name || 'Unassigned') + (S.admins.includes(name) ? ' <span class="faint" style="font-weight:500">admin</span>' : '') +
        ' <span class="n">' + items.length + '</span>' + (od ? '<span class="pill overdue od">' + od + ' overdue</span>' : '') + '</div>' +
        '<div class="col-body">' + items.map(boardCard).join('') + '</div></section>';
    }).join('') + '</div>';
  },
};

// ─── Shared: open on click, drag to reschedule or reassign ───────
document.addEventListener('click', (e) => {
  const nav = e.target.closest('[data-cal]');
  if (nav && S.view === 'calendar') {
    const n = +nav.dataset.cal, m = S.calMonth;
    S.calMonth = n === 0 ? new Date(today().getFullYear(), today().getMonth(), 1) : new Date(m.getFullYear(), m.getMonth() + n, 1);
    VIEWS.calendar.render(); return;
  }
  const o = e.target.closest('[data-open]');
  if (o && (S.view === 'calendar' || S.view === 'board')) openPanel(o.dataset.open);
});
// The cards are draggable elements with a button role (native buttons don't drag reliably), so Enter and Space open them
document.addEventListener('keydown', (e) => {
  const o = e.target.closest && e.target.closest('[data-open][role="button"]');
  if (o && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openPanel(o.dataset.open); }
});
document.addEventListener('change', (e) => { if (e.target.id === 'groupBy') { S.group = e.target.value; lsSet('ssa_group', S.group); VIEWS.tasks.render(); } });
document.addEventListener('change', (e) => { if (e.target.id === 'calDone') { S.calDone = e.target.checked; lsSet('ssa_cal_done', S.calDone ? '1' : ''); VIEWS.calendar.render(); } });

let dragId = null;
document.addEventListener('dragstart', (e) => {
  const el = e.target.closest('[data-drag]'); if (!el) return;
  dragId = el.dataset.drag;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', dragId);
  el.classList.add('dragging');
});
document.addEventListener('dragend', (e) => {
  const el = e.target.closest('[data-drag]'); if (el) el.classList.remove('dragging');
  document.querySelectorAll('.drop').forEach((d) => d.classList.remove('drop'));
  dragId = null;
});
const dropTarget = (e) => e.target.closest(S.view === 'calendar' ? '[data-day]' : S.view === 'board' ? '[data-col]' : '#none');
document.addEventListener('dragover', (e) => {
  const tgt = dragId && dropTarget(e); if (!tgt) return;
  e.preventDefault(); e.dataTransfer.dropEffect = 'move';
  document.querySelectorAll('.drop').forEach((d) => { if (d !== tgt) d.classList.remove('drop'); });
  tgt.classList.add('drop');
});
document.addEventListener('drop', async (e) => {
  const tgt = dragId && dropTarget(e); if (!tgt) return;
  e.preventDefault();
  const t = taskById(dragId); dragId = null;
  tgt.classList.remove('drop');
  if (!t) return;
  let change, undo, msg;
  if (tgt.dataset.day) {
    if (t['Due Date'] === tgt.dataset.day) return;
    change = { id: t._id, dueDate: tgt.dataset.day }; undo = { id: t._id, dueDate: t['Due Date'] || tgt.dataset.day };
    msg = 'Moved to ' + fmtDay(parseDay(tgt.dataset.day));
  } else {
    const to = tgt.dataset.col;
    if ((t.Assignee || '') === to) return;
    if (!to) { toast('Assign it to someone instead of leaving it unassigned'); return; }
    if (S.viewers && S.viewers.has(to)) { toast(to + ' has view-only access and can’t be assigned tasks.'); return; }
    change = { id: t._id, assignee: to }; undo = { id: t._id, assignee: t.Assignee || '' };
    msg = 'Assigned to ' + to + (t._private && !S.admins.includes(to) ? ' (no longer private)' : '');
  }
  // Show the move right away; the server catches up in the background
  Object.assign(t, change.dueDate ? { 'Due Date': change.dueDate } : { Assignee: change.assignee });
  setTasks(S.tasks.map((x) => x));
  VIEWS[S.view].render();
  try {
    await bulkUpdate([change]);
    toast(msg, 'Undo', async () => { try { await bulkUpdate([undo]); toast('Undone'); } catch (err) { toast(err.message); } loadAll(true); });
  } catch (err) { toast(err.message); }
  loadAll(true);
});

// ─── Home: what needs an admin's attention today ──────────────────
const HOME_LIST_MAX = 8;
// Opens the Tasks table showing one timing section across everyone, so it matches the Home count
function showTiming(key) {
  Object.assign(S.f, { quick: key, assignee: '', location: '', priority: '' }); saveFilters();
  S.q = ''; $('searchInput').value = '';
  switchView('tasks');
}
function homeTaskList(list, emptyText, moreKey, extra) {
  if (!list.length) return '<div class="faint hempty">' + esc(emptyText) + '</div>';
  return '<ul class="hlist">' + list.slice(0, HOME_LIST_MAX).map((t) =>
    '<li><button type="button" class="hrow" data-home-open="' + esc(t._id) + '"><span class="ht">' + (t.Priority === 'Urgent' ? '<span class="pri Urgent">Urgent</span> ' : '') + esc(t._title) + '</span>' +
      '<span class="hm"><span>' + esc(t.Assignee || 'Unassigned') + '</span>' + (t._due ? '<span>' + dueHtml(t) + '</span>' : '') + (t._locs.length ? '<span>' + esc(t._locs.join(', ')) + '</span>' : '') + (extra ? extra(t) : '') + '</span></button></li>').join('') + '</ul>' +
    (list.length > HOME_LIST_MAX ? (moreKey ? '<button type="button" class="linkbtn hmore" data-home-go="' + moreKey + '">Show all ' + list.length + '</button>' : '<div class="faint hmore">and ' + (list.length - HOME_LIST_MAX) + ' more</div>') : '');
}
const byDueThenPri = (a, b) => (a._due ? +a._due : 9e15) - (b._due ? +b._due : 9e15) || (PRI_RANK[a.Priority] ?? 2) - (PRI_RANK[b.Priority] ?? 2) || collator.compare(a._title, b._title);
const needsHelp = (t) => !t._done && /^need\s*help$/i.test(String(t['Work Status'] || '').trim());
function activityHtml(items) {
  const shown = items.filter((a) => taskById(a.taskId)).slice(0, 10);
  if (!shown.length) return '<div class="faint hempty">No recent activity.</div>';
  const when = (at) => { const d = parseDay(at); if (!d) return ''; const n = daysBetween(d, today()); return (n === 0 ? 'Today' : n === 1 ? 'Yesterday' : fmtDay(d)) + (/ (\d{2}:\d{2})/.test(at) ? ' ' + fmtTime(at.split(' ')[1]) : ''); };
  return '<ul class="hlist">' + shown.map((a) => {
    const t = taskById(a.taskId), who = esc(a.who || 'Someone'), title = '“' + esc(t._title) + '”';
    const what = a.type === 'completed' ? who + ' completed ' + title
      : a.type === 'comment' ? who + ' commented on ' + title + (a.textEN || a.text ? ': <span class="muted">' + esc(String(a.textEN || a.text).slice(0, 120)) + '</span>' : '')
      : who + ' assigned ' + title + ' to ' + esc(t.Assignee === 'Team' ? 'Team' : 'you');
    return '<li><button type="button" class="hrow" data-home-open="' + esc(t._id) + '"><span class="ht act">' + what + '</span><span class="hm"><span>' + esc(when(a.at)) + '</span></span></button></li>';
  }).join('') + '</ul>';
}
let HOME_WORK = [];   // rows of the Open Tasks by Person chart (its tooltip reads them)
VIEWS.home = {
  title: 'Home',
  filters() { return '<button type="button" class="btn" data-act="weeklySummary" title="Make the weekly WhatsApp summary">' + icon('share') + ' Weekly Summary</button>'; },
  render() {
    const open = S.tasks.filter((t) => !t._done);
    const of = (k) => open.filter((t) => t._state === k).sort(byDueThenPri);
    const t0 = today(), sat = addDays(t0, 6 - t0.getDay());
    const span = (a, b) => (+a === +b ? fmtDay(a) : fmtDay(a) + ' – ' + fmtDay(b));
    const tom = addDays(t0, 1), rest = addDays(t0, 2);   // This Week starts after tomorrow; on a Saturday, tomorrow is next week's Sunday
    const tiles = [
      ['overdue', 'Overdue', 'past their due date'], ['today', 'Today', 'due ' + fmtDay(t0)], ['tomorrow', 'Tomorrow', 'due ' + fmtDay(tom)],
      ['week', 'This Week', +rest > +sat ? 'nothing left this week' : span(rest, sat)], ['next', 'Next Week', span(+tom > +sat ? rest : addDays(sat, 1), addDays(sat, 7))],
    ];
    const help = open.filter(needsHelp).sort(byDueThenPri);
    const unassigned = open.filter((t) => !t.Assignee && !needsHelp(t)).sort(byDueThenPri);
    const people = new Map();
    open.forEach((t) => {
      const k = t.Assignee || '';
      if (!people.has(k)) people.set(k, { name: k, open: 0, overdue: 0, today: 0, tomorrow: 0, week: 0, next: 0, later: 0 });
      const p = people.get(k); p.open++; p[t._state]++;
    });
    HOME_WORK = [...people.values()].sort((a, b) => b.open - a.open || collator.compare(a.name, b.name));
    const w = Math.max(320, ($('view-home').clientWidth || 1000) - 40);
    $('view-home').innerHTML =
      '<div class="tiles">' + tiles.map(([k, label, sub]) => {
        const n = open.filter((t) => t._state === k).length;
        return '<button type="button" class="tile tile-btn' + (k === 'overdue' && n ? ' alert' : '') + '" data-home-go="' + k + '"><div class="k">' + esc(label) + '</div><div class="v">' + n + '</div><div class="s">' + esc(sub) + '</div></button>';
      }).join('') + '</div>' +
      '<div class="cards2">' +
        '<section class="rcard"><h2>Overdue<span class="grow"></span><span class="count">' + of('overdue').length + '</span></h2>' + homeTaskList(of('overdue'), 'Nothing is overdue.', 'overdue') + '</section>' +
        '<section class="rcard"><h2>Due Today<span class="grow"></span><span class="count">' + of('today').length + '</span></h2>' + homeTaskList(of('today'), 'Nothing else is due today.', 'today') + '</section>' +
        '<section class="rcard"><h2>Needs Attention<span class="grow"></span><span class="count">' + (help.length + unassigned.length) + '</span></h2>' +
          '<div class="sub">Tasks marked “Need help,” and open tasks with nobody assigned</div>' +
          (help.length || unassigned.length
            ? (help.length ? '<h3>Need Help</h3>' + homeTaskList(help, '', '', (t) => t['Status By'] ? '<span class="pill overdue">Asked by ' + esc(t['Status By']) + '</span>' : '') : '') +
              (unassigned.length ? '<h3>Unassigned</h3>' + homeTaskList(unassigned, '', '') : '')
            : '<div class="faint hempty">Nothing needs attention.</div>') +
        '</section>' +
        '<section class="rcard"><h2>Recent Activity</h2><div class="sub">Completions by others, and new tasks and comments for you or Team (last 30 days)</div>' + activityHtml(S.activity || []) + '</section>' +
        '<section class="rcard wide"><h2>Open Tasks by Person</h2><div class="sub">When each person’s open tasks are due. Click a section above to see those tasks.</div>' +
          (HOME_WORK.length ? legend(WORK_SEGS) + '<div data-home-work>' + hbarChart(HOME_WORK, WORK_SEGS, w - 34) + '</div>' +
            tableView(['Person'].concat(WORK_SEGS.map((s) => s.label), ['Open']), HOME_WORK.map((r) => [r.name || 'Unassigned'].concat(WORK_SEGS.map((s) => r[s.key]), [r.open])))
            : '<div class="empty">Nothing open.</div>') +
        '</section>' +
      '</div>';
  },
};
document.addEventListener('click', (e) => {
  if (S.view !== 'home') return;
  const go = e.target.closest('[data-home-go]');
  if (go) { showTiming(go.dataset.homeGo); return; }
  const o = e.target.closest('[data-home-open]');
  if (o) openPanel(o.dataset.homeOpen);
});
let homeW = 0;
new ResizeObserver(() => {
  const w = $('view-home').clientWidth;
  if (S.view === 'home' && S.loaded && Math.abs(w - homeW) > 40) { homeW = w; VIEWS.home.render(); }
}).observe($('view-home'));

// ─── Team: who is an admin, who has view-only access ─────────────
// Admins use this app and can see private tasks. View-only people can see tasks and add comments in the
// phone app, but can't change or complete tasks, and can't be assigned tasks. The server keeps the two exclusive.
S.members = null; S.membersErr = ''; S.viewers = new Set();
const LANG_LABEL = { en: 'English', es: 'Spanish', blend: 'Blend' };
async function loadMembers() {
  if (S.membersLoading) return;
  S.membersLoading = true; spinStart();
  try {
    const r = ok(await api('getTeamAdminJSON'));
    S.members = (r.members || []).filter((m) => m.name && m.name !== 'Team').sort((a, b) => collator.compare(a.name, b.name));
    S.viewers = new Set(S.members.filter((m) => m.viewer).map((m) => m.name));
    S.membersErr = '';
  } catch (e) { S.membersErr = e.message; }
  finally { S.membersLoading = false; spinStop(); }
  if (S.view === 'team') VIEWS.team.render();
}
const roleOf = (m) => m.viewer ? 'viewer' : m.admin ? 'admin' : 'member';
VIEWS.team = {
  title: 'Team',
  filters() { return '<span class="faint">Admins can use this app and see private tasks. View-only people can see tasks and add comments, but can’t edit tasks, mark them complete, or be assigned tasks.</span>'; },
  render() {
    const box = $('view-team');
    if (!S.members) {
      if (!S.membersLoading && !S.membersErr) loadMembers();
      box.innerHTML = S.membersErr ? '<div class="empty">' + esc(S.membersErr) + ' <button type="button" class="linkbtn" data-act="reloadMembers">Try again</button></div>' : '<div class="empty">Loading…</div>';
      return;
    }
    const me = myName();
    box.innerHTML = '<section class="rcard team"><h2>Team Members<span class="grow"></span><span class="count">' + S.members.length + '</span></h2>' +
      (S.membersErr ? '<div class="msg">' + esc(S.membersErr) + '</div>' : '') +
      '<table class="rt"><thead><tr><th>Name</th><th>Access</th><th>Language</th><th>PIN</th><th class="num">Open tasks</th></tr></thead><tbody>' +
      S.members.map((m) => {
        const role = roleOf(m), self = m.name === me;
        const openN = S.tasks.filter((t) => !t._done && t.Assignee === m.name).length;
        return '<tr><td><b>' + esc(m.name) + '</b>' + (self ? ' <span class="faint">(you)</span>' : '') +
            (role === 'admin' ? ' <span class="pill admin">Admin</span>' : role === 'viewer' ? ' <span class="pill viewer">View only</span>' : '') + '</td>' +
          '<td><span class="seg small" role="group" aria-label="Access for ' + esc(m.name) + '">' +
            [['member', 'Member'], ['admin', 'Admin'], ['viewer', 'View only']].map(([k, l]) =>
              '<button type="button" data-role="' + k + '" data-member="' + esc(m.name) + '" aria-pressed="' + (role === k) + '"' + (self ? ' disabled title="You can’t change your own access"' : '') + '>' + l + '</button>').join('') +
          '</span></td>' +
          '<td>' + esc(LANG_LABEL[m.lang] || '—') + (m.lang === 'blend' && m.primary ? ' <span class="faint">(' + esc(LANG_LABEL[m.primary]) + ' first)</span>' : '') + '</td>' +
          '<td>' + (m.hasPin ? 'Set' : '<span class="faint">Not set</span>') + '</td>' +
          '<td class="num">' + (openN || '<span class="faint">0</span>') + '</td></tr>';
      }).join('') + '</tbody></table>' +
      '<p class="faint" style="margin:10px 0 0">PINs and languages are changed in the phone app’s Team screen.</p></section>';
  },
};
function changeRole(name, to) {
  const m = (S.members || []).find((x) => x.name === name); if (!m) return;
  const from = roleOf(m); if (from === to) return;
  const openN = S.tasks.filter((t) => !t._done && t.Assignee === name).length;
  const titles = { admin: 'Make ' + name + ' an Admin?', viewer: 'Give ' + name + ' View-Only Access?', member: 'Make ' + name + ' a Regular Member?' };
  const who = esc(name);
  const bodies = {
    admin: who + ' will be able to use this admin app, see private tasks, and change any task.' + (from === 'viewer' ? ' This also ends view-only access.' : ''),
    viewer: who + ' will be able to see tasks and add comments, but not edit tasks, mark them complete, or be assigned new tasks.' + (from === 'admin' ? ' This also removes admin rights.' : '') +
      (openN ? '</p><p><b>' + who + ' has ' + openN + ' open task' + (openN === 1 ? '' : 's') + '.</b> Reassign ' + (openN === 1 ? 'it' : 'them') + ' to someone who can complete ' + (openN === 1 ? 'it' : 'them') + '.' : ''),
    member: who + (from === 'admin' ? ' will no longer be an admin.' : ' will be able to work on, complete, and be assigned tasks again.'),
  };
  openDialog({
    title: titles[to], body: '<p>' + bodies[to] + '</p>', okText: 'Change access',
    onOk: async () => {
      try {
        if (to === 'admin') ok(await api('setMemberAdmin', name, true));
        else if (to === 'viewer') ok(await api('setMemberViewer', name, true));
        else if (from === 'admin') ok(await api('setMemberAdmin', name, false));
        else ok(await api('setMemberViewer', name, false));
      } catch (e) {
        if (isUnknownRequest(e)) throw new Error('View-only access needs the latest server update (Code.gs v18).');
        throw e;
      }
      toast('Access changed for ' + name);
      await loadMembers();
      loadAll(true);   // the team list used for assigning, and the admin list, change too
    },
  });
}
ACT.reloadMembers = () => { S.membersErr = ''; loadMembers(); };
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-role][data-member]');
  if (b && S.view === 'team' && !b.disabled) changeRole(b.dataset.member, b.dataset.role);
});
