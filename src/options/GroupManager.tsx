import { useState } from 'react'
import type { Group, SiteRule } from '../shared/types'

const COLORS = ['#6366f1', '#ec4899', '#f59e0b', '#10b981', '#3b82f6', '#8b5cf6', '#ef4444', '#06b6d4']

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
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold">分组</h2>
        <button onClick={startAdd} className="text-sm px-3 py-1.5 bg-gray-900 hover:bg-gray-800 text-white rounded-lg transition-colors">
          添加分组
        </button>
      </div>

      {editingId && (
        <div className="bg-white rounded-xl p-4 mb-4 border border-gray-200">
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-gray-500 mb-1">组名</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="如：论坛、社交媒体"
                className="w-full bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-900 placeholder-gray-300 focus:outline-none focus:border-blue-500"
                autoFocus
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">每日预算（分钟）</label>
              <input
                type="number"
                value={budget}
                onChange={(e) => setBudget(Math.max(1, parseInt(e.target.value) || 1))}
                min={1}
                className="w-32 bg-white border border-gray-200 rounded-lg px-3 py-2 text-sm text-gray-900 focus:outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-500 mb-1">颜色</label>
              <div className="flex gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    onClick={() => setColor(c)}
                    className={`w-6 h-6 rounded-full transition-transform ${color === c ? 'scale-125 ring-2 ring-blue-500 ring-offset-2 ring-offset-white' : 'hover:scale-110'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button onClick={save} className="text-sm px-3 py-1.5 bg-gray-900 hover:bg-gray-800 text-white rounded-lg transition-colors">
                保存
              </button>
              <button onClick={() => setEditingId(null)} className="text-sm px-3 py-1.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-600 rounded-lg transition-colors">
                取消
              </button>
            </div>
          </div>
        </div>
      )}

      {groups.length === 0 && !editingId ? (
        <p className="text-sm text-gray-400 py-4">还没有分组。创建一个分组来管理多个站点的共享预算。</p>
      ) : (
        <div className="space-y-2">
          {groups.map((g) => (
            <div key={g.id} className="flex items-center gap-3 bg-white rounded-xl border border-gray-200 px-4 py-3 group">
              <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: g.color }} />
              <div className="flex-1 min-w-0">
                <span className="text-sm text-gray-800">{g.name}</span>
                <span className="text-xs text-gray-400 ml-2">{g.dailyBudgetMinutes} 分钟/天</span>
                {ruleCount(g.id) > 0 && (
                  <span className="text-xs text-gray-300 ml-2">{ruleCount(g.id)} 条规则</span>
                )}
              </div>
              <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button onClick={() => startEdit(g)} className="text-xs px-2 py-1 text-gray-400 hover:text-gray-700 transition-colors">
                  编辑
                </button>
                <button onClick={() => remove(g.id)} className="text-xs px-2 py-1 text-red-400 hover:text-red-500 transition-colors">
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
