import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { cameraController } from '../src/camera.ts'

test('the approach prompt, overhead glide, touch grid and return work across orientations', () => {
  const previous = globalThis.window
  globalThis.window = new EventTarget()
  try {
    const canvas = Object.assign(new EventTarget(), { clientWidth: 390, clientHeight: 844 })
    const camera = new PerspectiveCamera(46, 390 / 844, 0.016, 42)
    const control = cameraController(camera, canvas, () => {})
    control.update(5)
    const home = camera.position.clone()
    assert.equal(control.near, false)
    control.setPlaying(true)
    assert.equal(control.update(0.55), true)
    assert.equal(control.settled, false)
    assert.ok(camera.position.x > 0 && camera.position.x < home.x)
    assert.equal(control.update(0.61), false)
    assert.equal(control.settled, true)
    for (const [w, h] of [
      [360, 740],
      [844, 390],
      [1366, 768],
      [1024, 768],
    ]) {
      canvas.clientWidth = w
      canvas.clientHeight = h
      camera.aspect = w / h
      control.update(0.017)
      for (const [col, row] of [
        [0, 0],
        [8, 9],
        [3, 6],
      ]) {
        const point = new Vector3((col - 4) * 0.06, 0.816, (row - 4.5) * 0.06).project(camera)
        assert.ok(Math.abs((point.x * w) / 2 - (col - 4) * control.step) < 1e-6)
        assert.ok(Math.abs((-point.y * h) / 2 - (row - 4.5) * control.step) < 1e-6)
        assert.ok(Math.abs(point.x) < 1 && Math.abs(point.y) < 1)
      }
    }
    control.setPlaying(false)
    canvas.clientWidth = 390
    canvas.clientHeight = 844
    camera.aspect = 390 / 844
    control.update(5)
    assert.ok(camera.position.distanceTo(home) < 1e-9)
  } finally {
    if (previous === undefined) delete globalThis.window
    else globalThis.window = previous
  }
})
