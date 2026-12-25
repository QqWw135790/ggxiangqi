import { expect, test } from '@playwright/test'

test.use({ isMobile: true, hasTouch: true, viewport: { width: 360, height: 695 } })

test('Android 8 WebView loads without modern modules, plays a bot and supports undo', async ({ page }) => {
  const errors: string[] = [], resources: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => resources.push(new URL(request.url()).pathname))
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Linux; Android 8.1.0; vivo V1818CA; wv) Chrome/62.0.3202.84 Mobile',
    })
    Reflect.deleteProperty(window, 'AbortController')
    Reflect.deleteProperty(Element.prototype, 'replaceChildren')
  })
  await page.goto('/')
  const game = page.locator('#game')
  await expect(page.locator('html')).toHaveAttribute('data-renderer', 'classic')
  await expect(page.locator('#status')).toHaveCount(0)
  await expect(page.locator('#play')).toBeInViewport()
  await page.tap('#settings')
  await expect(page.locator('#black-engine option')).toHaveText('gpt 6.2 astra')
  await expect(page.locator('#import-link')).toBeHidden()
  await page.tap('[data-page="bot-info"]')
  await expect(page.locator('#import')).toBeHidden()
  await expect(page.locator('#import-status')).toContainText('WebView')
  await page.tap('#back')
  await page.tap('#play')
  await expect(page.locator('#squares button')).toHaveCount(90)
  await page.tap('[data-square="64"]')
  await expect(page.locator('[data-square="67"]')).toHaveClass(/legal/)
  await page.tap('[data-square="67"]')
  await expect(game).toHaveAttribute('data-ply', '2', { timeout: 10000 })
  await page.setViewportSize({ width: 695, height: 360 })
  await expect(page.locator('#squares')).toBeInViewport({ ratio: 0.99 })
  await page.tap('#undo')
  await expect(game).toHaveAttribute('data-ply', '0')
  await page.tap('#leave')
  await expect(page.locator('#play')).toBeInViewport()
  expect(resources).toContain('/classic.js')
  expect(resources).toContain('/astra-classic.js')
  expect(resources.some((path) => /main\.ts|three\.js|\.webp/.test(path))).toBe(false)
  expect(errors).toEqual([])
})

test('a 3D startup failure opens the lightweight board without losing the sandbox', async ({ page }) => {
  await page.addInitScript(() => {
    const create = HTMLCanvasElement.prototype.getContext
    Reflect.set(HTMLCanvasElement.prototype, 'getContext', function (this: HTMLCanvasElement, ...args: unknown[]) {
      return args[0] === 'webgl2' ? null : Reflect.apply(create, this, args)
    })
  })
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-renderer', 'lite', { timeout: 10000 })
  await expect(page.locator('#status')).toHaveCount(0)
  await page.tap('#settings')
  await expect(page.locator('#import-link')).toBeVisible()
  await page.tap('[data-mode="local"]')
  await page.tap('#start')
  await expect(page.locator('#game')).toBeVisible()
  await page.tap('[data-square="54"]')
  await page.tap('[data-square="45"]')
  await expect(page.locator('#game')).toHaveAttribute('data-ply', '1')
})
