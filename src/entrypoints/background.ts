import { initTimer, handleIdleState, getTodaySecondsForHost, getAllTodayStats, getActiveHost } from '../background/timer'
import type { ContentMessage } from '../shared/messages'

export default defineBackground(() => {
  initTimer()

  browser.runtime.onMessage.addListener((message: ContentMessage, sender) => {
    if (message.type === 'IDLE_STATE' && sender.tab?.id != null) {
      handleIdleState(sender.tab.id, message.idle)
      return
    }

    if (message.type === 'QUERY_STATUS') {
      return getTodaySecondsForHost(message.host).then((seconds) => ({
        host: message.host,
        todaySeconds: seconds,
        isTracking: true,
      }))
    }
  })

  browser.runtime.onMessage.addListener((message: { type: string }) => {
    if (message.type === 'GET_TODAY_STATS') {
      return getAllTodayStats()
    }
    if (message.type === 'GET_ACTIVE_HOST') {
      return Promise.resolve(getActiveHost())
    }
  })
})
