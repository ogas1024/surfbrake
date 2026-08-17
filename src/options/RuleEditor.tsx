import { useState } from 'react'
import type { SiteRule, Group } from '../shared/types'

interface Props {
  rules: SiteRule[]
  groups: Group[]
  onSave: (rules: SiteRule[]) => void
}

export default function RuleEditor({ rules, groups, onSave }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [pattern, setPattern] = useState('')
  const [includeSubdomains, setIncludeSubdomains] = useState(true)
  const [hasBudget, setHasBudget] = useState(false)
  const [budgetMinutes, setBudgetMinutes] = useState(10)
  const [groupId, setGroupId] = useState<string | null>(null)

  function startAdd() {
    setEditingId('__new__')
    setPattern('')
    setIncludeSubdomains(true)
    setHasBudget(false)
    setBudgetMinutes(10)
    setGroupId(null)
  }

  function startEdit(r: SiteRule) {
    setEditingId(r.id)
    setPattern(r.pattern)
    setIncludeSubdomains(r.includeSubdomains)
    setHasBudget(r.dailyBudgetMinutes != null)
    setBudgetMinutes(r.dailyBudgetMinutes ?? 10)
    setGroupId(r.groupId)
  }

  function save() {
    const trimmed = pattern.trim().toLowerCase().replace(/^(https?:\/\/)?(www\.)?/, '')
    if (!trimmed) return

    const rule: SiteRule = {
      id: editingId === '__new__' ? crypto.randomUUID() : editingId!,
      pattern: trimmed,
      includeSubdomains,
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

  function getGroupForRule(r: SiteRule): Group | undefined {
    return groups.find((g) => g.id === r.groupId)
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-zinc-100">站点规则</h2>
        <button onClick={startAdd} className="text-sm px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-md transition-colors">
          添加规则
        </button>
      </div>

      {editingId && (
        <div className="bg-zinc-800 rounded-lg p-4 mb-4 border border-zinc-700">
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">域名</label>
              <input
                value={pattern}
                onChange={(e) => setPattern(e.target.value)}
                placeholder="如：linux.do, reddit.com"
                className="w-full bg-zinc-900 border border-zinc-700 rounded-md px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:border-indigo-500"
                autoFocus
              />
            </div>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeSubdomains}
                onChange={(e) => setIncludeSubdomains(e.target.checked)}
                className="rounded border-zinc-600 bg-zinc-900 text-indigo-600 focus:ring-indigo-500 focus:ring-offset-zinc-800"
              />
              <span className="text-sm text-zinc-300">包含子域名</span>
            </label>

            <div>
              <label className="flex items-center gap-2 cursor-pointer mb-2">
                <input
                  type="checkbox"
                  checked={hasBudget}
                  onChange={(e) => setHasBudget(e.target.checked)}
                  className="rounded border-zinc-600 bg-zinc-900 text-indigo-600 focus:ring-indigo-500 focus:ring-offset-zinc-800"
                />
                <span className="text-sm text-zinc-300">独立时间预算</span>
              </label>
              {hasBudget && (
                <div className="ml-6">
                  <input
                    type="number"
                    value={budgetMinutes}
                    onChange={(e) => setBudgetMinutes(Math.max(1, parseInt(e.target.value) || 1))}
                    min={1}
                    className="w-32 bg-zinc-900 border border-zinc-700 rounded-md px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
                  />
                  <span className="text-xs text-zinc-500 ml-2">分钟/天</span>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">所属分组</label>
              <select
                value={groupId ?? ''}
                onChange={(e) => setGroupId(e.target.value || null)}
                className="w-full bg-zinc-900 border border-zinc-700 rounded-md px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-indigo-500"
              >
                <option value="">不属于任何分组</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}（{g.dailyBudgetMinutes} 分钟/天）
                  </option>
                ))}
              </select>
            </div>

            <div className="flex gap-2 pt-1">
              <button onClick={save} className="text-sm px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-md transition-colors">
                保存
              </button>
              <button onClick={() => setEditingId(null)} className="text-sm px-3 py-1.5 bg-zinc-700 hover:bg-zinc-600 text-zinc-300 rounded-md transition-colors">
                取消
              </button>
            </div>
          </div>
        </div>
      )}

      {rules.length === 0 && !editingId ? (
        <p className="text-sm text-zinc-500 py-4">还没有规则。添加站点来开始追踪和管控。</p>
      ) : (
        <div className="space-y-2">
          {rules.map((r) => {
            const group = getGroupForRule(r)
            return (
              <div key={r.id} className="flex items-center gap-3 bg-zinc-800/50 rounded-lg px-4 py-3 group">
                {group && <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: group.color }} />}
                <div className="flex-1 min-w-0">
                  <span className="text-sm text-zinc-200 font-mono">{r.pattern}</span>
                  {r.includeSubdomains && <span className="text-xs text-zinc-600 ml-1">*</span>}
                  <div className="flex gap-2 mt-0.5">
                    {r.dailyBudgetMinutes != null && (
                      <span className="text-xs text-amber-400/70">{r.dailyBudgetMinutes} 分钟</span>
                    )}
                    {group && (
                      <span className="text-xs text-zinc-500">{group.name}</span>
                    )}
                  </div>
                </div>
                <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button onClick={() => startEdit(r)} className="text-xs px-2 py-1 text-zinc-400 hover:text-zinc-200 transition-colors">
                    编辑
                  </button>
                  <button onClick={() => remove(r.id)} className="text-xs px-2 py-1 text-red-400 hover:text-red-300 transition-colors">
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
