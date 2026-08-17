import { useState } from 'react'
import type { Group, SiteRule } from '../shared/types'

const COLORS = ['#C96442', '#8B6CC1', '#D47580', '#D4A13A', '#5BA884', '#6B8EBE', '#C4854C', '#7BA4A8']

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

  function ruleCount(groupId: string): number {
    return rules.filter((r) => r.groupId === groupId).length
  }

  function remove(id: string) {
    const count = ruleCount(id)
    if (count > 0 && !confirm(`该分组下有 ${count} 条规则，删除后这些规则将不再归属任何分组。确定删除？`)) return
    onSave(groups.filter((g) => g.id !== id))
    onSaveRules(rules.map((r) => r.groupId === id ? { ...r, groupId: null } : r))
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-8">
        <h2 className="text-xl font-semibold">分组</h2>
        <button onClick={startAdd} className="text-sm px-4 py-2 bg-sand-900 hover:bg-sand-800 text-white rounded-xl transition-colors">
          添加分组
        </button>
      </div>

      {editingId && (
        <div className="bg-white rounded-2xl p-5 mb-4 border border-sand-200">
          <div className="space-y-4">
            <div>
              <label className="block text-xs text-sand-500 mb-1.5">组名</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="如：论坛、社交媒体"
                className="w-full bg-white border border-sand-300 rounded-xl px-3 py-2 text-sm text-sand-900 placeholder-sand-400 focus:outline-none focus:border-terra-400"
                autoFocus
              />
            </div>
            <div>
              <label className="block text-xs text-sand-500 mb-1.5">每日预算（分钟）</label>
              <input
                type="number"
                value={budget}
                onChange={(e) => setBudget(Math.max(1, parseInt(e.target.value) || 1))}
                min={1}
                className="w-32 bg-white border border-sand-300 rounded-xl px-3 py-2 text-sm text-sand-900 focus:outline-none focus:border-terra-400"
              />
            </div>
            <div>
              <label className="block text-xs text-sand-500 mb-1.5">颜色</label>
              <div className="flex gap-2.5">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setColor(c)}
                    className={`w-7 h-7 rounded-full transition-transform ${color === c ? 'scale-125 ring-2 ring-terra-400 ring-offset-2 ring-offset-white' : 'hover:scale-110'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button onClick={save} className="text-sm px-4 py-2 bg-sand-900 hover:bg-sand-800 text-white rounded-xl transition-colors">
                保存
              </button>
              <button onClick={() => setEditingId(null)} className="text-sm px-4 py-2 bg-white border border-sand-300 hover:bg-sand-50 text-sand-600 rounded-xl transition-colors">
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
          {groups.map((g) => (
            <div key={g.id} className="flex items-center gap-3 bg-white rounded-2xl border border-sand-200 px-5 py-3.5 group">
              <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: g.color }} />
              <div className="flex-1 min-w-0">
                <span className="text-sm text-sand-800">{g.name}</span>
                <span className="text-xs text-sand-400 ml-2">{g.dailyBudgetMinutes} 分钟/天</span>
                {ruleCount(g.id) > 0 && (
                  <span className="text-xs text-sand-400 ml-2">{ruleCount(g.id)} 条规则</span>
                )}
              </div>
              <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button onClick={() => startEdit(g)} className="text-xs px-2.5 py-1 text-sand-400 hover:text-sand-700 transition-colors">
                  编辑
                </button>
                <button onClick={() => remove(g.id)} className="text-xs px-2.5 py-1 text-red-400 hover:text-red-500 transition-colors">
                  删除
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
