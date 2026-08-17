import { showSoftFriction, showHardGate, dismiss, getCurrentMode } from '../content/overlay'
import type { BudgetStats } from '../shared/types'
import { DEFAULT_SETTINGS } from '../shared/types'

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',

  main() {
    let idle = false
    let lastActivity = Date.now()
    let idleThresholdMs = DEFAULT_SETTINGS.idleThresholdSeconds * 1000

    browser.storage.local.get('settings').then((stored) => {
      if (stored.settings?.idleThresholdSeconds) {
        idleThresholdMs = stored.settings.idleThresholdSeconds * 1000
      }
    })

    browser.storage.onChanged.addListener((changes) => {
      if (changes.settings?.newValue?.idleThresholdSeconds) {
        idleThresholdMs = changes.settings.newValue.idleThresholdSeconds * 1000
      }
    })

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
      if (!idle && Date.now() - lastActivity > idleThresholdMs) {
        reportIdle(true)
      }
    }, 5_000)

    browser.runtime.onMessage.addListener((message: any) => {
      switch (message.type) {
        case 'SHOW_SOFT':
          if (getCurrentMode() !== 'soft') {
            showSoftFriction(message.stats as BudgetStats)
            reportIdle(true)
          }
          break
        case 'SHOW_HARD':
          if (getCurrentMode() !== 'hard') {
            showHardGate(
              message.stats as BudgetStats,
              message.passCount,
              message.slogans,
            )
            reportIdle(true)
          }
          break
        case 'UNBLOCK':
          dismiss()
          reportIdle(false)
          break
        case 'PING':
          return Promise.resolve('pong')
      }
    })
  },
})
