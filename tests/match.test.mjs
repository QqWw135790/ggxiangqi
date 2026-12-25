import test from 'node:test'
import assert from 'node:assert/strict'
import { Match } from '../src/match.ts'

const red = { name: 'Red', source: null }
const black = { name: 'Black', source: 'black module' }
const redCannon = { from: 64, to: 67 }
const blackCannon = { from: 19, to: 22 }
const redPawn = { from: 54, to: 45 }

// Model worker readiness separately from replies. A cancelled worker can still
// deliver a queued message, so we deliberately don't settle on signal.abort.
function arena(t, players = {}, humanMs = 0) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 100 })
  t.mock.method(performance, 'now', () => Date.now())
  const tick = (ms) => t.mock.timers.tick(ms)
  const requests = []
  function run(source, position, limit, signal, start) {
    const { promise, resolve, reject } = Promise.withResolvers()
    requests.push({ source, position, limit, signal, start, resolve, reject })
    return promise
  }
  const match = new Match(
    { players: { red: null, black: null, ...players }, humanMs, botMs: 2000 },
    run,
    () => {},
  )
  function nextBot() {
    tick(1000) // Advance through the inter-turn delay, before worker readiness.
    assert.equal(requests.length, 1)
    const request = requests.shift()
    assert.equal(request.position, match.current)
    assert.equal(request.signal.aborted, false)
    return request
  }
  return { match, tick, requests, nextBot }
}

test('local play starts paused, ignores invalid input and undoes one move at a time', (t) => {
  const { match, tick, requests } = arena(t)
  const opening = match.current
  assert.equal(match.paused, true)
  assert.equal(match.canUndo, false)
  assert.equal(match.move(redCannon), false)
  match.resume()
  tick(100_000)
  assert.equal(match.result, null)
  assert.equal(match.move(blackCannon), false)
  assert.equal(match.move({ from: 64, to: 56 }), false)
  assert.equal(match.current, opening)
  assert.equal(match.move(redCannon), true)
  const afterRed = match.current
  assert.equal(afterRed.turn, 'black')
  assert.equal(match.move(blackCannon), true)
  assert.equal(match.current.history.length, 2)
  match.undo()
  assert.equal(match.current, afterRed)
  match.pause()
  match.undo()
  assert.equal(match.current, opening)
  assert.equal(match.paused, true)
  assert.equal(match.canUndo, false)
  assert.equal(requests.length, 0)
})

test('a new human turn resets the clock, pause preserves it, and timeout ends play', (t) => {
  const { match, tick } = arena(t, {}, 1000)
  tick(3000)
  assert.equal(match.timeLeft, 1000)
  match.resume()
  tick(750)
  assert.equal(match.move(redCannon), true)
  assert.equal(match.timeLeft, 1000)
  tick(375)
  match.pause()
  tick(5000)
  assert.equal(match.timeLeft, 625)
  assert.equal(match.move(blackCannon), false)
  match.resume()
  tick(624)
  assert.equal(match.result, null)
  assert.equal(match.timeLeft, 1)
  tick(1)
  assert.deepEqual(match.result, { winner: 'red', reason: 'timeout' })
  assert.equal(match.timeLeft, 0)
  assert.equal(match.move(blackCannon), false)
  match.undo()
  assert.equal(match.result, null)
  assert.equal(match.current.turn, 'red')
  assert.equal(match.timeLeft, 1000)
})

test('a human cannot beat an expired clock while the timeout callback is queued', (t) => {
  const { match } = arena(t, {}, 1000)
  match.resume()
  t.mock.timers.setTime(Date.now() + 1001)
  assert.equal(match.move(redCannon), false)
  assert.equal(match.current.history.length, 0)
  assert.deepEqual(match.result, { winner: 'black', reason: 'timeout' })
})

test('bot turns alternate, undo pauses replay, and a stale reply cannot replace a live turn', async (t) => {
  const { match, tick, nextBot, requests } = arena(t, { red, black })
  assert.equal(match.auto, true)
  tick(5000)
  assert.equal(requests.length, 0)
  match.resume()
  assert.equal(match.move(redCannon), false)
  const first = nextBot()
  assert.equal(first.source, red.source)
  first.start()
  first.resolve(redCannon)
  await Promise.resolve()
  const afterRed = match.current
  const second = nextBot()
  assert.equal(second.source, black.source)
  second.start()
  second.resolve(blackCannon)
  await Promise.resolve()
  assert.equal(match.current.history.length, 2)
  const stale = nextBot()
  assert.equal(stale.source, red.source)
  stale.start()
  match.undo()
  assert.equal(stale.signal.aborted, true)
  assert.equal(match.current, afterRed)
  assert.equal(match.paused, true)
  tick(5000)
  assert.equal(requests.length, 0)
  match.resume()
  const replay = nextBot()
  stale.resolve(redPawn)
  await Promise.resolve()
  assert.equal(match.current, afterRed)
  assert.equal(match.result, null)
  replay.start()
  replay.resolve(blackCannon)
  await Promise.resolve()
  assert.equal(match.current.turn, 'red')
  assert.equal(match.current.history.length, 2)
})

test('worker startup is free and pause cancels a bot without refilling its budget', async (t) => {
  const { match, tick, nextBot } = arena(t, { red })
  match.resume()
  const pending = nextBot()
  tick(5000)
  assert.equal(match.timeLeft, 2000)
  pending.start()
  tick(840)
  match.pause()
  assert.equal(pending.signal.aborted, true)
  tick(5000)
  assert.equal(match.timeLeft, 1160)
  match.resume()
  const replacement = nextBot()
  assert.equal(replacement.limit, 1160)
  pending.reject(new Error('timeout'))
  await Promise.resolve()
  assert.equal(match.result, null)
  replacement.start()
  replacement.resolve(redCannon)
  await Promise.resolve()
  assert.equal(match.current.turn, 'black')
})

test('human black can retract a pending or completed reply, but not the forced opening', async (t) => {
  const { match, nextBot } = arena(t, { red })
  assert.equal(match.flipped, true)
  match.resume()
  const opening = nextBot()
  opening.start()
  opening.resolve(redCannon)
  await Promise.resolve()
  const choice = match.current
  assert.equal(match.canUndo, false)
  match.undo()
  assert.equal(match.current, choice)
  assert.equal(match.move(blackCannon), true)
  const stale = nextBot()
  stale.start()
  match.undo()
  assert.equal(stale.signal.aborted, true)
  assert.equal(match.current, choice)
  assert.equal(match.move(blackCannon), true)
  const reply = nextBot()
  reply.start()
  stale.resolve(redPawn)
  await Promise.resolve()
  assert.equal(match.current.history.length, 2)
  assert.equal(reply.signal.aborted, false)
  reply.resolve(redPawn)
  await Promise.resolve()
  assert.equal(match.current.history.length, 3)
  match.undo()
  assert.equal(match.current, choice)
  assert.equal(match.canUndo, false)
  assert.equal(match.result, null)
})

for (const [fault, reason] of [
  ['timeout', 'timeout'],
  ['illegal', 'illegal'],
  ['worker error', 'exception'],
  ['illegal reply', 'illegal'],
]) {
  test('bot forfeits on ' + fault + ' without adding a move', async (t) => {
    const { match, nextBot } = arena(t, { black })
    match.resume()
    assert.equal(match.move(redCannon), true)
    const request = nextBot()
    request.start()
    if (fault === 'illegal reply') request.resolve({ from: 19, to: 29 })
    else request.reject(new Error(fault))
    await Promise.resolve()
    assert.deepEqual(match.result, { winner: 'red', reason })
    if (reason === 'timeout') assert.equal(match.timeLeft, 0)
    assert.equal(match.current.history.length, 1)
    assert.equal(match.move(blackCannon), false)
    match.undo()
    assert.equal(match.result, null)
    assert.equal(match.current.history.length, 0)
    assert.equal(match.move(redPawn), true)
  })
}

test('a rules result stops the timer and undo reopens the game', (t) => {
  const { match, tick } = arena(t, {}, 1000)
  const cycle = [
    [82, 65],
    [1, 20],
    [65, 82],
    [20, 1],
  ]
  match.resume()
  for (const [from, to] of [...cycle, ...cycle]) assert.equal(match.move({ from, to }), true)
  tick(5000)
  assert.deepEqual(match.result, { winner: null, reason: 'repetition' })
  assert.equal(match.move(redPawn), false)
  match.undo()
  assert.equal(match.result, null)
  assert.equal(match.current.history.length, 7)
  assert.equal(match.move({ from: 27, to: 36 }), true)
})

test('a queued bot move cannot beat its deadline', async (t) => {
  const { match, nextBot } = arena(t, { red })
  match.resume()
  const pending = nextBot()
  pending.start()
  t.mock.timers.setTime(Date.now() + 2001)
  pending.resolve(redCannon)
  await Promise.resolve()
  assert.deepEqual(match.result, { winner: 'black', reason: 'timeout' })
  assert.equal(match.current.history.length, 0)
})
