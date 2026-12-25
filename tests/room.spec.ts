import { expect, test } from '@playwright/test'

test.use({
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 1,
  viewport: { width: 390, height: 844 },
  userAgent:
    'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  reducedMotion: 'reduce',
})

test('touch: approach, local play, undo, imported engine, autoplayer and rotation', async ({ page }) => {
  // Software WebGL drivers on CI can take tens of seconds to compile shaders.
  test.setTimeout(240_000)
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto('/')
  const game = page.locator('#game')
  const play = page.locator('#play')
  const tap = async (selector: string) => page.locator(selector).tap({ timeout: 30000 })
  await expect(page.locator('#status')).toBeHidden({ timeout: 100000 })
  await expect(play).toBeHidden()
  await page.touchscreen.tap(195, 500)
  await expect(play).toBeVisible({ timeout: 30000 })
  await tap('#settings')
  await expect(page.locator('#black-engine option')).toHaveText('gpt 6.2 astra')
  await tap('[data-mode="local"]')
  await tap('#back')
  await tap('#play')
  await expect(game).toBeVisible({ timeout: 60000 })
  await expect(page.locator('#squares button')).toHaveCount(90)
  await tap('[data-square="64"]')
  await expect(page.locator('[data-square="67"]')).toHaveClass(/legal/)
  await tap('[data-square="56"]')
  await expect(game).toHaveAttribute('data-ply', '0')
  await tap('[data-square="64"]')
  await tap('[data-square="67"]')
  await expect(game).toHaveAttribute('data-turn', 'black')
  await expect(page.locator('[data-square="67"]')).toHaveAttribute('aria-label', '红炮 e2')
  await tap('#undo')
  await expect(game).toHaveAttribute('data-ply', '0')

  await tap('#settings')
  await tap('[data-mode="auto"]')
  await tap('#import-link')
  await page.setInputFiles('#bot-file', {
    name: 'example.js',
    mimeType: 'text/javascript',
    buffer: Buffer.from('export function chooseMove(p) { return p.legalMoves[0] }'),
  })
  await expect(page.locator('#import-status')).toContainText('已导入')
  await tap('[data-page="play-options"]')
  await expect(page.locator('#black-engine')).toHaveValue('example')
  await tap('#start')
  await expect
    .poll(async () => Number(await game.getAttribute('data-ply')), { timeout: 30000 })
    .toBeGreaterThanOrEqual(2)
  await tap('#pause')
  await expect(page.locator('#headline')).toContainText('已暂停')
  await page.setViewportSize({ width: 844, height: 390 })
  await expect
    .poll(
      () =>
        page.locator('#squares').evaluate((grid) => {
          const r = grid.getBoundingClientRect()
          return (
            r.top > 0 &&
            r.bottom < innerHeight &&
            ['turn', 'settings', 'commands'].every((id) => {
              const b = document.getElementById(id)!.getBoundingClientRect()
              return b.right < r.left || b.left > r.right
            })
          )
        }),
      { timeout: 20000 },
    )
    .toBe(true)
  await tap('#leave')
  await tap('#proceed')
  await expect(game).toBeHidden()
  expect(errors).toEqual([])
})
