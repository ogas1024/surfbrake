import { useState } from 'react'
import { useRules, useGroups, useSettings } from '../../options/useStorage'
import GroupManager from '../../options/GroupManager'
import RuleEditor from '../../options/RuleEditor'
import SettingsPanel from '../../options/SettingsPanel'
import Dashboard from '../../options/Dashboard'
import Records from '../../options/Records'
import Habits from '../../options/Habits'

type Page = 'dashboard' | 'records' | 'habits' | 'groups' | 'rules' | 'settings'

const ICONS: Record<Page, string> = {
  dashboard: 'M2 2h4v4H2zM8 2h4v4H8zM2 8h4v4H2zM8 8h4v4H8z',
  records: 'M7 1a6 6 0 100 12A6 6 0 007 1zM7 4v3.5l2.5 1.5',
  habits: 'M1 11l3-4 3 2 3-5 3 3',
  groups: 'M1 3.5l2-2h4l1 2h4.5v9H1z',
  rules: 'M7 1.5L2 4v3c0 2.8 2.2 5.2 5 6 2.8-.8 5-3.2 5-6V4z',
  settings: 'M7 4a3 3 0 100 6 3 3 0 000-6zM7 1v2m0 8v2M1 7h2m8 0h2',
}

interface NavSection {
  title: string
  items: { id: Page; label: string }[]
}

const NAV: NavSection[] = [
  {
    title: '数据',
    items: [
      { id: 'dashboard', label: '仪表盘' },
      { id: 'records', label: '浏览记录' },
      { id: 'habits', label: '习惯分析' },
    ],
  },
  {
    title: '管控',
    items: [
      { id: 'groups', label: '分组管理' },
      { id: 'rules', label: '站点规则' },
    ],
  },
  {
    title: '其他',
    items: [
      { id: 'settings', label: '设置' },
    ],
  },
]

export default function App() {
  const [activePage, setActivePage] = useState<Page>('dashboard')
  const [rules, saveRules] = useRules()
  const [groups, saveGroups] = useGroups()
  const [settings, saveSettings] = useSettings()

  return (
    <div className="min-h-screen bg-gray-50 text-gray-900 flex">
      <nav className="w-52 shrink-0 bg-white border-r border-gray-200 p-4 flex flex-col gap-6 fixed h-screen overflow-y-auto">
        <div className="flex items-center gap-2 px-2 pt-1 pb-2">
          <h1 className="text-base font-bold tracking-tight">SurfBrake</h1>
          <span className="text-[10px] text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">v0.2</span>
        </div>

        {NAV.map((section) => (
          <div key={section.title}>
            <div className="text-[10px] font-medium text-gray-400 uppercase tracking-wider px-2 mb-1.5">
              {section.title}
            </div>
            <div className="space-y-0.5">
              {section.items.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setActivePage(item.id)}
                  className={`w-full text-left text-sm px-3 py-1.5 rounded-lg transition-colors flex items-center gap-2 ${
                    activePage === item.id
                      ? 'bg-blue-50 text-blue-700 font-medium'
                      : 'text-gray-500 hover:text-gray-900 hover:bg-gray-50'
                  }`}
                >
                  <svg viewBox="0 0 14 14" className="w-3.5 h-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d={ICONS[item.id]} />
                  </svg>
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <main className="flex-1 ml-52 min-h-screen">
        <div className="max-w-4xl mx-auto py-8 px-8">
          {activePage === 'dashboard' && <Dashboard rules={rules} groups={groups} settings={settings} onSaveRules={saveRules} />}
          {activePage === 'records' && <Records settings={settings} rules={rules} groups={groups} onSaveRules={saveRules} onNavigate={setActivePage} />}
          {activePage === 'habits' && <Habits settings={settings} />}
          {activePage === 'groups' && <GroupManager groups={groups} rules={rules} onSave={saveGroups} onSaveRules={saveRules} />}
          {activePage === 'rules' && <RuleEditor rules={rules} groups={groups} onSave={saveRules} />}
          {activePage === 'settings' && <SettingsPanel settings={settings} onSave={saveSettings} rules={rules} groups={groups} onSaveRules={saveRules} onSaveGroups={saveGroups} />}
        </div>
      </main>
    </div>
  )
}
