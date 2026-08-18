import { useRef, useState } from 'react'
import type { Settings, SiteRule, Group, TimeRecord, BlockEvent } from '../shared/types'
import { DEFAULT_SETTINGS } from '../shared/types'

interface Props {
  settings: Settings
  onSave: (settings: Settings) => void
  rules: SiteRule[]
  groups: Group[]
  onSaveRules: (rules: SiteRule[]) => void
  onSaveGroups: (groups: Group[]) => void
}

interface ConfigExport {
  version: 1
  type: 'config'
  rules: SiteRule[]
  groups: Group[]
  settings: Settings
}

interface FullExport extends ConfigExport {
  type: 'full'
  timeRecords: TimeRecord[]
  blockEvents: BlockEvent[]
}

type ExportData = ConfigExport | FullExport

export default function SettingsPanel({ settings, onSave, rules, groups, onSaveRules, onSaveGroups }: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [importStatus, setImportStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [exporting, setExporting] = useState(false)
  function update(partial: Partial<Settings>) {
    onSave({ ...settings, ...partial })
  }

  function updateSlogan(index: number, value: string) {
    const slogans = [...settings.slogans] as [string, string, string]
    slogans[index] = value
    onSave({ ...settings, slogans })
  }

  const sloganLabels = ['第一轮：待办提醒', '第二轮：机会成本', '第三轮：意图确认']

  function downloadJson(data: ExportData, prefix: string) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `surfbrake-${prefix}-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  function handleExportConfig() {
    downloadJson({ version: 1, type: 'config', rules, groups, settings }, 'config')
  }

  async function handleExportFull() {
    setExporting(true)
    try {
      const { timeRecords, blockEvents } = await browser.runtime.sendMessage({ type: 'EXPORT_ALL_DATA' }) as {
        timeRecords: TimeRecord[]
        blockEvents: BlockEvent[]
      }
      downloadJson({ version: 1, type: 'full', rules, groups, settings, timeRecords, blockEvents }, 'full')
    } finally {
      setExporting(false)
    }
  }

  function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    e.target.value = ''

    const reader = new FileReader()
    reader.onload = async () => {
      try {
        const data = JSON.parse(reader.result as string) as ExportData
        if (!data.version || !Array.isArray(data.rules) || !Array.isArray(data.groups)) {
          setImportStatus({ type: 'error', message: '文件格式无效' })
          return
        }
        onSaveRules(data.rules)
        onSaveGroups(data.groups)
        if (data.settings) onSave({ ...DEFAULT_SETTINGS, ...data.settings })

        const parts = [`${data.rules.length} 条规则、${data.groups.length} 个分组`]

        if (data.type === 'full' && Array.isArray(data.timeRecords)) {
          await browser.runtime.sendMessage({
            type: 'IMPORT_ALL_DATA',
            timeRecords: data.timeRecords,
            blockEvents: data.blockEvents ?? [],
          })
          parts.push(`${data.timeRecords.length} 条浏览记录`)
        }

        setImportStatus({ type: 'success', message: `已导入 ${parts.join('、')}` })
      } catch {
        setImportStatus({ type: 'error', message: '文件解析失败，请检查 JSON 格式' })
      }
    }
    reader.readAsText(file)
  }

  const tzList = (() => {
    const ids: string[] = (() => {
      try {
        return (Intl as any).supportedValuesOf('timeZone') as string[]
      } catch {
        return [
          'Pacific/Midway', 'Pacific/Honolulu', 'America/Anchorage', 'America/Los_Angeles',
          'America/Denver', 'America/Chicago', 'America/New_York', 'America/Sao_Paulo',
          'Atlantic/South_Georgia', 'Atlantic/Azores', 'Europe/London', 'Europe/Paris',
          'Europe/Berlin', 'Europe/Moscow', 'Asia/Dubai', 'Asia/Karachi', 'Asia/Kolkata',
          'Asia/Dhaka', 'Asia/Bangkok', 'Asia/Shanghai', 'Asia/Hong_Kong', 'Asia/Taipei',
          'Asia/Tokyo', 'Asia/Seoul', 'Australia/Sydney', 'Pacific/Auckland',
        ]
      }
    })()
    const now = new Date()
    return ids.map((id) => {
      const offset = new Intl.DateTimeFormat('en-US', { timeZone: id, timeZoneName: 'shortOffset' })
        .formatToParts(now).find((p) => p.type === 'timeZoneName')?.value ?? ''
      const gmt = offset.replace('GMT', 'GMT') || 'GMT+0'
      const city = id.split('/').pop()!.replace(/_/g, ' ')
      return { id, label: `(${gmt}) ${city}`, offset }
    }).sort((a, b) => {
      const parseOffset = (o: string) => {
        const m = o.match(/GMT([+-]?)(\d+)?(?::(\d+))?/)
        if (!m) return 0
        const sign = m[1] === '-' ? -1 : 1
        return sign * ((parseInt(m[2] || '0') * 60) + parseInt(m[3] || '0'))
      }
      return parseOffset(a.offset) - parseOffset(b.offset)
    })
  })()

  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone
  const localOffset = new Intl.DateTimeFormat('en-US', { timeZone: localTz, timeZoneName: 'shortOffset' })
    .formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT'

  return (
    <div>
      <h2 className="text-xl font-display font-medium mb-8">设置</h2>

      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-[13px] text-sand-500 mb-1.5">自然日重置时间</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={settings.dayResetHour}
                onChange={(e) => update({ dayResetHour: Math.max(0, Math.min(23, parseInt(e.target.value) || 0)) })}
                min={0}
                max={23}
                className="w-20 h-9 bg-white/60 border border-sand-200 rounded-xl px-3 text-sm text-sand-900 focus:outline-none focus:ring-2 focus:ring-terra-100 focus:border-terra-300 transition-colors"
              />
              <span className="text-sm text-sand-400">点</span>
            </div>
            <p className="text-[11px] text-sand-400 mt-1.5">每日预算在此时刻重置</p>
          </div>

          <div>
            <label className="block text-[13px] text-sand-500 mb-1.5">时区</label>
            <select
              value={settings.timezone}
              onChange={(e) => update({ timezone: e.target.value })}
              className="w-full h-9 bg-white/60 border border-sand-200 rounded-xl px-3 text-sm text-sand-900 focus:outline-none focus:ring-2 focus:ring-terra-100 focus:border-terra-300 transition-colors"
            >
              <option value="">自动 — ({localOffset}) {localTz.split('/').pop()!.replace(/_/g, ' ')}</option>
              {tzList.map((tz) => (
                <option key={tz.id} value={tz.id}>{tz.label}</option>
              ))}
            </select>
            <p className="text-[11px] text-sand-400 mt-1.5">用于判定"今天"的时区</p>
          </div>

          <div>
            <label className="block text-[13px] text-sand-500 mb-1.5">空闲判定阈值</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={settings.idleThresholdSeconds}
                onChange={(e) => update({ idleThresholdSeconds: Math.max(10, parseInt(e.target.value) || 60) })}
                min={10}
                className="w-20 h-9 bg-white/60 border border-sand-200 rounded-xl px-3 text-sm text-sand-900 focus:outline-none focus:ring-2 focus:ring-terra-100 focus:border-terra-300 transition-colors"
              />
              <span className="text-sm text-sand-400">秒</span>
            </div>
            <p className="text-[11px] text-sand-400 mt-1.5">无操作超过此时长暂停计时</p>
          </div>

          <div>
            <label className="block text-[13px] text-sand-500 mb-1.5">软摩擦冷却期</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={settings.softCooldownMinutes}
                onChange={(e) => update({ softCooldownMinutes: Math.max(1, parseInt(e.target.value) || 1) })}
                min={1}
                className="w-20 h-9 bg-white/60 border border-sand-200 rounded-xl px-3 text-sm text-sand-900 focus:outline-none focus:ring-2 focus:ring-terra-100 focus:border-terra-300 transition-colors"
              />
              <span className="text-sm text-sand-400">分钟</span>
            </div>
            <p className="text-[11px] text-sand-400 mt-1.5">同一站点不重复弹出呼吸引导</p>
          </div>

          <div>
            <label className="block text-[13px] text-sand-500 mb-1.5">放行时长</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={settings.passMinutes}
                onChange={(e) => update({ passMinutes: Math.max(1, parseInt(e.target.value) || 1) })}
                min={1}
                className="w-20 h-9 bg-white/60 border border-sand-200 rounded-xl px-3 text-sm text-sand-900 focus:outline-none focus:ring-2 focus:ring-terra-100 focus:border-terra-300 transition-colors"
              />
              <span className="text-sm text-sand-400">分钟</span>
            </div>
            <p className="text-[11px] text-sand-400 mt-1.5">通过硬门槛后的可用时间</p>
          </div>

          <div>
            <label className="block text-[13px] text-sand-500 mb-1.5">"离开"按钮行为</label>
            <select
              value={settings.leaveAction}
              onChange={(e) => update({ leaveAction: e.target.value as 'close' | 'newtab' })}
              className="h-9 bg-white/60 border border-sand-200 rounded-xl px-3 text-sm text-sand-900 focus:outline-none focus:ring-2 focus:ring-terra-100 focus:border-terra-300 transition-colors"
            >
              <option value="newtab">跳转到新标签页</option>
              <option value="close">关闭当前标签页</option>
            </select>
            <p className="text-[11px] text-sand-400 mt-1.5">在拦截页面点击"离开"时的动作</p>
          </div>
        </div>

        <div>
          <h3 className="text-sm font-medium text-sand-700 mb-3">硬门槛标语</h3>
          <div className="space-y-3">
            {sloganLabels.map((label, i) => (
              <div key={i}>
                <label className="block text-[11px] text-sand-400 mb-1">{label}</label>
                <textarea
                  value={settings.slogans[i]}
                  onChange={(e) => updateSlogan(i, e.target.value)}
                  rows={2}
                  className="w-full bg-white/60 border border-sand-200 rounded-xl px-3.5 py-2 text-sm text-sand-900 placeholder-sand-400 focus:outline-none focus:ring-2 focus:ring-terra-100 focus:border-terra-300 resize-none transition-colors"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-sand-200 pt-6">
          <h3 className="text-sm font-medium text-sand-700 mb-3">数据管理</h3>
          <div className="mb-4">
            <label className="block text-[13px] text-sand-500 mb-1.5">数据保留天数</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={3650}
                value={settings.dataRetentionDays}
                onChange={(e) => update({ dataRetentionDays: Math.max(0, parseInt(e.target.value) || 0) })}
                className="w-24 h-9 bg-white/60 border border-sand-200 rounded-xl px-3 text-sm text-sand-900 focus:outline-none focus:ring-2 focus:ring-terra-100 focus:border-terra-300 transition-colors"
              />
              <span className="text-sm text-sand-400">天</span>
            </div>
            <p className="text-[11px] text-sand-400 mt-1.5">超过此天数的浏览记录和拦截事件将在启动时自动清理，设为 0 则永久保留</p>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <button
              onClick={handleExportConfig}
              className="h-9 px-5 text-sm font-medium bg-white hover:bg-sand-50 text-sand-600 rounded-xl transition-colors border border-sand-200"
            >
              导出规则
            </button>
            <button
              onClick={handleExportFull}
              disabled={exporting}
              className="h-9 px-5 text-sm font-medium bg-white hover:bg-sand-50 text-sand-600 rounded-xl transition-colors border border-sand-200 disabled:opacity-50"
            >
              {exporting ? '导出中...' : '全量备份'}
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="h-9 px-5 text-sm font-medium bg-white hover:bg-sand-50 text-sand-600 rounded-xl transition-colors border border-sand-200"
            >
              导入
            </button>
            <input ref={fileInputRef} type="file" accept=".json" onChange={handleImport} className="hidden" />
          </div>
          <p className="text-[11px] text-sand-400 mt-2">导出规则：仅规则、分组和设置 · 全量备份：含全部浏览记录与拦截事件</p>
          <p className="text-[11px] text-sand-400 mt-0.5">导入时自动识别类型，覆盖对应数据</p>
          {importStatus && (
            <div className={`text-xs mt-2 ${importStatus.type === 'success' ? 'text-emerald-600' : 'text-red-500'}`}>
              {importStatus.message}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
