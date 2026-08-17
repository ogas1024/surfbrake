import { useState, useEffect } from 'react'
import type { Settings, TimeRecord } from '../shared/types'
import { getLogicalDate, formatDuration } from '../shared/date-utils'

interface Props {
  settings: Settings
}

export default function Records({ settings }: Props) {
  const [date, setDate] = useState(() => getLogicalDate(settings.dayResetHour))
  const [records, setRecords] = useState<{ host: string; seconds: number }[]>([])
  const [search, setSearch] = useState('')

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
            className="text-sm bg-zinc-800 border border-zinc-700 rounded-md px-3 py-1.5 text-zinc-200 placeholder-zinc-500 w-40 focus:outline-none focus:border-indigo-500"
          />
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="text-sm bg-zinc-800 border border-zinc-700 rounded-md px-3 py-1.5 text-zinc-200 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      <div className="bg-zinc-900/50 rounded-lg border border-zinc-800/50 overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800/50">
          <span className="text-sm text-zinc-400">
            {isToday ? '今日' : date} · {filtered.length} 个站点
          </span>
          <span className="text-sm text-zinc-400">总计 {formatDuration(totalSeconds)}</span>
        </div>

        {filtered.length > 0 ? (
          <div className="divide-y divide-zinc-800/30">
            {filtered.map((site, i) => (
              <div key={site.host} className="flex items-center gap-4 px-4 py-2.5 hover:bg-zinc-800/30 transition-colors">
                <span className="text-xs text-zinc-600 w-6 text-right tabular-nums">{i + 1}</span>
                <span className="text-sm text-zinc-200 w-48 truncate shrink-0">{site.host}</span>
                <div className="flex-1 h-4 bg-zinc-800/50 rounded overflow-hidden">
                  <div
                    className="h-full bg-indigo-500/40 rounded transition-all"
                    style={{ width: `${(site.seconds / maxSeconds) * 100}%` }}
                  />
                </div>
                <span className="text-xs text-zinc-400 font-mono tabular-nums w-20 text-right shrink-0">
                  {formatDuration(site.seconds)}
                </span>
                <span className="text-xs text-zinc-600 w-12 text-right tabular-nums">
                  {totalSeconds > 0 ? `${Math.round((site.seconds / totalSeconds) * 100)}%` : ''}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center text-zinc-500 text-sm py-12">暂无浏览记录</div>
        )}
      </div>
    </div>
  )
}
