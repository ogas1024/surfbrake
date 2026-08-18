import { useState, useEffect } from 'react'
import type { Settings, TimeRecord, SiteRule, Group } from '../shared/types'
import { getLogicalDate, formatDuration } from '../shared/date-utils'
import { hostMatchesRule, hasMatchingRule } from '../shared/match-utils'

interface Props {
  settings: Settings
  rules: SiteRule[]
  groups: Group[]
  onSaveRules: (rules: SiteRule[]) => void
  onNavigate: (page: string) => void
}

export default function Records({ settings, rules, groups, onSaveRules, onNavigate }: Props) {
  const [date, setDate] = useState(() => getLogicalDate(settings.dayResetHour, settings.timezone))
  const [records, setRecords] = useState<{ host: string; seconds: number }[]>([])
  const [search, setSearch] = useState('')
  const [addingHost, setAddingHost] = useState<string | null>(null)
  const [addGroupId, setAddGroupId] = useState<string | null>(null)
  const [addBudget, setAddBudget] = useState(false)
  const [addBudgetMinutes, setAddBudgetMinutes] = useState(30)
  const [filterGroup, setFilterGroup] = useState<string>('all')

  const isToday = date === getLogicalDate(settings.dayResetHour, settings.timezone)

  useEffect(() => {
    if (isToday) {
      browser.runtime.sendMessage({ type: 'GET_TODAY_STATS' }).then((stats: any) => {
        setRecords(stats ?? [])
      })
    } else {
      browser.runtime.sendMessage({ type: 'GET_RECORDS_RANGE', startDate: date, endDate: date }).then((raw: TimeRecord[]) => {
        const merged = new Map<string, number>()
        for (const r of raw) {
          merged.set(r.host, (merged.get(r.host) ?? 0) + r.seconds)
        }
        setRecords(
          Array.from(merged.entries())
            .map(([host, seconds]) => ({ host, seconds }))
            .sort((a, b) => b.seconds - a.seconds)
        )
      })
    }
  }, [date, isToday])

  function findRule(host: string): SiteRule | undefined {
    return rules.find((r) => hostMatchesRule(host, r))
  }

  function findGroup(rule: SiteRule | undefined): Group | undefined {
    return rule ? groups.find((g) => g.id === rule.groupId) : undefined
  }

  function removeRule(host: string) {
    const rule = findRule(host)
    if (rule) onSaveRules(rules.filter((r) => r.id !== rule.id))
  }

  function startQuickAdd(host: string) {
    setAddingHost(host)
    setAddGroupId(groups.length > 0 ? groups[0].id : null)
    setAddBudget(false)
    setAddBudgetMinutes(30)
  }

  function confirmQuickAdd() {
    if (!addingHost) return
    const rule: SiteRule = {
      id: crypto.randomUUID(),
      pattern: addingHost,
      matchMode: 'domain',
      dailyBudgetMinutes: addBudget ? addBudgetMinutes : null,
      groupId: addGroupId,
    }
    onSaveRules([...rules, rule])
    setAddingHost(null)
  }

  let filtered = records
  if (search) filtered = filtered.filter((r) => r.host.includes(search.toLowerCase()))
  if (filterGroup === 'unmanaged') {
    filtered = filtered.filter((r) => !hasMatchingRule(r.host, rules))
  } else if (filterGroup !== 'all') {
    filtered = filtered.filter((r) => findRule(r.host)?.groupId === filterGroup)
  }

  const totalSeconds = filtered.reduce((s, r) => s + r.seconds, 0)
  const maxSeconds = filtered.length > 0 ? filtered[0].seconds : 1

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <h2 className="text-xl font-display font-medium">浏览记录</h2>
        <div className="flex items-center gap-2.5">
          {groups.length > 0 && (
            <select
              value={filterGroup}
              onChange={(e) => setFilterGroup(e.target.value)}
              className="h-9 text-sm bg-white/60 border border-sand-200 rounded-xl px-3 pr-8 text-sand-900 focus:outline-none focus:ring-2 focus:ring-terra-100 focus:border-terra-300 transition-colors"
            >
              <option value="all">全部</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
              <option value="unmanaged">未管控</option>
            </select>
          )}
          <input
            type="text"
            placeholder="搜索站点..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 text-sm bg-white/60 border border-sand-200 rounded-xl px-3.5 text-sand-900 placeholder-sand-400 w-36 focus:outline-none focus:ring-2 focus:ring-terra-100 focus:border-terra-300 transition-colors"
          />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="h-9 text-sm bg-white/60 border border-sand-200 rounded-xl px-3.5 text-sand-900 focus:outline-none focus:ring-2 focus:ring-terra-100 focus:border-terra-300 transition-colors"
          />
        </div>
      </div>

      {addingHost && (
        <div className="bg-white rounded-2xl p-5 mb-4 border border-terra-200/60 shadow-sm">
          <div className="text-sm text-sand-700 mb-3">
            将 <span className="font-mono text-terra-400">{addingHost}</span> 加入规则
          </div>
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <label className="text-xs text-sand-500">分组</label>
              <select
                value={addGroupId ?? ''}
                onChange={(e) => setAddGroupId(e.target.value || null)}
                className="h-8 text-sm bg-white/60 border border-sand-200 rounded-xl px-2.5 text-sand-700 focus:outline-none focus:border-terra-300"
              >
                <option value="">无</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={addBudget}
                onChange={(e) => setAddBudget(e.target.checked)}
                className="rounded border-sand-300 text-terra-400 focus:ring-terra-400"
              />
              <span className="text-xs text-sand-500">独立预算</span>
            </label>
            {addBudget && (
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  value={addBudgetMinutes}
                  onChange={(e) => setAddBudgetMinutes(Math.max(1, parseInt(e.target.value) || 1))}
                  min={1}
                  className="w-16 h-8 text-sm bg-white/60 border border-sand-200 rounded-xl px-2.5 text-sand-900 focus:outline-none focus:border-terra-300"
                />
                <span className="text-xs text-sand-400">分钟</span>
              </div>
            )}
            <div className="flex gap-2 ml-auto">
              <button onClick={confirmQuickAdd} className="h-8 px-4 text-[13px] font-medium bg-sand-900 hover:bg-sand-800 text-white rounded-xl transition-all active:scale-[0.97]">
                添加
              </button>
              <button onClick={() => setAddingHost(null)} className="h-8 px-4 text-[13px] font-medium bg-white border border-sand-200 hover:bg-sand-50 text-sand-600 rounded-xl transition-colors">
                取消
              </button>
            </div>
          </div>
          {groups.length === 0 && (
            <div className="text-xs text-sand-400 mt-2">
              还没有分组，
              <button onClick={() => onNavigate('groups')} className="text-terra-400 hover:text-terra-500">去创建</button>
            </div>
          )}
        </div>
      )}

      <div className="bg-white rounded-2xl border border-sand-200/60 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-sand-100">
          <span className="text-[13px] text-sand-500">
            {isToday ? '今日' : date} · {filtered.length} 个站点
          </span>
          <span className="text-[13px] text-sand-500">总计 {formatDuration(totalSeconds)}</span>
        </div>

        {filtered.length > 0 ? (
          <div className="divide-y divide-sand-100/60">
            {filtered.map((site, i) => {
              const rule = findRule(site.host)
              const group = findGroup(rule)
              return (
                <div key={site.host} className="flex items-center gap-3 px-5 py-2.5 hover:bg-sand-50 transition-colors">
                  <span className="text-xs text-sand-400 w-5 text-right tabular-nums shrink-0">{i + 1}</span>
                  {group ? (
                    <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: group.color }} />
                  ) : (
                    <div className="w-2 shrink-0" />
                  )}
                  <span className="text-[13px] text-sand-700 w-40 truncate shrink-0">{site.host}</span>
                  <div className="flex-1 h-3.5 bg-sand-100 rounded-lg overflow-hidden">
                    <div
                      className="h-full rounded-lg transition-all"
                      style={{
                        width: `${(site.seconds / maxSeconds) * 100}%`,
                        backgroundColor: group?.color ? `${group.color}30` : 'rgb(245 206 187 / 0.6)',
                      }}
                    />
                  </div>
                  <span className="text-xs text-sand-400 font-mono tabular-nums w-16 text-right shrink-0">
                    {formatDuration(site.seconds)}
                  </span>
                  <span className="text-xs text-sand-400 w-8 text-right tabular-nums shrink-0">
                    {totalSeconds > 0 ? `${Math.round((site.seconds / totalSeconds) * 100)}%` : ''}
                  </span>
                  <div className="w-14 text-right shrink-0">
                    {rule ? (
                      <button
                        onClick={() => removeRule(site.host)}
                        className="text-[11px] text-sand-400 hover:text-red-400 transition-colors"
                        title="点击取消管控"
                      >
                        已管控
                      </button>
                    ) : (
                      <button
                        onClick={() => startQuickAdd(site.host)}
                        className="text-[11px] text-terra-400 hover:text-terra-500 transition-colors"
                      >
                        + 规则
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="text-center text-sand-400 text-sm py-12">暂无浏览记录</div>
        )}
      </div>
    </div>
  )
}
