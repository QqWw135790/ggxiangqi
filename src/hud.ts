import type { Preset } from './camera'

export function setupHud(preset: (k: Preset) => void, mobile: boolean) {
  const byId = (id: string) => document.getElementById(id)!
  const hud = byId('hud'),
    hint = byId('hint')
  const menu = byId('menu'),
    views = byId('views'),
    full = byId('fullscreen')
  const help = document.querySelector('dialog')!
  const dismiss = () => {
    hint.style.opacity = '0'
  }
  hint.textContent = mobile ? '轻点棋盘靠近 · 单指环绕 · 双指缩放' : '点击棋盘靠近　·　滚轮缩放　·　右键环视'
  window.setTimeout(dismiss, 4800)
  document.addEventListener('pointerdown', dismiss, { once: true })
  document.addEventListener('wheel', dismiss, { once: true })
  function showMenu(open: boolean) {
    menu.hidden = !open
    views.setAttribute('aria-expanded', String(open))
  }
  views.onclick = () => {
    showMenu(menu.hidden)
    if (!menu.hidden) menu.querySelector('button')!.focus()
  }
  menu.querySelectorAll('button').forEach(
    (b) =>
      (b.onclick = () => {
        preset(b.dataset.view as Preset)
        showMenu(false)
        views.focus()
      }),
  )
  document.addEventListener('pointerdown', (e) => {
    if (!views.contains(e.target as Node) && !menu.contains(e.target as Node)) showMenu(false)
  })
  window.addEventListener('keydown', (e) => {
    dismiss()
    if (e.key === 'Escape') showMenu(false)
    if (document.querySelector('dialog[open]') || document.body.classList.contains('playing')) return
    if (e.key.toLowerCase() === 'h' && !help.open && !e.ctrlKey && !e.metaKey) hud.hidden = !hud.hidden
  })
  byId('reset').onclick = () => preset('window')
  byId('help').onclick = () => help.showModal()
  help.querySelector('button')!.onclick = () => help.close()
  help.onclick = (e) => {
    if (e.target === help) help.close()
  }
  full.hidden = !document.fullscreenEnabled
  full.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      full.hidden = true
    }
  }
  document.addEventListener('fullscreenchange', () => {
    const active = !!document.fullscreenElement
    full.title = active ? '退出全屏' : '进入全屏'
    full.setAttribute('aria-label', full.title)
    full
      .querySelector('path')!
      .setAttribute(
        'd',
        active
          ? 'M9 3v6H3M15 3v6h6m0 6h-6v6M3 15h6v6'
          : 'M3.5 9V5q0-1.5 1.5-1.5h4m6 0h4q1.5 0 1.5 1.5v4m0 6v4q0 1.5-1.5 1.5h-4m-6 0H5q-1.5 0-1.5-1.5v-4',
      )
  })
}
