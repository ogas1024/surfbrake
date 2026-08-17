import type { SiteRule, MatchMode } from './types'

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
      try { return new RegExp(rule.pattern).test(host) } catch { return false }
  }
}

export function hasMatchingRule(host: string, rules: SiteRule[]): boolean {
  return rules.some((r) => hostMatchesRule(host, r))
}
