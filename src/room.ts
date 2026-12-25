import * as T from 'three'
import {
  batch,
  box,
  brass,
  contact,
  curve,
  flooring,
  lacquer,
  matte,
  plaster,
  timber,
  walnut,
} from './materials'

export const tabletop = 0.78
const sides = [-1, 1]
const ebony = matte(0x24130d, 0.35)

function windowWall() {
  const wall = new T.Group()
  const x = -1.1
  box(wall, plaster, x, 0.38, 0.15, 0.09, 0.76, 4.9)
  box(wall, plaster, x, 2.72, 0.15, 0.09, 0.56, 4.9)
  box(wall, plaster, x, 1.61, -2, 0.09, 1.72, 0.6)
  box(wall, plaster, x, 1.61, 1.95, 0.09, 1.72, 1.3)
  // Deep sill and lintel, with three square-lattice bays.
  for (const y of [0.76, 2.44]) {
    box(wall, timber, -1.015, y, -0.2, 0.37, 0.078, 3.22, 0.009)
    box(wall, lacquer, -1.02, y + (y > 1 ? 0.06 : -0.06), -0.2, 0.23, 0.055, 3.14, 0.006)
  }
  for (let k = 0; k <= 3; k++) {
    const z = k - 1.7
    box(wall, lacquer, x, 1.6, z, 0.13, 1.68, 0.071, 0.004)
    for (const s of sides) box(wall, timber, x + 0.03, 1.6, z + s * 0.045, 0.079, 1.64, 0.018, 0.002)
  }
  for (const z of [-1.2, -0.2, 0.8]) {
    const rail = (y: number, dz: number, h: number, d: number) => {
      box(wall, timber, x + 0.014, y, z + dz, 0.042, h, d, 0.002)
    }
    for (const s of sides) {
      rail(1.6, s * 0.31, 1.61, 0.022)
      const y = 1.6 + s * 0.525
      rail(y, 0, 0.03, 0.94)
      rail(y + s * 0.17, 0, 0.018, 0.94)
      for (let n = -2; n <= 2; n++) rail(y + s * 0.147, n * 0.155, 0.29, 0.019)
      for (const v of sides) {
        rail(y - s * 0.122, v * 0.195, 0.018, 0.244)
        rail(y - s * 0.066, v * 0.083, 0.125, 0.018)
        rail(y - s * 0.216, v * 0.387, 0.018, 0.142)
        rail(y - s * 0.064, v * 0.39, 0.138, 0.016)
        rail(y - s * 0.127, v * 0.352, 0.016, 0.09)
        rail(y - s * 0.173, v * 0.315, 0.105, 0.016)
      }
    }
  }
  return batch(wall)
}

function architecture() {
  const g = new T.Group()
  box(g, flooring, 1.22, -0.055, 0.15, 4.8, 0.11, 5.1)
  box(g, timber, 1.22, 3.05, 0.15, 4.8, 0.1, 5.1)
  box(g, plaster, 3.55, 1.5, 0.15, 0.1, 3, 4.9)
  for (const z of [-2.35, 2.65]) box(g, plaster, 1.22, 1.5, z, 4.66, 3, 0.1)
  for (const z of [-2.24, -1.79, 1.41, 2.54]) {
    for (const x of [-1.01, 3.45]) box(g, timber, x, 1.5, z, 0.152, 3, 0.152, 0.015)
    box(g, timber, 1.22, 2.88, z, 4.54, 0.21, 0.155, 0.015)
  }
  for (let i = 0; i < 13; i++) box(g, lacquer, 1.22, 2.97, -2.18 + i * 0.38, 4.54, 0.085, 0.045)
  for (const y of [0.1, 0.24, 2.55, 2.72]) {
    const h = y === 0.1 ? 0.21 : y === 0.24 ? 0.045 : y === 2.55 ? 0.053 : 0.18
    for (const x of [-1.043, 3.49]) box(g, lacquer, x, y, 0.15, 0.067, h, 4.9, 0.006)
    for (const z of [-2.28, 2.58]) box(g, lacquer, 1.22, y, z, 4.55, h, 0.067, 0.006)
  }
  // Panelled double doors opposite the writing table.
  for (let n = 0; n < 4; n++) {
    const x = 0.25 + n * 0.62
    box(g, timber, x, 1.36, 2.55, 0.61, 2.53, 0.066, 0.008)
    box(g, ebony, x, 1.72, 2.505, 0.51, 1.41, 0.052)
    for (const dx of [-0.24, 0, 0.24]) box(g, timber, x + dx, 1.72, 2.475, 0.029, 1.4, 0.038, 0.003)
    for (const y of [1.04, 1.26, 2.15, 2.38]) box(g, timber, x, y, 2.47, 0.51, 0.03, 0.035, 0.003)
    for (const s of sides) {
      box(g, lacquer, x + s * 0.238, 0.585, 2.49, 0.026, 0.65, 0.036, 0.003)
      box(g, lacquer, x, 0.585 + s * 0.326, 2.49, 0.5, 0.026, 0.036, 0.003)
      for (const y of [1.15, 2.265]) box(g, timber, x + s * 0.119, y, 2.46, 0.02, 0.209, 0.039)
    }
    if (n === 1 || n === 2) {
      const px = x + (n === 1 ? 0.239 : -0.239)
      box(g, brass, px, 0.934, 2.489, 0.069, 0.132, 0.025, 0.009)
      const ring = new T.Mesh(new T.TorusGeometry(0.038, 0.005, 8, 24), brass)
      ring.position.set(px, 0.906, 2.46)
      ring.rotation.x = 0.25
      g.add(ring)
    }
  }
  return batch(g)
}

function table() {
  const g = new T.Group()
  // Framed, flush top, with a narrow brass thread in the ebony inlay.
  box(g, walnut, 0, 0.754, 0, 1.414, 0.052, 0.866, 0.0025)
  box(g, lacquer, 0, 0.719, 0, 1.536, 0.033, 0.987, 0.009)
  box(g, timber, 0, 0.677, 0, 1.47, 0.067, 0.93, 0.009)
  for (const s of sides) {
    box(g, walnut, 0, 0.754, s * 0.471, 1.56, 0.052, 0.076, 0.005)
    box(g, walnut, s * 0.743, 0.754, 0, 0.073, 0.052, 0.866, 0.004)
    box(g, ebony, 0, 0.7798, s * 0.449, 1.449, 0.0007, 0.005)
    box(g, ebony, s * 0.722, 0.7798, 0, 0.005, 0.0007, 0.898)
    box(g, brass, 0, 0.7803, s * 0.449, 1.446, 0.0005, 0.0016)
    box(g, brass, s * 0.722, 0.7803, 0, 0.0016, 0.0005, 0.898)
    for (const t of sides) {
      const x = 0.69 * s,
        z = 0.42 * t
      box(g, timber, x, 0.335, z, 0.091, 0.67, 0.091, 0.008)
      box(g, lacquer, x, 0.053, z, 0.096, 0.09, 0.096, 0.01)
      box(g, brass, x, 0.1, z, 0.092, 0.006, 0.092, 0.002)
      box(g, lacquer, x, 0.61, z, 0.102, 0.087, 0.102, 0.011)
      for (const a of [0, 1]) {
        const p = (f: number) => [x - f * s * (1 - a), 0.516 + f * 0.6, z - f * t * a]
        curve(g, timber, [p(0), p(0.09), p(0.21)], 0.018)
      }
    }
    box(g, lacquer, 0.69 * s, 0.604, 0, 0.048, 0.058, 0.854, 0.006)
    box(g, lacquer, 0, 0.604, 0.42 * s, 1.384, 0.058, 0.048, 0.006)
  }
  return batch(g)
}

function chair() {
  const g = new T.Group()
  box(g, timber, 0, 0.446, 0, 0.528, 0.04, 0.484, 0.008)
  box(g, lacquer, 0, 0.415, 0, 0.495, 0.035, 0.466, 0.005)
  box(g, walnut, 0, 0.466, 0, 0.445, 0.005, 0.404, 0.002)
  for (const s of sides) {
    for (const t of sides) box(g, timber, s * 0.217, 0.21, t * 0.197, 0.046, 0.42, 0.046, 0.006)
    box(g, timber, s * 0.217, 0.182, 0, 0.033, 0.032, 0.41, 0.006)
    box(g, timber, 0, 0.136, s * 0.197, 0.45, 0.044, 0.035, 0.006)
    curve(
      g,
      timber,
      [
        [s * 0.224, 0.46, -0.16],
        [s * 0.218, 0.659, -0.119],
        [s * 0.217, 0.69, -0.114],
      ],
      0.016,
    )
    curve(
      g,
      timber,
      [
        [s * 0.222, 0.454, 0.192],
        [s * 0.218, 0.7, 0.209],
        [s * 0.205, 0.915, 0.196],
      ],
      0.018,
    )
  }
  const rim = [
    [0.224, 0.68, -0.209],
    [0.248, 0.7, -0.16],
    [0.25, 0.81, 0.048],
    [0.214, 0.91, 0.185],
    [0.14, 0.95, 0.219],
  ]
  curve(g, timber, [...rim, [0, 0.959, 0.232], ...rim.map(([x, y, z]) => [-x, y, z]).reverse()], 0.023)
  for (const x of [-0.046, 0, 0.046])
    curve(
      g,
      timber,
      [
        [x, 0.46, 0.192],
        [x, 0.61, 0.168],
        [x, 0.848, 0.223],
        [x, 0.95, 0.225],
      ],
      0.018,
    )
  box(g, timber, 0, 0.82, 0.213, 0.156, 0.098, 0.037, 0.013)
  box(g, brass, 0, 0.82, 0.19, 0.059, 0.059, 0.01, 0.004).rotation.z = Math.PI / 4
  return batch(g)
}

export function createRoom() {
  const room = new T.Group()
  room.add(architecture(), windowWall(), table())
  contact(room, 0, 0, 0, 3.2, 2.5, 0.95)
  for (const s of sides) {
    const seat = chair()
    seat.position.set(s * 0.058, 0, s * 0.8)
    seat.rotation.y = (s === 1 ? 0 : Math.PI) + s * 0.13
    room.add(seat)
    contact(room, s * 0.058, 0, s * 0.8, 1.03, 0.92, 0.84)
    for (const t of sides) contact(room, s * 0.69, 0, t * 0.42, 0.4, 0.4, 0.95)
  }
  return room
}
