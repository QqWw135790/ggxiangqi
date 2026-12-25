import { chooseMove } from './astra.js'
import type { BotReply, BotRequest } from '../bot'

const send = (message: BotReply) => self.postMessage(message)
self.onmessage = ({ data: { position } }: MessageEvent<BotRequest>) => {
  const deadline = performance.now() + position.timeLimitMs
  try {
    const move = chooseMove(position)
    if (performance.now() >= deadline) send({ type: 'error', error: 'timeout' })
    else if (move) send({ type: 'move', move })
    else send({ type: 'error', error: 'illegal' })
  } catch {
    send({ type: 'error', error: 'exception' })
  }
}
send({ type: 'ready' })
