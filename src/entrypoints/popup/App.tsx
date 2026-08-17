import { useState, useEffect } from 'react'
import { formatDuration } from '../../shared/date-utils'

interface SiteStats {
  host: string
  seconds: number
}

export default function App() {
  const [stats, setStats] = useState<SiteStats[]>([])
  const [activeHost, setActiveHost] = useState<string | null>(null)

  const totalSeconds = stats.reduce((sum, s) => sum + s.seconds, 0)
  const activeStat = stats.find((s) => s.host === activeHost)

  useEffect(() => {
    async function load() {
      const [todayStats, host] = await Promise.all([
        browser.runtime.sendMessage({ type: 'GET_TODAY_STATS' }),
        browser.runtime.sendMessage({ type: 'GET_ACTIVE_HOST' }),
      ])
      setStats(todayStats ?? [])
      setActiveHost(host)
    }

    load()
    const interval = setInterval(load, 2000)
    return () => clearInterval(interval)
  }, [])

  return (
    <div className="w-80 bg-zinc-900 text-zinc-100 p-4 font-sans">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-base font-semibold tracking-tight">SurfBrake</h1>
        <span className="text-xs text-zinc-500">{formatDuration(totalSeconds)}</span>
      </div>

      {activeHost && (
        <div className="bg-zinc-800 rounded-lg p-3 mb-4 border border-zinc-700/50">
          <div className="text-xs text-zinc-400 mb-1">当前站点</div>
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium truncate mr-2">{activeHost}</span>
            <span className="text-sm text-indigo-400 font-mono tabular-nums">
              {formatDuration(activeStat?.seconds ?? 0)}
            </span>
          </div>
        </div>
      )}

      <div className="flex gap-2 mb-3">
        <button
          onClick={() => browser.runtime.openOptionsPage()}
          className="flex-1 text-xs py-1.5 text-zinc-400 hover:text-zinc-200 bg-zinc-800 hover:bg-zinc-700 rounded-md transition-colors"
        >
          规则管理
        </button>
      </div>

      {stats.length > 0 ? (
        <>
          <div className="text-xs text-zinc-400 mb-2">今日浏览</div>
          <div className="space-y-1.5 max-h-64 overflow-y-auto">
            {stats.map((site) => {
              const pct = totalSeconds > 0 ? (site.seconds / totalSeconds) * 100 : 0
              return (
                <div key={site.host} className="group relative">
                  <div
                    className="absolute inset-0 rounded bg-indigo-500/10"
                    style={{ width: `${pct}%` }}
                  />
                  <div className="relative flex items-center justify-between py-1.5 px-2">
                    <span
                      className={`text-xs truncate mr-2 ${
                        site.host === activeHost ? 'text-indigo-400' : 'text-zinc-300'
                      }`}
                    >
                      {site.host}
                    </span>
                    <span className="text-xs text-zinc-400 font-mono tabular-nums shrink-0">
                      {formatDuration(site.seconds)}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </>
      ) : (
        <div className="text-center text-zinc-500 text-sm py-8">今天还没有浏览记录</div>
      )}
    </div>
  )
}
