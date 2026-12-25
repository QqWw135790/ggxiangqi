import type { Move, Position } from './rules'

// The classic build omits QuickJS. Only the trusted built-in worker is allowed there.
export const supportsImports = !import.meta.env.CLASSIC && typeof WebAssembly !== 'undefined'
export const builtInName = 'gpt 6.2 astra'
export const maxSourceBytes = 2 * 1024 * 1024

// Xiangqi Arena Bot API v1. The side to move is always explicit, even for flipped views.
export type BotInput = Omit<Position, 'outcome'> & { version: 1; timeLimitMs: number }
export type BotRequest = { source: string | null; position: BotInput }
export type BotReply =
  | { type: 'ready' }
  | { type: 'move'; move: Move }
  | { type: 'error'; error: 'timeout' | 'illegal' | 'exception' }

export function runBot(
  source: string | null,
  position: Position,
  timeLimitMs: number,
  signal: EventTarget & { readonly aborted: boolean },
  onStart?: () => void,
): Promise<Move> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new Error('aborted'))
    if (
      !Number.isInteger(timeLimitMs) ||
      timeLimitMs <= 0 ||
      timeLimitMs > 60000 ||
      (source !== null && (!supportsImports || typeof source !== 'string' || source.length > maxSourceBytes))
    ) {
      return reject(new Error('exception'))
    }
    if (position.outcome || !position.legalMoves.length) return reject(new Error('illegal'))
    const { board, history, check, legalMoves, turn } = position
    const input: BotRequest = {
      source,
      position: { version: 1, board, history, check, legalMoves, turn, timeLimitMs },
    }
    let worker: Worker
    try {
      // Only the reviewed, bundled engine is native. No user-controlled Worker URLs.
      if (import.meta.env.CLASSIC) {
        worker = new Worker('./astra-classic.js')
      } else {
        worker =
          source === null
            ? new Worker(new URL('./bots/native.worker.ts', import.meta.url), { type: 'module' })
            : new Worker(new URL('./bots/sandbox.worker.ts', import.meta.url), { type: 'module' })
      }
    } catch {
      return reject(new Error('exception'))
    }

    const abort = () => finish('aborted')
    let started = false,
      done = false
    // Include a separate hard bound on fetching/starting the trusted wrapper.
    let timer = window.setTimeout(() => finish('timeout'), 15000)
    function finish(result: string | Move) {
      if (done) return
      done = true
      clearTimeout(timer)
      signal.removeEventListener('abort', abort)
      worker.terminate()
      if (typeof result === 'string') reject(new Error(result))
      else resolve(result)
    }
    signal.addEventListener('abort', abort, { once: true })
    worker.onerror = (e) => {
      e.preventDefault()
      finish('exception')
    }
    worker.onmessageerror = () => finish('exception')
    worker.onmessage = ({ data }: MessageEvent<BotReply>) => {
      if (done) return
      if (data.type === 'ready' && !started) {
        started = true
        clearTimeout(timer)
        timer = window.setTimeout(() => finish('timeout'), timeLimitMs)
        try {
          onStart?.()
          if (!signal.aborted) worker.postMessage(input)
        } catch {
          finish('exception')
        }
      } else if (data.type === 'move' && started) {
        const move = legalMoves.find((m) => m.from === data.move?.from && m.to === data.move?.to)
        finish(move ? { ...move } : 'illegal')
      } else finish(data.type === 'error' ? data.error : 'exception')
    }
  })
}
