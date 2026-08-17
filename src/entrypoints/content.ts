export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',

  main() {
    let idle = false
    let lastActivity = Date.now()
    const IDLE_THRESHOLD = 120_000

    const reportIdle = (isIdle: boolean) => {
      if (isIdle === idle) return
      idle = isIdle
      browser.runtime.sendMessage({ type: 'IDLE_STATE', idle }).catch(() => {})
    }

    const onActivity = () => {
      lastActivity = Date.now()
      reportIdle(false)
    }

    const EVENTS = ['mousemove', 'mousedown', 'keydown', 'scroll', 'wheel', 'touchstart'] as const
    for (const event of EVENTS) {
      document.addEventListener(event, onActivity, { passive: true, capture: true })
    }

    setInterval(() => {
      if (!idle && Date.now() - lastActivity > IDLE_THRESHOLD) {
        reportIdle(true)
      }
    }, 5_000)
  },
})
