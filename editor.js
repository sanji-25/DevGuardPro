const newTest = (n) => ({
  name: n === 1 ? 'Service health' : 'Request ' + n,
  method: 'GET',
  path: n === 1 ? '/health' : '/',
  status: 200,
  limitMs: 1500,
  checks: [],
})
let draft,
  selected,
  dirty,
  sampleEdit = false,
  editVersion = 'v2'
function makeDraft(suite, sample = false, v = 'v2') {
  sampleEdit = sample
  editVersion = v

  draft = structuredClone(suite)
  draft.project = isName(suite.project) ? suite.project.trim() : sample ? 'Storefront' : 'My project'
  if (sample && hosted) draft.baseUrl = location.origin
  selected = 0
  dirty = false
  for (const t of draft.tests) {
    t._raw = JSON.stringify(t.body === undefined ? {} : t.body, null, 2)
    t.checks ??= []
    for (const c of t.checks) {
      c._value = c.op === 'eq' ? JSON.stringify(c.value) : String(c.value ?? '')
    }
  }
}
function readDraft() {
  const tests = draft.tests.map((t, i) => {
    const req = {
      name: t.name.trim(),
      method: t.method,
      path: t.path.trim(),
      status: Number(t.status),
      limitMs: Number(t.limitMs),
    }
    if (t.method === 'POST') {
      try {
        req.body = JSON.parse(t._raw)
      } catch {
        throw Error('Request ' + (i + 1) + ' · Invalid JSON body.')
      }
    }
    req.checks = t.checks.map((c) => {
      const result = { path: c.op === 'text' ? '' : c.path.trim(), op: c.op }
      const raw = c._value?.trim() ?? ''
      if (c.op === 'exists') return result
      if (c.op === 'eq') {
        if (!raw) throw Error('Request ' + (i + 1) + ' · Enter a value. Use "" for an empty string.')
        try {
          result.value = JSON.parse(raw)
        } catch {
          result.value = raw
        }
      } else if (['lte', 'gte'].includes(c.op)) {
        result.value = raw ? Number(raw) : NaN
      } else result.value = c._value
      return result
    })
    return req
  })
  if (!draft.project.trim()) throw Error('Enter a project name.')
  return validate({
    project: draft.project.trim(),
    name: draft.name.trim(),
    baseUrl: draft.baseUrl.trim(),
    tests,
  })
}
function option(value, label, selected) {
  return `<option value="${esc(value)}" ${selected === value ? 'selected' : ''}>${esc(label)}</option>`
}
function reqList() {
  return (
    draft.tests
      .map(
        (t, i) =>
          `<button class="${selected === i ? 'cur' : ''}" data-do="select-request" data-id="${i}">${method(t.method)} ${esc(t.name || 'Untitled')}</button>`,
      )
      .join('') + `<button class="add" data-do="add-request">${icon('plus')} Add request</button>`
  )
}
function checkFields(c, i) {
  let disabled = c.op === 'text' ? 'disabled' : ''
  let values =
    c.op === 'type'
      ? `<select data-assert="_value">${types.map((k) => option(k, k, c._value)).join('')}</select>`
      : `<input data-assert="_value" placeholder="${c.op === 'eq' ? 'e.g. 42 or &quot;ok&quot;' : 'Expected value'}" value="${esc(c._value)}" ${c.op === 'exists' ? 'disabled' : ''}>`
  return `<div class="checkline" data-check="${i}">
    <label>${c.op === 'text' ? 'Response' : 'JSON field'}<input data-assert="path" placeholder="${c.op === 'text' ? 'Full text' : 'items.0.id'}" value="${esc(c.op === 'text' ? '' : c.path)}" ${disabled}></label>
    <label>Condition<select data-assert="op">${Object.entries(operators)
      .map(([k, v]) => option(k, v, c.op))
      .join('')}</select></label>
    <label>Expected${values}</label>
    <button class="plain remove" title="Remove check" aria-label="Remove check ${i + 1}" data-do="remove-check" data-id="${i}">${icon('x')}</button></div>`
}
function onEdit(e) {
  const el = e.target,
    d = el.dataset,
    t = draft.tests[selected]
  if (d.suite) {
    draft[d.suite] = el.value
    renderChrome()
  } else if (d.test) t[d.test] = el.value
  else if (d.assert) {
    const c = t.checks[+el.closest('[data-check]').dataset.check]
    c[d.assert] = el.value
    if (d.assert === 'op') {
      c._value = c.op === 'type' ? 'string' : ''
      if (c.op === 'text') c.path = ''
    }
  } else return
  dirty = true
  $('editAlert').hidden = true
  if (d.test === 'method' || d.assert === 'op') editor()
  else if (d.test === 'name') $('requests').innerHTML = reqList()
}
async function replaceDraft(suite, sample = false, v = 'v2', requestName = '') {
  if (dirty && !(await ask('Replace this draft?', 'Unsaved changes will be lost.', 'Replace'))) return
  makeDraft(suite, sample, v)
  if (requestName)
    selected = Math.max(
      0,
      draft.tests.findIndex((t) => t.name === requestName),
    )
  go('editor')
  return true
}
function editorAction(action, id) {
  const t = draft.tests[selected]
  if (action === 'select-request') {
    selected = id
    editor()
    return
  }
  if (action === 'remove-request') {
    if (draft.tests.length <= 1) return
    draft.tests.splice(selected, 1)
    selected = Math.min(selected, draft.tests.length - 1)
  }
  if (action === 'duplicate' || action === 'add-request') {
    if (draft.tests.length >= 75) throw Error('Maximum of 75 requests.')
    const next = action === 'duplicate' ? structuredClone(t) : newTest(draft.tests.length + 1)
    if (action === 'duplicate') next.name += ' copy'
    const base = next.name
    let index = 2
    while (draft.tests.some((item) => item.name === next.name)) next.name = base + ' ' + index++
    if (next._raw === undefined) next._raw = '{}'
    draft.tests.push(next)
    selected = draft.tests.length - 1
  }
  if (action === 'add-check') {
    if (t.checks.length >= 20) throw Error('Maximum of 20 checks per request.')
    t.checks.push({ path: '', op: 'eq', _value: '' })
  }
  if (action === 'remove-check') t.checks.splice(id, 1)
  dirty = true
  editor()
  if (action === 'add-check') main.querySelector('.checkline:last-child input').focus()
}

function fromOpenAPI(spec) {
  if (!/^3\./.test(spec?.openapi) || typeOf(spec.paths) !== 'object')
    throw Error('Choose an OpenAPI 3 JSON file or a saved suite.')
  function resolve(node) {
    for (let depth = 0; depth < 8 && node?.$ref; depth++) {
      if (typeof node.$ref !== 'string' || !node.$ref.startsWith('#/')) return null
      const parts = node.$ref
        .slice(2)
        .split('/')
        .map((s) => s.replaceAll('~1', '/').replaceAll('~0', '~'))
      node = spec
      for (const p of parts) {
        if (!node || !Object.hasOwn(node, p)) return null
        node = node[p]
      }
    }
    return node?.$ref ? null : node
  }
  const tests = [],
    names = new Set()
  for (const [path, raw] of Object.entries(spec.paths)) {
    if (tests.length === 75) break
    const group = resolve(raw),
      op = group?.get
    if (
      !op ||
      !path.startsWith('/') ||
      path.startsWith('//') ||
      /[{}\\#\s]/.test(path) ||
      op.requestBody
    )
      continue
    const params = [...(group.parameters || []), ...(op.parameters || [])].map(resolve)
    if (params.some((p) => !p || p.required || p.in === 'path')) continue
    const security = op.security ?? spec.security
    if (
      Array.isArray(security) &&
      security.length &&
      !security.some((s) => s && Object.keys(s).length === 0)
    )
      continue
    const status = Object.keys(op.responses || {})
      .filter((s) => /^2\d\d$/.test(s))
      .sort()[0]
    if (!status) continue
    const response = resolve(op.responses[status]),
      checks = []
    const media = Object.entries(response?.content || {}).find(([mime]) =>
      /^application\/(?:[^;]+\+)?json(?:;|$)/i.test(mime),
    )
    if (media && status !== '204') {
      const check = (path, schema) => {
        let kind = schema?.type
        const typed = types.includes(kind) && !schema.nullable
        checks.push(typed ? { path, op: 'type', value: kind } : { path, op: 'exists' })
      }
      const schema = resolve(media[1]?.schema)
      check('', schema)
      if (schema?.type === 'object' && !schema.nullable && Array.isArray(schema.required)) {
        for (const prop of schema.required) {
          if (checks.length >= 20) break
          if (!isName(prop) || prop.includes('.')) continue
          const child = resolve(schema.properties?.[prop])
          if (!child?.writeOnly) check(prop, child)
        }
      }
    }
    let name = isName(op.summary) ? op.summary.trim() : path
    if (names.has(name)) name += ' · ' + path
    while (names.has(name)) name += ' +'
    names.add(name)
    tests.push({ name, path, method: 'GET', status: Number(status), limitMs: 2000, checks })
  }
  if (!tests.length)
    throw Error('No public GET routes with a fixed success status and no required inputs were found.')
  const server = spec.servers?.[0]?.url
  const baseUrl =
    typeof server === 'string' && /^https?:\/\//i.test(server) && !/[{}@?#\\\s]/.test(server)
      ? server
      : ''
  return { name: isName(spec.info?.title) ? spec.info.title : 'Imported API', baseUrl, tests }
}

function blank(project) {
  return { name: 'My API', project, baseUrl: '', tests: [newTest(1)] }
}
async function newDraft(project) {
  const currentProject =
    currentView === 'editor'
      ? draft.project.trim()
      : currentView === 'history'
        ? chosenProject || 'My project'
        : projectOf(current)
  const initial = project ? 'New project' : currentProject
  if (await replaceDraft(blank(initial))) {
    const el = main.querySelector(project ? '[data-suite=project]' : '[data-suite=name]')
    el.focus()
    el.select()
  }
}
function editor() {
  const t = draft.tests[selected]
  main.innerHTML = `<div class="title">
 <div class="heading"><h1>Suite editor</h1><p class="meta">Create requests and define what each response should contain.</p></div>
 <div class="actions editorActions">
 <button data-do="import">${icon('upload')}Import</button>
 <button data-do="download-suite">${icon('download')}Save JSON</button>
 <button data-do="run-draft" class="primary">${icon('play')}Run suite</button></div>
 </div>
 <div id="editAlert" role="alert" hidden></div>
 <section class="panel box block">
 <div class="spread"><h3><b class="number">1</b>Suite setup</h3>
 <div class="switch">
 <button data-do="use-live" aria-pressed="${!sampleEdit}">Your API</button>
 <button data-do="use-sample" aria-pressed="${sampleEdit}">Sample</button>
 </div></div>
 <div class="config grid">
 <label>Project<input data-suite="project" list="projectNames" value="${esc(draft.project)}" placeholder="Project name" autocomplete="off"></label>
 <datalist id="projectNames">${[...projects.keys()].map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>
 <label>Suite name<input data-suite="name" value="${esc(draft.name)}" placeholder="Orders API"></label>
 ${sampleEdit ? `<div class="versionField"><span>Sample version</span>${versionPicker(editVersion)}</div>` : `<label class="baseURL">Base URL<input data-suite="baseUrl" type="url" autocomplete="off" spellcheck="false" autocapitalize="none" placeholder="https://your-app.example/api" value="${esc(draft.baseUrl)}"></label>`}
 </div>
 <div class="editNote">${sampleEdit ? (hosted ? 'Uses the local storefront.' : 'Runs against the offline storefront.') : 'Use an API that allows browser requests. Import a suite or OpenAPI 3 JSON to start.'}</div></section>
 <div class="editorGrid">
 <section class="panel editorList"><div class="spread"><h3><b class="number">2</b>Requests</h3><small class="counter">${draft.tests.length}</small></div>
 <div id="requests">${reqList()}</div></section>
 <section class="panel block box editorPane">
 <div class="spread"><h3>Request ${selected + 1} <span class="muted">of ${draft.tests.length}</span></h3>
 <div class="actions">${glyph('duplicate', 'copy', 'Duplicate request')}${glyph('remove-request', 'bin', 'Remove request', draft.tests.length === 1 ? 'disabled' : '')}</div></div>
 <label>Test name<input data-test="name" value="${esc(t.name)}" placeholder="Example: Service health"></label>
 <div class="grid requestLine"><label>Method<select data-test="method">${['GET', 'POST'].map((k) => option(k, k, t.method)).join('')}</select></label>
 <label>Endpoint<input data-test="path" value="${esc(t.path)}" placeholder="/products/101" autocomplete="off" spellcheck="false" autocapitalize="none"></label></div>
 ${t.method === 'POST' ? `<label>JSON body<textarea data-test="_raw" rows="4" spellcheck="false">${esc(t._raw)}</textarea></label>` : ''}
 <div class="spread checksHead"><h3><b class="number">3</b>Expected response</h3><button class="small" data-do="add-check">${icon('plus')}Add check</button></div>
 <div class="grid"><label>HTTP status<input data-test="status" type="number" min="100" max="599" inputmode="numeric" value="${esc(t.status)}"></label>
 <label>Max time (ms)<input data-test="limitMs" type="number" min="1" max="30000" inputmode="numeric" value="${esc(t.limitMs)}"></label></div>
 <div class="checkFields">${t.checks.map(checkFields).join('')}</div>
 <p class="muted">${t.checks.length ? 'Use a dotted path like items.0.id or leave the field blank to test the entire response.' : 'Add a check to verify a field, data type or text in the response.'}${sampleEdit && !hosted ? ' Offline tests skip response timing.' : ''}</p>
 </section>
 </div>
 <div class="tablefoot"><span>Save JSON to keep your suite after closing this tab. Leave out credentials.</span><button class="ghost text" data-do="sample-editor">${icon('layer')}Load sample suite</button></div>`
  const list = $('requests'),
    cur = list.querySelector('.cur')
  if (list.scrollWidth > list.clientWidth)
    list.scrollLeft = selected === 0 ? 0 : Math.max(0, cur.offsetLeft - list.offsetLeft - 50)
  else list.scrollTop = Math.max(0, cur.offsetTop - list.offsetTop - 70)
}
