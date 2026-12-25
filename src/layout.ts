// Keep intersections, touch targets and both renderers aligned in CSS pixels.
export function boardStep(w: number, h: number) {
  const wide = w / h >= 1.35
  return Math.max(14, Math.min((w - (wide ? 220 : 16)) / 9.6, (h - (wide ? 30 : 156)) / 10.6))
}
