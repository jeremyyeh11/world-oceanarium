// While the landing card is up the keyboard is its own: Tab finds nothing behind it, and Enter starts
// the dive whatever has loaded there. Once it is gone, everything behind it is back.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { build } from 'esbuild'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { TANKS } from '../src/data/species.js'

// A component built as the app builds it. `standIns` holds what to put in place of a module, by file name.
async function load(entry, standIns) {
  const result = await build({
    entryPoints: [entry], bundle: true, write: false, platform: 'node', format: 'esm', jsx: 'automatic',
    define: { 'import.meta.env': '{}' }, loader: { '.css': 'empty' },
    plugins: [{
      name: 'stand-ins',
      setup(b) {
        b.onResolve({ filter: /./ }, ({ path, namespace }) => {
          const name = path.split('/').at(-1)
          if (Object.hasOwn(standIns, name) && namespace !== 'stand-in') return { path: name, namespace: 'stand-in' }
          return /^react(\/|$)/.test(path) ? { path: import.meta.resolve(path), external: true } : null
        })
        b.onLoad({ filter: /./, namespace: 'stand-in' }, ({ path }) => ({ contents: standIns[path] }))
      },
    }],
  })
  return (await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`)).default
}

// What the app needs a browser for. `__mountedId` is the reserve that has loaded behind the card.
const NOTHING = 'export default () => null'
const BROWSER = {
  TankView: NOTHING,
  EncyclopediaPage: NOTHING,
  useMediaQuery: 'export const useMediaQuery = () => false',
  useEnvironmentLoading: `
    export const useEnvironmentLoading = () => ({})
    export const useEnvironmentNavigation = () => ({ mountedId: globalThis.__mountedId, requestEnvironment() {}, state: { phase: 'idle', environments: {} } })`,
}

// The controls in some markup that Tab can reach: all but the ones inside something `inert`.
function reachable(html) {
  const inside = [false]
  const found = []
  for (const [, end, tag, attributes] of html.matchAll(/<(\/?)([a-z]\w*)([^>]*)>/gi)) {
    if (end) { inside.pop(); continue }
    const inert = inside.at(-1) || / inert=/.test(attributes)
    const control = /^(a|button|input|select|textarea)$/.test(tag) || / tabindex="\d/.test(attributes)
    if (control && !inert) found.push(attributes.match(/class="([^"]*)"/)?.[1] ?? tag)
    if (!attributes.endsWith('/')) inside.push(inert)
  }
  return found
}

test('Dive in is the only control within reach', async () => {
  const App = await load('src/App.jsx', BROWSER)
  for (const id of [null, TANKS[0].id]) {
    globalThis.__mountedId = id
    const html = renderToStaticMarkup(createElement(App))
    assert.equal(html.match(/<button[^>]*data-tank-id/g).length, TANKS.length, 'the reserves are behind the card')
    assert.deepEqual(reachable(html), ['crt-button crt-button--lumen landing-enter'], `loaded: ${id}`)
  }
})

// Just enough of React to run one component: state, refs, and effects that follow their dependencies.
const HOOKS = { react: `
  export * from 'react'
  export const { useCallback, useEffect, useRef, useState } = globalThis.__hooks` }
let cells, at, effects
globalThis.__hooks = {
  useCallback: run => run,
  useState(initial) { const cell = cells[at++] ??= { value: initial }; return [cell.value, next => { cell.value = next }] },
  useRef(initial) { return cells[at++] ??= { current: initial } },
  useEffect(run, deps) {
    const cell = cells[at++] ??= {}
    if (deps && cell.deps?.every((dep, i) => dep === deps[i])) return
    effects.push(() => { cell.stop?.(); Object.assign(cell, { deps, stop: run() }) })
  },
}
const elements = tree => [tree].flat(Infinity).flatMap(each => (each?.props ? [each, ...elements(each.props.children)] : []))

// Draws the component again with each set of props and gives back what it drew. With `nodeFor`, which
// makes what a ref holds from its element's props, the effects run too.
function mount(Component, nodeFor) {
  const own = []
  const held = new Set()
  return props => {
    cells = own
    at = 0
    effects = []
    const drawn = elements(Component(props))
    if (!nodeFor) return drawn
    for (const ref of held) ref.current = null
    for (const { props: { ref, ...rest } } of drawn) if (ref) { ref.current = nodeFor(rest); held.add(ref) }
    for (const run of effects) run()
    return drawn
  }
}

test('once the card is gone, everything behind it is within reach again', async () => {
  const draw = mount(await load('src/App.jsx', { ...HOOKS, ...BROWSER }))
  draw().find(({ props }) => props.onEnter).props.onEnter()
  const left = draw()
  assert.ok(left.some(({ props }) => 'covered' in props) && !left.some(({ props }) => props.onEnter), 'the reserves, and no card')
  assert.deepEqual(left.filter(({ props }) => props.covered || props.inert), [])
  const list = () => draw().find(({ props }) => 'covered' in props).props
  assert.equal(list().atlasOpen, false)
  left.find(({ props }) => props['aria-label'] === 'Open THE ATLAS').props.onClick()
  assert.equal(list().atlasOpen, true, 'the list knows what is on top of it')
})

test('the version label opens the changelog from the keyboard too', async () => {
  const draw = mount(await load('src/App.jsx', { ...HOOKS, ...BROWSER }))
  const press = detail => draw().find(({ props }) => props['aria-label'] === 'Show changelog').props.onClick({ detail })
  const open = () => draw().some(({ props }) => props.onClose)
  press(1)
  assert.equal(open(), false, 'a tap or a click was counted already, as its pointer came up')
  press(0)
  assert.equal(open(), true)
})

const EnvironmentSelector = await load('src/components/EnvironmentSelector.jsx', HOOKS)
globalThis.getComputedStyle = () => ({ gridTemplateColumns: '1fr' })
globalThis.ResizeObserver = class { observe() {} disconnect() {} }

// The app's own notice that a code file is missing, as it stands on the page.
const LoadErrorBoundary = await load('src/components/LoadErrorBoundary.jsx', {})
const boundary = new LoadErrorBoundary({ title: 'The reserves could not open' })
boundary.state = LoadErrorBoundary.getDerivedStateFromError()
const NOTICE = renderToStaticMarkup(boundary.render())

test('the reserve list takes the focus once nothing is on top of it, not when a reserve loads', () => {
  for (const [name, onTop, page] of [['the landing card', { covered: true }, ''], ['the Atlas', { atlasOpen: true }, ''], ['a notice', {}, NOTICE]]) {
    let focused = null
    let ranking = null
    const card = ({ id }) => ({ focus() { focused = id } })
    const list = { querySelector(selector) {
      const tank = selector === '.environment-card' ? TANKS[0] : TANKS.find(({ id }) => selector === `[data-tank-id="${id}"]`)
      return tank ? card(tank) : null
    } }
    globalThis.document = { querySelector: selector => (page.includes(selector.slice(1, -1)) ? {} : null) }
    const draw = mount(EnvironmentSelector, () => list)
    const props = { tanks: TANKS, biomesById: new Map(), speciesCountByTank: new Map(), onRank: ids => { ranking = ids } }
    draw({ ...props, ...onTop })
    assert.equal(ranking.length, TANKS.length, 'the first reserve can start warming behind it')
    draw({ ...props, ...onTop, initialTankId: TANKS[1].id })
    assert.equal(focused, null, `${name} keeps it`)
    draw({ ...props, initialTankId: TANKS[1].id })
    assert.equal(focused, page ? null : TANKS[1].id, `after ${name}`)
  }
  delete globalThis.document
})

test('a key held since the dive picks no reserve', () => {
  const drawn = mount(EnvironmentSelector)({ tanks: TANKS, biomesById: new Map(), speciesCountByTank: new Map() })
  const list = drawn.find(({ props }) => props.onKeyDown).props
  for (const event of ['onKeyDown', 'onKeyPress']) {
    for (const key of ['Enter', ' ']) {
      for (const repeat of [true, false]) {
        let stopped = false
        list[event]({ key, repeat, preventDefault() { stopped = true } })
        assert.equal(stopped, repeat, `${event}, ${key}, repeat ${repeat}`)
      }
    }
  }
})

test('Enter, Space and Escape on the card press Dive in, once, and the dive ends on the reserves', async () => {
  globalThis.HTMLButtonElement = class {}
  const LandingGate = await load('src/components/LandingGate.jsx', { ...HOOKS, DiveDescent: NOTHING })
  for (const key of ['Enter', ' ', 'Escape']) {
    const listeners = {}
    let focused = null
    const heard = []
    const timers = []
    globalThis.window = { addEventListener: (type, run) => { listeners[type] = run }, removeEventListener() {}, setTimeout: run => timers.push(run), clearTimeout() {} }
    const draw = mount(LandingGate, ({ role, tabIndex, onClick }) => ({
      focus() { if (tabIndex !== undefined) focused = role },
      click() { heard.push('click'); onClick() },
    }))
    const props = { speciesCount: 1, onDive() { heard.push('dive') }, onEnter() { heard.push('enter') } }
    draw(props)
    assert.equal(focused, 'dialog', 'not the button: a browser outlines a button that a script focuses on load')
    listeners.keydown({ key, target: new globalThis.HTMLButtonElement() })
    assert.deepEqual(heard, [], 'a key on a button is for that button')
    for (let i = 0; i < 2; i += 1) {
      listeners.keydown({ key, target: {}, preventDefault() {} })
      draw(props)
    }
    assert.deepEqual(heard, ['click', 'dive'], `${key}: a real click, so it sounds like one`)
    while (timers.length) { timers.shift()(); draw(props) }
    assert.deepEqual(heard, ['click', 'dive', 'enter'], 'with no word from the first reserve, the time limit opens the gate')
  }
  delete globalThis.window
})
