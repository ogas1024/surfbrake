import type { SiteRule, Group } from '../shared/types'
import { getRules, getGroups } from './storage'

let cachedRules: SiteRule[] = []
let cachedGroups: Group[] = []
const regexCache = new Map<string, RegExp | null>()

export async function reloadRules() {
  cachedRules = await getRules()
  cachedGroups = await getGroups()
  regexCache.clear()
  for (const rule of cachedRules) {
    if (rule.matchMode === 'regex') {
      try {
        regexCache.set(rule.pattern, new RegExp(rule.pattern))
      } catch {
        regexCache.set(rule.pattern, null)
      }
    }
  }
}

function getCachedRegex(pattern: string): RegExp | null {
  if (regexCache.has(pattern)) return regexCache.get(pattern)!
  try {
    const re = new RegExp(pattern)
    regexCache.set(pattern, re)
    return re
  } catch {
    regexCache.set(pattern, null)
    return null
  }
}

export function findMatchingRule(host: string, url?: string): SiteRule | null {
  for (const rule of cachedRules) {
    if (matchesRule(host, rule, url)) {
      return rule
    }
  }
  return null
}

export function getGroup(groupId: string): Group | undefined {
  return cachedGroups.find((g) => g.id === groupId)
}

export function getRulesInGroup(groupId: string): SiteRule[] {
  return cachedRules.filter((r) => r.groupId === groupId)
}

export function matchesRule(host: string, rule: SiteRule, url?: string): boolean {
  switch (rule.matchMode) {
    case 'domain':
      return host === rule.pattern || host.endsWith('.' + rule.pattern)
    case 'host':
      return host === rule.pattern
    case 'prefix': {
      if (!url) return hostFromPrefix(rule.pattern) === host
      const normalized = url.replace(/^https?:\/\/(www\.)?/, '')
      return normalized.startsWith(rule.pattern)
    }
    case 'regex':
      return getCachedRegex(rule.pattern)?.test(host) ?? false
  }
}

export function matchesHost(host: string, rule: SiteRule): boolean {
  switch (rule.matchMode) {
    case 'domain':
      return host === rule.pattern || host.endsWith('.' + rule.pattern)
    case 'host':
      return host === rule.pattern
    case 'prefix':
      return hostFromPrefix(rule.pattern) === host
    case 'regex':
      return getCachedRegex(rule.pattern)?.test(host) ?? false
  }
}

function hostFromPrefix(pattern: string): string {
  const slash = pattern.indexOf('/')
  return slash === -1 ? pattern : pattern.slice(0, slash)
}

browser.storage.onChanged.addListener((changes) => {
  if (changes.rules || changes.groups) {
    reloadRules()
  }
})
