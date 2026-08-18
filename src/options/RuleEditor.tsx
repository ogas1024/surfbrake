import { useState, useEffect } from 'react'
import type { SiteRule, Group, MatchMode } from '../shared/types'
import { hostMatchesRule } from '../shared/match-utils'
import { formatDuration } from '../shared/date-utils'

interface Props {
  rules: SiteRule[]
  groups: Group[]
  onSave: (rules: SiteRule[]) => void
  onSaveGroups: (groups: Group[]) => void
}

const GROUP_COLORS = ['#C49A85', '#A594C0', '#C29BA0', '#BBA97E', '#82AD95', '#92A4BF', '#C0A080', '#8AABAF']

const MATCH_MODES: { value: MatchMode; label: string; hint: string; placeholder: string }[] = [
  { value: 'domain', label: '域名', hint: '匹配该域名及所有子域名', placeholder: 'linux.do' },
  { value: 'host', label: '精确主机', hint: '仅匹配这个主机名', placeholder: 'blog.example.com' },
  { value: 'prefix', label: 'URL 前缀', hint: '匹配以此开头的地址', placeholder: 'reddit.com/r/programming' },
  { value: 'regex', label: '正则表达式', hint: '正则匹配主机名', placeholder: '.*\\.example\\.com' },
]

export default function RuleEditor({ rules, groups, onSave, onSaveGroups }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [pattern, setPattern] = useState('')
  const [matchMode, setMatchMode] = useState<MatchMode>('domain')
  const [hasBudget, setHasBudget] = useState(false)
  const [budgetMinutes, setBudgetMinutes] = useState(10)
  const [groupId, setGroupId] = useState<string | null>(null)
  const [testUrl, setTestUrl] = useState('')
  const [creatingGroup, setCreatingGroup] = useState(false)
  const [newGroupName, setNewGroupName] = useState('')
  const [newGroupBudget, setNewGroupBudget] = useState(30)
  const [newGroupColor, setNewGroupColor] = useState(GROUP_COLORS[0])
  const [todayStats, setTodayStats] = useState<{ host: string; seconds: number }[]>([])

  useEffect(() => {
    browser.runtime.sendMessage({ type: 'GET_TODAY_STATS' }).then((stats: any) => {
      setTodayStats(stats ?? [])
    })
  }, [])

  function startAdd() {
    setEditingId('__new__')
    setPattern('')
    setMatchMode('domain')
    setHasBudget(false)
    setBudgetMinutes(10)
    setGroupId(null)
    setTestUrl('')
    setCreatingGroup(false)
  }

  function handleGroupSelect(value: string) {
    if (value === '__create__') {
      setCreatingGroup(true)
      setNewGroupName('')
      setNewGroupBudget(30)
      setNewGroupColor(GROUP_COLORS[groups.length % GROUP_COLORS.length])
    } else {
      setGroupId(value || null)
    }
  }

  function confirmCreateGroup() {
    if (!newGroupName.trim()) return
    const newGroup: Group = {
      id: crypto.randomUUID(),
      name: newGroupName.trim(),
      dailyBudgetMinutes: newGroupBudget,
      color: newGroupColor,
    }
    onSaveGroups([...groups, newGroup])
    setGroupId(newGroup.id)
    setCreatingGroup(false)
  }

  function startEdit(r: SiteRule) {
    setEditingId(r.id)
    setPattern(r.pattern)
    setMatchMode(r.matchMode)
    setHasBudget(r.dailyBudgetMinutes != null)
    setBudgetMinutes(r.dailyBudgetMinutes ?? 10)
    setGroupId(r.groupId)
    setTestUrl('')
  }

  function save() {
    let trimmed = pattern.trim()
    if (matchMode !== 'regex') {
      trimmed = trimmed.toLowerCase().replace(/^(https?:\/\/)?(www\.)?/, '')
    }
    if (!trimmed) return

    const rule: SiteRule = {
      id: editingId === '__new__' ? crypto.randomUUID() : editingId!,
      pattern: trimmed,
      matchMode,
      dailyBudgetMinutes: hasBudget ? budgetMinutes : null,
      groupId,
    }

    if (editingId === '__new__') {
      onSave([...rules, rule])
    } else {
      onSave(rules.map((r) => (r.id === editingId ? rule : r)))
    }
    setEditingId(null)
  }

  function remove(id: string) {
    onSave(rules.filter((r) => r.id !== id))
  }

  function testMatch(): boolean | null {
    const trimmed = pattern.trim()
    if (!trimmed || !testUrl.trim()) return null
    let url = testUrl.trim()
    if (!/^https?:\/\//.test(url)) url = 'https://' + url
    let host: string
    try {
      host = new URL(url).hostname
      if (host.startsWith('www.')) host = host.slice(4)
    } catch {
      return false
    }
    const p = matchMode !== 'regex' ? trimmed.toLowerCase().replace(/^(https?:\/\/)?(www\.)?/, '') : trimmed
    switch (matchMode) {
      case 'domain':
        return host === p || host.endsWith('.' + p)
      case 'host':
        return host === p
      case 'prefix': {
        const normalized = url.replace(/^https?:\/\/(www\.)?/, '')
        return normalized.startsWith(p)
      }
      case 'regex':
        try { return new RegExp(p).test(host) } catch { return false }
    }
  }

  function getGroupForRule(r: SiteRule): Group | undefined {
    return groups.find((g) => g.id === r.groupId)
  }

  function getRuleUsage(r: SiteRule): number {
    return todayStats.filter((s) => hostMatchesRule(s.host, r)).reduce((sum, s) => sum + s.seconds, 0)
  }

  const modeInfo = MATCH_MODES.find((m) => m.value === matchMode)!
  const matchResult = testMatch()

  const modeLabels: Record<MatchMode, string> = { domain: '域名', host: '精确', prefix: '前缀', regex: '正则' }

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <h2 className="text-xl font-display font-medium">站点规则</h2>
        <button onClick={startAdd} className="h-9 px-5 text-sm font-medium bg-sand-900 hover:bg-sand-800 text-white rounded-xl transition-all active:scale-[0.97]">
          添加规则
        </button>
      </div>

      {editingId && (
        <div className="bg-white rounded-2xl p-5 mb-4 border border-sand-200/60 shadow-sm">
          <div className="space-y-4">
            <div>
              <label className="block text-[13px] text-sand-500 mb-2">匹配方式</label>
              <div className="flex gap-1.5">
                {MATCH_MODES.map((m) => (
                  <button
                    key={m.value}
                    onClick={() => setMatchMode(m.value)}
                    className={`text-[13px] h-8 px-3.5 rounded-xl font-medium transition-all border ${
                      matchMode === m.value
                        ? 'bg-sand-900 text-white border-sand-900'
                        : 'bg-white text-sand-500 border-sand-200 hover:text-sand-700 hover:border-sand-300'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-sand-400 mt-2">{modeInfo.hint}</p>
            </div>

            <div>
              <label className="block text-[13px] text-sand-500 mb-1.5">
                {matchMode === 'regex' ? '正则表达式' : matchMode === 'prefix' ? 'URL 前缀' : '域名'}
              </label>
              <input
                value={pattern}
                onChange={(e) => setPattern(e.target.value)}
                placeholder={modeInfo.placeholder}
                className="w-full h-9 bg-white/60 border border-sand-200 rounded-xl px-3.5 text-sm text-sand-900 placeholder-sand-400 focus:outline-none focus:ring-2 focus:ring-terra-100 focus:border-terra-300 font-mono transition-colors"
                autoFocus
              />
            </div>

            <div>
              <label className="block text-[13px] text-sand-500 mb-1.5">匹配测试</label>
              <div className="flex items-center gap-2">
                <input
                  value={testUrl}
                  onChange={(e) => setTestUrl(e.target.value)}
                  placeholder="输入 URL 测试是否匹配..."
                  className="flex-1 h-9 bg-white/60 border border-sand-200 rounded-xl px-3.5 text-sm text-sand-900 placeholder-sand-400 focus:outline-none focus:ring-2 focus:ring-terra-100 focus:border-terra-300 font-mono transition-colors"
                />
                {matchResult !== null && (
                  <span className={`text-xs h-7 px-3 rounded-lg inline-flex items-center shrink-0 font-medium ${matchResult ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-500'}`}>
                    {matchResult ? '匹配' : '不匹配'}
                  </span>
                )}
              </div>
            </div>

            <div>
              <label className="flex items-center gap-2 cursor-pointer mb-2">
                <input
                  type="checkbox"
                  checked={hasBudget}
                  onChange={(e) => setHasBudget(e.target.checked)}
                  className="rounded border-sand-300 text-terra-400 focus:ring-terra-400"
                />
                <span className="text-[13px] text-sand-700">独立时间预算</span>
              </label>
              {hasBudget && (
                <div className="ml-6 flex items-center gap-2">
                  <input
                    type="number"
                    value={budgetMinutes}
                    onChange={(e) => setBudgetMinutes(Math.max(1, parseInt(e.target.value) || 1))}
                    min={1}
                    className="w-24 h-9 bg-white/60 border border-sand-200 rounded-xl px-3.5 text-sm text-sand-900 focus:outline-none focus:ring-2 focus:ring-terra-100 focus:border-terra-300 transition-colors"
                  />
                  <span className="text-xs text-sand-400">分钟/天</span>
                </div>
              )}
            </div>

            <div>
              <label className="block text-[13px] text-sand-500 mb-1.5">所属分组</label>
              {creatingGroup ? (
                <div className="rounded-xl border border-sand-200 bg-sand-50/50 p-3.5 space-y-3">
                  <div className="flex gap-3">
                    <div className="flex-1">
                      <label className="block text-[11px] text-sand-400 mb-1">组名</label>
                      <input
                        value={newGroupName}
                        onChange={(e) => setNewGroupName(e.target.value)}
                        placeholder="如：论坛、社交媒体"
                        className="w-full h-8 bg-white border border-sand-200 rounded-lg px-3 text-sm text-sand-900 placeholder-sand-400 focus:outline-none focus:ring-2 focus:ring-terra-100 focus:border-terra-300 transition-colors"
                        autoFocus
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-sand-400 mb-1">每日预算</label>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          value={newGroupBudget}
                          onChange={(e) => setNewGroupBudget(Math.max(1, parseInt(e.target.value) || 1))}
                          min={1}
                          className="w-16 h-8 bg-white border border-sand-200 rounded-lg px-2.5 text-sm text-sand-900 focus:outline-none focus:ring-2 focus:ring-terra-100 focus:border-terra-300 transition-colors"
                        />
                        <span className="text-[11px] text-sand-400">分钟</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <div className="flex gap-2">
                      {GROUP_COLORS.map((c) => (
                        <button
                          key={c}
                          onClick={() => setNewGroupColor(c)}
                          className={`w-5.5 h-5.5 rounded-full transition-all ${newGroupColor === c ? 'scale-110 ring-2 ring-sand-900 ring-offset-1 ring-offset-sand-50' : 'hover:scale-105'}`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <button onClick={confirmCreateGroup} className="h-7 px-3 text-xs font-medium bg-sand-900 hover:bg-sand-800 text-white rounded-lg transition-all active:scale-[0.97]">
                        创建
                      </button>
                      <button onClick={() => setCreatingGroup(false)} className="h-7 px-3 text-xs font-medium text-sand-500 hover:text-sand-700 transition-colors">
                        取消
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <select
                  value={groupId ?? ''}
                  onChange={(e) => handleGroupSelect(e.target.value)}
                  className="w-full h-9 bg-white/60 border border-sand-200 rounded-xl px-3.5 text-sm text-sand-900 focus:outline-none focus:ring-2 focus:ring-terra-100 focus:border-terra-300 transition-colors"
                >
                  <option value="">不属于任何分组</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}（{g.dailyBudgetMinutes} 分钟/天）
                    </option>
                  ))}
                  <option value="__create__">+ 新建分组...</option>
                </select>
              )}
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

      {rules.length === 0 && !editingId ? (
        <p className="text-sm text-sand-400 py-6">还没有规则。添加站点来开始追踪和管控。</p>
      ) : (
        <div className="space-y-2">
          {rules.map((r) => {
            const group = getGroupForRule(r)
            const usage = getRuleUsage(r)
            const budgetPct = r.dailyBudgetMinutes != null
              ? Math.min(100, (usage / (r.dailyBudgetMinutes * 60)) * 100)
              : 0
            return (
              <div key={r.id} className="flex items-center gap-3 bg-white rounded-2xl border border-sand-200/60 shadow-sm hover:shadow px-5 py-3.5 group transition-shadow duration-200">
                {group && <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: group.color }} />}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] text-sand-800 font-mono truncate">{r.pattern}</span>
                    <span className="text-[10px] text-sand-400 bg-sand-100 px-1.5 py-0.5 rounded-lg shrink-0">
                      {modeLabels[r.matchMode]}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[11px] text-sand-500 font-mono tabular-nums">
                      今日 {formatDuration(usage)}
                    </span>
                    {r.dailyBudgetMinutes != null && (
                      <>
                        <div className="h-1.5 bg-sand-100 rounded-full overflow-hidden w-16">
                          <div
                            className={`h-full rounded-full transition-all ${budgetPct >= 100 ? 'bg-red-500' : budgetPct >= 80 ? 'bg-amber-500' : 'bg-terra-400'}`}
                            style={{ width: `${budgetPct}%` }}
                          />
                        </div>
                        <span className="text-[11px] text-sand-400 font-mono tabular-nums">
                          / {r.dailyBudgetMinutes}m
                        </span>
                      </>
                    )}
                    {group && (
                      <span className="text-[11px] text-sand-400">{group.name}</span>
                    )}
                  </div>
                </div>
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => startEdit(r)} className="text-xs px-2.5 py-1 text-sand-400 hover:text-sand-700 transition-colors">
                    编辑
                  </button>
                  <button onClick={() => remove(r.id)} className="text-xs px-2.5 py-1 text-red-400 hover:text-red-500 transition-colors">
                    删除
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
