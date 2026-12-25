// The WebGL materials and Canvas 2D renderer share one set of artwork.
// Board intersections are 192 units apart in a 1824 x 2016 top face.
export const pieceCodes = 'RHEAKCPrheakcp'
export const faceWidth = 1824,
  faceHeight = 2016,
  edgeHeight = 84
const glyphs = '车马相仕帅炮兵车马象士将炮卒'
const font = '"Brush", "Noto Serif CJK SC", serif'
type Pen = CanvasRenderingContext2D

export function canvas(width: number, height: number) {
  const surface = document.createElement('canvas')
  surface.width = width
  surface.height = height
  return surface.getContext('2d')!
}

// Fine curling fibres over broad, translucent bands of maple heartwood.
function maple(pen: Pen, w: number, h: number, base: string) {
  let seed = w
  const random = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296
  pen.fillStyle = base
  pen.fillRect(0, 0, w, h)
  pen.save()
  for (let i = 0; i < h * 1.1; i++) {
    const y = random() * (h + 60) - 30
    pen.lineWidth = random() ** 7 * 30 + 0.6
    pen.globalAlpha = (0.04 + random() * 0.11) / Math.sqrt(pen.lineWidth)
    pen.strokeStyle = random() < 0.5 ? '#ffffbd' : '#572201'
    pen.beginPath()
    for (let x = -30; x < w + 30; x += 26) {
      const wave = Math.sin(x / 218 + y / 100) + Math.sin(x / 112 - y / 152) * 0.3
      pen.lineTo(x, y + wave * 18 + random() * 1.2)
    }
    pen.stroke()
  }
  pen.globalAlpha = 0.12
  pen.fillStyle = '#572201'
  for (let i = 0; i < (w * h) / 290; i++) {
    pen.fillRect(random() * w, random() * h, random() * 8 + 1, random() + 0.4)
  }
  pen.restore()
}

function line(pen: Pen, x: number, y: number, a: number, b: number) {
  pen.moveTo(x, y)
  pen.lineTo(a, b)
}

function drawGrid(pen: Pen) {
  // Local coordinates are intersections. Near and far palaces share the same grid.
  pen.save()
  pen.translate(144, 144)
  pen.scale(192, 192)
  pen.lineWidth = 0.021
  pen.strokeStyle = '#46210e'
  pen.strokeRect(-0.087, -0.087, 8.174, 9.174)
  pen.lineWidth = 0.031
  pen.strokeRect(0, 0, 8, 9)
  pen.beginPath()
  for (let y = 1; y < 9; y++) line(pen, 0, y, 8, y)
  for (let x = 1; x < 8; x++) {
    line(pen, x, 0, x, 4)
    line(pen, x, 5, x, 9)
  }
  for (const y of [0, 7]) {
    line(pen, 3, y, 5, y + 2)
    line(pen, 5, y, 3, y + 2)
  }
  pen.lineWidth = 0.022
  pen.stroke()
  pen.beginPath()
  for (const y of [2, 3, 6, 7]) {
    for (const x of y === 2 || y === 7 ? [1, 7] : [0, 2, 4, 6, 8]) {
      for (const u of [-1, 1])
        for (const v of [-1, 1]) {
          if (x + u < 0 || x + u > 8) continue
          line(pen, x + u * 0.2, y + v * 0.065, x + u * 0.065, y + v * 0.065)
          pen.lineTo(x + u * 0.065, y + v * 0.2)
        }
    }
  }
  pen.stroke()
  pen.restore()
  pen.fillStyle = '#4d240d'
  pen.textAlign = 'center'
  pen.font = '151px ' + font
  const river = [1.4, 2.6, 5.4, 6.6]
  river.forEach((file, i) => pen.fillText('楚河汉界'[i], 144 + file * 192, 1061))
}

export function stoneShadow(pen: Pen, a: number, b: number) {
  const shade = pen.createRadialGradient(a, b, 66, a, b, 125)
  shade.addColorStop(0, 'rgba(36,11,0,0.92)')
  shade.addColorStop(0.25, 'rgba(44,12,1,0.57)')
  shade.addColorStop(0.56, 'rgba(44,12,1,0.12)')
  shade.addColorStop(1, 'rgba(46,13,1,0)')
  pen.fillStyle = shade
  pen.fillRect(a - 125, b - 125, 250, 250)
}

export function boardArt(scale = 1) {
  const w = faceWidth,
    d = faceHeight,
    h = edgeHeight
  const pen = canvas(w * scale, (d + h) * scale)
  pen.scale(scale, scale)
  maple(pen, w, d + h, '#d9a564')
  pen.fillStyle = 'rgba(76,26,5,0.6)'
  pen.fillRect(0, d, w, h)
  for (const offset of [22, 53]) {
    pen.fillStyle = '#592605'
    pen.fillRect(0, d + offset, w, 6)
    pen.fillStyle = '#d59752'
    pen.fillRect(0, d + offset + 1, w, 2)
  }
  // Contrasting walnut frame with mitred corners and fine boxwood stringing.
  for (const [inset, width, color] of [
    [26, 52, 'rgba(80,25,5,.78)'],
    [18, 3, '#eabb72'],
    [40, 2, '#c48d52'],
    [52, 6, '#602909'],
    [59, 3, '#ffda8b'],
    [63, 2, '#864a20'],
  ] as const) {
    pen.strokeStyle = color
    pen.lineWidth = width
    pen.strokeRect(inset, inset, w - inset * 2, d - inset * 2)
  }
  pen.strokeStyle = '#542106'
  pen.beginPath()
  for (const x of [0, w])
    for (const y of [0, d]) {
      line(pen, x, y, x ? x - 52 : 52, y ? y - 52 : 52)
    }
  pen.stroke()
  drawGrid(pen)
  return pen
}

// Four columns of glyphs. The two remaining squares carry the turned side grain.
export function stoneArt(scale = 1) {
  const pen = canvas(1024 * scale, 1024 * scale)
  pen.scale(scale, scale)
  maple(pen, 1024, 1024, '#f5d399')
  for (let i = 0; i < glyphs.length; i++) {
    const x = 128 + (i % 4) * 256,
      y = 128 + Math.floor(i / 4) * 256
    const color = i < 7 ? '#ab130b' : '#241811'
    const patina = pen.createRadialGradient(x, y, 65, x, y, 127)
    patina.addColorStop(0, 'rgba(149,64,9,0)')
    patina.addColorStop(0.83, 'rgba(149,64,9,0.17)')
    patina.addColorStop(0.91, 'rgba(165,70,9,0.08)')
    patina.addColorStop(1, 'rgba(122,53,9,0.54)')
    pen.fillStyle = patina
    pen.fillRect(x - 128, y - 128, 256, 256)
    pen.strokeStyle = color
    for (const [radius, thickness] of [
      [99, 2.8],
      [108, 7],
    ]) {
      pen.beginPath()
      pen.arc(x, y, radius, 0, Math.PI * 2)
      pen.lineWidth = thickness
      pen.stroke()
    }
    pen.textAlign = 'center'
    pen.font = '164px ' + font
    pen.fillStyle = '#fff2be'
    pen.fillText(glyphs[i], x + 1, y + 60)
    pen.fillStyle = color
    pen.fillText(glyphs[i], x, y + 58)
  }
  const side = pen.createLinearGradient(0, 768, 0, 1024)
  side.addColorStop(0, 'rgba(160,78,20,0.12)')
  side.addColorStop(0.68, 'rgba(144,64,9,0.24)')
  side.addColorStop(1, 'rgba(62,24,7,0.84)')
  pen.fillStyle = side
  pen.fillRect(512, 768, 512, 256)
  return pen
}
