const $ = (id) => document.getElementById(id),
  main = $('main')
// Keep the backdrop separate from the chart and draw it only once.
function renderBackdrop() {
  const curves = Array.from({ length: 38 }, (_, i) => {
    const y = 3 * i
    return `<path d="M0 184 C300 288 424 ${-28 + y} 625 ${56 + y / 2}
      S918 ${238 - y * 2} 1200 ${-36 + y * 1.7}"
      stroke-opacity="${0.56 - i * 0.012}" stroke-width="${i === 0 ? 2 : 1}"/>`
  })
  $('contours').innerHTML = curves.join('')
}
renderBackdrop()

const esc = (v) =>
  String(v ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
const icons = {
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  tune: 'M4 7h8m5 0h3M4 17h3m5 0h8M12 4h5v6h-5zM7 14h5v6H7z',
  clock: 'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l3 2',
  play: 'M6 4l13 8-13 8z',
  plus: 'M12 5v14M5 12h14',
  x: 'M6 6l12 12M6 18 18 6',
  ok: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M8 12l3 3 5-6',
  fail: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9l6 6m0-6-6 6',
  time: 'M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0M10 2h4m-2 4V2m6 6 2-2m-8 8 3-4',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
  upload: 'M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5',
  search: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0M15 15l6 6',
  down: 'm6 9 6 6 6-6',
  right: 'm9 6 6 6-6 6',
  repeat: 'M3 10a9 9 0 1 1 1 8M3 4v6h6',
  server: 'M3 4h18v6H3zM3 14h18v6H3zM7 7h1m-1 10h1',
  bin: 'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3M10 10v7m4-7v7',
  copy: 'M8 8h12v13H8zM4 16V4h12',
  edit: 'm4 16 12-12 4 4-12 12-5 1zM14 6l4 4',
}
function icon(key, cls = '') {
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="${key === 'play' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[key]}"/></svg>`
}
const method = (m) => `<span class="method ${m === 'POST' ? 'post' : ''}">${esc(m)}</span>`
const status = (ok, text) =>
  `<span class="pill ${ok ? 'ok' : 'fail'}">${icon(ok ? 'ok' : 'fail')}${esc(text || (ok ? 'Passed' : 'Failed'))}</span>`
const fmt = (ms) => (ms == null ? '—' : (ms < 0.01 ? '<0.01' : Number(ms.toFixed(2))) + ' ms')
const nameOf = (r) =>
  r.name || { demo: 'Shipping demo', test: 'Full suite', verify: 'Properties' }[r.mode] || 'Blood tests'
const versionName = (v) => (v === 'v1' ? 'v1 · With bug' : 'v2 · Fixed')
function dateText(t) {
  const iso = t.replace(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)(\d*)Z$/, '$1-$2-$3T$4:$5:$6Z')
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}
function notice(message) {
  clearTimeout(noticeTimer)
  $('notice').textContent = message
  $('notice').hidden = false
  noticeTimer = setTimeout(() => ($('notice').hidden = true), 4000)
}
function ask(title, prompt, ok) {
  const modal = $('confirm')
  $('confirm-title').textContent = title
  $('prompt').textContent = prompt
  $('confirm-action').textContent = ok
  modal.returnValue = 'no'
  return new Promise((resolve) => {
    modal.addEventListener('close', () => resolve(modal.returnValue === 'yes'), { once: true })
    modal.showModal()
  })
}
function save(filename, value) {
  const a = document.createElement('a')
  a.download = filename
  a.href = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' }))
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}

Object.assign(icons, {
  compare: 'M8 3v13m-4-9 4-4 4 4m4 14V8m-4 9 4 4 4-4',
  grid: 'M3 5a2 2 0 0 1 2-2h5v7H3z M14 3h5a2 2 0 0 1 2 2v5h-7z M3 14h7v7H5a2 2 0 0 1-2-2z M14 14h7v5a2 2 0 0 1-2 2h-5z',
  sliders:
    'M3 6h6m4 0h8M3 18h10m4 0h4M3 12h2m4 0h12M9 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0M5 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  layer: 'm12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
  globe: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M2 12h20M12 2a16 16 0 0 0 0 20 16 16 0 0 0 0-20',
  cube: 'm12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10M7 5l9 5',
  pack: 'M5 7h14l2 13H3zM8 9V6a4 4 0 0 1 8 0v3',
  sun: 'M12 2V4M12 20v2M2 12h2m16 0h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
  moon: 'M21 13a9 9 0 1 1-10-10 8 8 0 0 0 10 10Z',
  run: 'M2 12h5l3-8 4 16 3-8h5',
  folder: 'M3 6a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  collapse: 'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1M9 3v18',
  menu: 'M3 5h18M3 12h18M3 19h18',
  arrows: 'm8 9 4-4 4 4m-8 6 4 4 4-4',
  left: 'm15 6-6 6 6 6',
  up: 'm6 15 6-6 6 6',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  tip: 'M9 21h6M9 17c0-3-4-3-4-8a7 7 0 0 1 14 0c0 5-4 5-4 8zM12 17v-5m-2-2 2 2 2-2',
  pin: 'M5 4h14v17l-7-4-7 4z',
  hash: 'M5 9h15M4 15h15M10 3 7 21M17 3l-3 18',
  watch: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2',
  code: 'm7 6-6 6 6 6m10-12 6 6-6 6M14 3l-4 18',
  branch:
    'M4 5a2 2 0 1 1 4 0 2 2 0 0 1-4 0M6 7v9a2 2 0 0 0 2 2h6m-8-6h8M14 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M14 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  check: 'm5 12 5 5L20 6',
  bars: 'M5 20V9M12 20V4M19 20v-7',
  bolt: 'M14 2 4 14h7l-1 8 10-12h-7z',
  expand: 'M5 10V5h5m4 0h5v5m0 4v5h-5m-4 0H5v-5',
  calendar:
    'M6 5h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M8 3v4m8-4v4M4 10h16',
})
const mark = `<svg class="mark" width="34" height="38" viewBox="0 0 36 40" aria-hidden="true">
<path d="M17.9 1 34 6.7v11.7c0 9.2-6.5 15.4-16.1 20.6C8.4 33.8 2 27.6 2 18.4V6.7z" fill="#7050ec"/>
<path d="M18 1 34 6.7l-6 4-10-3.4L8 11V19L2 23V6.7z" fill="#c1b2ff"/>
<path d="m2 23 6-4q.6 7.8 10 12.9V39Q5.4 32.4 2 23Z" fill="#9976ff"/>
<path d="m11 18 5.5 5.5L34 6.7v8.9L16.5 31 7 21.7z" fill="#faf9ff"/>
</svg>`
const glyph = (action, key, label, extra = '') =>
  `<button class="ghost square" data-do="${action}" aria-label="${esc(label)}" title="${esc(label)}" ${extra}>${icon(key)}</button>`
const tabs = [
  ['results', 'grid', 'Overview'],
  ['editor', 'sliders', 'Suite editor'],
  ['history', 'clock', 'Run history'],
]
const titles = { results: 'Overview', editor: 'Suite editor', history: 'Run history' }
const small = matchMedia('(max-width: 820px)')
const compact = matchMedia('(max-width: 1000px)')
const projects = new Map()
const storageKey = 'dg3_theme'
let runCount = historyData.length
let current = historyData[0],
  currentView = 'results',
  filter = 'All',
  query = '',
  group = '',
  focusIndex = -1,
  noticeTimer
let runFilter = 'All',
  chosenProject = '',
  searchItems = [],
  folded = false,
  version = 'v1'
const runNumber = (r) => String(r._number).padStart(3, '0')
const projectOf = (r) =>
  isName(r?.project)
    ? r.project.trim()
    : r?.sample || r?.mode !== 'api'
      ? 'Storefront'
      : r.target || 'My project'
const suiteOf = (r) => (r.mode === 'api' ? nameOf(r) : 'Blood tests')
const shortName = (t) => String(t.name).replaceAll('_', ' ')
const groupOf = (t) => {
  const raw = t.path?.split('?')[0].split('/').filter(Boolean) || []
  const route = t.method
    ? raw.find((v) => !/^v\d+$|^api$/i.test(v)) || raw[0] || 'Root'
    : t.name.split('_')[0]
  const value = route.replaceAll(/[_-]/g, ' ')
  return value.charAt(0).toUpperCase() + value.slice(1)
}
function registry(project) {
  if (!projects.has(project)) projects.set(project, new Map())
  return projects.get(project)
}
function remember(r) {
  const key = projectOf(r),
    name = suiteOf(r)
  const list = registry(key)
  const row = list.get(name) || {}
  if (!row.run || r._number >= row.run._number) row.run = r
  if (!r.partial && (!row.full || r._number >= row.full._number)) row.full = r
  list.set(name, row)
}
function keepSuite(suite, sample, pending = false) {
  const key = suite.project || 'My project',
    list = registry(key)
  list.set(suite.name, { ...list.get(suite.name), suite: structuredClone(suite), sample, pending })
}
function runSource(r) {
  if (snapshots.has(r)) return snapshots.get(r)
  if (r.sample && r.bundled !== false) return shop
  return null
}
function navigation(mobile = false) {
  return tabs
    .map(
      ([key, symbol, label]) =>
        `<button class="nav-item" aria-current="${currentView === key ? 'page' : 'false'}" data-do="${key}">${icon(symbol)}${mobile ? label.replace('Suite editor', 'Editor').replace('Run history', 'History') : label}</button>`,
    )
    .join('')
}
function setControls(on) {
  for (const id of ['rail', 'bar', 'bottom']) $(id).inert = !on
}
function renderChrome() {
  const isEditor = currentView === 'editor',
    isHistory = currentView === 'history'
  const project = isEditor
    ? draft.project.trim() || 'My project'
    : isHistory
      ? chosenProject || projectOf(current)
      : projectOf(current)
  const list = projects.get(project) || new Map()
  const activeSuite = isEditor ? draft.name.trim() : suiteOf(current)
  const groups = new Map()
  for (const item of current.items) {
    const name = groupOf(item)
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name).push(item)
  }
  const glyphTheme = document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon'
  const suiteRows = [...list.entries()]
    .map(([name, row], i) => {
      const on = name === activeSuite && !isHistory
      const active = on && currentView === 'results'
      const blood = row.run?.mode !== 'api' && !row.suite
      const nested =
        active && !folded
          ? [...groups.entries()]
              .map(
                ([key, items]) =>
                  `<button class="groupLink ${key === group ? 'here' : ''}" data-do="group" data-value="${esc(key)}"><span class="truncate">${esc(key)}</span><small class="${items.some((t) => !t.ok) ? 'flag' : ''}">${items.length}</small></button>`,
              )
              .join('')
          : ''
      return `<div class="suiteItem"><div class="suiteLink ${on ? 'on' : ''}">
   <button class="sideName" data-do="switch-suite" data-project="${esc(project)}" data-id="${i}">${icon(blood ? 'code' : 'layer')}<span class="truncate">${esc(name)}</span></button>
   ${active ? glyph('fold', folded ? 'right' : 'down', folded ? 'Show groups' : 'Hide groups') : ''}
   </div>${nested ? `<div class="groupLinks">${nested}</div>` : ''}</div>`
    })
    .join('')
  const brand = `<button class="brand ghost" data-do="results" aria-label="DevGuard Pro home">${mark}<span>DevGuard</span><em>PRO</em></button>`
  const rail = `<div class="railTop">${brand}${glyph('close', 'x', 'Close navigation')}</div>
   <button class="projectSwitch" data-do="projects"><span class="projectIcon">${icon(project === 'Storefront' ? 'pack' : 'cube')}</span><span class="truncate projectTitle"><small>Project</small><b class="truncate">${esc(project)}</b></span>${icon('arrows')}</button>
   <div class="sidecap">Workspace</div><nav class="navList">${navigation()}</nav>
   <div class="sidecap sidegroup">Test suites${glyph('new', 'plus', 'New suite')}</div>
   <div class="suiteList">${suiteRows || '<p class="muted">No saved suites yet</p>'}</div>
   <div class="railFoot">
   <button data-do="import" class="railAction">${icon('upload')}Import suite</button>
   <button data-do="new" class="newSuite">${icon('plus')}New suite</button>
   </div>`
  $('rail').innerHTML = compact.matches ? '' : rail
  $('drawer').innerHTML = compact.matches ? rail : ''
  $('bottom').innerHTML = compact.matches
    ? navigation(true) +
      `<button data-do="new" class="nav-item newTab">${icon('plus')}New suite</button>`
    : ''
  $('bar').innerHTML =
    `<div class="barInner"><div class="trail">${compact.matches ? glyph('menu', 'menu', 'Open project navigation') + brand : `${glyph('rail', 'collapse', 'Toggle sidebar')}<span class="vr"></span><button class="ghost text projectCrumb" data-do="projects">${icon('cube')}<span class="truncate">${esc(project)}</span></button>${icon('right')}<strong>${titles[currentView]}</strong>`}</div>
 <div class="actions quick">
 <button class="ghost finder" data-do="palette" title="Quick search" aria-label="Search workspace">${icon('search')}<span>Search</span><kbd>Ctrl K</kbd></button>
 ${glyph('theme', glyphTheme, 'Switch to ' + (glyphTheme === 'sun' ? 'light' : 'dark') + ' theme')}
 ${currentView === 'results' ? `<span class="vr"></span><button data-do="export" class="ghost export" aria-label="Export run JSON" title="Export run JSON">${icon('download')}<span>Export</span></button>` : glyph('import', 'upload', 'Import suite or OpenAPI JSON')}
 </div></div>`
  document.title = `${isEditor ? draft.name : isHistory ? 'Run history' : nameOf(current)} · DevGuard Pro`
}
function closeDialogs() {
  for (const id of ['drawer', 'palette', 'sheet', 'compare']) if ($(id).open) $(id).close()
}
function go(view, scroll = true) {
  closeDialogs()
  currentView = view
  renderChrome()
  if (view === 'results') results()
  if (view === 'editor') editor()
  if (view === 'history') historyPage()
  if (scroll) window.scrollTo(0, 0)
}
function selectRun(r) {
  remember(r)
  current = r
  filter = 'All'
  query = ''
  group = ''
  focusIndex = -1
  folded = false
  chosenProject = projectOf(r)
  version = r.variant === 'v2' ? 'v2' : 'v1'
  go('results')
}
function openHistory() {
  if (currentView !== 'history') {
    chosenProject = currentView === 'editor' ? draft.project.trim() : projectOf(current)
    runFilter = 'All'
  }
  go('history')
}
function historyPage() {
  const records = historyData
    .map((r, i) => ({ r, i }))
    .filter(
      ({ r }) =>
        (!chosenProject || projectOf(r) === chosenProject) &&
        (runFilter === 'All' || (r.failed ? 'Failed' : 'Passed') === runFilter),
    )
  main.innerHTML = `<div class="title">
  <div><h1>Run history</h1><p class="meta">Compare recorded runs and tests from this tab.</p></div>
  <div class="actions"><select id="historyProject" aria-label="Filter by project">${option('', 'All projects', chosenProject)}${[...projects.keys()].map((p) => option(p, p, chosenProject)).join('')}</select>
  <select id="historyFilter" aria-label="Filter by result">${['All', 'Passed', 'Failed'].map((f) => option(f, f === 'All' ? 'All results' : f, runFilter)).join('')}</select></div>
 </div>
 <div class="panel history">${records.length ? `<div class="hcolumns cap"><span>Run</span><span>Suite</span><span>Executed</span><span>Pass rate</span><span>Result</span></div>` : ''}
 ${
   records
     .map(({ r, i }) => {
       const rate = +((100 * r.passed) / r.items.length).toFixed(1)
       return `<button class="hrow" data-do="load" data-id="${i}">
   <code>#${runNumber(r)}</code><span class="hname"><b>${esc(nameOf(r))}</b><small>${esc(projectOf(r))} · ${esc(r.engine || 'Blood VM')}</small></span>
   <span class="htime">${dateText(r.time)}<small>${r.partial ? 'Retry' : r.variant ? versionName(r.variant) : 'Full run'}</small></span>
   <span class="histScore"><b>${rate}%</b><span><i style="width:${rate}%"></i></span></span>
   <span>${status(!r.failed, r.failed ? r.failed + ' failed' : 'All passed')}</span>${icon('right')}
 </button>`
     })
     .join('') || '<div class="empty">No runs match the selected filters.</div>'
 }</div>`
}
function showPalette(projectsOnly = false) {
  closeDialogs()
  searchItems = []
  const add = (name, desc, symbol, fn) => searchItems.push({ name, desc, symbol, fn })
  const newProject = () => newDraft(true)
  if (projectsOnly) add('New project', 'Create a project and its first suite', 'plus', newProject)
  for (const [project, suites] of projects) {
    if (projectsOnly) {
      const active = [...suites.keys()].indexOf(suiteOf(current))
      const suiteRows = [...suites.values()]
      const last = suiteRows.reduce(
        (best, row, i) => ((row.run?._number || 0) > (suiteRows[best].run?._number || 0) ? i : best),
        0,
      )
      add(project, suites.size + ' suite' + (suites.size === 1 ? '' : 's'), 'cube', () =>
        switchSuite(project, projectOf(current) === project && active >= 0 ? active : last),
      )
    } else
      for (const [i, [name]] of [...suites].entries())
        add(name, project, 'layer', () => switchSuite(project, i))
  }
  if (!projectsOnly) {
    add('New project', 'Create a project', 'cube', newProject)
    add('New suite', 'Add requests', 'plus', () => newDraft(false))
    add('Import JSON', 'DevGuard or OpenAPI 3', 'upload', () => $('file').click())
    add('Run history', 'View previous results', 'clock', openHistory)
    current.items.forEach((item, i) =>
      add(shortName(item), item.path || item.rule, item.ok ? 'ok' : 'fail', () => {
        filter = 'All'
        query = ''
        group = ''
        focusIndex = i
        go('results')
        inspect(i)
      }),
    )
  }
  $('palette').innerHTML =
    `<div class="paletteTop">${icon('search')}<input id="jump" type="search" aria-label="Search" placeholder="${projectsOnly ? 'Find a project…' : 'Find a suite, request or action…'}">${glyph('close', 'x', 'Close search')}</div><div class="cap paletteLabel">${projectsOnly ? 'Projects' : 'Quick search'}</div><div id="matches"></div>`
  drawMatches('')
  $('palette').showModal()
  $('jump').focus()
}
function drawMatches(q) {
  $('matches').innerHTML =
    searchItems
      .map((item, i) =>
        [item.name, item.desc].join(' ').toLowerCase().includes(q.toLowerCase().trim())
          ? `<button class="match" data-do="jump" data-id="${i}">${icon(item.symbol)}<span class="truncate">${esc(item.name)}</span><small class="truncate">${esc(item.desc)}</small>${icon('right')}</button>`
          : '',
      )
      .join('') || '<div class="empty">No matches found</div>'
}
async function switchSuite(project, id) {
  const [, item] = [...registry(project).entries()][id]
  if (item.pending && item.suite)
    await replaceDraft(item.suite, item.sample, item.suite.variant || 'v2')
  else if (item.full || item.run) selectRun(item.full || item.run)
  else if (item.suite) await replaceDraft(item.suite, item.sample)
}
function toggleTheme() {
  const target = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
  document.documentElement.dataset.theme = target
  document.querySelector('meta[name=theme-color]').content = target === 'dark' ? '#10121c' : '#f6f6fb'
  try {
    localStorage.setItem(storageKey, target)
  } catch {}
  renderChrome()
}

function showError(e) {
  if (currentView === 'editor' && $('editAlert')) {
    $('editAlert').textContent = e.message
    $('editAlert').hidden = false
    $('editAlert').scrollIntoView({ block: 'center' })
  } else notice(e.message)
}
$('file').addEventListener('change', async (e) => {
  const f = e.target.files[0]
  e.target.value = ''
  if (!f) return
  try {
    if (f.size > 1048576) throw Error('Choose a JSON suite up to 1 MiB.')
    const parsed = JSON.parse(await f.text())
    if (parsed?.openapi) {
      const suite = fromOpenAPI(parsed)
      if (await replaceDraft(suite))
        notice(suite.tests.length + ' GET tests generated. Check the base URL before running.')
    } else
      await replaceDraft(
        validate(parsed),
        parsed.service === 'sample',
        parsed.variant === 'v1' ? 'v1' : 'v2',
      )
  } catch (err) {
    showError(err)
  }
})

main.addEventListener('input', (event) => {
  const el = event.target
  if (el.id === 'search') {
    query = el.value
    drawRows()
  } else if (currentView === 'editor' && el.id !== 'version') onEdit(event)
})
main.addEventListener('change', (event) => {
  const el = event.target
  if (el.id === 'version') {
    if (currentView === 'editor') editVersion = el.value
    else version = el.value
  }
  if (el.id === 'historyProject') {
    chosenProject = el.value
    renderChrome()
    historyPage()
  }
  if (el.id === 'historyFilter') {
    runFilter = el.value
    historyPage()
  }
})
$('palette').addEventListener('input', (e) => {
  if (e.target.id === 'jump') drawMatches(e.target.value)
})
for (const dialog of document.querySelectorAll('dialog')) {
  dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return
    const r = dialog.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dialog.close()
  })
}
for (const name of ['pointerover', 'focusin'])
  main.addEventListener(name, (e) => {
    const p = e.target.closest('.graphPoint')
    if (p) graphTip(p)
  })
for (const name of ['pointerout', 'focusout'])
  main.addEventListener(name, (e) => {
    if (e.target.closest('.graphPoint')) graphTip(null)
  })
document.addEventListener('keydown', (event) => {
  if (running || $('confirm').open) return
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    if ($('palette').open) $('palette').close()
    else showPalette()
    return
  }
  if ($('palette').open) {
    const options = [...$('matches').querySelectorAll('button')]
    const idx = options.indexOf(document.activeElement)
    if (event.key === 'Enter' && event.target.id === 'jump') {
      event.preventDefault()
      options[0]?.click()
    }
    if (['ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault()
      const next = idx + (event.key === 'ArrowDown' ? 1 : -1)
      if (next < 0) $('jump').focus()
      else options[next]?.focus()
    }
    return
  }
  if (event.target.matches('input,textarea,select') || $('drawer').open || $('compare').open) return
  if (currentView === 'results') {
    if (event.key === '/' && !$('sheet').open) {
      event.preventDefault()
      showFind()
    }
    if (['ArrowLeft', 'ArrowRight'].includes(event.key) && (!small.matches || $('sheet').open)) {
      const target = visibleRows(),
        j = target.findIndex((row) => row.i === focusIndex) + (event.key === 'ArrowRight' ? 1 : -1)
      if (target[j]) {
        event.preventDefault()
        inspect(target[j].i)
      }
    }
  }
})
function showFind() {
  $('findTest').hidden = false
  $('search').focus()
}
async function editRun(t) {
  const suite = runSource(current)
  if (!suite) {
    go('editor')
    return
  }
  if (dirty && draft.name.trim() === suite.name && draft.project.trim() === projectOf(current)) {
    if (t)
      selected = Math.max(
        0,
        draft.tests.findIndex((item) => item.name === t.name),
      )
    go('editor')
  } else if (!(await replaceDraft(suite, current.sample, version, t?.name || ''))) return
  if (t) main.querySelector('.editorPane').scrollIntoView({ block: 'start' })
}
document.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-do]')
  if (!button) return
  const action = button.dataset.do,
    id = Number(button.dataset.id)
  if (running) {
    if (action === 'stop') {
      stopping = true
      active?.abort('stop')
    }
    return
  }
  if ($('drawer').open && action !== 'fold') $('drawer').close()
  try {
    switch (action) {
      case 'results':
        go('results')
        break
      case 'editor':
        if (currentView === 'results' && !dirty && runSource(current)) await editRun()
        else go('editor')
        break
      case 'history':
        openHistory()
        break
      case 'new':
        await newDraft(false)
        break
      case 'theme':
        toggleTheme()
        break
      case 'menu':
        $('drawer').showModal()
        break
      case 'compare':
        compareRuns()
        break
      case 'close':
        closeDialogs()
        break
      case 'rail':
        document.body.classList.toggle('noRail')
        break
      case 'projects':
        showPalette(true)
        break
      case 'palette':
        showPalette(false)
        break
      case 'jump':
        closeDialogs()
        await searchItems[id].fn()
        break
      case 'switch-suite':
        await switchSuite(button.dataset.project, id)
        break
      case 'fold':
        folded = !folded
        renderChrome()
        break
      case 'group':
      case 'clear-group':
        group = group === button.dataset.value ? '' : button.dataset.value || ''
        query = ''
        filter = 'All'
        focusIndex = -1
        go('results', false)
        if (small.matches) document.querySelector('.sectionHead').scrollIntoView({ block: 'start' })
        break
      case 'find':
        if (!$('findTest').hidden) {
          query = ''
          $('search').value = ''
          $('findTest').hidden = true
          drawRows()
        } else showFind()
        break
      case 'sample-editor':
        await replaceDraft(shop, true, 'v2')
        break
      case 'edit-source':
        await editRun()
        break
      case 'edit-request':
        closeDialogs()
        await editRun(current.items[id])
        break
      case 'use-live':
      case 'use-sample':
        if (action === 'use-live' && sampleEdit && draft.baseUrl === shop.baseUrl) draft.baseUrl = ''
        if (action === 'use-sample' && !draft.baseUrl.trim()) draft.baseUrl = shop.baseUrl
        sampleEdit = action === 'use-sample'
        dirty = true
        editor()
        break
      case 'import':
        $('file').click()
        break
      case 'download-suite': {
        const suite = readDraft()
        if (sampleEdit) {
          suite.service = 'sample'
          suite.variant = editVersion
        }
        if (new Blob([JSON.stringify(suite, null, 2)]).size > 1048576)
          throw Error('Split your suite into files up to 1 MiB.')
        keepSuite(suite, sampleEdit, true)
        save('suite.json', suite)
        dirty = false
        renderChrome()
        break
      }
      case 'run-draft':
        await runSuite(readDraft(), sampleEdit, sampleEdit ? editVersion : '')
        break
      case 'rerun':
      case 'single':
      case 'retry': {
        const subset =
          action === 'single'
            ? new Set([current.items[id].name])
            : action === 'retry'
              ? new Set(current.items.filter((t) => !t.ok).map((t) => t.name))
              : null
        closeDialogs()
        await runSuite(runSource(current), !!current.sample, version, subset)
        break
      }
      case 'filter': {
        filter = button.dataset.value
        main
          .querySelectorAll('.filterTab')
          .forEach((b) => b.setAttribute('aria-pressed', b.dataset.value === filter))
        focusIndex = -1
        drawRows()
        break
      }
      case 'expand':
      case 'step':
        inspect(id)
        break
      case 'compare-test':
      case 'point':
        graphTip(null)
        filter = 'All'
        query = ''
        group = ''
        focusIndex = id
        go('results', false)
        inspect(id)
        break
      case 'export': {
        const { _number, ...record } = current
        save('devguard-results.json', record)
        break
      }
      case 'load':
        selectRun(historyData[id])
        break
      case 'sample': {
        const r = historyData.find((r) => r.sample && !r.partial)
        if (r) selectRun(r)
        else await runSuite(shop, true, 'v2')
        break
      }
      default:
        editorAction(action, id)
    }
  } catch (e) {
    if (!document.querySelector('.title')) go(currentView)
    showError(e)
  }
})
compact.addEventListener('change', () => {
  if (!compact.matches) $('drawer').close()
  renderChrome()
})
small.addEventListener('change', () => {
  if (running) return
  if (!small.matches) $('sheet').close()
  if (currentView === 'results') drawDetails()
})
try {
  if (localStorage.getItem(storageKey) === 'light') document.documentElement.dataset.theme = 'light'
} catch {}
historyData
  .slice()
  .reverse()
  .forEach((r, i) => {
    r._number = i + 1
    remember(r)
  })
shop.project = 'Storefront'
makeDraft(shop, true, current.variant || 'v2')
selectRun(current)
