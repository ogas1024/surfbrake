import type { SiteRule, MatchMode } from './types'

const regexCache = new Map<string, RegExp | null>()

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

export function hostMatchesRule(host: string, rule: { pattern: string; matchMode: MatchMode }): boolean {
  switch (rule.matchMode) {
    case 'domain':
      return host === rule.pattern || host.endsWith('.' + rule.pattern)
    case 'host':
      return host === rule.pattern
    case 'prefix': {
      const slash = rule.pattern.indexOf('/')
      const ruleHost = slash === -1 ? rule.pattern : rule.pattern.slice(0, slash)
      return host === ruleHost
    }
    case 'regex':
      return getCachedRegex(rule.pattern)?.test(host) ?? false
  }
}

export function hasMatchingRule(host: string, rules: SiteRule[]): boolean {
  return rules.some((r) => hostMatchesRule(host, r))
}
