import variant from '@jitl/quickjs-singlefile-browser-release-sync'
import { newQuickJSWASMModuleFromVariant, type QuickJSHandle } from 'quickjs-emscripten-core'
import type { BotReply, BotRequest } from '../bot'

const send = (message: BotReply) => self.postMessage(message)

// This worker runs once. Only data crosses the WASM boundary. No host functions,
// module loader, network APIs, timers, storage, or DOM are installed in the guest.
async function start() {
  const lib = await newQuickJSWASMModuleFromVariant(variant)
  const vm = lib.newContext()
  vm.runtime.setMemoryLimit(64 * 1024 * 1024)
  vm.runtime.setMaxStackSize(512 * 1024)
  const timeout = new Error('timeout')
  function settled(value: QuickJSHandle) {
    if (vm.runtime.executePendingJobs().error) throw Error()
    const state = vm.getPromiseState(value)
    if (state.type === 'pending') throw timeout
    if (state.type === 'rejected') throw Error()
    return state.value
  }
  // Check in the guest, before transferring just one small integer. Never dump
  // user objects, getters, error messages or unbounded return data into the host.
  const pack = vm.unwrapResult(
    vm.evalCode(`(() => {
    const start=Date.now(), now=Date.now, integer=Number.isInteger, array=Array.isArray;
    globalThis.performance={now:()=>now()-start};
    return m=>{
      if (!m || typeof m!=='object' || array(m)) return -1;
      const {from,to}=m;
      return integer(from)&&from>=0&&from<90&&integer(to)&&to>=0&&to<90 ? 90*from+to : -1;
    }
  })()`),
  )
  self.onmessage = ({ data: { source, position } }: MessageEvent<BotRequest>) => {
    const deadline = performance.now() + position.timeLimitMs
    const expired = () => performance.now() >= deadline
    vm.runtime.setInterruptHandler(expired)
    try {
      const input = vm.evalCode('(' + JSON.stringify(position) + ')')
      if (input.error || source === null) throw Error()
      const module = vm.evalCode(source, 'bot.js', { type: 'module' })
      if (module.error) throw Error()
      const fn = vm.getProp(settled(module.value), 'chooseMove')
      if (vm.typeof(fn) !== 'function') throw Error()
      const result = vm.callFunction(fn, vm.undefined, input.value)
      if (result.error) throw Error()
      const packed = vm.callFunction(pack, vm.undefined, settled(result.value))
      if (packed.error) throw Error()
      const index = vm.getNumber(packed.value)
      if (expired()) throw timeout
      if (!Number.isInteger(index) || index < 0 || index >= 8100) send({ type: 'error', error: 'illegal' })
      else send({ type: 'move', move: { from: Math.floor(index / 90), to: index % 90 } })
    } catch (e) {
      send({ type: 'error', error: e === timeout || expired() ? 'timeout' : 'exception' })
    }
    // The host terminates the entire worker (including its WASM heap) on every
    // reply, cancellation and timeout. Never reuse a VM across turns.
  }
  send({ type: 'ready' })
}
start().catch(() => send({ type: 'error', error: 'exception' }))
