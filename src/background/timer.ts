import { getLogicalDate, formatBadgeTime } from '../shared/date-utils'
import { getSettings, incrementTime, getTodayRecords } from './storage'

interface TimerState {
  activeTabId: number | null
  activeHost: string | null
  activeUrl: string | null
  windowFocused: boolean
  tabIdle: Map<number, boolean>
  pendingSeconds: Map<string, number>
  savedCache: Map<string, number>
  savedCacheDate: string | null
  settings: { dayResetHour: number; timezone: string; idleThresholdSeconds: number }
}

const state: TimerState = {
  activeTabId: null,
  activeHost: null,
  activeUrl: null,
  windowFocused: true,
  tabIdle: new Map(),
  pendingSeconds: new Map(),
  savedCache: new Map(),
  savedCacheDate: null,
  settings: { dayResetHour: 4, timezone: '', idleThresholdSeconds: 120 },
}

let flushInterval: ReturnType<typeof setInterval> | null = null
let tickInterval: ReturnType<typeof setInterval> | null = null

function getDate(): string {
  return getLogicalDate(state.settings.dayResetHour, state.settings.timezone)
}

function isTracking(): boolean {
  return (
    state.windowFocused &&
    state.activeTabId !== null &&
    state.activeHost !== null &&
    !state.tabIdle.get(state.activeTabId)
  )
}

function tick() {
  if (!isTracking() || !state.activeHost) return
  const key = `${getDate()}:${state.activeHost}`
  state.pendingSeconds.set(key, (state.pendingSeconds.get(key) ?? 0) + 1)
  updateBadge()
}

async function refreshSavedCache() {
  const date = getDate()
  state.savedCache.clear()
  state.savedCacheDate = date
  const records = await getTodayRecords(date)
  for (const r of records) {
    state.savedCache.set(r.host, (state.savedCache.get(r.host) ?? 0) + r.seconds)
  }
}

function getSavedSeconds(date: string, host: string): number {
  if (state.savedCacheDate !== date) return 0
  return state.savedCache.get(host) ?? 0
}

async function flush() {
  const entries = Array.from(state.pendingSeconds.entries())
  if (entries.length === 0) return
  state.pendingSeconds.clear()

  for (const [key, seconds] of entries) {
    const [date, host] = [key.slice(0, 10), key.slice(11)]
    await incrementTime(date, host, seconds)
  }
  await refreshSavedCache()
}

function getHostFromUrl(url: string | undefined): string | null {
  if (!url) return null
  try {
    const parsed = new URL(url)
    if (parsed.protocol === 'about:' || parsed.protocol === 'moz-extension:') return null
    const host = parsed.hostname
    return host.startsWith('www.') ? host.slice(4) : host
  } catch {
    return null
  }
}

async function updateActiveTab() {
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
    if (tab?.id != null) {
      state.activeTabId = tab.id
      state.activeHost = getHostFromUrl(tab.url)
      state.activeUrl = tab.url ?? null
    } else {
      state.activeTabId = null
      state.activeHost = null
      state.activeUrl = null
    }
  } catch {
    state.activeTabId = null
    state.activeHost = null
    state.activeUrl = null
  }
  updateBadge()
}

const badgeAPI = browser.browserAction ?? browser.action

function updateBadge() {
  if (!state.activeHost) {
    badgeAPI.setBadgeText({ text: '' })
    return
  }

  const date = getDate()
  const key = `${date}:${state.activeHost}`
  const pending = state.pendingSeconds.get(key) ?? 0
  const saved = getSavedSeconds(date, state.activeHost)
  const total = saved + pending

  if (total < 60) {
    badgeAPI.setBadgeText({ text: '' })
  } else {
    badgeAPI.setBadgeText({ text: formatBadgeTime(total) })
    badgeAPI.setBadgeBackgroundColor({ color: '#6366f1' })
  }
}

export function getTodaySecondsForHost(host: string): number {
  const date = getDate()
  const key = `${date}:${host}`
  const pending = state.pendingSeconds.get(key) ?? 0
  const saved = getSavedSeconds(date, host)
  return saved + pending
}

export function getAllTodayStats(): { host: string; seconds: number }[] {
  const date = getDate()

  const merged = new Map<string, number>()
  if (state.savedCacheDate === date) {
    for (const [host, seconds] of state.savedCache) {
      merged.set(host, seconds)
    }
  }
  for (const [key, seconds] of state.pendingSeconds) {
    if (key.startsWith(date)) {
      const host = key.slice(11)
      merged.set(host, (merged.get(host) ?? 0) + seconds)
    }
  }

  return Array.from(merged.entries())
    .map(([host, seconds]) => ({ host, seconds }))
    .sort((a, b) => b.seconds - a.seconds)
}

export function getActiveTabId(): number | null {
  return state.activeTabId
}

export function getActiveHost(): string | null {
  return state.activeHost
}

export function getActiveUrl(): string | null {
  return state.activeUrl
}

export function handleIdleState(tabId: number, idle: boolean) {
  state.tabIdle.set(tabId, idle)
}

export async function initTimer() {
  const settings = await getSettings()
  state.settings = {
    dayResetHour: settings.dayResetHour,
    timezone: settings.timezone,
    idleThresholdSeconds: settings.idleThresholdSeconds,
  }

  browser.tabs.onActivated.addListener(async (activeInfo) => {
    state.activeTabId = activeInfo.tabId
    try {
      const tab = await browser.tabs.get(activeInfo.tabId)
      state.activeHost = getHostFromUrl(tab.url)
      state.activeUrl = tab.url ?? null
    } catch {
      state.activeHost = null
      state.activeUrl = null
    }
    updateBadge()
  })

  browser.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
    if (tab.active && changeInfo.url) {
      state.activeHost = getHostFromUrl(changeInfo.url)
      state.activeUrl = changeInfo.url
      updateBadge()
    }
  })

  browser.windows.onFocusChanged.addListener((windowId) => {
    state.windowFocused = windowId !== browser.windows.WINDOW_ID_NONE
    if (state.windowFocused) {
      updateActiveTab()
    }
  })

  browser.tabs.onRemoved.addListener((tabId) => {
    state.tabIdle.delete(tabId)
    if (state.activeTabId === tabId) {
      state.activeTabId = null
      state.activeHost = null
      state.activeUrl = null
      updateBadge()
    }
  })

  browser.storage.onChanged.addListener((changes) => {
    if (changes.settings?.newValue) {
      const s = changes.settings.newValue
      if (s.dayResetHour != null) state.settings.dayResetHour = s.dayResetHour
      if (s.timezone != null) state.settings.timezone = s.timezone
      if (s.idleThresholdSeconds != null) state.settings.idleThresholdSeconds = s.idleThresholdSeconds
    }
  })

  await refreshSavedCache()
  await updateActiveTab()

  tickInterval = setInterval(tick, 1000)
  flushInterval = setInterval(flush, 10_000)
}
