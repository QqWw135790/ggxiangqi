import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, position, play } from '../src/rules.ts'

const sq = (name) => (9 - Number(name[1])) * 9 + name.charCodeAt(0) - 97
const move = (notation) => ({ from: sq(notation), to: sq(notation.slice(2)) })
const run = (p, line) =>
  line
    .trim()
    .split(/\s+/)
    .reduce((s, m) => play(s, move(m)), p)
const setup = (layout, side = 'red') => {
  const board = Array(90).fill(null)
  for (const token of layout.split(' ')) board[sq(token.slice(1))] = token[0]
  return position(board, side)
}

function expectMoves(p, allowed, forbidden) {
  const includes = ({ from, to }) => p.legalMoves.some((m) => m.from === from && m.to === to)
  for (const m of allowed) {
    assert.ok(includes(move(m)), 'expected legal ' + m)
    assert.doesNotThrow(() => play(p, move(m)))
  }
  for (const m of forbidden) {
    assert.ok(!includes(move(m)), 'expected illegal ' + m)
    assert.throws(() => play(p, move(m)))
  }
}

function perft(p, depth) {
  if (depth === 1) return p.legalMoves.length
  return p.legalMoves.reduce((n, m) => n + perft(play(p, m), depth - 1), 0)
}

test('opening board, turn and standard Xiangqi perft at depths 1, 2 and 3', () => {
  const p = initial()
  assert.equal(p.turn, 'red')
  assert.equal(p.check, false)
  assert.equal(p.board.filter(Boolean).length, 32)
  assert.equal(p.board[0], 'r')
  assert.equal(p.board[89], 'R')
  assert.deepEqual(
    [1, 2, 3].map((d) => perft(p, d)),
    [44, 1920, 79666],
  )
})

test('invalid input, empty squares, wrong side, own captures and forged cached moves are rejected', () => {
  const p = initial()
  const invalid = [
    null,
    undefined,
    'h2e2',
    {},
    { from: 85 },
    { from: '54', to: 45 },
    { from: 54, to: 45.5 },
    { from: 54, to: NaN },
    { from: -1, to: 0 },
    { from: 81, to: 90 },
    { from: 81, to: 81 },
  ]
  for (const m of invalid) assert.throws(() => play(p, m))
  expectMoves(p, ['h2e2'], ['i9i8', 'a5a4', 'a0b0', 'a0a3', 'a3a1'])
  p.legalMoves.push(move('a0b0'))
  assert.throws(() => play(p, move('a0b0')))
})

test('move snapshots preserve earlier board and history and record capture + check', () => {
  const p = setup('Kf0 ke9 Ra1 ha9')
  const copy = structuredClone(p)
  const checked = play(p, move('a1a9'))
  assert.deepEqual(p, copy)
  assert.equal(checked.turn, 'black')
  assert.equal(checked.check, true)
  assert.deepEqual(checked.history, [{ ...move('a1a9'), piece: 'R', captured: 'h', check: true }])
  const resolved = play(checked, move('e9e8'))
  assert.equal(resolved.check, false)
  resolved.history[0].piece = 'C'
  assert.equal(checked.history[0].piece, 'R')
})

test('horses must have a clear leg, elephants a clear eye and stay on their side', () => {
  const p = setup('Kd0 ke9 He4 Pf4 Pe5')
  expectMoves(p, ['e4c3', 'e4c5', 'e4d2', 'e4f2'], ['e4g5', 'e4g3', 'e4d6', 'e4f6', 'e4d3'])
  expectMoves(setup('Kd0 ke9 Ec0 Rd1 Ee4'), ['c0a2'], ['c0e2', 'e4c6', 'e4g6'])
  expectMoves(setup('Kd0 ke9 ee5 Pa6', 'black'), ['e5c7'], ['e5g3'])
})

test('palace limits apply to both generals and advisors', () => {
  expectMoves(setup('Kd2 ke9 Ae1 Pa4'), ['d2d1', 'e1f2', 'e1d0'], ['d2d3', 'd2c2', 'e1e2', 'e1g3'])
  expectMoves(setup('Kd0 kf7 ae8 Pa4', 'black'), ['f7f8', 'e8d9'], ['f7g7', 'f7f6', 'e8e7'])
})

test('pawns only move forward until crossing the river, never backwards or around edges', () => {
  const p = setup('Kd0 ke9 Pa4 Pe5 Pi9')
  expectMoves(p, ['a4a5', 'e5d5', 'e5f5', 'e5e6', 'i9h9'], ['a4b4', 'a4i5', 'e5e4', 'i9i8', 'i9a8'])
  expectMoves(setup('Kd0 ke9 pa5 pc4', 'black'), ['a5a4', 'c4b4', 'c4c3'], ['a5b5', 'c4c5'])
})

test('a cannon jumps one screen only on capture, a rook never jumps', () => {
  const p = setup('Kd0 ke9 Ca2 Pa4 ha7 ra8 cb2 Ri0 Pi3 pi6')
  expectMoves(p, ['a2a3', 'a2a7', 'i0i2'], ['a2b2', 'a2a5', 'a2a8', 'i0i6', 'i0h1'])
})

test('flying generals and pins, including moves that uncover a horse or cannon check', () => {
  expectMoves(setup('Ke0 ke9 Re5'), ['e5e8'], ['e5f5', 'e5e9'])
  expectMoves(setup('Kd0 ke9 Pa3'), ['d0d1'], ['d0e0'])
  expectMoves(setup('Ke0 kd9 re8 Re4'), ['e4e8'], ['e4d4'])
  expectMoves(setup('Ke0 kd9 hd2 Rd1'), ['d1d2'], ['d1c1'])
  expectMoves(setup('Ke0 kd9 ce8 pe6 Re4'), ['e4e5'], ['e4d4', 'e4e6'])
  const p = setup('Ke0 kd9 ce8 pe6 Ra3')
  assert.equal(p.check, true)
  expectMoves(p, ['a3e3'], ['a3a4'])
})

test('checkmate and stalemate are both losses for the side to move', () => {
  const mate = run(setup('Kd0 ke9 Ra8 Rb7'), 'b7b9')
  const stuck = run(setup('Kd0 ke9 Rf5 Rb7'), 'b7b8')
  assert.equal(mate.check, true)
  assert.equal(stuck.check, false)
  assert.deepEqual(mate.outcome, { reason: 'mate', winner: 'red' })
  assert.deepEqual(stuck.outcome, { reason: 'stalemate', winner: 'red' })
  for (const p of [mate, stuck]) {
    assert.deepEqual(p.legalMoves, [])
    assert.throws(() => play(p, move('e9d9')))
  }
})

test('no attacking material remains after last pawn is captured', () => {
  const p = run(setup('Kd0 ke9 pa2 Ec0 ae8'), 'c0a2')
  assert.deepEqual(p.outcome, { winner: null, reason: 'insufficient' })
})

test('threefold repetition, but not a second occurrence, draws', () => {
  const cycle = 'b0c2 b9c7 c2b0 c7b9'
  const twice = run(initial(), cycle)
  assert.equal(twice.outcome, null)
  const third = run(twice, cycle)
  assert.deepEqual(third.outcome, { winner: null, reason: 'repetition' })
  assert.deepEqual(third.legalMoves, [])
})

test('the unilateral perpetual checker loses on the third occurrence', () => {
  const p = run(setup('Kd0 ke9 Rf7'), 'f7e7 e9f9 e7f7 f9e9 f7e7 e9f9 e7f7 f9e9')
  assert.deepEqual(p.outcome, { winner: 'black', reason: 'perpetual-check' })
})

test('a newly threatened loose target must be the same physical piece throughout the cycle', () => {
  const chase = 'a7a8 b8b7 a8a7 b7b8 a7a8 b8b7 a8a7 b7b8'
  const lost = { winner: 'black', reason: 'perpetual-chase' }
  const draw = { winner: null, reason: 'repetition' }
  assert.deepEqual(run(setup('Kd0 ke9 Ra7 cb8'), chase).outcome, lost)
  assert.deepEqual(run(setup('Kd0 ke9 Ra7 cb8 rb9'), chase).outcome, draw)
  assert.deepEqual(run(setup('Kd0 ke9 Ra7 cb8 rb9 Ra9'), chase).outcome, lost)
  const alternate = 'a7a8 e9f9 a8a7 f9e9 a7a8 e9f9 a8a7 f9e9'
  assert.deepEqual(run(setup('Kd0 ke9 Ra7 cb8 cb7'), alternate).outcome, draw)
})

test('120 consecutive plies without capture draw, while a capture restarts the clock', () => {
  let p = initial()
  const visited = new Set()
  for (let i = 0; i < 119; i++) {
    assert.equal(p.outcome, null)
    visited.add(p.board.map((c) => c || '.').join(''))
    const moves = p.legalMoves.filter((m) => p.board[m.to] === null)
    let next
    for (let j = 0; j < moves.length; j++) {
      const n = play(p, moves[(i * 13 + j) % moves.length])
      if (!n.check && !visited.has(n.board.map((c) => c || '.').join(''))) {
        next = n
        break
      }
    }
    assert.ok(next, 'expected a quiet legal move on ply ' + (i + 1))
    p = next
  }
  assert.equal(p.outcome, null)
  assert.deepEqual(
    play(
      p,
      p.legalMoves.find((m) => !p.board[m.to]),
    ).outcome,
    { winner: null, reason: 'no-capture' },
  )
  assert.equal(
    play(
      p,
      p.legalMoves.find((m) => p.board[m.to]),
    ).outcome,
    null,
  )
})
