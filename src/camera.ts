import { MathUtils, PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three'

const { clamp, degToRad } = MathUtils
const pi = Math.PI
const presets = {
  window: { azimuth: 0.563, elevation: 0.472, radius: 1.267, look: 0, tilt: 0.111, fov: 46 },
  board: { azimuth: 0, elevation: pi / 2 - 0.001, radius: 0.985, look: 0, tilt: 0, fov: 46 },
  room: { azimuth: -0.37, elevation: 0.55, radius: 1.74, look: 0, tilt: 0.272, fov: 65 },
}
export type Preset = keyof typeof presets
const approach = { ...presets.window, azimuth: 0.25, elevation: 0.88, radius: 1.055, tilt: 0 }
const overhead = { ...presets.board, elevation: pi / 2 }
const center = new Vector3(0, 0.815, 0)
const boardTop = new Plane(new Vector3(0, 1, 0), -0.806)
const matchDistance = center.y + overhead.radius - 0.816
type View = typeof presets.window & { framing: number }
type Point = { x: number; y: number }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

export function cameraController(
  camera: PerspectiveCamera,
  canvas: HTMLCanvasElement,
  invalidate: () => void,
) {
  const view: View = { ...presets.window, framing: 0 }
  const goal: View = { ...view }
  const pointers = new Map<number, Point>()
  const projected = new Vector3()
  let transitioning = false
  let playing = false
  let near = false
  let step = 14
  let flight: { start: View; elapsed: number } | undefined
  let tap: (Point & { time: number }) | undefined
  let down: (Point & { time: number }) | undefined
  let tapTimer = 0
  const blocked = () => playing || !!document.querySelector('dialog[open]')

  function cancelTap() {
    clearTimeout(tapTimer)
    tap = undefined
  }

  function glide(target: typeof presets.window, timed = false) {
    cancelTap()
    Object.assign(goal, target, { framing: Number(playing) })
    // Return by the shortest arc, even after many complete turns.
    view.azimuth = goal.azimuth + wrap(view.azimuth - goal.azimuth)
    view.look = wrap(view.look)
    flight = timed ? { start: { ...view }, elapsed: 0 } : undefined
    transitioning = true
    invalidate()
  }

  function preset(key: Preset) {
    if (!blocked()) glide(presets[key])
  }

  function setPlaying(active: boolean) {
    if (active === playing) return
    playing = active
    down = undefined
    for (const id of pointers.keys()) {
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id)
    }
    pointers.clear()
    glide(active ? overhead : presets.window, true)
  }

  function update(dt: number) {
    if (flight) flight.elapsed += dt
    const start = flight?.start ?? view
    const blend = flight
      ? MathUtils.smootherstep(flight.elapsed, 0, 1.15)
      : 1 - Math.exp(-dt * (transitioning ? 7 : 17))
    let moving = false
    for (const k of Object.keys(view) as (keyof View)[]) {
      if (dt < 5 && blend < 1 && (flight || Math.abs(goal[k] - start[k]) > 0.00015)) {
        view[k] = MathUtils.lerp(start[k], goal[k], blend)
        moving = true
      } else view[k] = goal[k]
    }
    if (!moving) {
      transitioning = false
      flight = undefined
    }

    const { azimuth, elevation, radius, look, tilt, fov } = view
    const flat = elevation === pi / 2 ? 0 : Math.cos(elevation)
    const horizontal = radius * flat
    const yaw = azimuth + 0.18 * clamp((0.92 - camera.aspect) * 2.4, 0, 1) * flat
    const x = horizontal * Math.sin(yaw),
      z = horizontal * Math.cos(yaw)
    // Keep the eye inside the sill and above the chair backs. Smoothly lift
    // the lowest angles to keep the same board target at close range.
    const scale = Math.min(1, 0.69 / Math.max(0.001, -x))
    const y = Math.max(1.065, center.y + radius * Math.sin(elevation))
    const pitch = Math.atan2(y - center.y, horizontal * scale) - tilt
    camera.position.set(x * scale, y, z * scale)
    camera.rotation.set(clamp(-pitch, -pi / 2, 1.5), yaw + look, 0, 'YXZ')
    const portrait = (2 * Math.atan(0.413 / Math.max(0.38, camera.aspect)) * 180) / pi
    const roomFov = Math.min(96, Math.max(fov, portrait + Math.max(0, fov - 46) * 0.5))
    // Fit the 3D grid to the same CSS-pixel pitch as the interactive targets.
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    const wide = w / h >= 1.35
    step = Math.max(14, Math.min((w - (wide ? 220 : 16)) / 9.6, (h - (wide ? 30 : 156)) / 10.6))
    const matchFov = MathUtils.radToDeg(2 * Math.atan((0.03 * h) / (step * matchDistance)))
    camera.fov = MathUtils.lerp(roomFov, matchFov, view.framing)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    projected.copy(center).project(camera)
    near =
      camera.position.distanceTo(center) < 1.16 &&
      Math.abs(projected.x) <= 0.78 &&
      Math.abs(projected.y) <= 0.8 &&
      Math.abs(projected.z) <= 1
    return moving
  }

  function hitsBoard(x: number, y: number) {
    const rect = canvas.getBoundingClientRect()
    const ndc = new Vector2((2 * (x - rect.left)) / rect.width - 1, 1 - (2 * (y - rect.top)) / rect.height)
    const raycaster = new Raycaster()
    raycaster.setFromCamera(ndc, camera)
    const hit = raycaster.ray.intersectPlane(boardTop, new Vector3())
    return hit && Math.abs(hit.x) <= 0.285 && Math.abs(hit.z) <= 0.315
  }

  function move(dx: number, dy: number, looking: boolean) {
    flight = undefined
    if (!pointers.size) cancelTap()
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
    flight = undefined
    cancelTap()
    goal.radius = clamp(goal.radius * multiplier, 0.37, 1.76)
    transitioning = false
    invalidate()
  }
  canvas.addEventListener('contextmenu', (e) => {
    if (!blocked()) e.preventDefault()
  })
  canvas.addEventListener('pointerdown', (e) => {
    if (blocked()) return
    clearTimeout(tapTimer)
    canvas.setPointerCapture(e.pointerId)
    const point = { x: e.clientX, y: e.clientY }
    pointers.set(e.pointerId, point)
    down = pointers.size === 1 ? { ...point, time: e.timeStamp } : undefined
    if (pointers.size > 1) tap = undefined
  })
  canvas.addEventListener('pointermove', (e) => {
    const old = pointers.get(e.pointerId)
    if (!old || blocked()) return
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
    if (!pointers.delete(e.pointerId)) return
    if (!blocked() && down && e.button === 0 && e.timeStamp - down.time < 300) {
      if (tap && e.timeStamp - tap.time < 390 && Math.hypot(tap.x - down.x, tap.y - down.y) < 26) {
        preset('window')
      } else {
        tap = down
        // Give a second tap priority over approaching the board.
        if (hitsBoard(e.clientX, e.clientY)) {
          tapTimer = window.setTimeout(() => {
            if (!blocked()) glide(approach)
          }, 390)
        }
      }
    } else tap = undefined
    down = undefined
  })
  canvas.addEventListener('lostpointercapture', (e) => pointers.delete(e.pointerId))
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (blocked()) return
      e.preventDefault()
      zoom(Math.exp(clamp(e.deltaY * (e.deltaMode ? 16 : 1), -180, 180) * 0.00135))
    },
    { passive: false },
  )
  window.addEventListener('keydown', (e) => {
    if (e.altKey || e.metaKey || e.ctrlKey || blocked()) return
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
  return {
    preset,
    update,
    setPlaying,
    get near() {
      return !playing && near
    },
    get settled() {
      return playing && !flight
    },
    get step() {
      return step
    },
  }
}
