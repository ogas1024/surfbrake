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
  '#6366f1', '#8b5cf6', '#ec4899', '#f43f5e',
  '#f59e0b', '#10b981', '#06b6d4', '#3b82f6',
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
    <div className="w-80 bg-white text-gray-900 p-4 font-sans">
      <div className="flex items-center justify-between mb-3">
        <h1 className="text-sm font-semibold tracking-tight">SurfBrake</h1>
        <div className="flex items-center gap-3">
          <span className="text-xs text-gray-400 font-mono tabular-nums">{formatDuration(totalSeconds)}</span>
          <button
            onClick={() => browser.runtime.openOptionsPage()}
            className="text-xs text-gray-400 hover:text-gray-600 transition-colors"
          >
            详情
          </button>
        </div>
      </div>

      {activeHost && (
        <div className="rounded-xl border border-gray-200 p-3 mb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-sm font-medium truncate mr-2">{activeHost}</span>
            </div>
            <span className="text-sm text-blue-600 font-mono tabular-nums font-medium">
              {formatDuration(activeStat?.seconds ?? 0)}
            </span>
          </div>
          {budgetStats && (budgetStats.siteRemainingSeconds != null || budgetStats.groupRemainingSeconds != null) && (
            <div className="mt-2.5 pt-2.5 border-t border-gray-100 space-y-2">
              {budgetStats.siteRemainingSeconds != null && budgetStats.siteBudgetMinutes != null && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] text-gray-400">站点预算</span>
                    <span className="text-[11px] text-gray-400 font-mono tabular-nums">
                      {formatDuration(budgetStats.siteRemainingSeconds)} / {formatDuration(budgetStats.siteBudgetMinutes * 60)}
                    </span>
                  </div>
                  <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${budgetStats.siteRemainingSeconds <= 0 ? 'bg-red-500' : budgetStats.siteRemainingSeconds < budgetStats.siteBudgetMinutes * 12 ? 'bg-amber-500' : 'bg-blue-500'}`}
                      style={{ width: `${Math.max(0, Math.min(100, (1 - budgetStats.siteRemainingSeconds / (budgetStats.siteBudgetMinutes * 60)) * 100))}%` }}
                    />
                  </div>
                </div>
              )}
              {budgetStats.groupName && budgetStats.groupRemainingSeconds != null && budgetStats.groupBudgetMinutes != null && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] text-gray-400">{budgetStats.groupName}</span>
                    <span className="text-[11px] text-gray-400 font-mono tabular-nums">
                      {formatDuration(budgetStats.groupRemainingSeconds)} / {formatDuration(budgetStats.groupBudgetMinutes * 60)}
                    </span>
                  </div>
                  <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${budgetStats.groupRemainingSeconds <= 0 ? 'bg-red-500' : budgetStats.groupRemainingSeconds < budgetStats.groupBudgetMinutes * 12 ? 'bg-amber-500' : 'bg-blue-500'}`}
                      style={{ width: `${Math.max(0, Math.min(100, (1 - budgetStats.groupRemainingSeconds / (budgetStats.groupBudgetMinutes * 60)) * 100))}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}
          {whitelistRemaining > 0 ? (
            <div className="flex items-center justify-between mt-2.5 pt-2.5 border-t border-gray-100">
              <span className="text-[11px] text-amber-600">
                白名单剩余 {formatDuration(Math.ceil(whitelistRemaining / 1000))}
              </span>
              <button
                onClick={() => {
                  browser.runtime.sendMessage({ type: 'REMOVE_TEMP_WHITELIST', host: activeHost })
                  setWhitelistRemaining(0)
                }}
                className="text-[11px] text-gray-400 hover:text-gray-600 transition-colors"
              >
                取消
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 mt-2.5 pt-2.5 border-t border-gray-100">
              <span className="text-[11px] text-gray-400 shrink-0">临时白名单</span>
              {[15, 30, 60].map((min) => (
                <button
                  key={min}
                  onClick={() => {
                    browser.runtime.sendMessage({ type: 'ADD_TEMP_WHITELIST', host: activeHost, durationMinutes: min })
                    setWhitelistRemaining(min * 60_000)
                  }}
                  className="text-[11px] px-2 py-0.5 rounded-md bg-gray-100 hover:bg-gray-200 text-gray-600 transition-colors"
                >
                  {min}分钟
                </button>
              ))}
            </div>
          )}
          {activeHost && !hasMatchingRule(activeHost, rules) && (
            <div className="mt-2.5 pt-2.5 border-t border-gray-100">
              {showQuickAdd ? (
                <div className="flex items-center gap-1.5">
                  <select
                    value={quickAddGroup ?? ''}
                    onChange={(e) => setQuickAddGroup(e.target.value || null)}
                    className="flex-1 text-[11px] bg-white border border-gray-200 rounded-lg px-2 py-1 text-gray-700 focus:outline-none focus:border-blue-500"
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
                    className="text-[11px] px-2.5 py-1 bg-gray-900 hover:bg-gray-800 text-white rounded-lg transition-colors shrink-0"
                  >
                    添加
                  </button>
                  <button
                    onClick={() => setShowQuickAdd(false)}
                    className="text-[11px] px-2 py-1 text-gray-400 hover:text-gray-600 transition-colors shrink-0"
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
                  className="text-[11px] text-blue-600 hover:text-blue-700 transition-colors"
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
          <div className="inline-flex bg-gray-100 rounded-lg p-0.5 mb-3">
            {(['chart', 'list'] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`text-[11px] px-2.5 py-1 rounded-md transition-all ${
                  view === v ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-400 hover:text-gray-600'
                }`}
              >
                {v === 'chart' ? '分布' : '排行'}
              </button>
            ))}
          </div>

          {view === 'chart' ? (
            <div className="flex items-center gap-3 mb-3" style={{ height: 140 }}>
              <div style={{ width: 140, height: 140 }}>
                <Doughnut
                  data={{
                    labels: [...top6.map((s) => s.host), ...(otherSeconds > 0 ? ['其他'] : [])],
                    datasets: [{
                      data: [...top6.map((s) => s.seconds), ...(otherSeconds > 0 ? [otherSeconds] : [])],
                      backgroundColor: [...PIE_COLORS.slice(0, top6.length), '#e5e7eb'],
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
                        backgroundColor: '#fff',
                        titleColor: '#111827',
                        bodyColor: '#6b7280',
                        borderColor: '#e5e7eb',
                        borderWidth: 1,
                        cornerRadius: 8,
                        padding: 8,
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
                  <div key={site.host} className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: PIE_COLORS[i] }} />
                    <span className="text-[11px] text-gray-600 truncate flex-1">{site.host}</span>
                    <span className="text-[11px] text-gray-400 font-mono tabular-nums">
                      {totalSeconds > 0 ? `${Math.round((site.seconds / totalSeconds) * 100)}%` : ''}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-1 max-h-36 overflow-y-auto mb-3">
              {stats.map((site) => {
                const pct = totalSeconds > 0 ? (site.seconds / totalSeconds) * 100 : 0
                return (
                  <div key={site.host} className="group relative">
                    <div
                      className="absolute inset-0 rounded-md bg-blue-50"
                      style={{ width: `${pct}%` }}
                    />
                    <div className="relative flex items-center justify-between py-1.5 px-2">
                      <span className={`text-[11px] truncate mr-2 ${site.host === activeHost ? 'text-blue-600 font-medium' : 'text-gray-700'}`}>
                        {site.host}
                      </span>
                      <span className="text-[11px] text-gray-400 font-mono tabular-nums shrink-0">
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
        <div className="text-center text-gray-400 text-xs py-6">今天还没有浏览记录</div>
      )}

      {groupStats.length > 0 && (
        <div className="border-t border-gray-100 pt-3 space-y-2.5">
          <div className="text-[11px] text-gray-400 font-medium">预算</div>
          {groupStats.map(({ group, used, budget, pct }) => (
            <div key={group.id}>
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full" style={{ backgroundColor: group.color }} />
                  <span className="text-xs text-gray-700">{group.name}</span>
                </div>
                <span className="text-[11px] text-gray-400 font-mono tabular-nums">
                  {formatDuration(used)} / {formatDuration(budget)}
                </span>
              </div>
              <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${pct >= 100 ? 'bg-red-500' : pct >= 80 ? 'bg-amber-500' : 'bg-blue-500'}`}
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
