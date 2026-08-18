import { useState, useEffect } from 'react'
import type { Group, SiteRule } from '../shared/types'
import { hostMatchesRule } from '../shared/match-utils'
import { formatDuration } from '../shared/date-utils'

const COLORS = ['#C49A85', '#A594C0', '#C29BA0', '#BBA97E', '#82AD95', '#92A4BF', '#C0A080', '#8AABAF']
const MODE_LABELS: Record<string, string> = { domain: '域名', host: '精确', prefix: '前缀', regex: '正则' }

interface Props {
  groups: Group[]
  rules: SiteRule[]
  onSave: (groups: Group[]) => void
  onSaveRules: (rules: SiteRule[]) => void
}

export default function GroupManager({ groups, rules, onSave, onSaveRules }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [budget, setBudget] = useState(30)
  const [color, setColor] = useState(COLORS[0])
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [quickAddPattern, setQuickAddPattern] = useState('')
  const [todayStats, setTodayStats] = useState<{ host: string; seconds: number }[]>([])

  useEffect(() => {
    browser.runtime.sendMessage({ type: 'GET_TODAY_STATS' }).then((stats: any) => {
      setTodayStats(stats ?? [])
    })
  }, [])

  function startAdd() {
    setEditingId('__new__')
    setName('')
    setBudget(30)
    setColor(COLORS[groups.length % COLORS.length])
  }

  function startEdit(g: Group) {
    setEditingId(g.id)
    setName(g.name)
    setBudget(g.dailyBudgetMinutes)
    setColor(g.color)
  }

  function save() {
    if (!name.trim()) return
    if (editingId === '__new__') {
      onSave([...groups, { id: crypto.randomUUID(), name: name.trim(), dailyBudgetMinutes: budget, color }])
    } else {
      onSave(groups.map((g) => (g.id === editingId ? { ...g, name: name.trim(), dailyBudgetMinutes: budget, color } : g)))
    }
    setEditingId(null)
  }

  function rulesForGroup(groupId: string): SiteRule[] {
    return rules.filter((r) => r.groupId === groupId)
  }

  function getGroupUsage(groupId: string): number {
    const groupRules = rules.filter((r) => r.groupId === groupId)
    let used = 0
    for (const stat of todayStats) {
      if (groupRules.some((r) => hostMatchesRule(stat.host, r))) used += stat.seconds
    }
    return used
  }

  function toggleExpand(groupId: string) {
    setExpandedId(expandedId === groupId ? null : groupId)
    setQuickAddPattern('')
  }

  function ungroupRule(ruleId: string) {
    onSaveRules(rules.map((r) => r.id === ruleId ? { ...r, groupId: null } : r))
  }

  function deleteRule(ruleId: string) {
    onSaveRules(rules.filter((r) => r.id !== ruleId))
  }

  function quickAddRule(groupId: string) {
    const trimmed = quickAddPattern.trim().toLowerCase().replace(/^(https?:\/\/)?(www\.)?/, '')
    if (!trimmed) return
    onSaveRules([...rules, {
      id: crypto.randomUUID(),
      pattern: trimmed,
      matchMode: 'domain' as const,
      dailyBudgetMinutes: null,
      groupId,
    }])
    setQuickAddPattern('')
  }

  function remove(id: string) {
    const count = rulesForGroup(id).length
    if (count > 0 && !confirm(`该分组下有 ${count} 条规则，删除后这些规则将不再归属任何分组。确定删除？`)) return
    onSave(groups.filter((g) => g.id !== id))
    onSaveRules(rules.map((r) => r.groupId === id ? { ...r, groupId: null } : r))
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <h2 className="text-xl font-display font-medium">分组</h2>
        <button onClick={startAdd} className="h-9 px-5 text-sm font-medium bg-sand-900 hover:bg-sand-800 text-white rounded-xl transition-all active:scale-[0.97]">
          添加分组
        </button>
      </div>

      {editingId && (
        <div className="bg-white rounded-2xl p-5 mb-4 border border-sand-200/60 shadow-sm">
          <div className="space-y-4">
            <div>
              <label className="block text-[13px] text-sand-500 mb-1.5">组名</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="如：论坛、社交媒体"
                className="w-full h-9 bg-white/60 border border-sand-200 rounded-xl px-3.5 text-sm text-sand-900 placeholder-sand-400 focus:outline-none focus:ring-2 focus:ring-terra-100 focus:border-terra-300 transition-colors"
                autoFocus
              />
            </div>
            <div>
              <label className="block text-[13px] text-sand-500 mb-1.5">每日预算（分钟）</label>
              <input
                type="number"
                value={budget}
                onChange={(e) => setBudget(Math.max(1, parseInt(e.target.value) || 1))}
                min={1}
                className="w-32 h-9 bg-white/60 border border-sand-200 rounded-xl px-3.5 text-sm text-sand-900 focus:outline-none focus:ring-2 focus:ring-terra-100 focus:border-terra-300 transition-colors"
              />
            </div>
            <div>
              <label className="block text-[13px] text-sand-500 mb-2">颜色</label>
              <div className="flex gap-3">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setColor(c)}
                    className={`w-7 h-7 rounded-full transition-all ${color === c ? 'scale-110 ring-2 ring-sand-900 ring-offset-2 ring-offset-white' : 'hover:scale-105'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button onClick={save} className="h-9 px-5 text-sm font-medium bg-sand-900 hover:bg-sand-800 text-white rounded-xl transition-all active:scale-[0.97]">
                保存
              </button>
              <button onClick={() => setEditingId(null)} className="h-9 px-5 text-sm font-medium bg-white border border-sand-200 hover:bg-sand-50 text-sand-600 rounded-xl transition-colors">
                取消
              </button>
            </div>
          </div>
        </div>
      )}

      {groups.length === 0 && !editingId ? (
        <p className="text-sm text-sand-400 py-6">还没有分组。创建一个分组来管理多个站点的共享预算。</p>
      ) : (
        <div className="space-y-2">
          {groups.map((g) => {
            const groupRules = rulesForGroup(g.id)
            const isExpanded = expandedId === g.id
            const used = getGroupUsage(g.id)
            const budget = g.dailyBudgetMinutes * 60
            const pct = budget > 0 ? Math.min(100, (used / budget) * 100) : 0
            return (
              <div key={g.id} className="bg-white rounded-2xl border border-sand-200/60 shadow-sm hover:shadow transition-shadow duration-200 overflow-hidden">
                <div
                  className="flex items-center gap-3 px-5 py-3.5 cursor-pointer group"
                  onClick={() => toggleExpand(g.id)}
                >
                  <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: g.color }} />
                  <div className="flex-1 min-w-0">
                    <div>
                      <span className="text-[13px] text-sand-800">{g.name}</span>
                      <span className="text-xs text-sand-400 ml-2">{g.dailyBudgetMinutes} 分钟/天</span>
                      {groupRules.length > 0 && (
                        <span className="text-xs text-sand-400 ml-2">{groupRules.length} 条规则</span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 mt-1.5">
                      <div className="h-1.5 bg-sand-100 rounded-full overflow-hidden w-32">
                        <div
                          className={`h-full rounded-full transition-all ${pct >= 100 ? 'bg-red-500' : pct >= 80 ? 'bg-amber-500' : ''}`}
                          style={{ width: `${pct}%`, backgroundColor: pct < 80 ? g.color : undefined }}
                        />
                      </div>
                      <span className="text-[11px] text-sand-400 font-mono tabular-nums">
                        {formatDuration(used)} / {formatDuration(budget)}
                      </span>
                    </div>
                  </div>
                  <svg className={`w-3.5 h-3.5 text-sand-400 transition-transform duration-200 shrink-0 ${isExpanded ? 'rotate-180' : ''}`} viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M3 4.5l3 3 3-3" />
                  </svg>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => startEdit(g)} className="text-xs px-2.5 py-1 text-sand-400 hover:text-sand-700 transition-colors">
                      编辑
                    </button>
                    <button onClick={() => remove(g.id)} className="text-xs px-2.5 py-1 text-red-400 hover:text-red-500 transition-colors">
                      删除
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-sand-100 px-5 py-3">
                    {groupRules.length > 0 ? (
                      <div className="space-y-0.5">
                        {groupRules.map((r) => {
                          const ruleUsed = todayStats.filter((s) => hostMatchesRule(s.host, r)).reduce((sum, s) => sum + s.seconds, 0)
                          return (
                            <div key={r.id} className="flex items-center gap-2 py-1.5 group/rule">
                              <span className="text-xs text-sand-700 font-mono truncate flex-1">{r.pattern}</span>
                              <span className="text-[11px] text-sand-400 font-mono tabular-nums shrink-0">
                                {formatDuration(ruleUsed)}
                              </span>
                              <span className="text-[10px] text-sand-400 bg-sand-100 px-1.5 py-0.5 rounded-lg shrink-0">
                                {MODE_LABELS[r.matchMode] ?? r.matchMode}
                              </span>
                              {r.dailyBudgetMinutes != null && (
                                <span className="text-[10px] text-amber-600 shrink-0">{r.dailyBudgetMinutes} 分钟</span>
                              )}
                              <div className="flex gap-1 opacity-0 group-hover/rule:opacity-100 transition-opacity shrink-0">
                                <button onClick={() => ungroupRule(r.id)} className="text-[11px] text-sand-400 hover:text-sand-700 transition-colors">
                                  移出
                                </button>
                                <button onClick={() => deleteRule(r.id)} className="text-[11px] text-red-400 hover:text-red-500 transition-colors">
                                  删除
                                </button>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-sand-400 py-1">暂无规则</p>
                    )}
                    <div className="flex items-center gap-2 mt-2 pt-2 border-t border-sand-100/60">
                      <input
                        value={quickAddPattern}
                        onChange={(e) => setQuickAddPattern(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        placeholder="输入域名添加规则..."
                        className="flex-1 h-7 bg-sand-50 border border-sand-200 rounded-lg px-2.5 text-xs text-sand-900 placeholder-sand-400 focus:outline-none focus:border-terra-300 transition-colors font-mono"
                        onKeyDown={(e) => e.key === 'Enter' && quickAddRule(g.id)}
                      />
                      <button
                        onClick={() => quickAddRule(g.id)}
                        className="h-7 px-3 text-xs font-medium bg-sand-900 hover:bg-sand-800 text-white rounded-lg transition-all active:scale-[0.97] shrink-0"
                      >
                        添加
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
