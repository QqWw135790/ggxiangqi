// Xiangqi Arena Bot API v1. Prefer a capture, otherwise play any legal move.
export function chooseMove({ board, legalMoves }) {
  const captures = legalMoves.filter((move) => board[move.to] !== null)
  const choices = captures.length ? captures : legalMoves
  return choices[Math.floor(Math.random() * choices.length)]
}
