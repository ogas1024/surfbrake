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
  dashboard: 'M2.5 2.5h3.5v3.5h-3.5zM8 2.5h3.5v3.5H8zM2.5 8h3.5v3.5h-3.5zM8 8h3.5v3.5H8z',
  records: 'M7 1.5a5.5 5.5 0 100 11 5.5 5.5 0 000-11zM7 4v3.2l2.2 1.3',
  habits: 'M1.5 10.5l2.8-3.5 2.7 1.8 2.8-4.5 2.7 2.7',
  groups: 'M1.5 4l2-2h4l1 1.5h4v8h-11z',
  rules: 'M7 1.5L2.5 4v3c0 2.5 2 4.8 4.5 5.5 2.5-.7 4.5-3 4.5-5.5V4z',
  settings: 'M7 4.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM7 1.5v1.5m0 8v1.5M1.5 7H3m8 0h1.5',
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
    <div className="min-h-screen bg-sand-100 text-sand-900 flex">
      <nav className="w-56 shrink-0 bg-sand-50 border-r border-sand-200 p-5 flex flex-col gap-7 fixed h-screen overflow-y-auto">
        <div className="px-3 pt-2 pb-5">
          <h1 className="text-[22px] font-display font-medium tracking-[-0.02em]">
            <span className="text-sand-900">Surf</span><span className="text-terra-400">Brake</span>
          </h1>
          <div className="text-[10px] text-sand-400 mt-0.5">v0.2</div>
        </div>

        {NAV.map((section) => (
          <div key={section.title}>
            <div className="text-[10px] font-medium text-sand-400 uppercase tracking-[0.12em] px-3 mb-2">
              {section.title}
            </div>
            <div className="space-y-0.5">
              {section.items.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setActivePage(item.id)}
                  className={`w-full relative text-left text-[13px] pl-4 pr-3 py-2 rounded-xl transition-all flex items-center gap-2.5 ${
                    activePage === item.id
                      ? 'bg-sand-200/50 text-sand-900 font-medium'
                      : 'text-sand-500 hover:text-sand-700 hover:bg-sand-100'
                  }`}
                >
                  {activePage === item.id && (
                    <span className="absolute left-0.5 top-2 bottom-2 w-[3px] rounded-full bg-terra-400" />
                  )}
                  <svg viewBox="0 0 14 14" className="w-[15px] h-[15px] shrink-0" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
                    <path d={ICONS[item.id]} />
                  </svg>
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <main className="flex-1 ml-56 min-h-screen">
        <div className="max-w-4xl mx-auto py-10 px-10">
          {activePage === 'dashboard' && <Dashboard rules={rules} groups={groups} settings={settings} onSaveRules={saveRules} />}
          {activePage === 'records' && <Records settings={settings} rules={rules} groups={groups} onSaveRules={saveRules} onNavigate={setActivePage} />}
          {activePage === 'habits' && <Habits settings={settings} />}
          {activePage === 'groups' && <GroupManager groups={groups} rules={rules} onSave={saveGroups} onSaveRules={saveRules} />}
          {activePage === 'rules' && <RuleEditor rules={rules} groups={groups} onSave={saveRules} onSaveGroups={saveGroups} />}
          {activePage === 'settings' && <SettingsPanel settings={settings} onSave={saveSettings} rules={rules} groups={groups} onSaveRules={saveRules} onSaveGroups={saveGroups} />}
        </div>
      </main>
    </div>
  )
}
