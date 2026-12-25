import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { boardArt, canvas, edgeHeight, faceHeight, faceWidth, pieceCodes, stoneArt, stoneShadow } from './art'

const W = 0.57,
  D = 0.63,
  H = 0.026
const pitch = 0.06
type Pen = CanvasRenderingContext2D
type Stone = { id: number; x: number; z: number; angle: number }

// ICCS files a–i, ranks 0–9 from Red. 中炮过河车对屏风马 after 18...卒１进１.
function position(): Stone[] {
  const squares = new Map<string, number>()
  for (const side of [0, 1]) {
    const set = (files: string, rank: number, ids: number[]) =>
      [...files].forEach((file, i) => squares.set(file + (side ? 9 - rank : rank), ids[i] + 7 * side))
    set('abcdefghi', 0, [0, 1, 2, 3, 4, 3, 2, 1, 0])
    set('bh', 2, [5, 5])
    set('acegi', 3, [6, 6, 6, 6, 6])
  }
  const moves = `
    h2e2 h9g7  h0g2 i9h9  i0h0 b9c7  c3c4 g6g5  h0h6 h7i7  h6g6 i7i8
    b0c2 d9e8  b2b4 i8g8  g6f6 g7h5  c4c5 c6c5  b4g4 c9e7  a0b0 a9b9
    b0b6 b7a7  b6b9 c7b9  e2e6 b9c7  g0e2 h9h7  e3e4 a6a5  c2e3 a5a4`
  for (const move of moves.trim().split(/\s+/)) {
    const from = move.slice(0, 2)
    squares.set(move.slice(2), squares.get(from)!)
    squares.delete(from)
  }
  return Array.from(squares, ([sq, id], n) => ({
    id,
    x: (sq.charCodeAt(0) - 101) * pitch + Math.sin(9 * n) * 0.0018,
    z: (4.5 - Number(sq[1])) * pitch + Math.cos(5 * n) * 0.0018,
    angle: (id >= 7 ? Math.PI : 0) + Math.sin(8 * n) * 0.16,
  }))
}

function varnish(pen: Pen, roughness: number) {
  const map = new THREE.CanvasTexture(pen.canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return new THREE.MeshStandardMaterial({ map, roughness, bumpMap: map, bumpScale: 0.00023 })
}

function slab(stones: Stone[]) {
  // One UV atlas holds the board and a narrow strip for the polished edges.
  const w = faceWidth,
    d = faceHeight,
    h = edgeHeight
  const pen = boardArt()
  // Bake the stationary pieces' contact shadows in board space.
  for (const { x, z } of stones) {
    stoneShadow(pen, w * (0.5 + x / W), d * (0.5 + z / D))
  }
  const shape = new RoundedBoxGeometry(W, H, D, 3, 0.004)
  const { position: p, uv } = shape.attributes
  for (const group of shape.groups) {
    const top = group.materialIndex === 2
    for (let i = group.start; i < group.start + group.count; i++) {
      const u = top ? p.getX(i) / W + 0.5 : uv.getX(i)
      const v = top ? d * (0.5 + p.getZ(i) / D) : d + 2 + (h - 4) * (0.5 - p.getY(i) / H)
      uv.setXY(i, u, 1 - v / (h + d))
    }
  }
  shape.clearGroups()
  shape.translate(0, H / 2, 0)
  return new THREE.Mesh(shape, varnish(pen, 0.52))
}

function stoneFinish() {
  return varnish(stoneArt(), 0.4)
}

function turnedStone({ id, x, z, angle }: Stone) {
  // Millimetres from the axis and base. Duplicate shoulder separates the UV islands.
  const profile = [
    [22.5, 0],
    [24.5, 0.7],
    [25.4, 2.1],
    [25.5, 4],
    [25.5, 13],
    [25.3, 14.5],
    [24.6, 15.6],
    [24.6, 15.6],
    [23.9, 16.4],
    [23, 16.8],
    [22.2, 16.7],
    [21.6, 16.25],
    [21, 16.7],
    [19, 16.8],
    [0, 16.8],
  ]
  const shape = new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    48,
  )
  const { position: p, uv } = shape.attributes
  for (let i = 0; i < p.count; i++) {
    if (i % profile.length < 7) {
      uv.setXY(i, 0.505 + uv.getX(i) * 0.49, 0.01 + p.getY(i) * 0.0147)
    } else {
      uv.setXY(
        i,
        ((id % 4) + 0.5 + p.getX(i) / 51.2) / 4,
        1 - (Math.floor(id / 4) + 0.5 + p.getZ(i) / 51.2) / 4,
      )
    }
  }
  return shape.scale(0.001, 0.001, 0.001).rotateY(angle).translate(x, H, z)
}

function contactShadow() {
  const pen = canvas(384, 420)
  pen.shadowColor = '#200903'
  pen.shadowBlur = 9
  pen.fillStyle = '#210d02'
  pen.fillRect(21, 21, 342, 378)
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.64, 0.7),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(pen.canvas),
      transparent: true,
      depthWrite: false,
      opacity: 0.88,
    }),
  )
  shadow.position.y = 0.0004
  shadow.rotation.x = -Math.PI / 2
  return shadow
}

export function createBoard(): THREE.Group {
  const board = new THREE.Group()
  const stones = position()
  const surface = slab(stones)
  const pieces = new THREE.Mesh(mergeGeometries(stones.map(turnedStone)), stoneFinish())
  surface.castShadow = surface.receiveShadow = true
  pieces.castShadow = pieces.receiveShadow = true
  board.add(surface, pieces, contactShadow())
  return board
}

const capacity = 32

export function createMatchBoard() {
  const group = new THREE.Group()
  const surface = slab([])
  const finish = stoneFinish()
  // A little reflected light keeps pigment and grain readable in the window shadows.
  finish.emissiveMap = finish.map
  finish.emissive.setRGB(0.22, 0.19, 0.16)
  surface.material.emissiveMap = surface.material.map
  surface.material.emissive.setRGB(0.12, 0.1, 0.08)

  // Allocate each of the fourteen turned forms once. Captures and restarts only
  // update the geometry references and transforms of the same 32 instances.
  const forms = Array.from(pieceCodes, (_, id) => turnedStone({ id, x: 0, z: 0, angle: 0 }))
  const pieces = new THREE.BatchedMesh(
    capacity,
    forms[0].attributes.position.count * forms.length,
    forms[0].index!.count * forms.length,
    finish,
  )
  const shapes = forms.map((form) => pieces.addGeometry(form))
  const slots = Array.from({ length: capacity }, () => pieces.addInstance(shapes[0]))
  pieces.sortObjects = false
  surface.castShadow = surface.receiveShadow = true
  pieces.castShadow = pieces.receiveShadow = true

  const pen = canvas(250, 250)
  stoneShadow(pen, 125, 125)
  const map = new THREE.CanvasTexture(pen.canvas)
  map.colorSpace = THREE.SRGBColorSpace
  const size = (250 * pitch) / 192
  const shadows = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2).translate(0, H + 0.0003, 0),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    capacity,
  )
  // The first position rendered may be an endgame. Bound every possible square.
  pieces.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, H, 0), Math.hypot(W, D) / 2)
  shadows.boundingSphere = pieces.boundingSphere.clone()
  group.add(surface, pieces, shadows, contactShadow())

  const matrix = new THREE.Matrix4()
  function update(board: (string | null)[], flipped: boolean) {
    let count = 0
    board.forEach((piece, square) => {
      if (!piece) return
      const index = flipped ? 89 - square : square
      matrix.makeTranslation(((index % 9) - 4) * pitch, 0, (Math.floor(index / 9) - 4.5) * pitch)
      const slot = slots[count]
      pieces.setGeometryIdAt(slot, shapes[pieceCodes.indexOf(piece)])
      pieces.setMatrixAt(slot, matrix)
      pieces.setVisibleAt(slot, true)
      shadows.setMatrixAt(count++, matrix)
    })
    for (let i = count; i < capacity; i++) pieces.setVisibleAt(slots[i], false)
    shadows.count = count
    shadows.instanceMatrix.needsUpdate = true
  }
  update([], false)
  return { group, update }
}
