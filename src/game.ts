import { Match, type Config } from './match'
import { runBot } from './bot'
import { byId, setupOptions } from './settings'
import type { cameraController } from './camera'
import type { Position } from './rules'

const colors = { red: '红方', black: '黑方' }
const reasons = {
  mate: '将死',
  stalemate: '困毙',
  'perpetual-check': '长将判负',
  'perpetual-chase': '长捉判负',
  repetition: '三次重复',
  'no-capture': '120 手未吃子',
  insufficient: '无进攻子力',
  timeout: '超时判负',
  illegal: 'Bot 非法落子',
  exception: 'Bot 运行异常',
}
const glyphs: Record<string, string> = {
  K: '帅',
  A: '仕',
  E: '相',
  H: '马',
  R: '车',
  C: '炮',
  P: '兵',
  k: '将',
  a: '士',
  e: '象',
  h: '马',
  r: '车',
  c: '炮',
  p: '卒',
}

export function setupGame(
  camera: Pick<ReturnType<typeof cameraController>, 'near' | 'step' | 'settled' | 'setPlaying'>,
  showBoard: (position: Position | null, flipped: boolean) => void,
) {
  const prompt = byId('play'),
    game = byId('game'),
    squares = byId('squares')
  const undo = byId('undo') as HTMLButtonElement
  const pause = byId('pause')
  const confirm = byId('confirm') as HTMLDialogElement
  let match: Match | null = null,
    rendered: Position | null = null
  let waiting = false,
    selected = -1,
    tick = 0
  let resumeAfterOptions: Match | null = null
  const options = setupOptions(
    (config) => confirmChange('重新开局', () => begin(config)),
    () => {
      resumeAfterOptions = match && !match.paused ? match : null
      match?.pause()
    },
    () => {
      if (match && resumeAfterOptions === match && !document.hidden) match.resume()
      resumeAfterOptions = null
      if (match) draw()
    },
  )

  // Intersections stay in screen space at the projected grid pitch. Board
  // orientation affects the UI only; engine coordinates never change.
  const cells = Array.from({ length: 90 }, (_, slot) => {
    const cell = document.createElement('button')
    cell.onclick = () => choose(match?.flipped ? 89 - slot : slot)
    squares.append(cell)
    return cell
  })
  function marks() {
    if (!match) return
    const { board, turn, history, check, legalMoves } = match.current
    const targets = options.showHints() ? legalMoves.filter((m) => m.from === selected).map((m) => m.to) : []
    const last = options.showLast() ? history[history.length - 1] : null
    for (let i = 0; i < 90; i++) {
      const cell = cells[match.flipped ? 89 - i : i],
        piece = board[i]
      const coord = String.fromCharCode(97 + (i % 9)) + (9 - Math.floor(i / 9))
      const name = piece ? (piece === piece.toUpperCase() ? '红' : '黑') + glyphs[piece] : '空位'
      cell.dataset.square = String(i)
      cell.setAttribute('aria-label', name + ' ' + coord)
      cell.setAttribute('aria-pressed', String(selected === i))
      cell.classList.toggle('legal', targets.includes(i))
      cell.classList.toggle('capture', targets.includes(i) && !!piece)
      cell.classList.toggle('last', last?.from === i || last?.to === i)
      cell.classList.toggle('check', check && piece === (turn === 'red' ? 'K' : 'k'))
    }
  }
  function choose(index: number) {
    if (!match || match.paused || match.result || match.engine || waiting) return
    const p = match.current
    if (p.legalMoves.some((m) => m.from === selected && m.to === index)) {
      const from = selected
      selected = -1
      match.move({ from, to: index })
      return
    }
    selected = index !== selected && p.legalMoves.some((m) => m.from === index) ? index : -1
    marks()
  }
  function clock() {
    if (!match) return
    byId('clock').textContent =
      match.result || !match.budget ? '' : (Math.ceil(match.timeLeft / 100) / 10).toFixed(1) + ' s'
  }
  function draw() {
    clearInterval(tick)
    if (!match) return
    const p = match.current,
      result = match.result
    if (rendered !== p) {
      selected = -1
      rendered = p
      showBoard(p, match.flipped)
    }
    marks()
    undo.disabled = !match.canUndo
    pause.hidden = !!result
    pause.textContent = match.paused ? '继续' : '暂停'
    byId('turn').dataset.side = result ? (result.winner ?? 'draw') : p.turn
    const player = match.engine?.name ?? '玩家'
    byId('headline').textContent = result
      ? (result.winner ? colors[result.winner] + '胜' : '和棋') + ' · ' + reasons[result.reason]
      : (match.paused ? '已暂停' : colors[p.turn] + (match.engine ? '思考中' : '走棋')) +
        (p.check ? ' · 将军' : '')
    byId('player').textContent = result
      ? '共 ' + p.history.length + ' 手'
      : '第 ' + (Math.floor(p.history.length / 2) + 1) + ' 回合 · ' + player
    game.dataset.ply = String(p.history.length)
    game.dataset.turn = p.turn
    clock()
    if (match.budget && !match.paused && !result) tick = window.setInterval(clock, 100)
  }
  function begin(config: Config) {
    match?.pause()
    if (options.dialog.open) options.dialog.close()
    document.body.classList.add('playing')
    prompt.hidden = true
    game.hidden = true
    waiting = true
    camera.setPlaying(true)
    match = new Match(config, runBot, draw)
    draw()
  }
  function leave() {
    match?.pause()
    match = null
    rendered = null
    waiting = false
    clearInterval(tick)
    game.hidden = true
    document.body.classList.remove('playing')
    camera.setPlaying(false)
    showBoard(null, false)
  }
  function confirmChange(action: string, accept: () => void) {
    if (!match || match.result || !match.current.history.length) return accept()
    const running = !match.paused
    match.pause()
    byId('confirm-title').textContent = action + '？'
    byId('proceed').textContent = action
    confirm.returnValue = ''
    confirm.onclose = () => {
      if (confirm.returnValue === 'yes') accept()
      else if (running && !document.hidden) match?.resume()
    }
    confirm.showModal()
  }
  byId('cancel').onclick = () => confirm.close('no')
  byId('proceed').onclick = () => confirm.close('yes')
  prompt.onclick = () => begin(options.config())
  pause.onclick = () => (match?.paused ? match.resume() : match?.pause())
  undo.onclick = () => match?.undo()
  byId('leave').onclick = () => confirmChange('离开棋桌', leave)
  byId('restart').onclick = () => confirmChange('重新开局', () => begin(options.config()))
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) match?.pause()
  })
  return () => {
    const hidden = !!match || !camera.near
    if (prompt.hidden !== hidden) prompt.hidden = hidden
    document.body.classList.toggle('near', !prompt.hidden)
    if (!match || !camera.settled) return
    if (squares.style.getPropertyValue('--step') !== camera.step + 'px')
      squares.style.setProperty('--step', camera.step + 'px')
    if (waiting) {
      waiting = false
      game.hidden = false
      if (!document.hidden && !options.dialog.open) match.resume()
    }
  }
}
