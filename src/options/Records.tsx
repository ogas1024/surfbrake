import { useState, useEffect } from 'react'
import type { Settings, TimeRecord, SiteRule, Group } from '../shared/types'
import { getLogicalDate, formatDuration } from '../shared/date-utils'

interface Props {
  settings: Settings
  rules: SiteRule[]
  groups: Group[]
  onSaveRules: (rules: SiteRule[]) => void
  onNavigate: (page: string) => void
}

export default function Records({ settings, rules, groups, onSaveRules, onNavigate }: Props) {
  const [date, setDate] = useState(() => getLogicalDate(settings.dayResetHour))
  const [records, setRecords] = useState<{ host: string; seconds: number }[]>([])
  const [search, setSearch] = useState('')
  const [addingHost, setAddingHost] = useState<string | null>(null)
  const [addGroupId, setAddGroupId] = useState<string | null>(null)
  const [addBudget, setAddBudget] = useState(false)
  const [addBudgetMinutes, setAddBudgetMinutes] = useState(30)

  const isToday = date === getLogicalDate(settings.dayResetHour)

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

  function hasRule(host: string): boolean {
    return rules.some((r) => r.pattern === host || (r.includeSubdomains && host.endsWith('.' + r.pattern)))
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
      includeSubdomains: true,
      dailyBudgetMinutes: addBudget ? addBudgetMinutes : null,
      groupId: addGroupId,
    }
    onSaveRules([...rules, rule])
    setAddingHost(null)
  }

  const filtered = search
    ? records.filter((r) => r.host.includes(search.toLowerCase()))
    : records

  const totalSeconds = filtered.reduce((s, r) => s + r.seconds, 0)
  const maxSeconds = filtered.length > 0 ? filtered[0].seconds : 1

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-semibold">浏览记录</h2>
        <div className="flex items-center gap-3">
          <input
            type="text"
            placeholder="搜索站点..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="text-sm bg-zinc-800 border border-zinc-700 rounded-md px-3 py-1.5 text-zinc-200 placeholder-zinc-500 w-40 focus:outline-none focus:border-indigo-500"
          />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="text-sm bg-zinc-800 border border-zinc-700 rounded-md px-3 py-1.5 text-zinc-200 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {addingHost && (
        <div className="bg-zinc-800 rounded-lg p-4 mb-4 border border-indigo-500/30">
          <div className="text-sm text-zinc-200 mb-3">
            将 <span className="font-mono text-indigo-400">{addingHost}</span> 加入规则
          </div>
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <label className="text-xs text-zinc-400">分组</label>
              <select
                value={addGroupId ?? ''}
                onChange={(e) => setAddGroupId(e.target.value || null)}
                className="text-sm bg-zinc-900 border border-zinc-700 rounded-md px-2 py-1 text-zinc-200 focus:outline-none focus:border-indigo-500"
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
                className="rounded border-zinc-600 bg-zinc-900 text-indigo-600"
              />
              <span className="text-xs text-zinc-400">独立预算</span>
            </label>
            {addBudget && (
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  value={addBudgetMinutes}
                  onChange={(e) => setAddBudgetMinutes(Math.max(1, parseInt(e.target.value) || 1))}
                  min={1}
                  className="w-16 text-sm bg-zinc-900 border border-zinc-700 rounded-md px-2 py-1 text-zinc-200 focus:outline-none focus:border-indigo-500"
                />
                <span className="text-xs text-zinc-500">分钟</span>
              </div>
            )}
            <div className="flex gap-2 ml-auto">
              <button onClick={confirmQuickAdd} className="text-xs px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-md transition-colors">
                添加
              </button>
              <button onClick={() => setAddingHost(null)} className="text-xs px-3 py-1.5 bg-zinc-700 hover:bg-zinc-600 text-zinc-300 rounded-md transition-colors">
                取消
              </button>
            </div>
          </div>
          {groups.length === 0 && (
            <div className="text-xs text-zinc-500 mt-2">
              还没有分组，
              <button onClick={() => onNavigate('groups')} className="text-indigo-400 hover:text-indigo-300">去创建</button>
            </div>
          )}
        </div>
      )}

      <div className="bg-zinc-900/50 rounded-lg border border-zinc-800/50 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800/50">
          <span className="text-sm text-zinc-400">
            {isToday ? '今日' : date} · {filtered.length} 个站点
          </span>
          <span className="text-sm text-zinc-400">总计 {formatDuration(totalSeconds)}</span>
        </div>

        {filtered.length > 0 ? (
          <div className="divide-y divide-zinc-800/30">
            {filtered.map((site, i) => {
              const managed = hasRule(site.host)
              return (
                <div key={site.host} className="flex items-center gap-4 px-4 py-2.5 hover:bg-zinc-800/30 transition-colors group">
                  <span className="text-xs text-zinc-600 w-6 text-right tabular-nums">{i + 1}</span>
                  <span className="text-sm text-zinc-200 w-44 truncate shrink-0">{site.host}</span>
                  {managed && <span className="text-[10px] text-indigo-400/60 bg-indigo-500/10 px-1.5 py-0.5 rounded shrink-0">已管控</span>}
                  <div className="flex-1 h-4 bg-zinc-800/50 rounded overflow-hidden">
                    <div
                      className="h-full bg-indigo-500/40 rounded transition-all"
                      style={{ width: `${(site.seconds / maxSeconds) * 100}%` }}
                    />
                  </div>
                  <span className="text-xs text-zinc-400 font-mono tabular-nums w-20 text-right shrink-0">
                    {formatDuration(site.seconds)}
                  </span>
                  <span className="text-xs text-zinc-600 w-10 text-right tabular-nums">
                    {totalSeconds > 0 ? `${Math.round((site.seconds / totalSeconds) * 100)}%` : ''}
                  </span>
                  {!managed && (
                    <button
                      onClick={() => startQuickAdd(site.host)}
                      className="text-xs text-indigo-400 hover:text-indigo-300 opacity-0 group-hover:opacity-100 transition-all shrink-0"
                    >
                      + 规则
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        ) : (
          <div className="text-center text-zinc-500 text-sm py-12">暂无浏览记录</div>
        )}
      </div>
    </div>
  )
}
