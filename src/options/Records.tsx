import { useState, useEffect } from 'react'
import type { Settings, TimeRecord, SiteRule, Group } from '../shared/types'
import { getLogicalDate, formatDuration } from '../shared/date-utils'
import { hasMatchingRule } from '../shared/match-utils'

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
    return hasMatchingRule(host, rules)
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
            className="text-sm bg-white border border-gray-200 rounded-lg px-3 py-1.5 text-gray-900 placeholder-gray-300 w-40 focus:outline-none focus:border-blue-500"
          />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="text-sm bg-white border border-gray-200 rounded-lg px-3 py-1.5 text-gray-900 focus:outline-none focus:border-blue-500"
          />
        </div>
      </div>

      {addingHost && (
        <div className="bg-white rounded-xl p-4 mb-4 border border-blue-200">
          <div className="text-sm text-gray-700 mb-3">
            将 <span className="font-mono text-blue-600">{addingHost}</span> 加入规则
          </div>
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <label className="text-xs text-gray-500">分组</label>
              <select
                value={addGroupId ?? ''}
                onChange={(e) => setAddGroupId(e.target.value || null)}
                className="text-sm bg-white border border-gray-200 rounded-lg px-2 py-1 text-gray-700 focus:outline-none focus:border-blue-500"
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
                className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-xs text-gray-500">独立预算</span>
            </label>
            {addBudget && (
              <div className="flex items-center gap-1">
                <input
                  type="number"
                  value={addBudgetMinutes}
                  onChange={(e) => setAddBudgetMinutes(Math.max(1, parseInt(e.target.value) || 1))}
                  min={1}
                  className="w-16 text-sm bg-white border border-gray-200 rounded-lg px-2 py-1 text-gray-900 focus:outline-none focus:border-blue-500"
                />
                <span className="text-xs text-gray-400">分钟</span>
              </div>
            )}
            <div className="flex gap-2 ml-auto">
              <button onClick={confirmQuickAdd} className="text-xs px-3 py-1.5 bg-gray-900 hover:bg-gray-800 text-white rounded-lg transition-colors">
                添加
              </button>
              <button onClick={() => setAddingHost(null)} className="text-xs px-3 py-1.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-600 rounded-lg transition-colors">
                取消
              </button>
            </div>
          </div>
          {groups.length === 0 && (
            <div className="text-xs text-gray-400 mt-2">
              还没有分组，
              <button onClick={() => onNavigate('groups')} className="text-blue-600 hover:text-blue-700">去创建</button>
            </div>
          )}
        </div>
      )}

      <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
          <span className="text-sm text-gray-500">
            {isToday ? '今日' : date} · {filtered.length} 个站点
          </span>
          <span className="text-sm text-gray-500">总计 {formatDuration(totalSeconds)}</span>
        </div>

        {filtered.length > 0 ? (
          <div className="divide-y divide-gray-50">
            {filtered.map((site, i) => {
              const managed = hasRule(site.host)
              return (
                <div key={site.host} className="flex items-center gap-4 px-4 py-2.5 hover:bg-gray-50 transition-colors group">
                  <span className="text-xs text-gray-300 w-6 text-right tabular-nums">{i + 1}</span>
                  <span className="text-sm text-gray-700 w-44 truncate shrink-0">{site.host}</span>
                  {managed && <span className="text-[10px] text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded shrink-0">已管控</span>}
                  <div className="flex-1 h-4 bg-gray-100 rounded overflow-hidden">
                    <div
                      className="h-full bg-blue-400/50 rounded transition-all"
                      style={{ width: `${(site.seconds / maxSeconds) * 100}%` }}
                    />
                  </div>
                  <span className="text-xs text-gray-400 font-mono tabular-nums w-20 text-right shrink-0">
                    {formatDuration(site.seconds)}
                  </span>
                  <span className="text-xs text-gray-300 w-10 text-right tabular-nums">
                    {totalSeconds > 0 ? `${Math.round((site.seconds / totalSeconds) * 100)}%` : ''}
                  </span>
                  {!managed && (
                    <button
                      onClick={() => startQuickAdd(site.host)}
                      className="text-xs text-blue-600 hover:text-blue-700 opacity-0 group-hover:opacity-100 transition-all shrink-0"
                    >
                      + 规则
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        ) : (
          <div className="text-center text-gray-400 text-sm py-12">暂无浏览记录</div>
        )}
      </div>
    </div>
  )
}
