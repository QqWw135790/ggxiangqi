import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const manager = new T.LoadingManager()
export const texturesReady = new Promise<void>((resolve, reject) => {
  manager.onLoad = resolve
  manager.onError = (url) => reject(new Error('Texture unavailable ' + url))
})
export const loader = new T.TextureLoader(manager)
function texture(name: string, color = true, repeat = 1) {
  const map = loader.load(`./${name}.webp`)
  if (color) map.colorSpace = T.SRGBColorSpace
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.repeat.setScalar(repeat)
  map.anisotropy = 8
  return map
}
export const matte = (color: number, roughness = 0.65) => new T.MeshStandardMaterial({ color, roughness })
export const timber = new T.MeshStandardMaterial({
  map: texture('wood_table_001'),
  normalMap: texture('wood_table_001_nor', false),
  color: 0xffebd7,
  roughness: 0.43,
  normalScale: new T.Vector2(0.4, 0.4),
})
export const lacquer = timber.clone()
lacquer.color.set(0xb48c75)
lacquer.roughness = 0.34
export const brass = new T.MeshStandardMaterial({ color: 0xce974d, metalness: 0.65, roughness: 0.39 })
export const walnut = new T.MeshStandardMaterial({
  map: texture('dark_wood'),
  normalMap: texture('dark_wood_nor', false),
  roughnessMap: texture('dark_wood_rough', false),
  normalScale: new T.Vector2(0.3, 0.3),
  color: 0xfff2d9,
  roughness: 1,
})
export const plaster = new T.MeshStandardMaterial({ map: texture('plastered_wall_02'), color: 0xf1dcc0 })
export const flooring = new T.MeshStandardMaterial({
  map: texture('brown_planks_03'),
  normalMap: texture('brown_planks_03_nor', false),
  color: 0xa47c64,
  roughness: 0.53,
})

// Bake dimensions into the UVs so narrow rails keep the same grain scale as wide boards.
export function box(
  parent: T.Object3D,
  material: T.Material,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  radius = 0,
) {
  const geo = radius ? new RoundedBoxGeometry(w, h, d, 1, radius) : new T.BoxGeometry(w, h, d).toNonIndexed()
  const uv = geo.attributes.uv
  const offset = (x * 13.47 + y * 11.36 + z * 9.45) % 1
  const scale = material === walnut ? 0.64 : material === flooring ? 0.55 : 0.87
  for (let i = 0; i < uv.count; ++i) {
    const side = Math.floor((i * 3) / uv.count)
    const a = side === 0 ? d : w,
      b = side === 1 ? d : h
    const u = uv.getX(i) * a * scale,
      v = uv.getY(i) * b * scale
    const flip = material === timber || material === lacquer ? a > b : false
    uv.setXY(i, (flip ? v : u) + offset, (flip ? u : v) + offset)
  }
  const mesh = new T.Mesh(geo, material)
  mesh.position.set(x, y, z)
  mesh.castShadow = mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}

// Only used on static, opaque geometry. Keep each spatial group independently cullable.
export function batch(root: T.Group) {
  root.updateMatrixWorld(true)
  const invert = root.matrixWorld.clone().invert()
  const groups = new Map<T.Material, T.BufferGeometry[]>()
  root.traverse((obj) => {
    if (!(obj instanceof T.Mesh) || obj.material.transparent) return
    const list = groups.get(obj.material) ?? []
    const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry
    list.push(g.applyMatrix4(new T.Matrix4().multiplyMatrices(invert, obj.matrixWorld)))
    groups.set(obj.material, list)
  })
  root.clear()
  groups.forEach((geos, mat) => {
    const mesh = new T.Mesh(mergeGeometries(geos), mat)
    mesh.castShadow = mesh.receiveShadow = true
    root.add(mesh)
  })
  return root
}

export function curve(parent: T.Object3D, material: T.Material, points: number[][], r: number) {
  const line = new T.CatmullRomCurve3(points.map(([x, y, z]) => new T.Vector3(x, y, z)))
  const geo = new T.TubeGeometry(line, points.length * 5, r, 10, false)
  const m = new T.Mesh(geo, material)
  parent.add(m)
  return m
}

export function softSpot() {
  const canvas = document.createElement('canvas')
  canvas.height = canvas.width = 128
  const ctx = canvas.getContext('2d')!
  const fade = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  for (const [a, b] of [
    [0, 1],
    [0.16, 0.8],
    [0.4, 0.35],
    [0.7, 0.07],
    [1, 0],
  ])
    fade.addColorStop(a, `rgba(255,255,255,${b})`)
  ctx.fillStyle = fade
  ctx.fillRect(0, 0, 128, 128)
  return new T.CanvasTexture(canvas)
}

const shade = softSpot()
export function contact(
  parent: T.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  opacity = 0.58,
) {
  const plane = new T.Mesh(
    new T.PlaneGeometry(w, d),
    new T.MeshBasicMaterial({ color: 0x140a05, map: shade, transparent: true, opacity, depthWrite: false }),
  )
  plane.rotation.x = -Math.PI / 2
  plane.position.set(x, y + 0.0004, z)
  parent.add(plane)
}

// Approximate the ambient occlusion of the recessed plaster panels. Direct
// light stays independent so the cast shadows retain their warm penumbra.
plaster.onBeforeCompile = (shader) => {
  shader.vertexShader =
    'varying vec3 panel;\n' +
    shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n panel = position;')
  shader.fragmentShader =
    'varying vec3 panel;\n' +
    shader.fragmentShader.replace(
      '#include <aomap_fragment>',
      `#include <aomap_fragment>
      float d = min(panel.y, abs(panel.y - 2.64));
      float edge = min(abs(panel.x + 1.01), abs(panel.x - 3.45));
      float side = min(abs(panel.z - 2.54),abs(panel.z + 2.24));
      float corner = max(edge,side);
      float ao = (.2 + .8*smoothstep(.25,1.5,panel.y))
               * (.6 + .4*smoothstep(.0,.58,d))
               * (.42 + .58*smoothstep(.0,.56,corner));
      reflectedLight.indirectDiffuse *= ao;
      reflectedLight.indirectSpecular *= ao;
    `,
    )
}
