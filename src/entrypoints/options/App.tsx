import { useState } from 'react'
import { useRules, useGroups, useSettings } from '../../options/useStorage'
import GroupManager from '../../options/GroupManager'
import RuleEditor from '../../options/RuleEditor'
import SettingsPanel from '../../options/SettingsPanel'
import Dashboard from '../../options/Dashboard'

type Tab = 'dashboard' | 'rules' | 'groups' | 'settings'

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('dashboard')
  const [rules, saveRules] = useRules()
  const [groups, saveGroups] = useGroups()
  const [settings, saveSettings] = useSettings()

  const tabs: { id: Tab; label: string }[] = [
    { id: 'dashboard', label: '报表' },
    { id: 'rules', label: '站点规则' },
    { id: 'groups', label: '分组' },
    { id: 'settings', label: '设置' },
  ]

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <div className="max-w-2xl mx-auto py-8 px-6">
        <div className="flex items-center gap-3 mb-8">
          <h1 className="text-2xl font-bold tracking-tight">SurfBrake</h1>
          <span className="text-xs text-zinc-600 bg-zinc-800 px-2 py-0.5 rounded">v0.1.0</span>
        </div>

        <nav className="flex gap-1 mb-6 bg-zinc-900 rounded-lg p-1">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 text-sm py-2 px-4 rounded-md transition-colors ${
                activeTab === tab.id
                  ? 'bg-zinc-800 text-zinc-100 font-medium'
                  : 'text-zinc-400 hover:text-zinc-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {activeTab === 'dashboard' && <Dashboard rules={rules} groups={groups} settings={settings} />}
        {activeTab === 'rules' && <RuleEditor rules={rules} groups={groups} onSave={saveRules} />}
        {activeTab === 'groups' && <GroupManager groups={groups} onSave={saveGroups} />}
        {activeTab === 'settings' && <SettingsPanel settings={settings} onSave={saveSettings} />}
      </div>
    </div>
  )
}
