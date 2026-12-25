import { initial, play, type Move, type Outcome, type Position, type Side } from './rules.ts'
import type { runBot } from './bot'

export type Engine = { name: string; source: string | null }
export type Config = {
  players: Record<Side, Engine | null>
  botMs: number
  humanMs: number
}
type Forfeit = { winner: Side; reason: 'timeout' | 'illegal' | 'exception' }

// AbortController arrived in Chromium 66. A private event target is sufficient
// for the same cancellation contract on the earliest Android 8 WebViews.
function turnController() {
  if (typeof AbortController !== 'undefined') return new AbortController()
  const signal = Object.assign(document.createDocumentFragment(), { aborted: false })
  return {
    signal,
    abort() {
      signal.aborted = true
      signal.dispatchEvent(new Event('abort'))
    },
  }
}

// Own all mutable turn state here. Only a live turn may change the position;
// aborting before undo/restart also invalidates replies already in the message queue.
export class Match {
  readonly config: Config
  private readonly run: typeof runBot
  private readonly notify: () => void
  private readonly stack: Position[] = [initial()]
  private task: ReturnType<typeof turnController> | null = null
  private timer?: ReturnType<typeof setTimeout>
  private deadline = 0
  private remaining = 0
  private failure: Forfeit | null = null
  paused = true

  constructor(config: Config, run: typeof runBot, notify: () => void) {
    this.config = config
    this.run = run
    this.notify = notify
    this.remaining = this.budget
  }

  get current() {
    return this.stack[this.stack.length - 1]
  }
  get result(): Outcome | Forfeit | null {
    return this.failure ?? this.current.outcome
  }
  get engine() {
    return this.config.players[this.current.turn]
  }
  get auto() {
    return !!(this.config.players.red && this.config.players.black)
  }
  get flipped() {
    return !!this.config.players.red && !this.config.players.black
  }
  get budget() {
    return this.engine ? this.config.botMs : this.config.humanMs
  }
  get timeLeft() {
    return this.deadline ? Math.max(0, this.deadline - performance.now()) : this.remaining
  }
  get canUndo() {
    return this.undoIndex >= 0
  }

  private get undoIndex() {
    let index = this.stack.length - 2
    if (!this.auto) {
      // Undo one ply locally, or through the last human choice against a bot.
      while (index >= 0 && this.config.players[this.stack[index].turn]) index--
    }
    return index
  }

  private cancel() {
    clearTimeout(this.timer)
    this.task?.abort()
    this.task = null
    this.deadline = 0
  }

  pause() {
    if (this.paused || this.result) return
    this.remaining = Math.ceil(this.timeLeft)
    if (this.budget && !this.remaining) return this.forfeit('timeout')
    this.cancel()
    this.paused = true
    this.notify()
  }

  resume() {
    if (!this.paused || this.result) return
    this.paused = false
    this.beginTurn()
  }

  undo() {
    const index = this.undoIndex
    if (index < 0) return
    this.cancel()
    this.failure = null
    this.stack.length = index + 1
    this.remaining = this.budget
    if (this.auto) this.paused = true
    this.beginTurn()
  }

  private forfeit(reason: Forfeit['reason']) {
    this.remaining = reason === 'timeout' ? 0 : Math.ceil(this.timeLeft)
    this.cancel()
    this.failure = { winner: this.current.turn === 'red' ? 'black' : 'red', reason }
    this.notify()
  }

  private beginTurn() {
    if (!this.result && !this.paused) {
      if (this.engine) {
        const task = (this.task = turnController())
        const bot = this.engine
        this.timer = setTimeout(
          async () => {
            try {
              const move = await this.run(bot.source, this.current, this.remaining, task.signal, () => {
                if (task === this.task) this.deadline = performance.now() + this.remaining
              })
              if (task === this.task) this.commit(move)
            } catch (error) {
              if (task !== this.task) return
              const why = error instanceof Error ? error.message : 'exception'
              this.forfeit(why === 'illegal' || why === 'timeout' ? why : 'exception')
            }
          },
          this.auto ? 550 : 240,
        )
      } else if (this.remaining) {
        this.deadline = performance.now() + this.remaining
        this.timer = setTimeout(() => this.forfeit('timeout'), this.remaining)
      }
    }
    this.notify()
  }

  move(move: Move) {
    if (this.paused || this.result || this.engine) return false
    return this.commit(move)
  }

  private commit(move: Move) {
    if (this.deadline && !this.timeLeft) {
      this.forfeit('timeout')
      return false
    }
    let next: Position
    try {
      next = play(this.current, move)
    } catch {
      if (this.engine) this.forfeit('illegal')
      return false
    }
    this.cancel()
    this.stack.push(next)
    this.remaining = this.budget
    this.beginTurn()
    return true
  }
}
