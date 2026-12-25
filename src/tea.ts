import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Profile = [radius: number, height: number, tint?: number][]

// Dimensions throughout the still life are in millimetres.
function turned(profile: Profile, segments = 56) {
  const geometry = new THREE.LatheGeometry(
    profile.map(([r, h]) => new THREE.Vector2(r, h)),
    segments,
  )
  if (profile.some((p) => p[2] !== undefined)) {
    const colors = profile.map(([, , tint]) => new THREE.Color(tint ?? 0xffffff))
    const attribute = new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count * 3), 3)
    for (let i = 0; i < attribute.count; i++) {
      const c = colors[i % profile.length]
      attribute.setXYZ(i, c.r, c.g, c.b)
    }
    geometry.setAttribute('color', attribute)
  }
  return geometry
}

function solid(parent: THREE.Object3D, geometry: THREE.BufferGeometry, material: THREE.Material) {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.castShadow = mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

function texture(size: number, sample: (x: number, y: number) => [number, number]) {
  const data = new Uint8ClampedArray(size * size * 4)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const [v, alpha] = sample(x / size, y / size)
      const i = (y * size + x) * 4
      data[i] = data[i + 1] = data[i + 2] = v
      data[i + 3] = alpha
    }
  const map = new THREE.DataTexture(new Uint8Array(data.buffer), size, size)
  map.generateMipmaps = true
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.needsUpdate = true
  return map
}

function contact(parent: THREE.Object3D, width: number, depth: number, y: number, rectangular = false) {
  const map = texture(128, (u, v) => {
    const x = Math.abs(2 * u - 1),
      z = Math.abs(2 * v - 1)
    const r = rectangular ? Math.hypot(Math.max(0, x - 0.79), Math.max(0, z - 0.76)) / 0.21 : Math.hypot(x, z)
    return [255, 200 * (1 - THREE.MathUtils.smoothstep(r, 0.24, 1))]
  })
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshBasicMaterial({ map, color: 0x160a06, transparent: true, depthWrite: false }),
  )
  shadow.rotation.x = -Math.PI / 2
  shadow.position.y = y + 0.25
  parent.add(shadow)
}

function tray(parent: THREE.Group, wood: THREE.Material, brass: THREE.Material) {
  const boards: THREE.BufferGeometry[] = []
  const inlay: THREE.BufferGeometry[] = []
  function plank(x: number, y: number, z: number, w: number, h: number, d: number, radius: number) {
    const g = new RoundedBoxGeometry(w, h, d, 1, radius).translate(x, y, z)
    const { position, uv } = g.attributes
    for (let i = 0; i < uv.count; i++) {
      const px = position.getX(i),
        pz = position.getZ(i)
      uv.setXY(i, (w > d ? px : pz) / 330, ((w > d ? pz : px) + position.getY(i) * 0.83) / 155)
    }
    boards.push(g)
  }
  for (const sign of [-1, 1]) {
    plank(124 * sign, 4, 0, 25, 8, 252, 2)
    plank(0, 21, sign * 137, 338, 27, 17, 2)
    plank(sign * 160.5, 21, 0, 17, 27, 257, 2)
    inlay.push(new THREE.BoxGeometry(334, 1.35, 0.7).translate(0, 25, sign * 145.5))
    inlay.push(new THREE.BoxGeometry(0.7, 1.35, 287).translate(sign * 169, 25, 0))
  }
  plank(0, 12, 0, 310, 8, 263, 1)
  for (let i = -8; i <= 8; i++) plank(i * 17.8, 26, 0, 15, 12, 256, 1.3)
  solid(parent, mergeGeometries(boards), wood)
  solid(parent, mergeGeometries(inlay), brass).castShadow = false
  contact(parent, 357, 335, 0, true)
}

function teapot(parent: THREE.Group, clay: THREE.Material) {
  const pot = new THREE.Group()
  pot.position.set(-10, 32, -38)
  pot.rotation.y = 0.32
  parent.add(pot)
  const body = turned(
    [
      [0, 2],
      [31, 2],
      [32, 0],
      [36, 0],
      [37, 1],
      [37, 4],
      [39, 5],
      [47, 8],
      [55, 13],
      [62, 21],
      [66, 30],
      [67, 38],
      [66, 47],
      [62.5, 55],
      [57, 62],
      [51, 67],
      [44, 71],
      [38, 74],
      [36, 76],
      [36, 79],
      [37, 80],
      [37, 81.5],
      [36, 82.2],
      [33, 82.2],
      [32, 81],
      [0, 81],
    ],
    80,
  )
  const lid = turned([
    [0, 81.7],
    [34, 81.7],
    [34, 82.9],
    [37.5, 83.3],
    [38, 84.7],
    [37.5, 86],
    [36, 86.8],
    [33, 87],
    [28, 89.6],
    [20, 92.5],
    [12, 94],
    [8, 94.4],
    [7, 95],
    [6.5, 97],
    [8, 99],
    [11, 101],
    [12, 104],
    [11, 107],
    [9, 109],
    [6, 110.5],
    [3, 111],
    [0, 111],
  ])
  const handleCurve = new THREE.CatmullRomCurve3(
    [
      [38, 63],
      [67, 74],
      [86, 78],
      [101, 73],
      [109, 60],
      [107, 45],
      [95, 29],
      [80, 20],
      [66, 19],
      [52, 24],
    ].map(([x, y]) => new THREE.Vector3(x, y, 0)),
  )
  const handle = new THREE.TubeGeometry(handleCurve, 48, 7.2, 16)

  // Tilt successive rings along the rising spout, then fold back into its bore.
  const rings = [
    [-45, 39, 21, 87],
    [-64, 41, 19, 75],
    [-75, 46, 15, 59],
    [-83, 53, 12.5, 44],
    [-89, 63, 10, 34],
    [-96, 74, 8, 37],
    [-103, 80, 7.7, 47],
    [-110, 84, 8.8, 54],
    [-111, 84.7, 8.7, 54],
    [-111.4, 85, 7.3, 54],
    [-111, 84.7, 6.1, 54],
    [-110, 84, 5.6, 54],
    [-103, 80, 4.9, 47],
    [-96, 74, 5.3, 37],
    [-89, 63, 7, 34],
    [-83, 53, 9, 44],
    [-75, 46, 11, 59],
    [-62, 41, 13, 75],
    [-52, 39, 14, 87],
  ]
  const spout = turned(
    rings.map(([, , r], i) => [r, i]),
    36,
  )
  const a = spout.attributes.position
  for (let i = 0; i < a.count; i++) {
    const [x, y, , angle] = rings[i % rings.length]
    const theta = THREE.MathUtils.degToRad(angle)
    a.setXY(i, x + a.getX(i) * Math.cos(theta), y + a.getX(i) * Math.sin(theta))
  }
  spout.computeVertexNormals()
  solid(pot, mergeGeometries([body, lid, handle, spout]), clay)
  contact(pot, 165, 165, 0)
}

// The billboards stay vertical and fade as the camera approaches an overhead view.
function steam(parent: THREE.Group, clock: { value: number }, phase: number) {
  const material = new THREE.ShaderMaterial({
    uniforms: { clock, phase: { value: phase } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      varying vec2 st;
      varying float visibility;
      void main() {
        st = uv;
        vec4 p = modelViewMatrix * vec4(0., position.y, 0., 1.);
        p.x += position.x * length(modelMatrix[0].xyz);
        visibility = 1. - smoothstep(.67, .97, abs(normalize(p.xyz).y));
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      uniform float clock, phase;
      varying vec2 st;
      varying float visibility;
      void main() {
        float y = st.y;
        float t = clock * .9 + phase;
        float x = st.x - .47 - y * (.15 + .09 * sin(t));
        x += (.018 + .07*y) * sin(13.*y - t*1.7) + .021*sin(24.*y - t*2.1);
        float d = x / (.08 + .12*y);
        float w = (x + .09*sin(8.*y - t)) / (.035 + .09*y);
        float density = (.16 * exp(-d*d) + .10 * exp(-w*w)) * (.8 + .2*sin(18.*y - t*2.));
        density *= smoothstep(0., .12, y) * (1. - smoothstep(.19, 1., y));
        gl_FragColor = vec4(1., .88, .69, density * visibility);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const mist = new THREE.Mesh(new THREE.PlaneGeometry(140, 172).translate(0, 86, 0), material)
  mist.position.y = 38
  parent.add(mist)
}

export function createTea(): { group: THREE.Group; update: (t: number) => void } {
  const group = new THREE.Group()
  group.scale.setScalar(0.001)
  const clock = { value: 0 }
  const grain = texture(512, (x, y) => {
    const s = 2 * Math.PI * y + 0.035 * Math.sin(6.28 * x + y * 13) + 0.011 * Math.cos(12.56 * x)
    return [
      176 + 25 * Math.sin(17 * s) + 16 * Math.sin(43 * s) + 20 * Math.cos(112 * s) + 28 * Math.random(),
      255,
    ]
  })
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping
  grain.anisotropy = 4
  const wood = new THREE.MeshStandardMaterial({
    color: 0x553323,
    map: grain,
    bumpMap: grain,
    bumpScale: 0.00018,
    roughness: 0.39,
  })
  const brass = new THREE.MeshStandardMaterial({ color: 0xc99753, metalness: 0.72, roughness: 0.37 })
  const grit = texture(256, () => [160 + Math.random() * 95, 255])
  const clay = new THREE.MeshStandardMaterial({
    color: 0x984629,
    map: grit,
    bumpMap: grit,
    bumpScale: 0.00012,
    roughness: 0.57,
  })
  const stand = new THREE.Group()
  stand.position.z = -90
  stand.rotation.y = -0.065
  group.add(stand)
  tray(stand, wood, brass)
  teapot(stand, clay)

  const saucer = new THREE.Group()
  saucer.position.set(-62, 0, 173)
  group.add(saucer)
  solid(
    saucer,
    turned([
      [0, 2],
      [37, 2],
      [38, 0],
      [42, 0],
      [43, 2],
      [44, 4],
      [54, 6],
      [63, 10],
      [65, 12],
      [64, 13.5],
      [62, 13.5],
      [54, 10],
      [43, 7.5],
      [30, 6],
      [0, 6],
    ]),
    wood,
  )
  solid(
    saucer,
    turned([
      [64.7, 11.4],
      [65.2, 12],
      [64.4, 13.2],
    ]),
    brass,
  ).castShadow = false
  contact(saucer, 156, 156, 0)

  const cup = turned([
    [0, 2, 0x779885],
    [15, 2, 0x779885],
    [16, 0, 0xb79d73],
    [19, 0, 0xb79d73],
    [19, 2, 0x658979],
    [18, 5, 0x659283],
    [19, 7, 0x699588],
    [25, 10, 0x7aab9c],
    [31, 15, 0x85b4a4],
    [35, 21, 0x90beac],
    [38, 29, 0x9bc8b1],
    [40, 38, 0xaad2b9],
    [41.5, 43, 0xb6d6b9],
    [42, 44.5, 0xc2d8bb],
    [41, 45.3, 0xe2ebce],
    [40, 45, 0xe3ebd2],
    [39.5, 44, 0xd7e7ce],
    [38, 39, 0xc6dfc8],
    [35, 27, 0xb6d6bf],
    [31, 20, 0xaccab4],
    [26, 15, 0x95bca8],
    [18, 11, 0x8cb6a0],
    [0, 10, 0x8cb6a0],
  ])
  const celadon = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.19 })
  const liquid = turned([
    [37.85, 38, 0x784016],
    [36.8, 37.25, 0xd08628],
    [33, 37.2, 0xad5a15],
    [26, 37.2, 0x883813],
    [0, 37.2, 0x6f260b],
  ])
  const tea = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.09 })
  function placeCup(base: THREE.Group, x: number, y: number, z: number, phase: number) {
    const vessel = new THREE.Group()
    vessel.position.set(x, y, z)
    base.add(vessel)
    solid(vessel, cup, celadon)
    solid(vessel, liquid, tea).castShadow = false
    contact(vessel, 94, 94, 0)
    steam(vessel, clock, phase)
  }
  placeCup(stand, 84, 32, 72, 0)
  placeCup(saucer, 0, 6, 0, 3.7)
  return {
    group,
    update: (t: number) => {
      clock.value = t
    },
  }
}
