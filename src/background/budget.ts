import type { BudgetStats } from '../shared/types'
import { findMatchingRule, getGroup, getRulesInGroup, matchesHost } from './rules'
import { getTodaySecondsForHost, getAllTodayStats } from './timer'

export type BudgetStatus = 'no_rule' | 'allowed' | 'blocked_site' | 'blocked_group' | 'passed'

interface PassInfo {
  grantedAt: number
  durationMs: number
  count: number
}

const activePasses = new Map<string, PassInfo>()
const softCooldowns = new Map<string, number>()
const tempWhitelist = new Map<string, number>()

export function checkBudget(host: string, url?: string): { status: BudgetStatus; stats: BudgetStats | null } {
  const rule = findMatchingRule(host, url)
  if (!rule) return { status: 'no_rule', stats: null }

  const allStats = getAllTodayStats()
  const todaySeconds = sumMatchingTime(allStats, rule)

  let siteBudgetMinutes = rule.dailyBudgetMinutes
  let siteRemainingSeconds: number | null = null
  if (siteBudgetMinutes != null) {
    siteRemainingSeconds = Math.max(0, siteBudgetMinutes * 60 - todaySeconds)
  }

  let groupName: string | null = null
  let groupBudgetMinutes: number | null = null
  let groupRemainingSeconds: number | null = null

  if (rule.groupId) {
    const group = getGroup(rule.groupId)
    if (group) {
      groupName = group.name
      groupBudgetMinutes = group.dailyBudgetMinutes

      const groupRules = getRulesInGroup(group.id)
      let groupTotal = 0
      for (const r of groupRules) {
        groupTotal += sumMatchingTime(allStats, r)
      }
      groupRemainingSeconds = Math.max(0, group.dailyBudgetMinutes * 60 - groupTotal)
    }
  }

  const stats: BudgetStats = {
    host,
    todaySeconds,
    siteBudgetMinutes,
    siteRemainingSeconds,
    groupName,
    groupBudgetMinutes,
    groupRemainingSeconds,
  }

  const pass = activePasses.get(host)
  if (pass && Date.now() - pass.grantedAt < pass.durationMs) {
    return { status: 'passed', stats }
  }
  if (pass) {
    activePasses.delete(host)
  }

  if (siteRemainingSeconds !== null && siteRemainingSeconds <= 0) {
    return { status: 'blocked_site', stats }
  }
  if (groupRemainingSeconds !== null && groupRemainingSeconds <= 0) {
    return { status: 'blocked_group', stats }
  }

  return { status: 'allowed', stats }
}

export function grantPass(host: string, durationMinutes: number): number {
  const existing = activePasses.get(host)
  const count = (existing?.count ?? 0) + 1
  activePasses.set(host, {
    grantedAt: Date.now(),
    durationMs: durationMinutes * 60_000,
    count,
  })
  return count
}

export function getPassCount(host: string): number {
  return activePasses.get(host)?.count ?? 0
}

export function getPassRemaining(host: string): number {
  const pass = activePasses.get(host)
  if (!pass) return 0
  return Math.max(0, pass.durationMs - (Date.now() - pass.grantedAt))
}

export function isSoftCooldown(host: string, cooldownMinutes: number): boolean {
  const lastShown = softCooldowns.get(host)
  if (!lastShown) return false
  if (Date.now() - lastShown >= cooldownMinutes * 60_000) {
    softCooldowns.delete(host)
    return false
  }
  return true
}

export function setSoftCooldown(host: string) {
  softCooldowns.set(host, Date.now())
}

export function addTempWhitelist(host: string, durationMinutes: number) {
  tempWhitelist.set(host, Date.now() + durationMinutes * 60_000)
}

export function removeTempWhitelist(host: string) {
  tempWhitelist.delete(host)
}

export function isTempWhitelisted(host: string): boolean {
  const expiry = tempWhitelist.get(host)
  if (!expiry) return false
  if (Date.now() >= expiry) {
    tempWhitelist.delete(host)
    return false
  }
  return true
}

export function getTempWhitelistRemaining(host: string): number {
  const expiry = tempWhitelist.get(host)
  if (!expiry) return 0
  const remaining = expiry - Date.now()
  if (remaining <= 0) {
    tempWhitelist.delete(host)
    return 0
  }
  return remaining
}

export function cleanupExpired(cooldownMinutes: number) {
  const now = Date.now()
  for (const [host, ts] of softCooldowns) {
    if (now - ts >= cooldownMinutes * 60_000) softCooldowns.delete(host)
  }
  for (const [host, pass] of activePasses) {
    if (now - pass.grantedAt >= pass.durationMs) activePasses.delete(host)
  }
  for (const [host, expiry] of tempWhitelist) {
    if (now >= expiry) tempWhitelist.delete(host)
  }
}

function sumMatchingTime(stats: { host: string; seconds: number }[], rule: { pattern: string; matchMode: string }): number {
  let total = 0
  for (const s of stats) {
    if (matchesHost(s.host, rule as any)) {
      total += s.seconds
    }
  }
  return total
}
