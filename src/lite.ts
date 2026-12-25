import { boardArt, faceHeight, faceWidth, pieceCodes, stoneArt, stoneShadow } from './art'
import { setupGame } from './game'
import { boardStep } from './layout'
import type { Position } from './rules'
import { byId } from './settings'

// Avoid a GPU context, continuous redraws and full-size 3D texture allocations.
// Reuse the match controller, including its timers, worker validation and undo.
function start() {
  const canvas = byId('scene') as HTMLCanvasElement
  const pen = canvas.getContext('2d')!
  let board: HTMLCanvasElement | undefined,
    stones: HTMLCanvasElement | undefined
  let position: Position | null = null
  let flipped = false
  const camera = {
    near: true,
    settled: true,
    step: boardStep(innerWidth, innerHeight),
    setPlaying(active: boolean) {
      canvas.setAttribute('aria-label', active ? '中国象棋棋盘' : '暮光棋室窗景')
    },
  }
  document.body.classList.add('lite')
  byId('lite-tools').hidden = false
  if (location.hash !== '#fallback' && location.hash !== '#classic' && window.WebGL2RenderingContext) {
    const tryRoom = byId('try-room')
    tryRoom.hidden = false
    tryRoom.onclick = () => {
      location.hash = 'room'
      location.reload()
    }
  }

  // On a tall phone, drag across the room photograph to see the entire window.
  let pan = 50, origin = 0
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    origin = e.clientX
  }
  canvas.onpointermove = (e) => {
    if (!canvas.hasPointerCapture(e.pointerId)) return
    const extra = Math.max(1, innerHeight * 1.6 - innerWidth)
    pan = Math.max(0, Math.min(100, pan - ((e.clientX - origin) * 100) / extra))
    canvas.style.backgroundPosition = pan + '% 50%'
    origin = e.clientX
  }
  const sync = setupGame(camera, (p, rotate) => {
    position = p
    flipped = rotate
    requestAnimationFrame(render)
  })
  function render() {
    const step = boardStep(innerWidth, innerHeight)
    camera.step = step
    pen.clearRect(0, 0, canvas.width, canvas.height)
    if (position) {
      if (!board) board = boardArt(0.5).canvas
      if (!stones) stones = stoneArt(0.5).canvas
      const dpr = Math.min(devicePixelRatio, 2, Math.sqrt(1200000 / (innerWidth * innerHeight)))
      const w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr)
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      pen.fillStyle = 'rgba(22, 10, 4, 0.73)'
      pen.fillRect(0, 0, w, h)
      pen.save()
      pen.translate(w / 2, h / 2)
      const scale = (step * dpr) / 192
      pen.scale(scale, scale)
      pen.translate(-faceWidth / 2, -faceHeight / 2)
      pen.drawImage(board, 0, 0, board.width, faceHeight / 2, 0, 0, faceWidth, faceHeight)
      const glow = pen.createLinearGradient(0, 0, faceWidth, faceHeight)
      glow.addColorStop(0, 'rgba(255, 232, 165, 0.42)')
      glow.addColorStop(0.55, 'rgba(255, 216, 135, 0.09)')
      glow.addColorStop(1, 'rgba(82, 29, 4, 0.18)')
      pen.fillStyle = glow
      pen.fillRect(0, 0, faceWidth, faceHeight)
      position.board.forEach((piece, square) => {
        if (!piece) return
        const slot = flipped ? 89 - square : square
        const x = 144 + (slot % 9) * 192, y = 144 + Math.floor(slot / 9) * 192
        const id = pieceCodes.indexOf(piece)
        stoneShadow(pen, x + 9, y + 16)
        pen.beginPath()
        pen.arc(x, y + 6, 83, 0, 2 * Math.PI)
        pen.fillStyle = '#83451d'
        pen.fill()
        pen.save()
        pen.beginPath()
        pen.arc(x, y, 83, 0, 2 * Math.PI)
        pen.clip()
        pen.drawImage(stones!, (id % 4) * 128, Math.floor(id / 4) * 128, 128, 128, x - 83, y - 83, 166, 166)
        pen.restore()
      })
      pen.restore()
    }
    sync()
  }

  window.addEventListener('resize', render)
  // Font decoding must never hold up the first interactive screen.
  if (document.fonts) {
    document.fonts.load('36px Brush').then(() => {
      if (!board) return
      board = stones = undefined
      render()
    }, () => {})
  }
  camera.setPlaying(false)
  sync()
  byId('status').remove()
}

try {
  start()
} catch (error) {
  console.error(error)
  window.dispatchEvent(new Event('roomerror'))
}
