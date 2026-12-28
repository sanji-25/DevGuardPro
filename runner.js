const missing = Symbol()
const secretKey = /token|password|session|authorization|api.?key|secret|cookie|credential/i
const types = ['object', 'array', 'string', 'number', 'integer', 'boolean', 'null']
const operators = {
  eq: 'Equals',
  exists: 'Exists',
  type: 'Type is',
  contains: 'Contains',
  gte: 'At least',
  lte: 'At most',
  text: 'Page contains',
}
const isNumber = (x) =>
  typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= Number.MAX_SAFE_INTEGER
const typeOf = (x) =>
  x === missing ? 'missing' : x === null ? 'null' : Array.isArray(x) ? 'array' : typeof x
const showValue = (v) =>
  v === undefined || v === missing
    ? 'missing'
    : ['array', 'object'].includes(typeOf(v))
      ? typeOf(v)
      : JSON.stringify(v).slice(0, 128)
const isName = (x) => typeof x === 'string' && x.trim().length > 0
function validate(suite) {
  if (!suite || !isName(suite.name)) throw Error('Enter a suite name.')
  let u
  try {
    u = new URL(suite.baseUrl)
  } catch {}
  if (
    !u ||
    !/^https?:\/\//i.test(suite.baseUrl) ||
    /[\s\\?#\x00-\x1f]/.test(suite.baseUrl) ||
    u.username ||
    u.password ||
    u.port === '0' ||
    suite.baseUrl.split('/')[2].includes('@')
  )
    throw Error('Enter a full HTTP or HTTPS base URL without credentials, a query or #.')
  if (!Array.isArray(suite.tests) || !suite.tests.length || suite.tests.length > 75)
    throw Error('Use 1–75 requests per suite.')
  const names = new Set()
  for (const [i, t] of suite.tests.entries()) {
    const fail = (message) => {
      throw Error('Request ' + (i + 1) + ' · ' + message)
    }
    if (!t || !isName(t.name) || names.has(t.name)) fail('Use unique, nonempty names.')
    names.add(t.name)
    if (!['GET', 'POST'].includes(t.method)) fail('Choose GET or POST.')
    if (
      typeof t.path !== 'string' ||
      !t.path.startsWith('/') ||
      t.path.startsWith('//') ||
      /[\s\\#\x00-\x1f]/.test(t.path) ||
      /(?:^|\/)(?:\.|%2e){1,2}(?:\/|$)/i.test(t.path.split('?')[0])
    )
      fail('Enter a relative endpoint starting with / and no spaces.')
    if (!Number.isInteger(t.status) || t.status < 100 || t.status > 599)
      fail('Enter a status between 100 and 599.')
    if (!Number.isInteger(t.limitMs) || t.limitMs < 1 || t.limitMs > 30000)
      fail('Enter a time limit from 1 to 30000 ms.')
    if (
      t.method === 'POST' &&
      (t.body === undefined || new TextEncoder().encode(JSON.stringify(t.body)).length > 65536)
    )
      fail('Enter a JSON body up to 64 KiB.')
    if (t.checks === undefined) t.checks = []
    if (!Array.isArray(t.checks) || t.checks.length > 20) fail('Use up to 20 checks.')
    for (const c of t.checks) {
      if (!c || typeof c.op !== 'string' || !Object.hasOwn(operators, c.op)) fail('Unknown assertion.')
      if (c.path === undefined) c.path = ''
      if (typeof c.path !== 'string') fail('Enter a JSON path.')
      const v = c.value
      if (c.op === 'exists') continue
      if (
        v === undefined ||
        ['object', 'array'].includes(typeOf(v)) ||
        (typeof v === 'number' && !isNumber(v)) ||
        (typeof v === 'string' && v.length > 1024)
      )
        fail('Enter a scalar assertion value.')
      if (['gte', 'lte'].includes(c.op) && !isNumber(v)) fail('Compare a number.')
      if (c.op === 'type' && !types.includes(v)) fail('Select a JSON type.')
      if (['contains', 'text'].includes(c.op) && (typeof v !== 'string' || !v))
        fail('Enter text to match.')
    }
  }
  return suite
}
function field(obj, path) {
  if (path === '') return obj
  for (const part of path.split('.')) {
    if (Array.isArray(obj) && !/^(0|[1-9][0-9]{0,8})$/.test(part)) return missing
    if (!obj || typeof obj !== 'object' || !Object.hasOwn(obj, part)) return missing
    obj = obj[part]
  }
  return obj
}
function publicPath(path) {
  const i = path.indexOf('?')
  if (i < 0) return path
  return (
    path.slice(0, i + 1) +
    path
      .slice(i + 1)
      .split('&')
      .map((pair) => {
        const [key, value] = pair.split('=')
        return value === undefined
          ? '…'
          : key + ('=' + (/^\d+$/.test(value) && !secretKey.test(key) ? value : '…'))
      })
      .join('&')
  )
}
function evaluate(t, res) {
  const { status, ms, text, error } = res,
    checks = []
  const add = (label, expected, actual, ok) => checks.push({ label, expected, actual, ok })
  if (error) add('Connection', 'Complete response', error, false)
  else {
    add('HTTP status', String(t.status), String(status), status === t.status)
    if (ms !== null) add('Response time', '≤ ' + t.limitMs + ' ms', ms + ' ms', ms <= t.limitMs)
    let doc = missing
    try {
      doc = JSON.parse(text)
    } catch {}
    for (const { path, op, value: v } of t.checks) {
      const a = op === 'text' ? text : field(doc, path)
      const label = op === 'text' ? 'Response text' : path || 'JSON root'
      let got = showValue(a),
        want = showValue(v),
        passed = false
      switch (op) {
        case 'eq':
          passed = a === v
          want = '= ' + want
          break
        case 'lte':
          passed = isNumber(a) && a <= v
          want = '≤ ' + want
          break
        case 'gte':
          passed = isNumber(a) && a >= v
          want = '≥ ' + want
          break
        case 'type':
          passed = v === 'integer' ? Number.isSafeInteger(a) : typeOf(a) === v
          got = passed ? v : typeOf(a)
          want = 'Type ' + v
          break
        case 'exists':
          passed = a !== missing
          got = passed ? 'Present' : 'Missing'
          want = 'Present'
          break
        case 'text':
        case 'contains':
          passed = typeof a === 'string' && a.includes(v)
          got = a === missing ? 'missing' : passed ? 'Found' : 'No match'
          want = 'Contains ' + want
          break
      }
      if (doc === missing && op !== 'text') got = 'Invalid JSON'
      if (secretKey.test(path)) {
        want = 'Redacted'
        got = passed ? 'Match' : 'Mismatch'
      }
      add(label, want, got, passed)
    }
  }
  const failed = checks.find((c) => !c.ok)
  return {
    name: t.name,
    method: t.method,
    path: publicPath(t.path),
    status,
    ms,
    ok: !failed,
    checks,
    detail: failed ? `${failed.label} expected ${failed.expected}, received ${failed.actual}` : '',
  }
}
function sampleService(t, version) {
  const products = [
    { id: 101, name: 'Canvas tote', price: 500, available: true },
    { id: 102, name: 'Notebook', price: 249, available: true },
  ]
  const quote = (n) => {
    const shipping = n >= (version === 'v1' ? 501 : 500) ? 0 : 40,
      discount = n >= 1000 ? Math.floor(n / 10) : 0
    return { subtotal: n, shipping, discount, total: n + shipping - discount }
  }
  const route = new URL(t.path, 'https://demo.invalid')
  const send = (status, body) => ({ status, text: JSON.stringify(body), ms: null })
  if (t.method === 'GET') {
    if (route.pathname === '/health') return send(200, { status: 'ok' })
    if (route.pathname === '/products') return send(200, { items: products, count: 2 })
    for (const p of products) if (route.pathname === '/products/' + p.id) return send(200, p)
    if (route.pathname === '/shipping') {
      const n = route.searchParams.get('subtotal')
      return /^\d{1,7}$/.test(n)
        ? send(200, quote(Number(n)))
        : send(400, { error: 'invalid subtotal' })
    }
  } else if (route.pathname === '/checkout/preview') {
    const p = products.find((p) => p.id === t.body?.productId),
      q = t.body?.quantity
    if (p && Number.isInteger(q) && q > 0 && q <= 50) return send(200, quote(p.price * q))
    return send(422, { error: 'invalid cart' })
  }
  return send(404, { error: 'not found' })
}
async function sendRequest(base, t, controller) {
  const start = performance.now()
  const duration = () => Math.ceil((performance.now() - start) * 1000) / 1000
  const timeout = setTimeout(() => controller.abort('timeout'), 30000)
  let status = null
  try {
    const target = new URL(base.replace(/\/+$/, '') + t.path)
    if (target.origin !== new URL(base).origin) throw Error('Invalid origin')
    const options = {
      method: t.method,
      signal: controller.signal,
      redirect: 'error',
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    }
    if (t.method === 'POST') {
      options.headers = { 'Content-Type': 'application/json' }
      options.body = JSON.stringify(t.body)
    }
    const response = await fetch(target, options)
    status = response.status
    const reader = response.body?.getReader(),
      decoder = new TextDecoder()
    let bytes = 0,
      text = ''
    if (reader)
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        bytes += value.length
        if (bytes > 1048576) {
          await reader.cancel()
          return { status, ms: duration(), error: 'Response exceeds 1 MiB.' }
        }
        text += decoder.decode(value, { stream: true })
      }
    return { status, ms: duration(), text: text + decoder.decode() }
  } catch (e) {
    return {
      status,
      ms: duration(),
      error:
        controller.signal.reason === 'timeout'
          ? 'Request timed out.'
          : 'No readable response. Check the URL, network, redirects and CORS. Try the CLI for a restricted API.',
    }
  } finally {
    clearTimeout(timeout)
  }
}
let running = false,
  stopping = false,
  active = null
const snapshots = new Map()
async function targetId(base) {
  if (!globalThis.crypto?.subtle) return undefined
  const bytes = new TextEncoder().encode(base.replace(/\/+$/, ''))
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, '0')).join('')
}
async function runSuite(suite, isSample, version, subset) {
  if (running) return
  validate(suite)
  const tests = subset ? suite.tests.filter((t) => subset.has(t.name)) : suite.tests
  if (!tests.length) throw Error('No tests selected.')
  const base = isSample ? (hosted ? location.origin + '/' + version : '') : suite.baseUrl
  const posts = tests.filter((t) => t.method === 'POST')
  if (!isSample) {
    const message = `${base}\n\n${tests.length} ${tests.length === 1 ? 'request' : 'requests'} · ${posts.length} POST\n${posts.length ? 'POST may change application data. ' : ''}Only test apps you have permission to use.`
    if (!(await ask('Run against this API?', message, 'Run requests'))) return
  }
  const items = []
  running = true
  stopping = false
  setControls(false)
  const offline = isSample && !hosted
  try {
    main.innerHTML = `<section class="panel loading"><div class="spread"><h2>Running ${esc(suite.name)}</h2><button data-do="stop">Stop</button></div><progress max="${tests.length}" value="0"></progress><p id="now" aria-live="polite"></p></section>`
    window.scrollTo(0, 0)
    for (const [i, t] of tests.entries()) {
      if (stopping) break
      $('now').textContent = i + 1 + ' / ' + tests.length + ' · ' + t.name
      active = new AbortController()
      const res = offline ? sampleService(t, version) : await sendRequest(base, t, active)
      if (stopping) break
      const item = evaluate(t, res)
      items.push(item)
      main.querySelector('progress').value = i + 1
    }
    if (stopping) {
      go(currentView)
      notice('Stopped. Incomplete results were discarded.')
      return
    }
    const passed = items.filter((t) => t.ok).length
    const rec = {
      mode: 'api',
      name: suite.name,
      project: suite.project || (isSample ? 'Storefront' : 'My project'),
      time: new Date().toISOString(),
      engine: 'Browser',
      target: offline ? 'Offline sample' : isSample ? 'Local HTTP' : new URL(base).host,
      sample: isSample,
      variant: isSample ? version : '',
      partial: !!subset,
      passed,
      failed: items.length - passed,
      items,
    }
    if (!isSample) rec.targetId = await targetId(base)
    rec._number = ++runCount
    historyData.unshift(rec)
    snapshots.set(rec, structuredClone(suite))
    if (!isSample || suite !== shop) keepSuite(suite, isSample)
    if (historyData.length > 100) snapshots.delete(historyData.pop())
    selectRun(rec)
  } finally {
    setControls(true)
    running = false
    active = null
  }
}
