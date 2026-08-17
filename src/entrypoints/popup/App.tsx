import { useState, useEffect } from 'react'
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
} from 'chart.js'
import { Doughnut } from 'react-chartjs-2'
import { formatDuration } from '../../shared/date-utils'
import type { SiteRule, Group, BudgetStats } from '../../shared/types'
import { migrateRule } from '../../shared/types'
import { hostMatchesRule, hasMatchingRule } from '../../shared/match-utils'

ChartJS.register(ArcElement, Tooltip)

interface SiteStats {
  host: string
  seconds: number
}

const PIE_COLORS = [
  '#C96442', '#8B6CC1', '#D47580', '#D4A13A',
  '#5BA884', '#6B8EBE', '#C4854C', '#7BA4A8',
]

export default function App() {
  const [stats, setStats] = useState<SiteStats[]>([])
  const [activeHost, setActiveHost] = useState<string | null>(null)
  const [rules, setRules] = useState<SiteRule[]>([])
  const [groups, setGroups] = useState<Group[]>([])
  const [view, setView] = useState<'chart' | 'list'>('chart')
  const [whitelistRemaining, setWhitelistRemaining] = useState(0)
  const [budgetStats, setBudgetStats] = useState<BudgetStats | null>(null)
  const [showQuickAdd, setShowQuickAdd] = useState(false)
  const [quickAddGroup, setQuickAddGroup] = useState<string | null>(null)

  const totalSeconds = stats.reduce((sum, s) => sum + s.seconds, 0)
  const activeStat = stats.find((s) => s.host === activeHost)
  const top6 = stats.slice(0, 6)
  const otherSeconds = stats.slice(6).reduce((s, r) => s + r.seconds, 0)

  useEffect(() => {
    async function load() {
      const [todayStats, host, storedRules, storedGroups] = await Promise.all([
        browser.runtime.sendMessage({ type: 'GET_TODAY_STATS' }),
        browser.runtime.sendMessage({ type: 'GET_ACTIVE_HOST' }),
        browser.storage.local.get('rules').then((s) => (s.rules ?? []).map(migrateRule)),
        browser.storage.local.get('groups').then((s) => s.groups ?? []),
      ])
      setStats(todayStats ?? [])
      setActiveHost(host)
      setRules(storedRules)
      setGroups(storedGroups)
      if (host) {
        const [wl, budget] = await Promise.all([
          browser.runtime.sendMessage({ type: 'GET_TEMP_WHITELIST', host }) as Promise<{ remaining: number }>,
          browser.runtime.sendMessage({ type: 'GET_BUDGET_STATUS', host }) as Promise<{ stats: BudgetStats | null }>,
        ])
        setWhitelistRemaining(wl.remaining)
        setBudgetStats(budget.stats)
      } else {
        setWhitelistRemaining(0)
        setBudgetStats(null)
      }
    }

    load()
    const interval = setInterval(load, 2000)
    return () => clearInterval(interval)
  }, [])

  const groupStats = groups.map((group) => {
    const groupRules = rules.filter((r: SiteRule) => r.groupId === group.id)
    let used = 0
    for (const stat of stats) {
      if (groupRules.some((r) => hostMatchesRule(stat.host, r))) {
        used += stat.seconds
      }
    }
    const budget = group.dailyBudgetMinutes * 60
    return { group, used, budget, pct: Math.min(100, (used / budget) * 100) }
  })

  return (
    <div className="w-[340px] bg-sand-50 text-sand-900 p-5 font-sans">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-base font-semibold tracking-tight">SurfBrake</h1>
        <div className="flex items-center gap-3">
          <span className="text-xs text-sand-500 font-mono tabular-nums">{formatDuration(totalSeconds)}</span>
          <button
            onClick={() => browser.runtime.openOptionsPage()}
            className="text-xs text-sand-400 hover:text-terra-400 transition-colors"
          >
            详情
          </button>
        </div>
      </div>

      {activeHost && (
        <div className="rounded-2xl border border-sand-200 bg-white p-3.5 mb-4 shadow-sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-sm font-medium truncate mr-2">{activeHost}</span>
            </div>
            <span className="text-sm text-terra-400 font-mono tabular-nums font-semibold">
              {formatDuration(activeStat?.seconds ?? 0)}
            </span>
          </div>
          {budgetStats && (budgetStats.siteRemainingSeconds != null || budgetStats.groupRemainingSeconds != null) && (
            <div className="mt-3 pt-3 border-t border-sand-100 space-y-2.5">
              {budgetStats.siteRemainingSeconds != null && budgetStats.siteBudgetMinutes != null && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] text-sand-500">站点预算</span>
                    <span className="text-[11px] text-sand-400 font-mono tabular-nums">
                      {formatDuration(budgetStats.siteRemainingSeconds)} / {formatDuration(budgetStats.siteBudgetMinutes * 60)}
                    </span>
                  </div>
                  <div className="h-1.5 bg-sand-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${budgetStats.siteRemainingSeconds <= 0 ? 'bg-red-500' : budgetStats.siteRemainingSeconds < budgetStats.siteBudgetMinutes * 12 ? 'bg-amber-500' : 'bg-terra-400'}`}
                      style={{ width: `${Math.max(0, Math.min(100, (1 - budgetStats.siteRemainingSeconds / (budgetStats.siteBudgetMinutes * 60)) * 100))}%` }}
                    />
                  </div>
                </div>
              )}
              {budgetStats.groupName && budgetStats.groupRemainingSeconds != null && budgetStats.groupBudgetMinutes != null && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] text-sand-500">{budgetStats.groupName}</span>
                    <span className="text-[11px] text-sand-400 font-mono tabular-nums">
                      {formatDuration(budgetStats.groupRemainingSeconds)} / {formatDuration(budgetStats.groupBudgetMinutes * 60)}
                    </span>
                  </div>
                  <div className="h-1.5 bg-sand-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${budgetStats.groupRemainingSeconds <= 0 ? 'bg-red-500' : budgetStats.groupRemainingSeconds < budgetStats.groupBudgetMinutes * 12 ? 'bg-amber-500' : 'bg-terra-400'}`}
                      style={{ width: `${Math.max(0, Math.min(100, (1 - budgetStats.groupRemainingSeconds / (budgetStats.groupBudgetMinutes * 60)) * 100))}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
          {whitelistRemaining > 0 ? (
            <div className="flex items-center justify-between mt-3 pt-3 border-t border-sand-100">
              <span className="text-[11px] text-amber-600 font-medium">
                白名单剩余 {formatDuration(Math.ceil(whitelistRemaining / 1000))}
              </span>
              <button
                onClick={() => {
                  browser.runtime.sendMessage({ type: 'REMOVE_TEMP_WHITELIST', host: activeHost })
                  setWhitelistRemaining(0)
                }}
                className="text-[11px] text-sand-400 hover:text-sand-700 transition-colors"
              >
                取消
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 mt-3 pt-3 border-t border-sand-100">
              <span className="text-[11px] text-sand-500 shrink-0">临时白名单</span>
              {[15, 30, 60].map((min) => (
                <button
                  key={min}
                  onClick={() => {
                    browser.runtime.sendMessage({ type: 'ADD_TEMP_WHITELIST', host: activeHost, durationMinutes: min })
                    setWhitelistRemaining(min * 60_000)
                  }}
                  className="text-[11px] px-2.5 py-1 rounded-lg bg-sand-100 hover:bg-sand-200 text-sand-700 transition-colors"
                >
                  {min}分钟
                </button>
              ))}
            </div>
          )}
          {activeHost && !hasMatchingRule(activeHost, rules) && (
            <div className="mt-3 pt-3 border-t border-sand-100">
              {showQuickAdd ? (
                <div className="flex items-center gap-2">
                  <select
                    value={quickAddGroup ?? ''}
                    onChange={(e) => setQuickAddGroup(e.target.value || null)}
                    className="flex-1 text-[11px] bg-white border border-sand-300 rounded-xl px-2.5 py-1.5 text-sand-700 focus:outline-none focus:border-terra-400"
                  >
                    <option value="">无分组</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>{g.name}</option>
                    ))}
                  </select>
                  <button
                    onClick={() => {
                      const newRule: SiteRule = {
                        id: crypto.randomUUID(),
                        pattern: activeHost,
                        matchMode: 'domain',
                        dailyBudgetMinutes: null,
                        groupId: quickAddGroup,
                      }
                      const updated = [...rules, newRule]
                      browser.storage.local.set({ rules: updated })
                      setRules(updated)
                      setShowQuickAdd(false)
                    }}
                    className="text-[11px] px-3 py-1.5 bg-terra-400 hover:bg-terra-500 text-white rounded-xl transition-colors shrink-0"
                  >
                    添加
                  </button>
                  <button
                    onClick={() => setShowQuickAdd(false)}
                    className="text-[11px] px-2 py-1.5 text-sand-400 hover:text-sand-700 transition-colors shrink-0"
                  >
                    取消
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => {
                    setQuickAddGroup(groups.length > 0 ? groups[0].id : null)
                    setShowQuickAdd(true)
                  }}
                  className="text-[11px] text-terra-400 hover:text-terra-500 font-medium transition-colors"
                >
                  + 添加规则
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {stats.length > 0 && (
        <>
          <div className="inline-flex bg-sand-200 rounded-xl p-0.5 mb-3">
            {(['chart', 'list'] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`text-[11px] px-3 py-1 rounded-lg transition-all ${
                  view === v ? 'bg-white text-sand-900 shadow-sm' : 'text-sand-500 hover:text-sand-700'
                }`}
              >
                {v === 'chart' ? '分布' : '排行'}
              </button>
            ))}
          </div>

          {view === 'chart' ? (
            <div className="flex items-center gap-3 mb-4" style={{ height: 140 }}>
              <div style={{ width: 140, height: 140 }}>
                <Doughnut
                  data={{
                    labels: [...top6.map((s) => s.host), ...(otherSeconds > 0 ? ['其他'] : [])],
                    datasets: [{
                      data: [...top6.map((s) => s.seconds), ...(otherSeconds > 0 ? [otherSeconds] : [])],
                      backgroundColor: [...PIE_COLORS.slice(0, top6.length), '#E0DCD4'],
                      borderWidth: 0,
                    }],
                  }}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    cutout: '55%',
                    plugins: {
                      legend: { display: false },
                      tooltip: {
                        backgroundColor: '#FDFCFA',
                        titleColor: '#1B1A18',
                        bodyColor: '#6F6B65',
                        borderColor: '#E0DCD4',
                        borderWidth: 1,
                        cornerRadius: 10,
                        padding: 10,
                        callbacks: {
                          label: (ctx) => {
                            const pct = totalSeconds > 0 ? ((ctx.raw as number) / totalSeconds * 100).toFixed(0) : '0'
                            return `${formatDuration(ctx.raw as number)} (${pct}%)`
                          },
                        },
                      },
                    },
                  }}
                />
              </div>
              <div className="flex-1 space-y-1.5">
                {top6.map((site, i) => (
                  <div key={site.host} className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: PIE_COLORS[i] }} />
                    <span className="text-[11px] text-sand-600 truncate flex-1">{site.host}</span>
                    <span className="text-[11px] text-sand-400 font-mono tabular-nums">
                      {totalSeconds > 0 ? `${Math.round((site.seconds / totalSeconds) * 100)}%` : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-1 max-h-40 overflow-y-auto mb-4">
              {stats.map((site) => {
                const pct = totalSeconds > 0 ? (site.seconds / totalSeconds) * 100 : 0
                return (
                  <div key={site.host} className="group relative">
                    <div
                      className="absolute inset-0 rounded-lg bg-terra-50"
                      style={{ width: `${pct}%` }}
                    />
                    <div className="relative flex items-center justify-between py-1.5 px-2.5">
                      <span className={`text-[11px] truncate mr-2 ${site.host === activeHost ? 'text-terra-400 font-medium' : 'text-sand-700'}`}>
                        {site.host}
                      </span>
                      <span className="text-[11px] text-sand-400 font-mono tabular-nums shrink-0">
                        {formatDuration(site.seconds)}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {stats.length === 0 && (
        <div className="text-center text-sand-400 text-xs py-8">今天还没有浏览记录</div>
      )}

      {groupStats.length > 0 && (
        <div className="border-t border-sand-200 pt-3.5 space-y-3">
          <div className="text-[11px] text-sand-400 font-medium tracking-wide uppercase">预算</div>
          {groupStats.map(({ group, used, budget, pct }) => (
            <div key={group.id}>
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: group.color }} />
                  <span className="text-xs text-sand-700">{group.name}</span>
                </div>
                <span className="text-[11px] text-sand-400 font-mono tabular-nums">
                  {formatDuration(used)} / {formatDuration(budget)}
                </span>
              </div>
              <div className="h-1.5 bg-sand-200 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${pct >= 100 ? 'bg-red-500' : pct >= 80 ? 'bg-amber-500' : 'bg-terra-400'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
