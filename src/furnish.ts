import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

type Paint = CanvasRenderingContext2D
type Point = [number, number, number]
const { PI, cos, sin } = Math

function texture(w: number, h: number, draw: (c: Paint) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function calligraphy(c: Paint, text: string, x: number, y: number, size: number) {
  c.fillStyle = '#302922'
  c.textAlign = 'center'
  c.font = size + 'px Brush, "Noto Serif CJK SC", serif'
  for (const ch of text) {
    c.fillText(ch, x, y)
    y += size * 1.12
  }
  c.fillStyle = '#ac4028'
  c.fillRect(x - size * 0.3, y - size * 0.55, size * 0.6, size * 0.6)
  c.fillStyle = '#dfb891'
  c.font = size * 0.5 + 'px Brush, serif'
  c.fillText('静', x, y - size * 0.08)
}

function landscape(c: Paint, random: () => number) {
  c.fillStyle = '#dfd3b8'
  c.fillRect(0, 0, 512, 896)
  c.fillStyle = '#c37652'
  c.beginPath()
  c.arc(153, 309, 36, 0, PI * 2)
  c.fill()
  // Layered ink washes. The ridges dissolve into the unpainted river below.
  for (let i = 0; i < 5; i++) {
    const horizon = 503 + i * 96
    const ink = ['#bbb4a4', '#999282', '#73766e', '#50554d', '#313b34'][i]
    const g = c.createLinearGradient(0, horizon - 240, 0, horizon)
    g.addColorStop(0, ink)
    g.addColorStop(1, '#dfd3b8')
    c.fillStyle = g
    let drift = 0
    for (let x = 0; x < 512; x++) {
      drift = 0.92 * drift + (random() - 0.5) * 7
      const distance = x - [352, 466, -10, 512, -55][i]
      const height = (405 - 28 * i) * Math.exp((-distance * distance) / 48000)
      const y = horizon - height * (1 + 0.1 * sin(x * 0.064 + i) + 0.05 * sin(x * 0.14)) + drift
      c.fillRect(x, y, 1, Math.max(0, horizon - y))
      c.fillStyle = ink + '48'
      for (let j = 0; j < 6; j++) {
        c.fillRect(x, y + random() * height * 0.46, 1, random() * 24)
      }
      c.fillStyle = g
    }
  }
  c.fillStyle = '#51483977'
  for (let j = 0; j < 310; j++) c.fillRect(random() * 512, 687 + random() * 180, random() * 37, 1)
  for (let i = 0; i < 11; i++) {
    const x = random() * 144
    const h = 64 + random() * 176
    const base = 748 + 0.63 * x
    c.fillStyle = '#272c2b'
    c.fillRect(x, base - h, 3, h)
    for (let j = 0; j < 240; j++) {
      const t = random()
      const offset = (random() - 0.5) * (t * 60 + 10)
      c.fillStyle = '#252d29aa'
      c.fillRect(x + offset, base - h + Math.floor(t * 10) * h * 0.07 + random() * 10, 7, 3)
    }
  }
  c.fillStyle = '#362e24'
  c.beginPath()
  c.moveTo(247, 743)
  c.quadraticCurveTo(279, 759, 331, 742)
  c.quadraticCurveTo(286, 777, 247, 743)
  c.fill()
  c.fillRect(309, 725, 4, 23)
  c.fillRect(305, 727, 12, 3)
  calligraphy(c, '山居秋暝', 79, 94, 38)
  calligraphy(c, '王维', 38, 154, 21)
}

function bamboo(c: Paint, ink: string, random: () => number) {
  c.fillStyle = '#e6dfce'
  c.fillRect(0, 0, 512, 512)
  c.fillStyle = c.strokeStyle = ink
  for (let i = 0; i < 5; i++) {
    c.globalAlpha = 0.42 + i * 0.13
    c.save()
    c.translate(i * 102 + 48, 525)
    c.rotate((random() - 0.5) * 0.55)
    for (let j = 0; j < 7; j++) {
      c.fillRect(-5, -90, 10, 87)
      c.fillRect(-7, -91, 14, 3)
      c.translate(0, -90)
      c.rotate(random() * 0.1 - 0.05)
      const end = (random() > 0.5 ? 1 : -1) * 82
      c.beginPath()
      c.moveTo(0, 0)
      c.quadraticCurveTo(end * 0.75, -56, end, -55)
      c.lineWidth = 2
      c.stroke()
      for (let k = 0; k < 9; k++) {
        c.save()
        const t = 0.3 + random() * 0.7
        c.translate(t * end, -55 * t)
        c.rotate(Math.sign(end) * (0.7 + random() * 1.5))
        c.beginPath()
        c.moveTo(0, 0)
        c.quadraticCurveTo(-9, -23, 4, -51)
        c.quadraticCurveTo(7, -23, 0, 0)
        c.fill()
        c.restore()
      }
    }
    c.restore()
  }
  c.globalAlpha = 1
}

export function createFurnishings(): T.Group {
  const root = new T.Group()
  let seed = 412
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const oak = 0x643c28,
    dark = 0x442215,
    edge = 0x875237,
    gold = 0xb78a4d,
    white = 0xffffff
  const wood = new T.MeshStandardMaterial({
    roughness: 0.42,
    map: texture(256, 128, (c) => {
      c.fillStyle = '#ebebeb'
      c.fillRect(0, 0, 256, 128)
      for (let i = 0; i < 320; i++) {
        c.strokeStyle = random() < 0.65 ? '#371c0c28' : '#ffffff55'
        const y = random() * 128
        c.beginPath()
        c.moveTo(0, y)
        c.bezierCurveTo(92, y + sin(y * 0.3) * 5, 150, y - 3, 256, y)
        c.lineWidth = random() * 1.4
        c.stroke()
      }
    }),
  })
  const plain = new T.MeshStandardMaterial({ roughness: 0.86 })
  const brass = new T.MeshStandardMaterial({ roughness: 0.38, metalness: 0.68 })
  const ceramic = new T.MeshStandardMaterial({ roughness: 0.22 })
  const china = new T.MeshStandardMaterial({
    roughness: 0.23,
    map: texture(512, 512, (c) => {
      bamboo(c, '#1c3c69', random)
      c.fillStyle = '#163561'
      for (const y of [33, 40, 46, 105, 110, 422, 429, 454]) c.fillRect(0, y, 512, 4)
    }),
  })
  const shade = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    opacity: 0.74,
    map: texture(64, 64, (c) => {
      const fade = c.createRadialGradient(32, 32, 0, 32, 32, 32)
      fade.addColorStop(0, '#000')
      fade.addColorStop(0.35, '#0008')
      fade.addColorStop(1, '#0000')
      c.fillStyle = fade
      c.fillRect(0, 0, 64, 64)
    }),
  })

  // Batch repeated joinery, foliage, books and contact shadows across both walls.
  const batches = new Map<T.Material, Map<T.BufferGeometry, { matrix: T.Matrix4; tint: number }[]>>()
  const wall = new T.Matrix4().makeTranslation(0, 0, -2.3)
  const up = new T.Vector3(0, 1, 0)
  const flat = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -PI / 2)
  const turn = (angle: number) => new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), angle)
  const add = (
    geo: T.BufferGeometry,
    mat: T.Material,
    tint: number,
    x: number,
    y: number,
    z: number,
    w = 1,
    h = 1,
    d = 1,
    rotation = new T.Quaternion(),
  ) => {
    const matrix = new T.Matrix4()
      .compose(new T.Vector3(x, y, z), rotation, new T.Vector3(w, h, d))
      .premultiply(wall)
    if (!batches.has(mat)) batches.set(mat, new Map())
    const sets = batches.get(mat)!
    if (!sets.has(geo)) sets.set(geo, [])
    sets.get(geo)!.push({ matrix, tint })
  }
  const rounded = new RoundedBoxGeometry(1, 1, 1, 1, 0.043)
  const sheet = new T.PlaneGeometry()
  const cube = new T.BoxGeometry()
  const stick = new T.CylinderGeometry(0.85, 1, 1, 10)
  const orb = new T.IcosahedronGeometry(1, 0)
  const hoop = new T.TorusGeometry(1, 0.105, 6, 32)
  const box = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint = oak,
    mat: T.Material = wood,
  ) => add(mat === wood ? rounded : cube, mat, tint, x, y, z, w, h, d)
  const shadow = (x: number, y: number, z: number, w: number, d: number) =>
    add(sheet, shade, 0x1b0c05, x, y + 0.001, z, w, d, 1, flat)
  const stem = (a: Point, b: Point, radius: number, tint: number, mat: T.Material = wood) => {
    const axis = new T.Vector3(...b).sub(new T.Vector3(...a))
    const middle = new T.Vector3(...a).addScaledVector(axis, 0.5)
    add(
      stick,
      mat,
      tint,
      middle.x,
      middle.y,
      middle.z,
      radius,
      axis.length(),
      radius,
      new T.Quaternion().setFromUnitVectors(up, axis.normalize()),
    )
  }
  const profile = (pairs: number[][]) =>
    new T.LatheGeometry(
      pairs.map(([r, y]) => new T.Vector2(r, y)),
      32,
    )
  const vase = profile([
    [0, 0],
    [0.38, 0],
    [0.41, 0.06],
    [0.55, 0.15],
    [0.68, 0.3],
    [0.74, 0.45],
    [0.68, 0.57],
    [0.52, 0.66],
    [0.31, 0.74],
    [0.27, 0.84],
    [0.3, 0.95],
    [0.38, 1],
    [0.29, 1],
    [0.23, 0.88],
    [0, 0.55],
  ])
  const bowl = profile([
    [0, 0],
    [0.35, 0],
    [0.39, 0.11],
    [0.74, 0.34],
    [0.97, 0.72],
    [1, 1],
    [0.94, 1],
    [0.81, 0.55],
    [0.51, 0.32],
    [0, 0.27],
  ])
  const pot = (x: number, y: number, z: number, h: number, tint: number, mat: T.Material = ceramic) => {
    shadow(x, y, z, h * 0.94, h * 0.8)
    add(vase, mat, tint, x, y, z, h * 0.45, h, h * 0.45)
  }

  // Plum blossom sprays rising from a blue-and-white porcelain vase.
  function blossoms(x: number, y: number, z: number) {
    const bud = (p: Point) => {
      const color = random() < 0.4 ? 0xffd3bc : 0xe89484
      const r = 0.006 + random() * 0.006
      for (let i = 0; i < 5; i++) {
        const a = (2 * PI * i) / 5
        add(
          orb,
          plain,
          color,
          p[0] + cos(a) * r,
          p[1] + sin(a) * r,
          p[2] + random() * 0.009,
          r * 0.97,
          r * 0.92,
          r * 0.6,
        )
      }
      add(orb, plain, 0xffc959, p[0], p[1], p[2] + 0.01, 0.004, 0.004, 0.004)
    }
    for (const [dx, dy, dz] of [
      [-0.31, 0.46, 0.04],
      [0.12, 0.51, -0.11],
      [0.49, 0.31, 0.05],
      [-0.17, 0.58, -0.06],
      [0.29, 0.16, 0.13],
    ]) {
      let last: Point = [x, y - 0.055, z]
      for (let i = 1; i <= 7; i++) {
        const t = i / 7
        const b: Point = [
          x + dx * t ** 1.4 + (random() - 0.5) * 0.04,
          y + dy * t + (random() - 0.5) * 0.04,
          z + dz * t,
        ]
        stem(last, b, 0.007 - 0.00073 * i, 0x40271e)
        last = b
        if (i < 3) continue
        const side: Point = [
          b[0] + (random() - 0.5) * 0.19,
          b[1] + 0.04 + random() * 0.08,
          b[2] + (random() - 0.5) * 0.13,
        ]
        stem(b, side, 0.0023, 0x51291d)
        bud(side)
        bud(b)
        bud([(side[0] + b[0]) / 2, (side[1] + b[1]) / 2, (side[2] + b[2]) / 2])
      }
    }
  }
  const covers = [0x2a3d49, 0x485053, 0x736554, 0x925442, 0x465a51, 0xb29265]
  function books(x: number, y: number, z: number, count: number) {
    shadow(x, y, z, 0.42, 0.32)
    for (let j = 0; j < count; j++) {
      const px = x + random() * 0.035 - 0.017
      const pz = z + random() * 0.021 - 0.01
      const tint = covers[Math.floor(random() * covers.length)]
      box(px, y + 0.013, pz, 0.257, 0.022, 0.164, 0xdac6a0, plain)
      box(px, y + 0.013, pz + 0.084, 0.264, 0.026, 0.006, tint, plain)
      for (const dy of [0.002, 0.024]) box(px, y + dy, pz, 0.265, 0.004, 0.174, tint, plain)
      for (const dx of [-0.104, -0.074, 0.074, 0.104])
        box(px + dx, y + 0.013, pz + 0.088, 0.002, 0.026, 0.003, 0xe0c796, plain)
      y += 0.026
    }
  }

  // Back wall is modelled in local coordinates with z measuring wall clearance.
  const scroll = new T.MeshStandardMaterial({ map: texture(512, 896, (c) => landscape(c, random)) })
  box(0.12, 1.825, 0.022, 0.84, 1.57, 0.018, 0x8b7754, plain)
  box(0.12, 1.825, 0.033, 0.736, 1.282, 0.005, 0xd6ba85, plain)
  add(sheet, scroll, white, 0.12, 1.825, 0.037, 0.705, 1.238)
  for (const y of [1.035, 2.615]) {
    stem([-0.328, y, 0.034], [0.568, y, 0.034], 0.018, dark)
    for (const x of [-0.325, 0.565]) box(x, y, 0.034, 0.02, 0.036, 0.036, gold, brass)
  }
  for (const x of [-0.21, 0.45]) stem([x, 2.62, 0.029], [0.12, 2.752, 0.02], 0.0024, dark)
  // Everted ends and carved brackets on the altar table.
  shadow(0.1, 0, 0.284, 2.24, 0.72)
  box(0.1, 0.827, 0.284, 1.98, 0.046, 0.472)
  box(0.1, 0.793, 0.284, 1.92, 0.022, 0.447, edge)
  box(0.1, 0.73, 0.284, 1.77, 0.121, 0.389, dark)
  for (const y of [0.701, 0.76]) box(0.1, y, 0.48, 1.69, 0.012, 0.014, edge)
  for (const sign of [-1, 1]) {
    const x = 0.1 + 0.775 * sign
    add(rounded, wood, oak, 0.1 + 0.965 * sign, 0.858, 0.284, 0.115, 0.05, 0.472, turn(sign * 0.32))
    for (const z of [0.131, 0.437]) {
      box(x, 0.347, z, 0.072, 0.694, 0.072)
      box(x, 0.042, z, 0.078, 0.024, 0.078, edge)
      box(x, 0.061, z, 0.079, 0.009, 0.079, dark)
      shadow(x, 0, z, 0.293, 0.259)
      add(rounded, wood, oak, x - sign * 0.091, 0.625, z, 0.054, 0.25, 0.05, turn(0.79 * sign))
    }
    for (const y of [0.19, 0.27, 0.665]) box(x, y, 0.284, 0.051, 0.042, 0.325, oak)
    box(x, 0.637, 0.284, 0.09, 0.046, 0.405, edge)
  }
  pot(-0.562, 0.85, 0.28, 0.308, white, china)
  blossoms(-0.562, 1.158, 0.28)
  books(0.59, 0.85, 0.28, 4)
  const bronze = 0x8e6541
  shadow(0.054, 0.85, 0.304, 0.35, 0.308)
  add(bowl, brass, bronze, 0.054, 0.866, 0.304, 0.107, 0.092, 0.107)
  for (const dx of [-0.056, 0.056]) {
    box(0.054 + dx, 0.871, 0.304, 0.017, 0.042, 0.053, bronze, brass)
    add(hoop, brass, bronze, 0.054 + 1.96 * dx, 0.956, 0.304, 0.022, 0.031, 0.022)
  }
  pot(0.873, 0.85, 0.216, 0.159, 0x809084)
  for (let k = 0; k < 6; k++) {
    const x = 0.873 + (random() - 0.5) * 0.127
    const y = 1.147 + random() * 0.103
    stem([0.873, 0.965, 0.216], [x, y, 0.216], 0.0048, 0xb9884a)
    stem([x, y, 0.216], [x, y + 0.026, 0.216], 0.006, 0x3e3021)
  }

  function sideboard(center: number) {
    shadow(center, 0, 0.254, 2.045, 0.636)
    for (const x of [center - 0.78, center + 0.78])
      for (const z of [0.125, 0.383]) {
        box(x, 0.09, z, 0.079, 0.18, 0.079, dark)
        shadow(x, 0, z, 0.228, 0.248)
      }
    box(center, 0.41, 0.248, 1.74, 0.532, 0.4, dark)
    box(center, 0.69, 0.248, 1.831, 0.046, 0.453)
    box(center, 0.655, 0.247, 1.796, 0.019, 0.436, edge)
    box(center, 0.15, 0.248, 1.761, 0.031, 0.416)
    for (let i = 0; i < 4; i++) {
      const x = center + 0.421 * (i - 1.5)
      box(x, 0.405, 0.452, 0.407, 0.463, 0.032, oak)
      box(x, 0.405, 0.471, 0.349, 0.395, 0.017, dark)
      box(x, 0.405, 0.478, 0.329, 0.376, 0.018, 0x693923)
      const knob = x + (i % 2 ? -1 : 1) * 0.146
      add(stick, brass, bronze, knob, 0.425, 0.49, 0.044, 0.007, 0.044, flat)
      add(orb, brass, gold, knob, 0.426, 0.498, 0.012, 0.012, 0.017)
      add(hoop, brass, gold, knob, 0.405, 0.506, 0.021, 0.027, 0.024)
    }
  }
  const center = 2.267
  sideboard(center)
  box(center, 1.452, 0.08, 1.74, 1.5, 0.04, 0x352117)
  for (const x of [center - 0.85, center + 0.85]) box(x, 1.452, 0.252, 0.044, 1.5, 0.403)
  for (let i = 0; i < 4; i++) {
    const y = 0.713 + 0.368 * i
    box(center, y + 0.352, 0.255, 1.74, 0.032, 0.41)
    const split = center + (i % 2 ? 1 : -1) * 0.265
    box(split, y + 0.168, 0.254, 0.029, 0.336, 0.391)
    books(split + (i % 2 ? 1 : -1) * 0.273, y, 0.3, 5 + i)
    const shelfX = split + (i % 2 ? -0.356 : 0.356)
    if (i === 0 || i === 3) pot(shelfX, y, 0.286, 0.257, i ? white : 0x79968c, i ? china : ceramic)
    else {
      shadow(shelfX, y, 0.286, 0.357, 0.31)
      add(bowl, ceramic, i === 1 ? 0xc8dbc6 : 0x47615a, shelfX, y, 0.286, 0.145, 0.102, 0.145)
    }
    let offset = 0.572
    for (let j = 0; j < 13; j++) {
      const width = 0.026 + 0.024 * random()
      if (offset + width > 1.076) break
      const x = split + (i % 2 ? -1 : 1) * (offset + width * 0.5)
      const h = 0.23 + 0.044 * sin(i * 3 + Math.floor(j / 4)) + random() * 0.017
      const z = 0.305 + random() * 0.014
      box(x, y + h * 0.5, z, width - 0.0015, h, 0.19, covers[(i + Math.floor(j / 3)) % 6], plain)
      box(x, y + h - 0.067, z + 0.096, width * 0.66, 0.082, 0.002, 0xdbcca1, plain)
      for (let k = 0; k < 4; k++)
        box(x, y + h - 0.042 - k * 0.015, z + 0.098, 0.007, 0.004, 0.001, dark, plain)
      offset += width
    }
  }
  box(center, 2.205, 0.253, 1.801, 0.047, 0.449, edge)
  box(center, 2.247, 0.252, 1.865, 0.043, 0.466)

  wall.makeRotationY(-PI / 2).setPosition(3.5, 0, 0.131)
  sideboard(0)
  books(-0.482, 0.713, 0.258, 5)
  pot(0.552, 0.713, 0.266, 0.328, 0x668373)
  pot(0.336, 0.713, 0.305, 0.213, 0xd7d6bd)
  const roundArt = new T.MeshStandardMaterial({ map: texture(512, 512, (c) => bamboo(c, '#334a3d', random)) })
  add(new T.CircleGeometry(0.555, 64), roundArt, white, 0, 1.657, 0.057)
  add(new T.TorusGeometry(0.556, 0.027, 8, 64), wood, dark, 0, 1.657, 0.048)
  add(new T.TorusGeometry(0.531, 0.005, 6, 64), brass, gold, 0, 1.657, 0.069)
  for (const sign of [-1, 1]) {
    const x = sign * 0.949
    box(x, 1.657, 0.034, 0.331, 1.54, 0.047, dark)
    const verse = new T.MeshStandardMaterial({
      map: texture(128, 768, (c) => {
        c.fillStyle = '#e2d4b2'
        c.fillRect(0, 0, 128, 768)
        calligraphy(c, sign > 0 ? '空山新雨后天气晚来秋' : '明月松间照清泉石上流', 64, 85, 60)
      }),
    })
    add(sheet, verse, white, x, 1.657, 0.059, 0.271, 1.462)
  }
  // Silk floor lantern, a warm accent opposite the window.
  const silk = new T.MeshStandardMaterial({ color: 0xedb872, emissive: 0xffa64f, emissiveIntensity: 1.5 })
  const lx = 1.693
  shadow(lx, 0, 0.418, 0.773, 0.681)
  for (const sign of [-1, 1]) {
    for (const z of [0.267, 0.569]) box(lx + sign * 0.151, 0.511, z, 0.031, 1.022, 0.031, dark)
    for (const z of [0.231, 0.605]) box(lx + sign * 0.187, 1.235, z, 0.021, 0.578, 0.021, dark)
  }
  for (const y of [0.164, 0.954, 1.522]) {
    box(lx, y, 0.418, 0.451, 0.043, 0.451, dark)
    box(lx, y + 0.026, 0.418, 0.428, 0.013, 0.428, edge)
  }
  box(lx, 1.241, 0.418, 0.366, 0.542, 0.366, white, silk)
  for (const y of [1.011, 1.063, 1.414, 1.466]) box(lx, y, 0.418, 0.384, 0.011, 0.384, dark)
  for (const [mat, sets] of batches) {
    for (const [geo, instances] of sets) {
      const mesh = new T.InstancedMesh(geo, mat, instances.length)
      instances.forEach(({ matrix, tint }, i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, new T.Color(tint))
      })
      mesh.castShadow = mesh.receiveShadow = mat !== shade && mat !== silk
      root.add(mesh)
    }
  }
  return root
}
