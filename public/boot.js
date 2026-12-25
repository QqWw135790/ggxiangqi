// Keep this loader independent of modules, WebGL and the Vite runtime.
// Some Android 8 WebViews cannot even parse the modern entry script.
;(function () {
  var entries = document.currentScript.dataset
  var root = document.documentElement
  var ua = navigator.userAgent
  var chrome = /Chrome\/(\d+)/.exec(ua)
  var classic = location.hash === '#classic' || (chrome && Number(chrome[1]) < 100) ||
    !('noModule' in document.createElement('script')) || !Array.prototype.at
  var optIn = location.hash === '#room'
  var lite = !window.WebGL2RenderingContext || location.hash === '#lite' || location.hash === '#fallback' ||
    (!optIn && (classic || /Android [5-8]\b/.test(ua)))
  root.dataset.renderer = classic ? (lite ? 'classic' : 'classic-room') : (lite ? 'lite' : 'room')

  function recover() {
    var status = document.getElementById('status')
    if (!status) return
    if (classic && lite) {
      status.classList.add('error')
      status.querySelector('span').textContent = '棋室未能启动。请更新系统 WebView 或 Chrome 后重新打开。'
      return
    }
    // A fresh document discards partially initialized renderers and listeners.
    location.hash = lite ? 'classic' : 'fallback'
    location.reload()
  }

  window.addEventListener('roomerror', recover)
  document.addEventListener('DOMContentLoaded', function () {
    var script = document.createElement('script')
    if (classic) {
      script.src = lite ? './classic.js' : './room-classic.js'
    } else {
      script.type = 'module'
      script.src = lite ? entries.lite : entries.room
    }
    script.onerror = recover
    document.head.appendChild(script)
    // A stalled graphics driver or a broken module must not trap the user.
    setTimeout(function () {
      if (!document.getElementById('status')) return
      if (classic && lite) return recover()
      var button = document.getElementById('recover')
      button.hidden = false
      button.onclick = recover
    }, 6000)
  })
})()
