import { initTimer, handleIdleState, getTodaySecondsForHost, getAllTodayStats, getActiveTabId, getActiveHost, getActiveUrl } from '../background/timer'
import { reloadRules } from '../background/rules'
import { checkBudget, grantPass, setSoftCooldown, isSoftCooldown, getPassCount, isTempWhitelisted, addTempWhitelist, removeTempWhitelist, getTempWhitelistRemaining, cleanupExpired } from '../background/budget'
import { getSettings, addBlockEvent, getRecordsForDateRange, getBlockEventsForDateRange, getAllTimeRecords, getAllBlockEvents, replaceAllData, purgeOldData } from '../background/storage'
import type { ContentMessage } from '../shared/messages'
import { getLogicalDate } from '../shared/date-utils'
import { renderLatex } from '../background/latex'

export default defineBackground(async () => {
  await reloadRules()
  await initTimer()

  const settings = await getSettings()

  if (settings.dataRetentionDays > 0) {
    const today = getLogicalDate(settings.dayResetHour, settings.timezone)
    const cutoff = new Date(today + 'T00:00:00')
    cutoff.setDate(cutoff.getDate() - settings.dataRetentionDays)
    purgeOldData(cutoff.toISOString().slice(0, 10))
  }

  setInterval(async () => {
    const host = getActiveHost()
    if (!host) return

    if (isTempWhitelisted(host)) return

    const { status, stats } = checkBudget(host, getActiveUrl() ?? undefined)
    if (!stats) return

    const tabId = getActiveTabId()
    if (!tabId) return

    if (status === 'blocked_site' || status === 'blocked_group') {
      const currentSettings = await getSettings()
      browser.tabs.sendMessage(tabId, {
        type: 'SHOW_HARD',
        stats,
        passCount: getPassCount(host),
        slogans: currentSettings.slogans,
      }).catch(() => {})
      addBlockEvent({
        date: getLogicalDate(currentSettings.dayResetHour, currentSettings.timezone),
        host,
        timestamp: Date.now(),
        type: 'hard',
        outcome: 'challenged',
        passCount: getPassCount(host),
      })
    } else if (status === 'allowed') {
      const currentSettings = await getSettings()
      if (!isSoftCooldown(host, currentSettings.softCooldownMinutes)) {
        browser.tabs.sendMessage(tabId, {
          type: 'SHOW_SOFT',
          stats,
        }).catch(() => {})
        addBlockEvent({
          date: getLogicalDate(currentSettings.dayResetHour, currentSettings.timezone),
          host,
          timestamp: Date.now(),
          type: 'soft',
          outcome: 'continued',
          passCount: 0,
        })
      }
    }
  }, 2000)

  setInterval(() => cleanupExpired(settings.softCooldownMinutes), 5 * 60_000)

  browser.runtime.onMessage.addListener((message: any, sender) => {
    switch (message.type) {
      case 'IDLE_STATE':
        if (sender.tab?.id != null) {
          handleIdleState(sender.tab.id, message.idle)
        }
        return

      case 'QUERY_STATUS':
        return Promise.resolve({
          host: message.host,
          todaySeconds: getTodaySecondsForHost(message.host),
          isTracking: true,
        })

      case 'GET_TODAY_STATS':
        return Promise.resolve(getAllTodayStats())

      case 'GET_ACTIVE_HOST':
        return Promise.resolve(getActiveHost())

      case 'SOFT_CONTINUE':
        setSoftCooldown(message.host)
        return

      case 'SOFT_LEAVE':
        return

      case 'LEAVE_PAGE':
        if (sender.tab?.id != null) {
          getSettings().then((s) => {
            if (s.leaveAction === 'close') {
              browser.tabs.remove(sender.tab!.id!)
            } else {
              browser.tabs.update(sender.tab!.id!, { url: 'about:newtab' })
            }
          })
        }
        return

      case 'HARD_CHALLENGE_ANSWER':
        return handleChallengeAnswer(message.host, message.answer, message.questionId)

      case 'GET_CHALLENGE':
        return getRandomQuestion()

      case 'GET_BUDGET_STATUS':
        return Promise.resolve(checkBudget(message.host, message.url))

      case 'GET_RECORDS_RANGE':
        return getRecordsForDateRange(message.startDate, message.endDate)

      case 'GET_BLOCK_EVENTS_RANGE':
        return getBlockEventsForDateRange(message.startDate, message.endDate)

      case 'EXPORT_ALL_DATA':
        return Promise.all([getAllTimeRecords(), getAllBlockEvents()]).then(
          ([timeRecords, blockEvents]) => ({ timeRecords, blockEvents }),
        )

      case 'IMPORT_ALL_DATA':
        return replaceAllData(message.timeRecords, message.blockEvents)

      case 'ADD_TEMP_WHITELIST':
        addTempWhitelist(message.host, message.durationMinutes)
        browser.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
          if (tab?.id) browser.tabs.sendMessage(tab.id, { type: 'UNBLOCK' }).catch(() => {})
        })
        return

      case 'REMOVE_TEMP_WHITELIST':
        removeTempWhitelist(message.host)
        return

      case 'GET_TEMP_WHITELIST':
        return Promise.resolve({ remaining: getTempWhitelistRemaining(message.host) })
    }
  })
})

async function handleChallengeAnswer(host: string, answer: string, questionId: string) {
  const questions = await loadQuestions()
  const question = questions.find((q: any) => q.id === questionId)

  const answerIndex = 'ABCD'.indexOf(answer)
  if (question && answerIndex === question.answer) {
    const currentSettings = await getSettings()
    const passCount = grantPass(host, currentSettings.passMinutes)

    const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
    if (tab?.id) {
      browser.tabs.sendMessage(tab.id, { type: 'UNBLOCK' }).catch(() => {})
    }

    return { correct: true, passMinutes: currentSettings.passMinutes, passCount }
  }

  return { correct: false, cooldownSeconds: 10 }
}

let questionCache: any[] | null = null
let questionCacheTimer: ReturnType<typeof setTimeout> | null = null

async function loadQuestions(): Promise<any[]> {
  if (questionCache) return questionCache
  try {
    const url = browser.runtime.getURL('questions.json')
    const res = await fetch(url)
    questionCache = await res.json()
    return questionCache!
  } catch {
    return []
  }
}

function scheduleQuestionRelease() {
  if (questionCacheTimer) clearTimeout(questionCacheTimer)
  questionCacheTimer = setTimeout(() => {
    questionCache = null
    questionCacheTimer = null
  }, 5 * 60_000)
}

async function getRandomQuestion() {
  const questions = await loadQuestions()
  scheduleQuestionRelease()
  if (questions.length === 0) return null
  const q = questions[Math.floor(Math.random() * questions.length)]
  return { ...q, stemHtml: renderLatex(q.stem), optionsHtml: q.options.map(renderLatex) }
}
