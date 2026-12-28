// The animals' rows: every way the request can fail ends in a failure the loading screen can show,
// and asking again recovers.
import assert from 'node:assert/strict'
import { afterEach, beforeEach, mock, test } from 'node:test'
import { build } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { TANKS } from '../src/data/species.js'
import { CREATURES_LIMIT_S, fetchCreatureRows } from '../src/utils/creatureRows.js'
import { environmentProgress } from '../src/utils/environmentProgress.js'
import { MISSING_CODE } from '../src/utils/missingCode.js'

const ROWS = [{ id: 1, species: 'mola-alexandrini' }, { id: 2, species: 'amblygaster-sirm' }]
const flush = async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve() }
const seconds = async count => { for (let i = 0; i < count; i += 1) { mock.timers.tick(1000); await flush() } }

// Each request takes the next answer: a list of rows, or a function that settles it (or never does).
let requests = []
function answer(...answers) {
  requests = []
  mock.method(globalThis, 'fetch', (url, { signal, headers }) => {
    const reply = answers[requests.length]
    requests.push({ url, headers, signal })
    return new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason))
      if (Array.isArray(reply)) resolve({ ok: true, json: async () => reply })
      else reply(resolve, reject, signal)
    })
  })
}
const never = () => {}
const offline = (_, reject) => reject(new TypeError('Failed to fetch'))
const status = code => resolve => resolve({ ok: false, status: code })
const body = json => resolve => resolve({ ok: true, json })
const stalls = (resolve, _, signal) => resolve({
  ok: true,
  json: () => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))),
})

let logged = null
beforeEach(() => {
  mock.timers.enable({ apis: ['setInterval'] })
  logged = mock.method(console, 'error', () => {}).mock
})
afterEach(() => { mock.timers.reset(); mock.restoreAll(); delete globalThis.document })

test('rows come back, and nothing is left running', async () => {
  answer(ROWS)
  assert.deepEqual(await fetchCreatureRows('/rows', { headers: { apikey: 'k' } }), ROWS)
  assert.deepEqual(requests[0].headers, { apikey: 'k' })
  await seconds(CREATURES_LIMIT_S * 2)
  assert.equal(requests[0].signal.aborted, false, 'the clock stopped with the answer')
})

test('an error answer, a page of HTML and an object are all failures', async () => {
  answer(status(503), body(async () => JSON.parse('<html>')), body(async () => ({ message: 'no' })), offline)
  await assert.rejects(fetchCreatureRows('/rows'), /503/)
  await assert.rejects(fetchCreatureRows('/rows'), SyntaxError)
  await assert.rejects(fetchCreatureRows('/rows'), /not a list/)
  await assert.rejects(fetchCreatureRows('/rows'), /Failed to fetch/)
})

for (const [name, reply] of [['never answers', never], ['stalls halfway', stalls]]) {
  test(`a request that ${name} is given up`, async () => {
    answer(reply)
    let failure = null
    fetchCreatureRows('/rows').catch(error => { failure = error })
    await seconds(CREATURES_LIMIT_S - 1)
    assert.equal(failure, null, 'a slow answer still has time')
    await seconds(1)
    assert.match(failure.message, /no answer in/)
  })
}

test('time in a hidden page does not count', async () => {
  answer(never)
  globalThis.document = { hidden: true }
  let failure = null
  fetchCreatureRows('/rows').catch(error => { failure = error })
  await seconds(CREATURES_LIMIT_S * 3)
  assert.equal(failure, null)
  globalThis.document.hidden = false
  await seconds(CREATURES_LIMIT_S)
  assert.match(failure.message, /no answer in/)
})

const [tank, other] = TANKS
const dive = (phase, error = null) => ({ phase, error, requestedId: tank.id, activeId: null, environments: { [tank.id]: { loaded: 1, total: 2, progress: 0.5 } } })

test('missing animals fail the dive of the requested reserve only', () => {
  for (const phase of ['loading', 'assets-ready', 'activating']) {
    assert.notEqual(environmentProgress(dive(phase), tank.id).stage, 'error', phase)
    assert.equal(environmentProgress(dive(phase), tank.id, true).stage, 'error', phase)
  }
  assert.equal(environmentProgress(dive('error'), tank.id).stage, 'error')
  assert.equal(environmentProgress(dive('loading'), other.id, true).stage, 'idle')
})

const load = result => import(`data:text/javascript;base64,${Buffer.from(`${result.outputFiles[0].text}\n// ${Math.random()}`).toString('base64')}`)

test('the loading screen says it is the animals, with Retry and a way back', async () => {
  const { default: EnvironmentLoader } = await load(await build({
    entryPoints: ['src/components/EnvironmentLoader.jsx'], bundle: true, write: false, platform: 'node', format: 'esm', jsx: 'automatic',
    define: { 'import.meta.env.DEV': 'false' },
    plugins: [{
      name: 'stand-ins',
      setup(b) {
        b.onResolve({ filter: /^react(\/jsx-runtime)?$/ }, args => ({ path: import.meta.resolve(args.path), external: true }))
        b.onResolve({ filter: /useEnvironmentLoading$/ }, () => ({ path: 'loading', namespace: 'stand-in' }))
        b.onLoad({ filter: /.*/, namespace: 'stand-in' }, () => ({ contents: 'export const useEnvironmentLoading = () => globalThis.__dive' }))
      },
    }],
  }))
  let drawn = null
  const Screen = props => { drawn = EnvironmentLoader(props); return drawn }
  const screen = (state, creaturesMissing, onRetry) => {
    globalThis.__dive = state
    return renderToStaticMarkup(createElement(Screen, { tank, creaturesMissing, onRetry }))
  }
  // The animals' line also wins when the files failed too: Retry asks for both. It takes the focus
  // each time it comes back, so a second Enter tries again.
  for (const state of [dive('activating'), dive('error', 'a file failed')]) {
    assert.match(screen(state, true), /aria-busy="false".*Signal lost.*The animals did not load\..*autofocus[^>]*>Retry<.*>Reserves</s)
  }
  assert.match(screen(dive('error', 'a file failed'), false), /Signal lost.*a file failed.*>Retry</s)
  assert.doesNotMatch(screen(dive('activating'), false), /Signal lost|did not load|Retry/)
  // Missing code comes first: the reload that brings it asks for the animals too.
  for (const animals of [true, false]) {
    const html = screen(dive('error', MISSING_CODE), animals)
    assert.match(html, /Signal lost.*reload the page\..*autofocus[^>]*>Reload<.*>Reserves</s)
    assert.doesNotMatch(html, /Retry|The animals/)
  }
  // What the first button does, by what is missing.
  const heard = []
  globalThis.window = { location: { reload: () => heard.push('reload') }, setTimeout() {} }
  for (const error of [MISSING_CODE, 'a file failed']) {
    screen(dive('error', error), false, () => heard.push('retry'))
    const [first] = drawn.props.children.props.children.props.children
    first.props.onClick()
  }
  delete globalThis.window
  assert.deepEqual(heard, ['reload', 'retry'])
  // A dialog on top keeps the focus.
  globalThis.document = { querySelector: selector => (selector === '[aria-modal="true"]' ? {} : null) }
  assert.match(screen(dive('activating'), true), />Retry</)
  assert.doesNotMatch(screen(dive('activating'), true), /autofocus/)
})

// The hook itself, built as the app builds it, on just enough of React to run one hook: state,
// effects that follow their dependencies, and clean-up.
async function mountHook(version, env = { VITE_SUPABASE_URL: 'https://db.test', VITE_SUPABASE_ANON_KEY: 'k' }) {
  const result = await build({
    entryPoints: ['src/hooks/useCreatures.js'], bundle: true, write: false, platform: 'node', format: 'esm',
    define: { 'import.meta.env': JSON.stringify(env) },
    plugins: [{
      name: 'stand-ins',
      setup(b) {
        b.onResolve({ filter: /^react$|\/version$/ }, args => ({ path: args.path === 'react' ? 'react' : 'version', namespace: 'stand-in' }))
        b.onLoad({ filter: /.*/, namespace: 'stand-in' }, args => ({
          contents: args.path === 'react'
            ? 'export const { useState, useEffect, useCallback } = globalThis.__hooks'
            : `export const APP_VERSION = ${JSON.stringify(version)}`,
        }))
      },
    }],
  })
  const cells = []
  let at = 0
  let effects = []
  const hook = { current: null }
  globalThis.__hooks = {
    useState(initial) {
      const i = at++
      cells[i] ??= { value: initial }
      return [cells[i].value, next => { cells[i].value = typeof next === 'function' ? next(cells[i].value) : next; hook.stale = true }]
    },
    useCallback(callback) { at += 1; return callback },
    useEffect(effect, deps) {
      const i = at++
      const last = cells[i]
      if (last && last.deps.every((dep, n) => dep === deps[n])) return
      effects.push(() => { last?.stop?.(); cells[i] = { deps, stop: effect() } })
    },
  }
  const { useCreatures } = await load(result)
  hook.settle = async () => {
    do {
      hook.stale = false
      at = 0
      hook.current = useCreatures()
      for (const run of effects.splice(0)) run()
      await flush()
    } while (hook.stale)
    return hook.current
  }
  hook.unmount = () => cells.forEach(cell => cell.stop?.())
  await hook.settle()
  return hook
}
// What App.jsx takes for "the animals did not load".
const missing = data => !data.loading && data.creatures.length === 0

test('a clean build reads production, and an empty or unknown answer is a failure', async () => {
  answer(ROWS)
  const { current } = await mountHook('v1.0.0')
  assert.match(requests[0].url, /\/creatures\?/)
  assert.equal(requests[0].headers.apikey, 'k')
  assert.deepEqual([current.source, current.creatures.length, current.error, missing(current)], ['supabase', 2, null, false])
  for (const rows of [[], [{ id: 1, species: 'not-in-this-build' }]]) {
    answer(rows)
    const { current: data } = await mountHook('v1.0.0')
    assert.equal(data.source, 'supabase-error')
    assert.match(data.error, /no creatures/)
    assert.ok(missing(data))
    assert.match(String(logged.calls.at(-1).arguments[1]), /no creatures/, 'the console says why')
  }
})

test('animals on screen are never reported missing', async () => {
  answer([])
  const dev = (await mountHook('v1.0.0-dev_1')).current
  assert.match(requests[0].url, /\/creatures_dev\?/)
  assert.equal(dev.source, 'static-dev-empty-supabase')
  answer()
  const unconfigured = (await mountHook('v1.0.0', {})).current
  assert.equal(requests.length, 0)
  assert.ok(unconfigured.error, 'the debug line still says why')
  for (const data of [dev, unconfigured]) assert.ok(data.creatures.length > 0 && !missing(data))
  answer(never)
  assert.equal(missing((await mountHook('v1.0.0')).current), false, 'still loading')
})

test('asking again after a failure recovers', async () => {
  answer(offline, status(500), never, ROWS)
  const hook = await mountHook('v1.0.0')
  assert.ok(missing(hook.current))
  assert.match(hook.current.error, /Failed to fetch/)
  hook.current.reload()
  await hook.settle()
  assert.ok(missing(hook.current))
  assert.match(hook.current.error, /500/)
  hook.current.reload()
  await hook.settle()
  assert.ok(!missing(hook.current), 'the failure goes away while it asks')
  hook.current.reload()
  await hook.settle()
  assert.deepEqual([hook.current.creatures.length, hook.current.error, requests.length], [2, null, 4])
})

test('an aborted request reports nothing', async () => {
  answer(never)
  const hook = await mountHook('v1.0.0')
  hook.unmount()
  await flush()
  assert.equal(requests[0].signal.aborted, true)
  assert.equal(hook.stale, false, 'no state was set')
  assert.equal(logged.callCount(), 0)
})
