import * as T from 'three'
import { setupGame } from './game'
import { createBoard, createMatchBoard } from './board'
import { createBonsai } from './bonsai'
import { cameraController } from './camera'
import { createFurnishings } from './furnish'
import { setupHud } from './hud'
import { lightRoom } from './light'
import { texturesReady } from './materials'
import { createRoom, tabletop } from './room'
import { createTea } from './tea'

async function start() {
  const canvas = document.querySelector('canvas')!
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.toneMapping = T.ACESFilmicToneMapping
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(46, innerWidth / innerHeight, 0.016, 42)
  const mobile = matchMedia('(pointer:coarse)').matches
  const reduced = matchMedia('(prefers-reduced-motion:reduce)')
  const gl = renderer.getContext()
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  const software =
    !!info && /SwiftShader|llvmpipe|Software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
  const lighting = lightRoom(scene, renderer, mobile)
  await Promise.all([document.fonts.load('36px Brush'), texturesReady])
  const tea = createTea(),
    board = createBoard(),
    pine = createBonsai()
  board.position.y = tabletop
  tea.group.position.set(0.49, tabletop, -0.12)
  pine.position.set(-0.959, 0.799, -0.008)
  scene.add(board, tea.group, pine, createRoom(), createFurnishings())

  let last = 0,
    pending = false,
    idleTimer = 0
  const controller = cameraController(camera, canvas, request)
  let live: ReturnType<typeof createMatchBoard> | undefined
  const syncGame = setupGame(controller, (position, flipped) => {
    if (!live) {
      live = createMatchBoard()
      live.group.position.y = tabletop
      scene.add(live.group)
    }
    board.visible = !position
    live.group.visible = !!position
    if (position) live.update(position.board, flipped)
    renderer.shadowMap.needsUpdate = true
    request()
  })
  function request() {
    if (!pending) {
      clearTimeout(idleTimer)
      pending = true
      requestAnimationFrame(frame)
    }
  }
  function resize() {
    camera.aspect = innerWidth / innerHeight
    const pixelBudget = mobile ? 1_500_000 : 3_000_000
    renderer.setPixelRatio(
      Math.min(mobile ? 1.6 : 2, devicePixelRatio, Math.sqrt(pixelBudget / (innerWidth * innerHeight))),
    )
    renderer.setSize(innerWidth, innerHeight, false)
    request()
  }
  function frame(ms: number) {
    pending = false
    const dt = Math.max(0, (ms - last) / 1000)
    last = ms
    const still = reduced.matches || software
    const moving = controller.update(still ? 5 : Math.min(dt, 0.12))
    lighting(still ? 0 : ms / 1000)
    tea.update(still ? 0 : ms / 1000)
    renderer.render(scene, camera)
    syncGame()
    if (!still) {
      if (moving) request()
      else idleTimer = window.setTimeout(request, mobile ? 44 : 26)
    }
  }
  window.addEventListener('resize', resize)
  reduced.addEventListener('change', request)
  canvas.addEventListener('webglcontextrestored', () => {
    renderer.shadowMap.needsUpdate = true
    request()
  })
  resize()
  if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(scene, camera)
  await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  setupHud(controller.preset, mobile)
  document.querySelector('#status')!.remove()
}
start().catch((error) => {
  console.error(error)
  const status = document.querySelector('#status')!
  status.classList.add('error')
  status.textContent = '无法载入棋室，请检查网络并使用支持 WebGL 2 的浏览器。'
})
