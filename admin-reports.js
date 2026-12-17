// Soundslinger Tasks - desktop admin app: Reports (team performance, workload, trends) with charts and exports
'use strict';

S.rep = Object.assign({ range: '30', from: '', to: '', admins: false, location: '', credit: 'assignee' }, lsJSON('ssa_rep', {}));
const saveRep = () => lsSet('ssa_rep', JSON.stringify(S.rep));
const RANGES = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ['month', 'This month'], ['lastmonth', 'Last month'], ['ytd', 'Year to date'], ['custom', 'Custom…']];

function repRange() {
  const t0 = today(), r = S.rep.range;
  if (r === 'month') return [new Date(t0.getFullYear(), t0.getMonth(), 1), t0];
  if (r === 'lastmonth') return [new Date(t0.getFullYear(), t0.getMonth() - 1, 1), new Date(t0.getFullYear(), t0.getMonth(), 0)];
  if (r === 'ytd') return [new Date(t0.getFullYear(), 0, 1), t0];
  if (r === 'custom') {
    const a = parseDay(S.rep.from) || addDays(t0, -29), b = parseDay(S.rep.to) || t0;
    return a <= b ? [a, b] : [b, a];
  }
  return [addDays(t0, -(parseInt(r, 10) || 30) + 1), t0];
}
const inRange = (d, [a, b]) => !!d && d >= a && d <= b;
// Tasks the reports count: leaves out tasks assigned to admins unless asked (same as the phone app's stats)
function repTasks() {
  return S.tasks.filter((t) => (S.rep.admins || !S.admins.includes(t.Assignee)) && (!S.rep.location || t._locs.includes(S.rep.location)));
}
const pct = (n, d) => d ? Math.round((n / d) * 100) + '%' : '—';
const avg = (arr) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
const fmt1 = (x) => x === null ? '—' : (Math.round(x * 10) / 10).toString();

function computeReport() {
  const range = repRange(), tasks = repTasks(), t0 = today();
  const completed = tasks.filter((t) => t._done && inRange(t._completed, range));
  const created = tasks.filter((t) => inRange(t._created, range));
  const open = tasks.filter((t) => !t._done);
  const onTime = (t) => t._due && t._completed <= t._due;
  const withDue = completed.filter((t) => t._due);
  const people = new Map();
  const person = (name) => { const k = name || ''; if (!people.has(k)) people.set(k, { name: k, completed: 0, onTime: 0, late: 0, days: [], open: 0, overdue: 0, today: 0, tomorrow: 0, week: 0, next: 0, later: 0 }); return people.get(k); };
  completed.forEach((t) => {
    const p = person(S.rep.credit === 'completer' ? (t['Completed By'] || t.Assignee) : t.Assignee);
    p.completed++;
    if (t._due) { if (onTime(t)) p.onTime++; else p.late++; }
    if (t._created) p.days.push(Math.max(0, daysBetween(t._created, t._completed)));
  });
  open.forEach((t) => {
    const p = person(t.Assignee);
    p.open++; p[t._state]++;   // overdue, today, tomorrow, week, next, or later
  });
  const rows = [...people.values()].sort((a, b) => b.completed - a.completed || b.open - a.open || collator.compare(a.name, b.name));
  const locs = new Map();
  open.forEach((t) => (t._locs.length ? t._locs : ['']).forEach((l) => {
    if (!locs.has(l)) locs.set(l, { name: l, open: 0, overdue: 0, today: 0, tomorrow: 0, week: 0, next: 0, later: 0 });
    const x = locs.get(l); x.open++; x[t._state]++;
  }));
  // Trend buckets: days for a month or less, weeks (Sunday to Saturday) beyond that
  const spanDays = daysBetween(range[0], range[1]) + 1, daily = spanDays <= 31;
  const buckets = [];
  for (let d = daily ? range[0] : addDays(range[0], -range[0].getDay()); d <= range[1]; d = addDays(d, daily ? 1 : 7)) {
    const end = daily ? d : addDays(d, 6), last = end > range[1] ? range[1] : end, first = d < range[0] ? range[0] : d;
    // Open and overdue at the end of the bucket's last day
    const asOf = last > t0 ? t0 : last;
    buckets.push({
      label: daily ? fmtDay(d) : 'Week of ' + fmtDay(d), short: fmtDay(d), first, last,
      created: tasks.filter((t) => inRange(t._created, [first, last])).length,
      completed: tasks.filter((t) => t._done && inRange(t._completed, [first, last])).length,
      overdue: tasks.filter((t) => t._created && t._created <= asOf && t._due && t._due < asOf && !(t._done && t._completed <= asOf)).length,
    });
  }
  return {
    range, daily, rows, buckets,
    locs: [...locs.values()].sort((a, b) => b.open - a.open || collator.compare(a.name, b.name)),
    totals: {
      completed: completed.length, created: created.length, open: open.length,
      overdue: open.filter((t) => t._state === 'overdue').length,
      onTime: withDue.filter(onTime).length, withDue: withDue.length,
      avgDays: avg(completed.filter((t) => t._created).map((t) => Math.max(0, daysBetween(t._created, t._completed)))),
    },
  };
}

// ─── Charts (inline SVG; colors are CSS variables so light and dark both work) ──
const SVGNS = 'http://www.w3.org/2000/svg';
// Axis top for counts: four equal steps of a round whole number (0, 3, 6, 9, 12 rather than 0, 2.5, 5, 7.5, 10)
function niceMax(v) {
  for (let k = 1; ; k *= 10) {
    for (const m of [1, 2, 3, 4, 5, 6, 8]) { const step = m * k; if (step * 4 >= v) return step * 4; }
  }
}
// Bar with a 4px rounded end at the data end only; the baseline end stays square
function barPath(x, y, w, h, r) {
  if (w <= 0) return '';
  r = Math.min(r, w, h / 2);
  return 'M' + x + ',' + y + 'h' + (w - r) + 'a' + r + ',' + r + ' 0 0 1 ' + r + ',' + r + 'v' + (h - 2 * r) + 'a' + r + ',' + r + ' 0 0 1 -' + r + ',' + r + 'h-' + (w - r) + 'z';
}
// Horizontal bars, one row per person; segs: [{key, label, color}] (one seg = plain bar chart)
function hbarChart(rows, segs, width) {
  const labelW = 120, right = 16, rowH = 26, barH = 14, top = 8;
  const max = niceMax(Math.max(1, ...rows.map((r) => segs.reduce((s, g) => s + (r[g.key] || 0), 0))));
  const plotW = Math.max(60, width - labelW - right), h = top + rows.length * rowH + 22;
  const x = (v) => labelW + (v / max) * plotW;
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const v = (max / 4) * i, xx = x(v);
    g += '<line class="' + (i ? 'grid' : 'axis') + '" x1="' + xx + '" x2="' + xx + '" y1="' + top + '" y2="' + (h - 22) + '"/>' +
      '<text x="' + xx + '" y="' + (h - 6) + '" text-anchor="middle">' + (Math.round(v * 10) / 10) + '</text>';
  }
  rows.forEach((r, i) => {
    const y = top + i * rowH + (rowH - barH) / 2;
    g += '<text class="lbl" x="' + (labelW - 8) + '" y="' + (y + barH / 2 + 4) + '" text-anchor="end">' + esc(r.name || 'Unassigned') + '</text>';
    let acc = 0;
    const lastSeg = segs.map((s) => s.key).filter((k) => r[k] > 0).pop();
    segs.forEach((s) => {
      const v = r[s.key] || 0; if (!v) return;
      const x0 = x(acc) + (acc ? 1 : 0), w = x(acc + v) - x(acc) - (acc ? 1 : 0) - (s.key === lastSeg ? 0 : 1);   // 2px surface gap between segments
      g += s.key === lastSeg ? '<path d="' + barPath(x0, y, w, barH, 4) + '" style="fill:' + s.color + '"/>' : '<rect x="' + x0 + '" y="' + y + '" width="' + Math.max(0, w) + '" height="' + barH + '" style="fill:' + s.color + '"/>';
      acc += v;
    });
    // Hit area larger than the bar, for the tooltip
    g += '<rect x="0" y="' + (top + i * rowH) + '" width="' + width + '" height="' + rowH + '" fill="transparent" data-tip-row="' + i + '"/>';
  });
  return '<svg class="chart" viewBox="0 0 ' + width + ' ' + h + '" height="' + h + '" role="img" aria-label="Bar chart">' + g + '</svg>';
}
// Lines over time; series: [{key, label, color}]
function lineChart(buckets, series, width) {
  const left = 34, right = 70, top = 10, bottom = 26, h = 220;
  const max = niceMax(Math.max(1, ...buckets.flatMap((b) => series.map((s) => b[s.key]))));
  const plotW = width - left - right, plotH = h - top - bottom, n = buckets.length;
  const x = (i) => left + (n <= 1 ? plotW / 2 : (i / (n - 1)) * plotW);
  const y = (v) => top + plotH - (v / max) * plotH;
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const v = (max / 4) * i, yy = y(v);
    g += '<line class="' + (i ? 'grid' : 'axis') + '" x1="' + left + '" x2="' + (left + plotW) + '" y1="' + yy + '" y2="' + yy + '"/><text x="' + (left - 6) + '" y="' + (yy + 4) + '" text-anchor="end">' + (Math.round(v * 10) / 10) + '</text>';
  }
  const every = Math.max(1, Math.ceil(n / Math.max(2, Math.floor(plotW / 70))));
  // Evenly spaced date labels; the last bucket is always labeled, and the one before it is dropped if they would touch
  const shown = buckets.map((b, i) => i).filter((i) => i % every === 0);
  if (shown[shown.length - 1] !== n - 1) { if (n - 1 - shown[shown.length - 1] < every * 0.75) shown.pop(); shown.push(n - 1); }
  shown.forEach((i) => { g += '<text x="' + x(i) + '" y="' + (h - 8) + '" text-anchor="' + (i === n - 1 && n > 1 ? 'end' : i === 0 && n > 1 ? 'start' : 'middle') + '">' + esc(buckets[i].short) + '</text>'; });
  series.forEach((s) => {
    const pts = buckets.map((b, i) => x(i) + ',' + y(b[s.key]));
    g += '<polyline points="' + pts.join(' ') + '" fill="none" style="stroke:' + s.color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
    if (n <= 16) buckets.forEach((b, i) => { g += '<circle cx="' + x(i) + '" cy="' + y(b[s.key]) + '" r="3.5" style="fill:' + s.color + ';stroke:var(--c-surface)" stroke-width="2"/>'; });
    // Direct label at the line's end (series identity never by color alone)
    if (series.length > 1) g += '<text class="lbl" x="' + (x(n - 1) + 8) + '" y="' + (y(buckets[n - 1][s.key]) + 4) + '">' + esc(s.label) + '</text>';
  });
  g += '<line class="xhair" x1="0" x2="0" y1="' + top + '" y2="' + (top + plotH) + '" style="stroke:var(--c-axis)" stroke-width="1" visibility="hidden"/>';
  g += '<rect x="' + left + '" y="' + top + '" width="' + plotW + '" height="' + plotH + '" fill="transparent" data-line-hit="1" data-left="' + left + '" data-w="' + plotW + '" data-n="' + n + '"/>';
  return '<svg class="chart" viewBox="0 0 ' + width + ' ' + h + '" height="' + h + '" role="img" aria-label="Line chart">' + g + '</svg>';
}
const legend = (segs) => '<div class="legend">' + segs.map((s) => '<span><i style="background:' + s.color + '"></i>' + esc(s.label) + '</span>').join('') + '</div>';
const tipRow = (color, label, value) => '<div class="r"><i style="background:' + color + '"></i>' + esc(label) + '<span>' + esc(value) + '</span></div>';

// Open work by timing section (the TIMING order, without Completed). Each section keeps its own color; Tomorrow's
// purple (--s6) was validated beside every other section, since any of them can be empty
const WORK_COLOR = { overdue: 1, today: 2, week: 3, next: 4, later: 5, tomorrow: 6 };
const WORK_SEGS = TIMING.filter(([k]) => k !== 'done').map(([key, label]) => ({ key, label, color: 'var(--s' + WORK_COLOR[key] + ')' }));
const TREND_SERIES = [{ key: 'created', label: 'Created', color: 'var(--s1)' }, { key: 'completed', label: 'Completed', color: 'var(--s2)' }];
let R = null;   // the report currently on screen (tooltips and exports read it)

VIEWS.reports = {
  title: 'Reports',
  filters() { return ''; },
  render() {
    R = computeReport();
    const T = R.totals, [a, b] = R.range, w = Math.max(320, ($('view-reports').clientWidth || 1000) - 40);
    const half = Math.max(300, (w - 14) / 2 - 34);
    const rangeText = fmtDay(a, true) + ' – ' + fmtDay(b, true);
    const perfRows = R.rows.filter((r) => r.completed || r.open);
    const scope = (S.rep.admins ? 'Includes' : 'Leaves out') + ' tasks assigned to admins' + (S.rep.location ? ' · Location: ' + S.rep.location : '');
    $('view-reports').innerHTML =
      '<div class="print-head"><img src="logo.png" alt=""><span class="t">Task Report · ' + esc(rangeText) + '</span><span class="faint">' + esc(scope) + '</span></div>' +
      '<div class="rep-controls">' +
        '<select class="input" id="repRange" style="width:auto" aria-label="Date range">' + RANGES.map(([k, l]) => opt(k, l, S.rep.range)).join('') + '</select>' +
        (S.rep.range === 'custom' ? '<input class="input" type="date" id="repFrom" value="' + esc(S.rep.from || ymd(a)) + '" style="width:auto" aria-label="From"> to <input class="input" type="date" id="repTo" value="' + esc(S.rep.to || ymd(b)) + '" style="width:auto" aria-label="To">' : '<span class="muted">' + esc(rangeText) + '</span>') +
        '<select class="input" id="repLoc" style="width:auto" aria-label="Location">' + opt('', 'All locations', S.rep.location) + S.locations.map((l) => opt(l, l, S.rep.location)).join('') + '</select>' +
        '<label class="check"><input type="checkbox" id="repAdmins"' + (S.rep.admins ? ' checked' : '') + '> Include tasks assigned to admins</label>' +
        '<span style="flex:1"></span><button type="button" class="btn" data-act="printReport">' + icon('print') + 'Print or save PDF</button>' +
      '</div>' +
      '<div class="tiles">' +
        tile('Completed', T.completed, 'in this range') +
        tile('On Time', pct(T.onTime, T.withDue), T.withDue ? T.onTime + ' of ' + T.withDue + ' with a due date' : 'no due dates') +
        tile('Avg. Days to Complete', fmt1(T.avgDays), 'from created to done') +
        tile('Created', T.created, 'in this range') +
        tile('Overdue Now', T.overdue, T.open + ' open in all') +
      '</div>' +
      '<div class="cards2">' +
        '<section class="rcard wide"><h2>Team Performance<span class="grow"></span>' +
          '<span class="seg small no-print" role="group" aria-label="Credit completed tasks to"><button type="button" data-credit="assignee" aria-pressed="' + (S.rep.credit === 'assignee') + '">By assigned to</button><button type="button" data-credit="completer" aria-pressed="' + (S.rep.credit === 'completer') + '">By who completed it</button></span>' +
          '<button type="button" class="iconbtn no-print" data-act="exportPerf" title="Export CSV" aria-label="Export team performance as CSV">' + icon('download') + '</button></h2>' +
          '<div class="sub">Completed in ' + esc(rangeText) + (S.rep.credit === 'completer' ? ', credited to the person who marked it complete' : ', credited to who it was assigned to (Team tasks count for Team)') + '. Open and overdue are as of today.</div>' +
          (perfRows.length ? '<div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:20px;align-items:start">' +
            '<div><div class="sub" style="margin:0 0 4px">Tasks Completed</div>' + hbarChart(perfRows, [{ key: 'completed', label: 'Completed', color: 'var(--s1)' }], Math.round(half)) + '</div>' +
            '<table class="rt"><thead><tr><th>Person</th><th class="num">Completed</th><th class="num">On time</th><th class="num">Late</th><th class="num">Avg. days</th><th class="num">Open</th><th class="num">Overdue</th></tr></thead><tbody>' +
            perfRows.map((r) => '<tr><td>' + esc(r.name || 'Unassigned') + '</td><td class="num">' + r.completed + '</td><td class="num">' + pct(r.onTime, r.onTime + r.late) + '</td><td class="num">' + r.late + '</td><td class="num">' + fmt1(avg(r.days)) + '</td><td class="num">' + r.open + '</td><td class="num">' + r.overdue + '</td></tr>').join('') +
            '</tbody><tfoot><tr><td>Total</td><td class="num">' + T.completed + '</td><td class="num">' + pct(T.onTime, T.withDue) + '</td><td class="num">' + (T.withDue - T.onTime) + '</td><td class="num">' + fmt1(T.avgDays) + '</td><td class="num">' + T.open + '</td><td class="num">' + T.overdue + '</td></tr></tfoot></table></div>'
            : '<div class="empty">No tasks in this range.</div>') +
        '</section>' +
        '<section class="rcard"><h2>Workload by Person<span class="grow"></span><button type="button" class="iconbtn no-print" data-act="exportWork" title="Export CSV" aria-label="Export workload as CSV">' + icon('download') + '</button></h2>' +
          '<div class="sub">Open tasks as of today</div>' + legend(WORK_SEGS) +
          (R.rows.some((r) => r.open) ? hbarChart(R.rows.filter((r) => r.open).sort((x, y) => y.open - x.open), WORK_SEGS, Math.round(half)) +
            tableView(['Person'].concat(WORK_SEGS.map((s) => s.label), ['Open']), R.rows.filter((r) => r.open).sort((x, y) => y.open - x.open).map((r) => [r.name || 'Unassigned'].concat(WORK_SEGS.map((s) => r[s.key]), [r.open])))
            : '<div class="empty">Nothing open.</div>') +
        '</section>' +
        '<section class="rcard"><h2>Workload by Location<span class="grow"></span><button type="button" class="iconbtn no-print" data-act="exportLoc" title="Export CSV" aria-label="Export workload by location as CSV">' + icon('download') + '</button></h2>' +
          '<div class="sub">Open tasks as of today. A task at several locations counts at each.</div>' +
          (R.locs.length ? '<table class="rt"><thead><tr><th>Location</th><th class="num">Open</th>' + WORK_SEGS.map((g) => '<th class="num">' + esc(g.label) + '</th>').join('') + '</tr></thead><tbody>' +
            R.locs.map((l) => '<tr><td><span class="swatch" style="background:' + colorFor(l.name) + '"></span>' + esc(l.name || 'No location') + '</td><td class="num">' + l.open + '</td>' + WORK_SEGS.map((g) => '<td class="num">' + l[g.key] + '</td>').join('') + '</tr>').join('') +
            '</tbody></table>' : '<div class="empty">Nothing open.</div>') +
        '</section>' +
        '<section class="rcard wide"><h2>Created and Completed<span class="grow"></span><button type="button" class="iconbtn no-print" data-act="exportTrend" title="Export CSV" aria-label="Export trends as CSV">' + icon('download') + '</button></h2>' +
          '<div class="sub">' + (R.daily ? 'Per day' : 'Per week (Sunday to Saturday)') + ', ' + esc(rangeText) + '</div>' + legend(TREND_SERIES) +
          '<div data-trend="main">' + lineChart(R.buckets, TREND_SERIES, w - 34) + '</div>' +
          tableView([R.daily ? 'Day' : 'Week of', 'Created', 'Completed'], R.buckets.map((b) => [b.short, b.created, b.completed])) +
        '</section>' +
        '<section class="rcard wide"><h2>Overdue Tasks Over Time</h2>' +
          '<div class="sub">Open tasks past their due date at the end of each ' + (R.daily ? 'day' : 'week') + '</div>' +
          '<div data-trend="overdue">' + lineChart(R.buckets, [{ key: 'overdue', label: 'Overdue', color: 'var(--s1)' }], w - 34) + '</div>' +
          tableView([R.daily ? 'Day' : 'Week ending', 'Overdue'], R.buckets.map((b) => [fmtDay(b.last), b.overdue])) +
        '</section>' +
      '</div>';
  },
};
// The numbers behind a chart, for reading exact values (and for colors that are hard to tell apart)
function tableView(head, rows) {
  return '<details class="tview"><summary>Show as table</summary><table class="rt"><thead><tr>' + head.map((h, i) => '<th' + (i ? ' class="num"' : '') + '>' + esc(h) + '</th>').join('') +
    '</tr></thead><tbody>' + rows.map((r) => '<tr>' + r.map((v, i) => '<td' + (i ? ' class="num"' : '') + '>' + esc(v) + '</td>').join('') + '</tr>').join('') + '</tbody></table></details>';
}
function tile(k, v, s) { return '<div class="tile"><div class="k">' + esc(k) + '</div><div class="v">' + esc(v) + '</div><div class="s">' + esc(s) + '</div></div>'; }

Object.assign(ACT, {
  printReport: () => window.print(),
  exportPerf: () => downloadCSV('ssg-team-performance-' + stamp() + '.csv', ['Person', 'Completed', 'On time', 'Late', 'On-time rate', 'Avg. days to complete', 'Open now', 'Overdue now'],
    R.rows.filter((r) => r.completed || r.open).map((r) => [r.name || 'Unassigned', r.completed, r.onTime, r.late, pct(r.onTime, r.onTime + r.late), fmt1(avg(r.days)), r.open, r.overdue])),
  exportWork: () => downloadCSV('ssg-workload-by-person-' + stamp() + '.csv', ['Person', 'Open'].concat(WORK_SEGS.map((g) => g.label)),
    R.rows.filter((r) => r.open).map((r) => [r.name || 'Unassigned', r.open].concat(WORK_SEGS.map((g) => r[g.key])))),
  exportLoc: () => downloadCSV('ssg-workload-by-location-' + stamp() + '.csv', ['Location', 'Open'].concat(WORK_SEGS.map((g) => g.label)), R.locs.map((l) => [l.name || 'No location', l.open].concat(WORK_SEGS.map((g) => l[g.key])))),
  exportTrend: () => downloadCSV('ssg-trends-' + stamp() + '.csv', [R.daily ? 'Day' : 'Week starting', 'Created', 'Completed', 'Overdue at end'],
    R.buckets.map((b) => [ymd(b.first), b.created, b.completed, b.overdue])),
});

// Controls
document.addEventListener('change', (e) => {
  if (S.view !== 'reports') return;
  const id = e.target.id;
  if (id === 'repRange') S.rep.range = e.target.value;
  else if (id === 'repFrom') S.rep.from = e.target.value;
  else if (id === 'repTo') S.rep.to = e.target.value;
  else if (id === 'repLoc') S.rep.location = e.target.value;
  else if (id === 'repAdmins') S.rep.admins = e.target.checked;
  else return;
  saveRep(); VIEWS.reports.render();
});
document.addEventListener('click', (e) => {
  const c = e.target.closest('[data-credit]');
  if (c && S.view === 'reports') { S.rep.credit = c.dataset.credit; saveRep(); VIEWS.reports.render(); }
});

// Tooltips: per-row for bar charts, crosshair for line charts
const tip = () => $('tip');
function placeTip(e) {
  const t = tip(), pad = 14;
  let x = e.clientX + pad, y = e.clientY + pad;
  const r = t.getBoundingClientRect();
  if (x + r.width > innerWidth - 8) x = e.clientX - r.width - pad;
  if (y + r.height > innerHeight - 8) y = e.clientY - r.height - pad;
  t.style.left = x + 'px'; t.style.top = y + 'px';
}
document.addEventListener('mousemove', (e) => {
  if (!(S.view === 'reports' && R) && S.view !== 'home') return;
  const bar = e.target.closest('[data-tip-row]');
  const line = e.target.closest('[data-line-hit]');
  if (!bar && !line) { tip().hidden = true; document.querySelectorAll('.xhair').forEach((l) => l.setAttribute('visibility', 'hidden')); return; }
  if (bar) {
    const home = !!bar.closest('[data-home-work]');
    const card = bar.closest('.rcard'), isWork = home || (card && /Workload/.test(card.querySelector('h2').textContent));
    const rows = home ? HOME_WORK : isWork ? R.rows.filter((r) => r.open).sort((x, y) => y.open - x.open) : R.rows.filter((r) => r.completed || r.open);
    const r = rows[+bar.dataset.tipRow]; if (!r) return;
    tip().innerHTML = '<b>' + esc(r.name || 'Unassigned') + '</b>' + (isWork
      ? WORK_SEGS.map((s) => tipRow(s.color, s.label, r[s.key])).join('') + tipRow('transparent', 'Open in all', r.open)
      : tipRow('var(--s1)', 'Completed', r.completed) + tipRow('transparent', 'On time', pct(r.onTime, r.onTime + r.late)) + tipRow('transparent', 'Avg. days', fmt1(avg(r.days))));
  } else {
    if (!R) return;
    const svg = line.ownerSVGElement, box = svg.getBoundingClientRect(), vb = svg.viewBox.baseVal;
    const sx = (e.clientX - box.left) * (vb.width / box.width);
    const n = +line.dataset.n, left = +line.dataset.left, w = +line.dataset.w;
    const i = n <= 1 ? 0 : Math.max(0, Math.min(n - 1, Math.round(((sx - left) / w) * (n - 1))));
    const b = R.buckets[i]; if (!b) return;
    const xh = svg.querySelector('.xhair'), xx = n <= 1 ? left + w / 2 : left + (i / (n - 1)) * w;
    xh.setAttribute('x1', xx); xh.setAttribute('x2', xx); xh.setAttribute('visibility', 'visible');
    const which = line.closest('[data-trend]').dataset.trend;
    tip().innerHTML = '<b>' + esc(b.label) + '</b>' + (which === 'overdue' ? tipRow('var(--s1)', 'Overdue', b.overdue) : TREND_SERIES.map((s) => tipRow(s.color, s.label, b[s.key])).join(''));
  }
  tip().hidden = false; placeTip(e);
});
// Redraw charts to fit when the window or panel changes size
let lastW = 0;
new ResizeObserver(() => {
  const w = $('view-reports').clientWidth;
  if (S.view === 'reports' && S.loaded && Math.abs(w - lastW) > 40) { lastW = w; VIEWS.reports.render(); }
}).observe($('view-reports'));
