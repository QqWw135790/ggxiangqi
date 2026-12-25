import type { Side } from './rules'
import { builtInName, maxSourceBytes, supportsImports } from './bot'
import type { Config, Engine } from './match'

export const byId = (id: string) => document.getElementById(id)!
const select = (id: string) => byId(id) as HTMLSelectElement
const checked = (id: string) => (byId(id) as HTMLInputElement).checked

export function setupOptions(start: (config: Config) => void, onOpen: () => void, onClose: () => void) {
  const dialog = byId('options') as HTMLDialogElement
  const file = byId('bot-file') as HTMLInputElement
  const engines: Engine[] = [{ name: builtInName, source: null }]
  const red = select('red-engine'),
    black = select('black-engine'),
    side = select('side')
  const botLimit = select('bot-limit'),
    humanLimit = select('human-limit')
  let mode = 'solo'
  function human(color: Side) {
    return mode === 'local' || (mode === 'solo' && side.value === color)
  }
  function config(): Config {
    return {
      players: {
        red: human('red') ? null : engines[red.selectedIndex],
        black: human('black') ? null : engines[black.selectedIndex],
      },
      botMs: Number(botLimit.value),
      humanMs: Number(humanLimit.value),
    }
  }
  function page(id: string) {
    dialog.querySelectorAll<HTMLButtonElement>('[data-page]').forEach((b) => {
      const active = b.dataset.page === id
      b.setAttribute('aria-pressed', String(active))
      byId(b.dataset.page!).hidden = !active
    })
    dialog.scrollTop = 0
  }
  function refresh() {
    dialog.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => {
      b.setAttribute('aria-pressed', String(mode === b.dataset.mode))
    })
    side.parentElement!.hidden = mode !== 'solo'
    red.parentElement!.hidden = human('red')
    black.parentElement!.hidden = human('black')
    botLimit.parentElement!.hidden = mode === 'local'
    humanLimit.parentElement!.hidden = mode === 'auto'
    byId('import-link').hidden = !supportsImports || mode === 'local'
    const playing = document.body.classList.contains('playing')
    byId('start').textContent = playing ? '重新开局' : '开始对弈'
    byId('back').textContent = playing ? '返回对局' : '保存并返回'
    byId('setup-note').textContent = playing
      ? '对战配置在重新开局后生效。'
      : mode === 'local'
        ? '两人在同一台设备轮流落子。'
        : mode === 'auto'
          ? '两个 Bot 自动走棋，悔棋后暂停。'
          : '点选棋子，再点目标位置。悔棋会退回到你上次走棋前。'
  }
  function updateList() {
    byId('bot-list').textContent = ''
    for (const dropdown of [red, black]) {
      const previous = dropdown.value
      dropdown.options.length = 0
      for (const e of engines) dropdown.add(new Option(e.name, e.name))
      dropdown.selectedIndex = Math.max(
        0,
        engines.findIndex((e) => e.name === previous),
      )
    }
    engines.forEach((engine, i) => {
      const row = document.createElement('li')
      const title = document.createElement('span')
      title.textContent = engine.name
      row.append(title)
      if (i === 0) row.append('内置')
      else {
        const button = document.createElement('button')
        button.textContent = '移除'
        button.onclick = () => {
          engines.splice(i, 1)
          byId('import-status').textContent = ''
          updateList()
        }
        row.append(button)
      }
      byId('bot-list').append(row)
    })
  }

  dialog.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(
    (b) =>
      (b.onclick = () => {
        mode = b.dataset.mode!
        refresh()
      }),
  )
  side.onchange = refresh
  dialog
    .querySelectorAll<HTMLButtonElement>('[data-page]')
    .forEach((b) => (b.onclick = () => page(b.dataset.page!)))
  if (!supportsImports) {
    byId('import').hidden = true
    byId('import-status').textContent =
      '当前系统浏览器不支持安全运行外部 Bot。可使用内置引擎，或更新 Android System WebView 后重试。'
  }
  byId('import-link').onclick = () => page('bot-info')
  byId('import').onclick = () => file.click()
  file.onchange = async () => {
    if (!supportsImports) return
    const item = file.files?.[0]
    file.value = ''
    if (!item) return
    const status = byId('import-status')
    if (!/\.m?js$/i.test(item.name) || !item.size || item.size > maxSourceBytes) {
      status.textContent = '请选择非空且不超过 2 MiB 的 .js 或 .mjs 文件。'
      return
    }
    if (engines.length >= 9) {
      status.textContent = '最多可同时导入 8 个 Bot，请先移除一个。'
      return
    }
    try {
      const source = await item.text()
      const base =
        item.name
          .replace(/\.m?js$/i, '')
          .slice(0, 50)
          .trim() || 'Bot'
      let name = base
      for (let i = 2; engines.some((e) => e.name === name); i++) name = base + ' (' + i + ')'
      engines.push({ name, source })
      updateList()
      const target = human('black') ? red : black
      if (mode !== 'local') target.selectedIndex = engines.length - 1
      status.textContent = '已导入 ' + name + '。请在「对弈」中确认执棋方，首次走棋时运行。'
    } catch {
      status.textContent = '无法读取文件，请重新选择。'
    }
  }

  byId('settings').onclick = () => {
    onOpen()
    refresh()
    page('play-options')
    dialog.showModal()
  }
  byId('close-options').onclick = byId('back').onclick = () => dialog.close()
  dialog.onclose = onClose
  byId('start').onclick = () => start(config())
  updateList()
  refresh()
  return { dialog, config, showHints: () => checked('show-hints'), showLast: () => checked('show-last') }
}
