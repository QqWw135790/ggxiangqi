import { MathUtils, PerspectiveCamera } from 'three'

const { clamp, degToRad } = MathUtils
const pi = Math.PI
const presets = {
  window: { azimuth: 0.563, elevation: 0.472, radius: 1.267, look: 0, tilt: 0.111, fov: 46 },
  board: { azimuth: 0, elevation: pi / 2 - 0.001, radius: 0.985, look: 0, tilt: 0, fov: 46 },
  room: { azimuth: -0.37, elevation: 0.55, radius: 1.74, look: 0, tilt: 0.272, fov: 65 },
}
export type Preset = keyof typeof presets
type View = typeof presets.window
type Point = { x: number; y: number }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export function cameraController(
  camera: PerspectiveCamera,
  canvas: HTMLCanvasElement,
  invalidate: () => void,
) {
  const view: View = { ...presets.window }
  const goal: View = { ...view }
  const pointers = new Map<number, Point>()
  let transitioning = false
  let tap: (Point & { time: number }) | undefined
  let down: (Point & { time: number }) | undefined

  function preset(key: Preset) {
    Object.assign(goal, presets[key])
    // Return by the shortest arc, even after many complete turns.
    view.azimuth = goal.azimuth + wrap(view.azimuth - goal.azimuth)
    view.look = wrap(view.look)
    transitioning = true
    invalidate()
  }

  function update(dt: number) {
    const blend = 1 - Math.exp(-dt * (transitioning ? 7 : 17))
    let moving = false
    for (const k of Object.keys(view) as (keyof View)[]) {
      const delta = goal[k] - view[k]
      if (Math.abs(delta) > 0.00015) {
        view[k] += blend * delta
        moving = true
      } else view[k] = goal[k]
    }
    if (!moving) transitioning = false

    const { azimuth, elevation, radius, look, tilt, fov } = view
    const horizontal = radius * Math.cos(elevation)
    const yaw = azimuth + 0.18 * clamp((0.92 - camera.aspect) * 2.4, 0, 1) * Math.cos(elevation)
    const x = horizontal * Math.sin(yaw),
      z = horizontal * Math.cos(yaw)
    // Keep the eye inside the sill and above the chair backs. Smoothly lift
    // the lowest angles to keep the same board target at close range.
    const scale = Math.min(1, 0.69 / Math.max(0.001, -x))
    const y = Math.max(1.065, 0.815 + radius * Math.sin(elevation))
    const pitch = Math.atan2(y - 0.815, horizontal * scale) - tilt
    camera.position.set(x * scale, y, z * scale)
    camera.rotation.set(clamp(-pitch, -pi / 2 + 0.0001, 1.5), yaw + look, 0, 'YXZ')
    const portrait = (2 * Math.atan(0.413 / Math.max(0.38, camera.aspect)) * 180) / pi
    camera.fov = Math.min(96, Math.max(fov, portrait + Math.max(0, fov - 46) * 0.5))
    camera.updateProjectionMatrix()
    return moving
  }

  function move(dx: number, dy: number, looking: boolean) {
    const gain = degToRad(goal.fov) / canvas.clientHeight
    if (looking) {
      goal.look += dx * gain * 1.6
      goal.tilt = clamp(goal.tilt + dy * gain * 1.6, goal.elevation - pi / 2, goal.elevation + 1.45)
    } else {
      goal.azimuth -= dx * gain * 3
      goal.elevation = clamp(goal.elevation + dy * gain * 2, 0.155, pi / 2 - 0.001)
    }
    transitioning = false
    invalidate()
  }
  function zoom(multiplier: number) {
    goal.radius = clamp(goal.radius * multiplier, 0.37, 1.76)
    transitioning = false
    invalidate()
  }
  canvas.addEventListener('contextmenu', (e) => e.preventDefault())
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId)
    const point = { x: e.clientX, y: e.clientY }
    pointers.set(e.pointerId, point)
    down = pointers.size === 1 ? { ...point, time: e.timeStamp } : undefined
    if (pointers.size > 1) tap = undefined
  })
  canvas.addEventListener('pointermove', (e) => {
    const old = pointers.get(e.pointerId)
    if (!old) return
    const x = e.clientX,
      y = e.clientY
    if (down && Math.hypot(x - down.x, y - down.y) > 7) down = undefined
    if (pointers.size === 2) {
      const other = [...pointers.values()].find((p) => p !== old)!
      const before = Math.hypot(old.x - other.x, old.y - other.y)
      const after = Math.hypot(x - other.x, y - other.y)
      if (before > 5 && after > 5) zoom(before / after)
      move((x - old.x) / 2, (y - old.y) / 2, true)
    } else if (pointers.size === 1) {
      move(x - old.x, y - old.y, (e.buttons & 2) !== 0 || e.shiftKey)
    }
    pointers.set(e.pointerId, { x, y })
  })
  canvas.addEventListener('pointerup', (e) => {
    pointers.delete(e.pointerId)
    if (down && e.button === 0 && e.timeStamp - down.time < 300) {
      if (tap && e.timeStamp - tap.time < 390 && Math.hypot(tap.x - down.x, tap.y - down.y) < 26) {
        preset('window')
        tap = undefined
      } else tap = down
    } else tap = undefined
    down = undefined
  })
  canvas.addEventListener('lostpointercapture', (e) => pointers.delete(e.pointerId))
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 16 : 1), -180, 180) * 0.00135))
    },
    { passive: false },
  )
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey || document.querySelector('dialog[open]')) return
    const actions: Record<string, () => void> = {
      ArrowUp: () => move(0, 28, e.shiftKey),
      ArrowDown: () => move(0, -28, e.shiftKey),
      ArrowLeft: () => move(-36, 0, e.shiftKey),
      ArrowRight: () => move(36, 0, e.shiftKey),
      '=': () => zoom(0.9),
      '+': () => zoom(0.9),
      '-': () => zoom(1.1),
      '1': () => preset('window'),
      '2': () => preset('board'),
      '3': () => preset('room'),
      Home: () => preset('window'),
      r: () => preset('window'),
    }
    if (Object.hasOwn(actions, e.key)) {
      e.preventDefault()
      actions[e.key]()
    }
  })
  return { preset, update }
}
