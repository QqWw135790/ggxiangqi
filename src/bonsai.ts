import * as T from 'three'

type Knot = [x: number, y: number, z: number, radius: number]
const { cos, sin, PI } = Math
const tau = PI * 2
const V = T.Vector3
const color = (n: number) => new T.Color(n)

// The branches, foliage and ground cover each share one indexed mesh.
class Surface {
  positions: number[] = []
  colors: number[] = []
  indices: number[] = []

  vertex(v: T.Vector3, c: T.Color) {
    this.positions.push(v.x, v.y, v.z)
    this.colors.push(c.r, c.g, c.b)
    return this.positions.length / 3 - 1
  }

  joinRing(i: number, j: number, sides: number) {
    this.indices.push(i, j, i + sides, j, j + sides, i + sides)
  }

  mesh(parent: T.Group, material: T.Material) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geometry.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    geometry.setIndex(this.indices)
    geometry.computeVertexNormals()
    const piece = new T.Mesh(geometry, material)
    piece.castShadow = piece.receiveShadow = true
    parent.add(piece)
  }
}

export function createBonsai(): T.Group {
  const group = new T.Group()
  // Local millimetres. The long axis of the shallow pot runs along the sill.
  group.scale.setScalar(0.001)
  group.rotation.y = PI / 2
  let seed = 37481
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const jitter = (r: number) => (2 * random() - 1) * r
  const glaze = new Surface()
  const terrain = new Surface()
  const bark = new Surface()
  const foliage = new Surface()

  function pottery(x: number, z: number, depth: number, profile: [number, number, number][], n: number) {
    for (let k = 0; k < profile.length; k++) {
      const [r, y, hue] = profile[k]
      for (let j = 0; j < n; j++) {
        const a = (tau * j) / n
        const i = glaze.vertex(
          new V(x + r * sin(a), y, z + r * depth * cos(a)),
          color(hue).multiplyScalar(1 + jitter(0.08)),
        )
        if (k) glaze.joinRing(i - n, i - n + (j === n - 1 ? 1 - n : 1), n)
      }
    }
  }
  pottery(
    0,
    0,
    0.575,
    [
      [0, 8, 0x322421],
      [111, 8, 0x342b27],
      [116, 9, 0x543c32],
      [118, 12, 0x735a46],
      [117, 14, 0x38322f],
      [118, 16, 0x2f3f3d],
      [125, 23, 0x465952],
      [132, 41, 0x53645d],
      [132, 45, 0x35443e],
      [135, 47, 0x50382d],
      [140, 48, 0x865f42],
      [141, 51, 0x71533d],
      [139, 53, 0x9c7654],
      [132, 54, 0x785942],
      [129, 52, 0x54453c],
      [126, 42, 0x352a24],
    ],
    72,
  )
  for (const x of [-78, 78])
    for (const z of [-32, 32]) {
      pottery(
        x,
        z,
        0.75,
        [
          [0, 0, 0x302622],
          [15, 0, 0x372c26],
          [17, 2, 0x514339],
          [19, 9, 0x49392d],
        ],
        16,
      )
    }
  glaze.mesh(group, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.34 }))

  const poly = [0, 1, 2].map((d) => new T.IcosahedronGeometry(1, d).attributes.position)
  function stone(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    hue: number,
    detail: number,
    noise: number,
    lean = 0,
  ) {
    const p = poly[detail]
    const phase = random() * tau
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i),
        b = p.getY(i),
        c = p.getZ(i)
      const f = 1 + noise * sin(5 * a + phase + b * 3) * cos(6 * c + b)
      const position = new V(x + w * (a * f + b * lean), y + h * b * f, z + d * c * f)
      const tint = color(hue).multiplyScalar(0.77 + 0.37 * b + jitter(0.14))
      terrain.indices.push(terrain.vertex(position, tint))
    }
  }
  stone(0, 48, 0, 130, 17, 74, 0x483121, 2, 0.012)
  stone(78, 76, -17, 26, 52, 23, 0x817866, 2, 0.27, -0.48)
  stone(91, 59, -8, 19, 34, 22, 0x756b5a, 1, 0.24, -0.32)
  stone(58, 64, 4, 17, 21, 18, 0x998c77, 1, 0.3, -0.6)
  for (let i = 0; i < 96; i++) {
    const a = random() * tau,
      r = Math.sqrt(random()) * 0.88
    const x = 125 * r * sin(a),
      z = 69 * r * cos(a)
    const y = 48 + 16 * Math.sqrt(1 - r * r)
    const moss = i < 52
    const w = moss ? 10 + random() * 13 : 2 + random() * 6
    const hue = moss ? (random() > 0.4 ? 0x687635 : 0x929547) : 0x94816b
    stone(x, y, z, w, w * 0.45, w * 0.69, hue, moss ? 1 : 0, 0.24)
  }
  terrain.mesh(group, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 }))

  // Parallel transport keeps the ridges attached to the bark around tight bends.
  function branch(knots: Knot[], sides = 8, steps = 3) {
    const path = new T.CatmullRomCurve3(knots.map(([x, y, z]) => new V(x, y, z)))
    const axis = new V(0.12, 0.16, 1)
    const count = steps * (knots.length - 1)
    const phase = random() * tau
    for (let k = 0; k <= count; k++) {
      const t = k / count,
        p = path.getPoint(t),
        dir = path.getTangent(t)
      const knot = Math.min(Math.floor(k / steps), knots.length - 2)
      const r = T.MathUtils.lerp(knots[knot][3], knots[knot + 1][3], k / steps - knot)
      axis.projectOnPlane(dir).normalize()
      const across = new V().crossVectors(dir, axis)
      for (let j = 0; j < sides; j++) {
        const a = (tau * j) / sides + phase + 1.4 * t
        const ridge = sin(5 * a + t * 3) + 0.7 * sin(9 * a - t * 12)
        const radius = r * (1 + 0.08 * ridge + jitter(0.05))
        const q = p
          .clone()
          .addScaledVector(axis, cos(a) * radius)
          .addScaledVector(across, sin(a) * radius)
        const c = color(0x71513b).multiplyScalar(0.9 + 0.27 * ridge + jitter(0.26))
        const i = bark.vertex(q, c)
        if (k) bark.joinRing(i - sides, i - sides + (j === sides - 1 ? 1 - sides : 1), sides)
      }
    }
  }

  branch(
    [
      [-46, 58, 0, 32],
      [-45, 76, 2, 25],
      [-60, 105, -2, 21],
      [-55, 128, 0, 18],
      [-28, 145, 14, 15],
      [9, 153, 12, 13],
      [24, 171, 2, 12],
      [19, 195, -6, 11],
      [-9, 214, -5, 9],
      [-14, 232, 4, 8],
      [1, 250, 13, 7],
      [27, 261, 8, 5],
      [42, 279, -3, 4],
      [38, 297, -4, 2],
    ],
    23,
    5,
  )
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8 + jitter(0.21),
      x = 63 * cos(a),
      z = 48 * sin(a)
    branch([
      [-47, 86, 0, 11],
      [-44 + 0.5 * x, 72, z * 0.47, 9],
      [-44 + 0.76 * x + jitter(6), 67, z * 0.72, 6],
      [-44 + x, 55, z, 1],
    ])
  }

  // Each tuft is a fan of needles with dark bases and fresh tips. The inclination
  // varies across a fan, leaving a broken silhouette against the evening sky.
  function tuft(p: T.Vector3, dx: number, dz: number, light: number) {
    const green = color(0x759447)
      .lerp(color(0xb4b65a), random() ** 3)
      .multiplyScalar(light)
    const root = color(0x1b412a).multiplyScalar(light)
    for (let i = 0; i < 18; i++) {
      const a = i * 2.4 + jitter(0.4)
      const up = 0.05 + random() * 1.65
      const d = new V(cos(a) + dx, up, sin(a) + dz).normalize()
      const side = new V(jitter(1), jitter(1), jitter(1)).cross(d).setLength(0.74 + random() * 0.57)
      const base = p.clone().addScaledVector(d, jitter(1.4))
      const left = foliage.vertex(base.clone().sub(side), root)
      const right = foliage.vertex(base.clone().add(side), root)
      const tip = foliage.vertex(base.addScaledVector(d, 12 + random() * 11), green)
      foliage.indices.push(left, right, tip)
    }
  }

  // One hand-shaped scaffold supports several irregular whorls of new shoots.
  function pad(knots: Knot[], width: number, depth: number, rise: number, drift: number) {
    branch(knots)
    const [x, y, z] = knots[knots.length - 1]
    const sprays = Math.round((width * depth) / 160) + 5
    for (let j = 0; j < sprays; j++) {
      const a = j * 2.4 + jitter(0.23),
        r = Math.sqrt((j + 0.5) / sprays) * (1 + jitter(0.14))
      const u = r * cos(a),
        v = r * sin(a)
      const px = x + width * u + drift,
        pz = z + depth * v
      const py = y + 5 + rise * (1 - r * r) + jitter(5) - u * drift * 0.34
      branch(
        [
          [x, y, z, 1.75],
          [(x + px) / 2, (y + py) / 2 - 3, (z + pz) / 2, 1.2],
          [px, py, pz, 0.6],
        ],
        4,
        1,
      )
      for (let k = 0; k < 8; k++) {
        const angle = k * 2.4 + jitter(0.46)
        const q = new V(px + 11 * cos(angle), py + 2 + jitter(5), pz + 10 * sin(angle))
        branch(
          [
            [px, py, pz, 0.92],
            [q.x, q.y, q.z, 0.36],
          ],
          3,
          1,
        )
        tuft(q, u * 0.39 + 0.18, v * 0.42, 0.78 + jitter(0.22) + 0.26 * (1 - r))
      }
    }
  }

  pad(
    [
      [-54, 128, 0, 12],
      [-84, 133, -4, 9],
      [-109, 123, 1, 6],
      [-138, 117, 14, 4],
      [-155, 120, 19, 2],
    ],
    43,
    32,
    13,
    -5,
  )
  pad(
    [
      [-85, 132, -4, 7],
      [-99, 148, -20, 5],
      [-110, 156, -26, 2],
    ],
    40,
    32,
    15,
    -6,
  )
  pad(
    [
      [17, 163, 6, 10],
      [49, 168, -5, 8],
      [83, 158, -12, 6],
      [110, 150, -7, 4],
      [135, 144, 3, 3],
      [165, 147, 7, 2],
    ],
    38,
    34,
    16,
    7,
  )
  pad(
    [
      [48, 167, -6, 6],
      [79, 182, -30, 4],
      [112, 190, -41, 2],
    ],
    45,
    37,
    14,
    9,
  )
  pad(
    [
      [18, 194, -6, 7],
      [39, 188, 26, 5],
      [59, 194, 52, 2],
    ],
    37,
    30,
    15,
    5,
  )
  pad(
    [
      [-8, 213, -5, 7],
      [-36, 212, -24, 5],
      [-64, 208, -31, 3],
      [-78, 210, -43, 2],
    ],
    49,
    38,
    16,
    -4,
  )
  pad(
    [
      [1, 250, 13, 6],
      [-22, 247, 30, 4],
      [-40, 245, 39, 2],
    ],
    33,
    29,
    12,
    -3,
  )
  pad(
    [
      [24, 259, 8, 5],
      [53, 250, 7, 4],
      [83, 245, 11, 3],
      [100, 246, 14, 2],
    ],
    44,
    36,
    12,
    7,
  )
  pad(
    [
      [36, 268, 3, 4],
      [31, 282, -4, 3],
      [38, 296, -4, 2],
    ],
    60,
    46,
    19,
    7,
  )
  bark.mesh(group, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, side: T.DoubleSide }))
  foliage.mesh(
    group,
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, emissive: 0x0c1906 }),
  )

  const alpha = new Uint8Array(64 * 64 * 4)
  for (let i = 0; i < alpha.length; i += 4) {
    const d = Math.hypot((((i / 4) % 64) - 31.5) / 32, (Math.floor(i / 256) - 31.5) / 32)
    alpha[i + 3] = 192 * (1 - T.MathUtils.smoothstep(d, 0.49, 1))
  }
  const shade = new T.DataTexture(alpha, 64, 64)
  shade.magFilter = shade.minFilter = T.LinearFilter
  shade.needsUpdate = true
  const contact = new T.Mesh(
    new T.PlaneGeometry(311, 184),
    new T.MeshBasicMaterial({
      map: shade,
      transparent: true,
      depthWrite: false,
    }),
  )
  contact.rotation.x = -PI / 2
  contact.position.y = 0.35
  group.add(contact)
  return group
}
