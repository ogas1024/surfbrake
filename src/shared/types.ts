export type MatchMode = 'domain' | 'host' | 'prefix' | 'regex'

export interface SiteRule {
  id: string
  pattern: string
  matchMode: MatchMode
  dailyBudgetMinutes: number | null
  groupId: string | null
}

export function migrateRule(raw: any): SiteRule {
  if (raw.matchMode) return raw
  return {
    ...raw,
    matchMode: raw.includeSubdomains !== false ? 'domain' : 'host',
  }
}

export interface Group {
  id: string
  name: string
  dailyBudgetMinutes: number
  color: string
}

export interface Settings {
  dayResetHour: number
  timezone: string
  idleThresholdSeconds: number
  softCooldownMinutes: number
  passMinutes: number
  leaveAction: 'close' | 'newtab'
  dataRetentionDays: number
  slogans: [string, string, string]
}

export const DEFAULT_SETTINGS: Settings = {
  dayResetHour: 4,
  timezone: '',
  idleThresholdSeconds: 120,
  softCooldownMinutes: 30,
  passMinutes: 5,
  leaveAction: 'newtab',
  dataRetentionDays: 180,
  slogans: [
    '你的待办清单上还有事情等着你完成。',
    '这些时间你本可以用来学习、运动或陪伴家人。',
    '关掉这个页面也是一种选择。你确定要继续吗？',
  ],
}

export interface TimeRecord {
  id?: number
  date: string
  host: string
  seconds: number
}

export interface BlockEvent {
  id?: number
  date: string
  host: string
  timestamp: number
  type: 'soft' | 'hard'
  outcome: 'left' | 'continued' | 'challenged' | 'passed'
  passCount: number
}

export interface BudgetStats {
  host: string
  todaySeconds: number
  siteBudgetMinutes: number | null
  siteRemainingSeconds: number | null
  groupName: string | null
  groupBudgetMinutes: number | null
  groupRemainingSeconds: number | null
}
