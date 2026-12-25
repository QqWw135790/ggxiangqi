import { test, expect, type Page } from '@playwright/test'
import type { Move } from '../src/rules'

const cannon = { from: 64, to: 67 }
const valid = 'export function chooseMove() { return { from: 64, to: 67 } }'

test.beforeEach(async ({ page }) => {
  // Keep the real Vite modules and Worker, without the WebGL scene or game clock.
  await page.route('**/bot-harness', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><meta charset="utf-8"><title>Bot harness</title>',
    }),
  )
  await page.goto('/bot-harness')
})

type RunOptions = { limit?: number; abort?: 'before' | 'during'; opening?: Move }

async function run(page: Page, source: string | null, { limit = 1500, abort, opening }: RunOptions = {}) {
  return page.evaluate(
    async ({ source, limit, abort, opening }) => {
      const runner = '/src/bot.ts',
        rules = '/src/rules.ts'
      const [{ runBot }, { initial, play }] = await Promise.all([import(runner), import(rules)])
      const position = opening ? play(initial(), opening) : initial()
      const snapshot = JSON.stringify(position)
      const controller = new AbortController()
      if (abort === 'before') controller.abort()
      try {
        const pending = runBot(source, position, limit, controller.signal)
        if (abort === 'during') setTimeout(() => controller.abort(), 50)
        const move = await pending
        if (!position.legalMoves.some((m: Move) => m.from === move.from && m.to === move.to))
          throw new Error('Runner accepted a move outside the position’s legal moves')
        return { move }
      } catch (error) {
        if (!(error instanceof Error)) throw error
        return { error: error.message }
      } finally {
        if (JSON.stringify(position) !== snapshot) throw new Error('Bot modified the host position')
      }
    },
    { source, limit, abort, opening },
  )
}

test('built-in bot returns an opening move', async ({ page }) => {
  expect(await run(page, null, { limit: 3000 })).toMatchObject({
    move: { from: expect.any(Number), to: expect.any(Number) },
  })
})

test('black sees the advanced board and the previous move', async ({ page }) => {
  expect(
    await run(
      page,
      `
    export function chooseMove(p) {
      const m = p.history[0]
      if (p.turn !== 'black' || p.board[64] !== null || p.board[67] !== 'C' ||
          p.history.length !== 1 || m.from !== 64 || m.to !== 67) throw Error()
      return { from: 19, to: 22 }
    }
  `,
      { opening: cannon },
    ),
  ).toEqual({ move: { from: 19, to: 22 } })
})

test('a real worker supplies the documented position to a sync module', async ({ page }) => {
  let started = false
  page.on('worker', () => {
    started = true
  })
  const result = await run(
    page,
    `
    export function chooseMove(p) {
      if (p.version !== 1 || p.timeLimitMs !== 1500 || p.turn !== 'red' || p.check !== false ||
          !Array.isArray(p.history) || p.history.length !== 0 || p.board.length !== 90 ||
          p.board[4] !== 'k' || p.board[85] !== 'K' || p.board[64] !== 'C' || p.board[67] !== null)
        throw new Error('Unexpected opening position')
      return p.legalMoves.find(m => m.from === 64 && m.to === 67)
    }
  `,
  )
  expect(result).toEqual({ move: cannon })
  expect(started).toBe(true)
})

test('async modules have no browser APIs and cannot change the host or next turn', async ({ page }) => {
  expect(
    await run(
      page,
      `
    export async function chooseMove(p) {
      await Promise.resolve()
      for (const key of ['fetch', 'WebSocket', 'XMLHttpRequest', 'localStorage', 'sessionStorage',
                         'indexedDB', 'caches', 'postMessage', 'document', 'navigator', 'Worker'])
        if (typeof globalThis[key] !== 'undefined') throw new Error('Exposed ' + key)
      Reflect.set(globalThis, 'previousTurn', true)
      Reflect.set(p.board, 64, null)
      Reflect.set(p.legalMoves, 'length', 0)
      Reflect.set(p.history, 0, { from: 64, to: 67 })
      return { from: 64, to: 67 }
    }
  `,
    ),
  ).toEqual({ move: cannon })
  expect(
    await run(
      page,
      `
    export function chooseMove(p) {
      if (globalThis.previousTurn || p.board[64] !== 'C' || p.history.length) throw Error()
      return { from: 64, to: 67 }
    }
  `,
    ),
  ).toEqual({ move: cannon })
})

test('syntax, unavailable imports, missing exports and script failures are exceptions', async ({ page }) => {
  const requests: string[] = []
  page.on('request', (request) => requests.push(request.url()))
  for (const source of [
    'export function chooseMove( {',
    "import '/unavailable-bot-module.js'; " + valid,
    'export const name = "no entry point"',
    'export function chooseMove() { throw new Error("illegal") }',
    'export async function chooseMove() { return Promise.reject("timeout") }',
  ]) {
    expect(await run(page, source), source).toEqual({ error: 'exception' })
  }
  expect(requests.some((url) => url.endsWith('/unavailable-bot-module.js'))).toBe(false)
  await expect.poll(() => page.workers().length).toBe(0)
  expect(await run(page, valid)).toEqual({ move: cannon })
})

test('malformed moves, off-board destinations, wrong side and illegal geometry are rejected', async ({
  page,
}) => {
  for (const value of [
    'null',
    '[64, 67]',
    '{ from: 64 }',
    '{ from: "64", to: 67 }',
    '{ from: 64, to: 67.5 }',
    '{ from: 64, to: 90 }',
    '{ from: 19, to: 22 }',
    '{ from: 64, to: 56 }',
  ]) {
    const source = 'export function chooseMove() { return ' + value + ' }'
    expect(await run(page, source), value).toEqual({ error: 'illegal' })
  }
})

test('a script cannot authorize its own illegal move by changing the move list', async ({ page }) => {
  expect(
    await run(
      page,
      `
    export function chooseMove(p) {
      const illegal = { from: 64, to: 56 }
      Reflect.set(p.legalMoves, 0, illegal)
      return illegal
    }
  `,
    ),
  ).toEqual({ error: 'illegal' })
})

test('CPU loops and unresolved promises time out and release their workers', async ({ page }) => {
  for (const source of [
    'export function chooseMove() { while (true) {} }',
    'export async function chooseMove() { await new Promise(() => {}) }',
  ]) {
    expect(await run(page, source, { limit: 150 }), source).toEqual({ error: 'timeout' })
    await expect.poll(() => page.workers().length).toBe(0)
    expect(await run(page, valid)).toEqual({ move: cannon })
  }
})

test('cancellation before and during a turn is distinct from timeout', async ({ page }) => {
  expect(await run(page, valid, { abort: 'before' })).toEqual({ error: 'aborted' })
  const busy = 'export function chooseMove() { while (true) {} }'
  expect(await run(page, busy, { limit: 3000, abort: 'during' })).toEqual({ error: 'aborted' })
  await expect.poll(() => page.workers().length).toBe(0)
  expect(await run(page, valid)).toEqual({ move: cannon })
})
