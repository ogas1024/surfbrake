import type { SiteRule, Group } from '../shared/types'
import { getRules, getGroups } from './storage'

let cachedRules: SiteRule[] = []
let cachedGroups: Group[] = []

export async function reloadRules() {
  cachedRules = await getRules()
  cachedGroups = await getGroups()
}

export function findMatchingRule(host: string): SiteRule | null {
  for (const rule of cachedRules) {
    if (matchesPattern(host, rule.pattern, rule.includeSubdomains)) {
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

export function matchesPattern(host: string, pattern: string, includeSubdomains: boolean): boolean {
  if (host === pattern) return true
  if (includeSubdomains && host.endsWith('.' + pattern)) return true
  return false
}

browser.storage.onChanged.addListener((changes) => {
  if (changes.rules || changes.groups) {
    reloadRules()
  }
})
