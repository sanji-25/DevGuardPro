function suiteTitle(name) {
  // Keep complex scripts joined and long user-provided names free to wrap.
  if (!/^[a-zA-Z0-9 ._-]{1,32}$/.test(name)) return esc(name)
  let index = 0
  return name.split(' ').map(word => '<span style="display:inline-block;max-width:100%">' +
    Array.from(word, letter => `<span class="glyph" style="--i:${index++}">${esc(letter)}</span>`).join('') +
    '</span>').join(' ')
}

function passRing(r) {
  const total = r.items.length,
    rate = +((100 * r.passed) / total).toFixed(1)
  const space = total === 1 ? 0 : Math.min(4, 120 / total)
  let arcs = ''
  for (let i = 0; i < total; i++) {
    const good = i < r.passed
    const length = 360 / total - space
    arcs += `<circle cx="76" cy="76" r="61" fill="none" stroke="${good ? 'url(#mint)' : 'var(--red)'}" stroke-width="12" pathLength="360" stroke-dasharray="${length} ${360 - length}" transform="rotate(${-90 + (i * 360) / total + space / 2} 76 76)"/>`
  }
  return `<div class="gauge"><svg viewBox="0 0 152 152" aria-hidden="true">
 <defs><linearGradient id="mint" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="var(--gauge1)"/><stop offset="100%" stop-color="var(--gauge2)"/></linearGradient></defs>
 <circle cx="76" cy="76" r="73" fill="none" stroke="var(--ringMarks)" stroke-width="2" stroke-dasharray="1 5"/>
 ${arcs}
 </svg><div><b>${rate}<small>%</small></b><span>Pass rate</span></div></div>`
}
function chart(r) {
  const times = r.items.filter((t) => t.ms != null)
  const live = times.length > 0
  const values = r.items.map((t) => (live ? t.ms || 0 : t.checks?.length || t.count || 0))
  const avg = values.reduce((n, v) => n + v, 0) / values.length
  const high = Math.max(...values)
  const full = high || 1,
    base = Math.pow(10, Math.floor(Math.log10(full)))
  const steps = live ? 3 : Math.min(4, full)
  const max = live ? (Math.ceil((2 * full) / base) * base) / 2 : Math.ceil(full / steps) * steps
  const x = (i) => (values.length === 1 ? 50 : (i * 100) / (values.length - 1))
  const y = (i) => 100 - (values[i] * 92) / max
  const ticks = values.length > 12 ? Math.ceil(values.length / 9) : 1
  const num = (n) => +n.toFixed(3)
  const header = live
    ? `<span>Avg <b>${esc(fmt(avg))}</b></span><span>Peak <b>${esc(fmt(high))}</b></span>`
    : `<span>Total <b>${values.reduce((a, b) => a + b, 0)}</b></span>`
  const pts = values
    .map(
      (v, i) =>
        `<button class="graphPoint ${r.items[i].ok ? '' : 'miss'}" style="left:${x(i)}%;top:${y(i)}%" data-do="point" data-id="${i}" aria-label="${esc(r.items[i].name)} · ${live ? esc(fmt(v)) : v}" ><span class="dot"></span></button>`,
    )
    .join('')
  let path = 'M ' + x(0) + ' ' + y(0)
  for (let i = 1; i < values.length; i++) {
    const dx = (x(i) - x(i - 1)) * 0.4
    path +=
      ' C ' +
      (x(i - 1) + dx) +
      ' ' +
      y(i - 1) +
      ', ' +
      (x(i) - dx) +
      ' ' +
      y(i) +
      ', ' +
      x(i) +
      ' ' +
      y(i)
  }
  const line = `<svg class="plot" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--curve)" stop-opacity=".38"/><stop offset="100%" stop-color="var(--curve)" stop-opacity=".02"/></linearGradient></defs>
 <path d="${path} L${x(values.length - 1)} 100 L${x(0)} 100 Z" fill="url(#area)"/>
 <path d="${path}" fill="none" stroke="var(--curve)" stroke-width="2.3" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`
  const caption = live ? 'Response time' : r.mode === 'api' ? 'Checks per request' : 'Cases per test'
  return `<div class="panel timing"><div class="graphHead"><h3>${icon(live ? 'run' : 'bars')}${caption}</h3><div class="graphStats">${header}</div></div>
 <div class="plotWrap" role="group" aria-label="${caption} in execution order">
 ${Array.from({ length: steps + 1 }, (_, n) => `<div class="gridline" style="bottom:${(n * 92) / steps}%"><span>${num((n * max) / steps)}</span></div>`).join('')}
 ${line}${pts}
 ${values.map((v, i) => (i % ticks === 0 ? `<span class="tick" style="left:${x(i)}%">${String(i + 1).padStart(2, '0')}</span>` : '')).join('')}
 <div id="pointTip" class="pointTip" hidden></div></div></div>`
}
function graphTip(point) {
  const tip = $('pointTip')
  if (!tip) return
  if (!point) {
    tip.hidden = true
    return
  }
  const t = current.items[+point.dataset.id]
  const v =
    t.ms == null ? (t.checks?.length || t.count) + ' ' + (t.checks ? 'checks' : 'cases') : fmt(t.ms)
  tip.innerHTML = `<b>${esc(shortName(t))}</b><span class="${t.ok ? 'good' : 'bad'}">${esc(v)}</span>`
  tip.hidden = false
  tip.style.left = `${Math.max(-22, Math.min(point.offsetLeft - tip.offsetWidth / 2, point.parentNode.clientWidth - tip.offsetWidth + 14))}px`
  tip.style.top = `${point.offsetTop - tip.offsetHeight - 15}px`
}
function outcome(r) {
  return `<div class="panel outcome">
  ${passRing(r)}
  <div class="outStats"><h3>${r.items.length} test${r.items.length === 1 ? '' : 's'}</h3>
   <button data-do="filter" data-value="Passed" class="outValue">${icon('ok', 'good')}Passed<b>${r.passed}</b></button>
   <button data-do="filter" data-value="Failed" class="outValue">${icon('fail', 'bad')}Failed<b>${r.failed}</b></button>
  </div></div>`
}
function versionPicker(v) {
  return `<label class="selectVer"><span class="versionDot"></span><select aria-label="Sample version" id="version">${['v1', 'v2'].map((s) => option(s, versionName(s), v)).join('')}</select>${icon('down')}</label>`
}
function results() {
  const r = current,
    api = r.mode === 'api',
    source = runSource(r)
  const counts = ['All', 'Passed', 'Failed'].map((f) => [
    f,
    r.items.filter(
      (t) => (!group || groupOf(t) === group) && (f === 'All' || t.ok === (f === 'Passed')),
    ).length,
  ])
  const options = source
    ? `${r.sample ? versionPicker(version) : ''}<button class="primary" data-do="rerun">${icon('play')} Run suite</button>`
    : `<button data-do="import">${icon('upload')} Import suite</button><button class="primary" data-do="sample">${icon('grid')}View sample</button>`
  const sample = r.sample ? `<span class="tag">Sample</span>` : ''
  main.innerHTML = `<section class="runHero" aria-label="Suite overview">
 <div class="title headResult">
  <div class="heading"><div class="headline"><h1 aria-label="${esc(nameOf(r))}">${suiteTitle(nameOf(r))}</h1>${sample}${r.partial ? '<span class="tag">Retry</span>' : ''}</div>
   <div class="meta"><span>${icon('branch')}Run #${runNumber(r)}${r.variant ? ' · ' + esc(r.variant) : ''}</span><span>${icon('server')}${esc(r.engine || 'Blood VM')}</span><span>${icon('watch')}${dateText(r.time)}</span></div>
  </div>
  <div class="actions runOptions">${options}</div>
 </div>
 <section class="summary" aria-label="Run summary">${outcome(r)}${chart(r)}</section>
 </section>
 <div class="spread sectionHead"><h2>Test results${group ? ` <button class="groupChip" data-do="clear-group">${esc(group)}${icon('x')}</button>` : ''}</h2>
   <div class="actions">
   ${baselines(r).length ? `<button class="small compare" data-do="compare" aria-label="Compare runs">${icon('compare')}<span>Compare</span></button>` : ''}
   ${r.failed && source ? `<button class="small" data-do="retry">${icon('repeat')}Retry failed</button>` : ''}
   </div>
 </div>
 <div class="workbench">
   <section class="panel requestView">
     <div class="filters">
       ${counts.map(([f, n]) => `<button class="filterTab" data-do="filter" data-value="${f}" aria-pressed="${filter === f}">${f}<small>${n}</small></button>`).join('')}
       ${glyph('find', 'search', 'Find a test')}
     </div>
     <label id="findTest" ${query ? '' : 'hidden'}>${icon('search')}<input type="search" id="search" value="${esc(query)}" placeholder="Filter by name, path or status" aria-label="Find a test"></label>
     <div id="rows"></div>
   </section>
   <section class="panel inspect" id="inspect" aria-label="Selected test"></section>
 </div>
 <div class="tablefoot"><span>${icon('server')}${esc(r.target || 'Blood VM')}${r.sample ? ' · ' + (hosted ? 'Replays use local HTTP' : 'Replays use the offline sample without network timing') : ''}</span>
 ${api && source ? `<button class="ghost text" data-do="edit-source">${icon('edit')}Edit suite</button>` : ''}
 </div>`
  mountHero(main.querySelector('.headResult'))
  drawRows()
}
function visibleRows() {
  return current.items
    .map((t, i) => ({ t, i }))
    .filter(
      ({ t }) =>
        (!group || groupOf(t) === group) &&
        (filter === 'All' || t.ok === (filter === 'Passed')) &&
        [t.name, t.path, t.method, t.rule, t.status, shortName(t)]
          .join(' ')
          .toLowerCase()
          .includes(query.toLowerCase().trim()),
    )
    .sort((a, b) => Number(a.t.ok) - Number(b.t.ok))
}
function drawRows() {
  const rows = visibleRows()
  if (!rows.some(({ i }) => i === focusIndex)) focusIndex = rows[0]?.i ?? -1
  $('rows').innerHTML =
    rows
      .map(
        ({
          t,
          i,
        }) => `<button class="result ${t.ok ? 'passed' : 'failed'}" data-do="expand" data-id="${i}" aria-pressed="${focusIndex === i}" aria-label="${esc(shortName(t))}, ${t.ok ? 'passed' : 'failed'}">
 <span class="roundStatus">${icon(t.ok ? 'check' : 'x')}</span>
 <span class="rowCopy"><strong>${esc(shortName(t))}</strong>
 <span class="route">${t.method ? method(t.method) : ''}<code class="truncate">${esc(t.path || t.rule)}</code></span></span>
 <span class="rowTime">${t.ms == null ? (t.checks?.length || t.count) + ' ' + (t.method ? 'checks' : 'cases') : esc(fmt(t.ms))}</span>${icon('right', 'chevron')}
 </button>`,
      )
      .join('') ||
    `<div class="empty">${icon('search')}No matching tests<button class="small" data-do="clear-group">Show all tests</button></div>`
  drawDetails()
}
function inspect(i) {
  focusIndex = i
  for (const button of main.querySelectorAll('.result'))
    button.setAttribute('aria-pressed', +button.dataset.id === i)
  drawDetails()
  if (small.matches) {
    const modal = $('sheet')
    if (!modal.open) modal.showModal()
    modal.scrollTop = 0
  } else {
    const active = main.querySelector('.result[aria-pressed=true]')
    const list = $('rows')
    if (active) {
      if (
        active.offsetTop < list.scrollTop ||
        active.offsetTop + active.offsetHeight > list.scrollTop + list.clientHeight
      )
        list.scrollTop = active.offsetTop - list.clientHeight / 2 + active.offsetHeight / 2
    }
    const rect = $('inspect').getBoundingClientRect()
    if (rect.top < 16 || rect.top > innerHeight - 220)
      $('inspect').scrollIntoView({ block: 'start', behavior: 'smooth' })
  }
}
function drawDetails() {
  const t = current.items[focusIndex]
  if (!t) {
    $('inspect').innerHTML = `<div class="empty">${icon('layer')}Select a test to see its checks</div>`
    return
  }
  const rows = visibleRows(),
    idx = rows.findIndex((row) => row.i === focusIndex)
  const prev = rows[idx - 1],
    next = rows[idx + 1]
  const nav = `<div class="stepper">${glyph('step', 'left', 'Previous test', prev ? 'data-id="' + prev.i + '"' : 'disabled')}<span>${idx + 1} / ${rows.length}</span>${glyph('step', 'right', 'Next test', next ? 'data-id="' + next.i + '"' : 'disabled')}</div>`
  const checks = t.checks ?? []
  const failed = checks.filter((c) => !c.ok)
  const shipping =
    current.sample &&
    t.name === 'Free shipping threshold' &&
    t.status === 200 &&
    failed.some((c) => c.label === 'shipping' && c.actual === '40' && c.expected === '= 0')
  const reason = shipping
    ? 'A ₹500 order qualifies for free shipping. The app charged ₹40. Include ₹500 in the free delivery rule.'
    : t.hint || t.detail
  const body = `<div class="detailContent">
   <div class="spread detailTop">
    <div class="cap">${icon('folder')}${esc(groupOf(t))}</div>${nav}
   </div>
   <div class="headline"><h2>${esc(shortName(t))}</h2>${status(t.ok)}</div>
   <div class="endpoint">${t.method ? method(t.method) : ''}<code>${esc(t.path || t.rule)}</code>
   <div class="statusCode">${t.method ? (t.status ? 'HTTP ' + t.status : 'No response') : t.count + ' cases'}</div>
   </div>
   ${
     t.method
       ? `<div class="spread checkTitle"><h3>Response checks</h3><span>${checks.length - failed.length} of ${checks.length} passed</span></div>
   <div class="checks"><div class="checkgrid cap"><span>Field</span><span>Expected</span><span>Actual</span></div>
    ${[...checks]
      .sort((a, b) => Number(a.ok) - Number(b.ok))
      .map(
        (c) => `<div class="checkgrid ${c.ok ? '' : 'err'}">
     <div class="field">${icon(c.ok ? 'ok' : 'fail', c.ok ? 'good' : 'bad')}<span>${esc(c.label)}</span></div>
     <code>${esc(c.expected.replace(/^= /, ''))}</code><code class="${c.ok ? '' : 'bad'}">${esc(c.actual)}</code>
    </div>`,
      )
      .join('')}
   </div>`
       : `<div class="unitCheck">${icon(t.ok ? 'ok' : 'fail', t.ok ? 'good' : 'bad')}<code>${esc(t.detail || 'All cases passed.')}</code></div>`
   }
   ${!t.ok && reason ? `<div class="hint">${icon('tip')}<div><b>${shipping ? 'Why it failed' : 'What to check'}</b><p>${esc(reason)}</p></div></div>` : ''}
   ${runSource(current) ? `<div class="spread detailActions"><button class="ghost text" data-do="edit-request" data-id="${focusIndex}">${icon('edit')}Edit request</button><button class="ghost text" data-do="single" data-id="${focusIndex}">${icon('repeat')}Run again</button></div>` : ''}
 </div>`
  $('inspect').innerHTML = small.matches ? '' : body
  $('sheet').innerHTML = small.matches
    ? `<div class="spread sheetTitle"><b>Test details</b>${glyph('close', 'x', 'Close details')}</div>` +
      body
    : ''
}

function sameTarget(a, b) {
  if (a.mode !== 'api' || b.mode !== 'api') return a.mode !== 'api' && b.mode !== 'api'
  if (a.sample || b.sample) return !!a.sample && !!b.sample
  if (a.targetId && b.targetId) return a.targetId === b.targetId
  // On non-secure origins Web Crypto may be unavailable. Only compare known URLs.
  const base = snapshots.get(a)?.baseUrl
  return !!base && base === snapshots.get(b)?.baseUrl
}

function baselines(run) {
  if (run.partial) return []
  const tests = new Map(run.items.map(t => [t.name, t]))
  return historyData.filter(p =>
    p._number < run._number && !p.partial &&
    projectOf(run) === projectOf(p) && suiteOf(run) === suiteOf(p) &&
    sameTarget(run, p) && p.items.length === tests.size &&
    p.items.every(t => {
      const match = tests.get(t.name)
      return match && match.method === t.method && match.path === t.path
    })
  )
}

function diffTests(before, after) {
  const baseline = new Map(before.items.map(t => [t.name, t]))
  return after.items.map((t, i) => {
    const old = baseline.get(t.name)
    const group = t.ok
      ? (old.ok ? 'still_passing' : 'fixed')
      : (old.ok ? 'regressions' : 'still_failing')
    return { t, old, group, i }
  })
}

function compareRuns() {
  const choices = baselines(current)
  if (!choices.length) return
  const modal = $('compare')
  const labels = {
    regressions: 'New failures',
    fixed: 'Fixed',
    still_failing: 'Still failing',
    still_passing: 'Still passing',
  }
  const describe = r => '#' + runNumber(r) + (r.variant ? ' · ' + r.variant : '')
  const runLabel = r => {
    const stamp = dateText(r.time)
    return describe(r) + ' · ' + (small.matches ? stamp.split(',')[0] : stamp)
  }
  modal.innerHTML = `
    <div class="sheetTitle spread"><h2>Compare runs</h2>${glyph('close', 'x', 'Close comparison')}</div>
    <div class="diffControls">
      <label>Baseline run<select id="baselineRun">${choices.map((r, i) =>
        option(String(i), runLabel(r), '0')).join('')}</select></label>
      <label>Show<select id="diffFilter">
        <option value="all">All tests</option><option value="changed">Changes only</option>
        ${Object.entries(labels).map(([key, label]) => option(key, label)).join('')}
      </select></label>
    </div>
    <div id="diffSummary" aria-live="polite"></div>
    <div class="checkgrid cap"><span>Test</span><span>Baseline</span><span>Current</span></div>
    <div id="diffRows"></div>
    <div class="diffFooter spread"><span id="diffCount" role="status"></span>
      <button id="exportDiff" class="small">${icon('download')}Export comparison</button>
    </div>`

  function refresh() {
    const before = choices[Number($('baselineRun').value)]
    const filter = $('diffFilter').value
    const rows = diffTests(before, current)
    const groups = Object.fromEntries(Object.keys(labels).map(key =>
      [key, rows.filter(row => row.group === key)]))
    const ordered = Object.values(groups).flat()
    const shown = ordered.filter(row => filter === 'all' ||
      (filter === 'changed' ? row.old.ok !== row.t.ok : row.group === filter))
    const score = r => `<div><span>Run ${esc(describe(r))}</span>
      <strong>${r.passed} / ${r.items.length} <small>passed</small></strong></div>`
    $('diffSummary').innerHTML = `
      <div class="pair">${score(before)}${icon('arrow')}${score(current)}</div>
      <div class="diffStats">${Object.entries(groups).map(([key, items]) =>
        `<div class="${key}"><b>${items.length}</b>${labels[key]}</div>`).join('')}</div>`
    const empty = filter === 'changed' ? 'No pass or fail results changed.' : 'No tests match this filter.'
    $('diffRows').innerHTML = shown.map(({ t, old, i, group }) =>
      `<button data-do="compare-test" data-id="${i}" class="checkgrid diffRow ${group}">
        <span>${esc(shortName(t))}</span><span>${status(old.ok)}</span><span>${status(t.ok)}</span>
      </button>`).join('') || `<p class="empty">${empty}</p>`
    $('diffCount').textContent = shown.length + ' of ' + rows.length + ' tests'
    $('exportDiff').onclick = () => {
      const summary = Object.fromEntries(Object.entries(groups).map(([key, items]) =>
        [key, items.map(row => row.t.name)]))
      save('devguard-comparison.json', {
        project: projectOf(current), suite: suiteOf(current),
        baseline: before.time, candidate: current.time, ...summary,
      })
    }
  }
  $('baselineRun').onchange = refresh
  $('diffFilter').onchange = refresh
  refresh()
  modal.showModal()
  modal.scrollTop = 0
}
