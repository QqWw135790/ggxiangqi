// Arena v1 coordinates: 0 = a9 (Black's right rook), 89 = i0. Red is uppercase.
export type Side = 'red' | 'black'
export type Move = { from: number; to: number }
export type HistoryMove = Move & { piece: string; captured: string | null; check: boolean }
export type Outcome = {
  winner: Side | null
  reason:
    | 'mate'
    | 'stalemate'
    | 'perpetual-check'
    | 'perpetual-chase'
    | 'repetition'
    | 'no-capture'
    | 'insufficient'
}
type Board = (string | null)[]
export type Position = {
  board: Board
  turn: Side
  history: HistoryMove[]
  check: boolean
  legalMoves: Move[]
  outcome: Outcome | null
}

const opposite = (side: Side): Side => (side === 'red' ? 'black' : 'red')
const owner = (piece: string): Side => (piece === piece.toUpperCase() ? 'red' : 'black')
const rank = (square: number) => Math.floor(square / 9)
const crossed = (side: Side, square: number) => (side === 'red' ? square < 45 : square >= 45)

// Movement geometry only. Include flying generals here for attack detection,
// but never expose a general capture as a legal action.
function reaches(board: Board, piece: string, from: number, to: number): boolean {
  const side = owner(piece)
  const dx = (to % 9) - (from % 9),
    dy = rank(to) - rank(from)
  const x = Math.abs(dx),
    y = Math.abs(dy)
  const palace = to % 9 >= 3 && to % 9 <= 5 && (side === 'red' ? rank(to) >= 7 : rank(to) <= 2)
  const type = piece.toUpperCase()
  switch (type) {
    case 'A':
      return palace && x === 1 && y === 1
    case 'E':
      return x === 2 && y === 2 && !crossed(side, to) && !board[(to + from) / 2]
    case 'H':
      return x * y === 2 && !board[from + (x === 2 ? dx / 2 : (9 * dy) / 2)]
    case 'P':
      return (x === 0 && dy === (side === 'red' ? -1 : 1)) || (y === 0 && x === 1 && crossed(side, from))
    case 'K':
      if (x || board[to]?.toUpperCase() !== 'K') return palace && x + y === 1
  }

  if (x && y) return false
  const step = x ? Math.sign(dx) : 9 * Math.sign(dy)
  let screens = 0
  for (let i = from + step; i !== to; i += step) if (board[i]) screens++
  return screens === (type === 'C' && board[to] ? 1 : 0)
}

function inCheck(board: Board, side: Side): boolean {
  const king = board.indexOf(side === 'red' ? 'K' : 'k')
  return board.some((piece, from) => piece && owner(piece) !== side && reaches(board, piece, from, king))
}

function moved(board: Board, from: number, to: number): Board {
  const next = board.slice()
  next[to] = board[from]
  next[from] = null
  return next
}

function legal(board: Board, side: Side, from: number, to: number): boolean {
  const piece = board[from],
    victim = board[to]
  if (!piece || owner(piece) !== side || (victim && (owner(victim) === side || victim.toUpperCase() === 'K')))
    return false
  return reaches(board, piece, from, to) && !inCheck(moved(board, from, to), side)
}

function generate(board: Board, side: Side): Move[] {
  const moves: Move[] = []
  board.forEach((piece, from) => {
    if (!piece || owner(piece) !== side) return
    for (let to = 0; to < 90; to++) if (legal(board, side, from, to)) moves.push({ from, to })
  })
  return moves
}

function loose(board: Board, side: Side, from: number, target: number): boolean {
  const victim = board[target]
  if (!victim || owner(victim) === side || /[KP]/i.test(board[from]!)) return false
  if (victim.toUpperCase() === 'P' && !crossed(opposite(side), target)) return false
  if (!legal(board, side, from, target)) return false
  const after = moved(board, from, target)
  // Pinned defenders cannot protect the victim.
  return !after.some((piece, i) => piece && legal(after, opposite(side), i, target))
}

// Compare the entire interval between the first and third occurrences.
// A unilateral perpetual check takes precedence over a perpetual chase.
function repetition(board: Board, cycle: HistoryMove[]): Outcome {
  const draw: Outcome = { winner: null, reason: 'repetition' }
  const checks = { red: true, black: true }
  for (const m of cycle) if (!m.check) checks[owner(m.piece)] = false
  if (checks.red || checks.black) {
    if (checks.red === checks.black) return draw
    return { winner: checks.red ? 'black' : 'red', reason: 'perpetual-check' }
  }

  // Repeated layouts are identical. Start at the earlier one and track physical
  // pieces even when two same-colour horses, rooks, etc. swap places.
  const ids = board.map((_, square) => square)
  const chasing: Record<Side, number[]> = { red: ids.slice(), black: ids.slice() }
  for (const { from, to, piece, check } of cycle) {
    const side = owner(piece)
    const next = moved(board, from, to)
    if (!check) {
      chasing[side] = chasing[side].filter((id) => {
        const target = ids.indexOf(id)
        return target >= 0 && loose(next, side, to, target) && !loose(board, side, from, target)
      })
    }
    ids[to] = ids[from]
    ids[from] = -1
    board = next
  }
  if (!!chasing.red.length === !!chasing.black.length) return draw
  return { winner: chasing.red.length ? 'black' : 'red', reason: 'perpetual-chase' }
}

function drawRules(board: Board, history: HistoryMove[]): Outcome | null {
  const previous = board.slice()
  let occurrences = 1,
    quiet = 0,
    reversible = true
  for (let i = history.length - 1; i >= 0; i--) {
    const { piece, captured, from, to } = history[i]
    if (captured) break
    quiet++
    // Forward pawn moves end repetition searches but do not reset the 60-move clock.
    if (piece.toUpperCase() === 'P' && Math.abs(to - from) === 9) reversible = false
    if (!reversible) continue
    previous[from] = piece
    previous[to] = null
    if (quiet % 2 === 0 && previous.every((p, square) => p === board[square]) && ++occurrences === 3) {
      return repetition(board, history.slice(i))
    }
  }
  if (quiet >= 120) return { winner: null, reason: 'no-capture' }
  if (!board.some((piece) => piece && /[RHCP]/i.test(piece))) return { winner: null, reason: 'insufficient' }
  return null
}

export function position(board: Board, turn: Side, history: HistoryMove[] = []): Position {
  if (
    board.length !== 90 ||
    board.some((p) => p !== null && !/^[kaehrcp]$/i.test(p)) ||
    board.filter((p) => p === 'K').length !== 1 ||
    board.filter((p) => p === 'k').length !== 1
  ) {
    throw new Error('Invalid Xiangqi board')
  }
  const check = inCheck(board, turn)
  const moves = generate(board, turn)
  const outcome: Outcome | null = moves.length
    ? drawRules(board, history)
    : { winner: opposite(turn), reason: check ? 'mate' : 'stalemate' }
  return {
    board: board.slice(),
    turn,
    check,
    outcome,
    history: history.map((m) => ({ ...m })),
    legalMoves: outcome ? [] : moves,
  }
}

export function initial(): Position {
  const rows = [
    'rheakaehr',
    '.........',
    '.c.....c.',
    'p.p.p.p.p',
    '.........',
    '.........',
    'P.P.P.P.P',
    '.C.....C.',
    '.........',
    'RHEAKAEHR',
  ]
  return position(
    Array.from(rows.join(''), (p) => (p === '.' ? null : p)),
    'red',
  )
}

export function play(p: Position, move: unknown): Position {
  if (p.outcome) throw new Error('Game over')
  if (!move || typeof move !== 'object' || !('from' in move) || !('to' in move))
    throw new Error('Invalid move')
  const { from, to } = move
  const square = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 90
  if (!square(from) || !square(to) || !legal(p.board, p.turn, from, to)) throw new Error('Illegal move')
  const board = moved(p.board, from, to)
  const turn = opposite(p.turn)
  const record = { from, to, piece: p.board[from]!, captured: p.board[to], check: inCheck(board, turn) }
  return position(board, turn, [...p.history, record])
}
