import { useState, useEffect } from 'react'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Tooltip,
  Legend,
} from 'chart.js'
import { Bar, Doughnut } from 'react-chartjs-2'
import type { Settings, TimeRecord } from '../shared/types'
import { getLogicalDate, formatDuration } from '../shared/date-utils'

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend)

interface Props {
  settings: Settings
}

type DateRange = '7d' | '30d'

function getDateNDaysAgo(n: number, resetHour: number): string {
  const base = getLogicalDate(resetHour)
  const d = new Date(base)
  d.setDate(d.getDate() - n)
  return d.toISOString().slice(0, 10)
}

const TOP_COLORS = [
  'rgb(99,102,241)', 'rgb(168,85,247)', 'rgb(236,72,153)', 'rgb(239,68,68)',
  'rgb(245,158,11)', 'rgb(16,185,129)', 'rgb(6,182,212)', 'rgb(59,130,246)',
]

export default function Habits({ settings }: Props) {
  const [range, setRange] = useState<DateRange>('7d')
  const [records, setRecords] = useState<TimeRecord[]>([])
  const [todayStats, setTodayStats] = useState<{ host: string; seconds: number }[]>([])

  const days = range === '7d' ? 7 : 30
  const today = getLogicalDate(settings.dayResetHour)

  useEffect(() => {
    const startDate = getDateNDaysAgo(days - 1, settings.dayResetHour)
    Promise.all([
      browser.runtime.sendMessage({ type: 'GET_RECORDS_RANGE', startDate, endDate: today }),
      browser.runtime.sendMessage({ type: 'GET_TODAY_STATS' }),
    ]).then(([r, stats]) => {
      setRecords(r ?? [])
      setTodayStats(stats ?? [])
    })
  }, [range, days, settings.dayResetHour, today])

  const allRecords = [...records]
  const todayRecordHosts = new Set(records.filter((r) => r.date === today).map((r) => r.host))
  for (const s of todayStats) {
    if (!todayRecordHosts.has(s.host)) {
      allRecords.push({ date: today, host: s.host, seconds: s.seconds })
    }
  }

  const siteAgg = new Map<string, number>()
  for (const r of allRecords) {
    siteAgg.set(r.host, (siteAgg.get(r.host) ?? 0) + r.seconds)
  }
  const topSites = Array.from(siteAgg.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)

  const totalSeconds = allRecords.reduce((s, r) => s + r.seconds, 0)
  const uniqueDates = new Set(allRecords.map((r) => r.date))
  const activeDays = uniqueDates.size || 1
  const avgDaily = Math.round(totalSeconds / activeDays)
  const uniqueSites = siteAgg.size

  const dateAgg = new Map<string, number>()
  for (const r of allRecords) {
    dateAgg.set(r.date, (dateAgg.get(r.date) ?? 0) + r.seconds)
  }
  const dailyValues = Array.from(dateAgg.values())
  const busiestDay = dailyValues.length > 0 ? Math.max(...dailyValues) : 0
  const quietestDay = dailyValues.length > 0 ? Math.min(...dailyValues) : 0
  const busiestDate = Array.from(dateAgg.entries()).find(([, v]) => v === busiestDay)?.[0] ?? ''
  const quietestDate = Array.from(dateAgg.entries()).find(([, v]) => v === quietestDay)?.[0] ?? ''

  const dailySorted = Array.from(dateAgg.entries()).sort((a, b) => a[0].localeCompare(b[0]))

  const siteDailyData = topSites.slice(0, 5).map(([host]) => {
    const hostRecords = allRecords.filter((r) => r.host === host)
    const hostByDate = new Map<string, number>()
    for (const r of hostRecords) {
      hostByDate.set(r.date, (hostByDate.get(r.date) ?? 0) + r.seconds)
    }
    return {
      host,
      data: dailySorted.map(([date]) => Math.round((hostByDate.get(date) ?? 0) / 60)),
    }
  })

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-semibold">习惯分析</h2>
        <div className="flex gap-1 bg-zinc-800 rounded-md p-0.5">
          {([['7d', '近7天'], ['30d', '近30天']] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setRange(key)}
              className={`text-xs px-3 py-1 rounded transition-colors ${
                range === key ? 'bg-zinc-700 text-zinc-100' : 'text-zinc-400 hover:text-zinc-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3 mb-6">
        <StatCard label="总浏览时间" value={formatDuration(totalSeconds)} />
        <StatCard label="日均浏览" value={formatDuration(avgDaily)} />
        <StatCard label="活跃天数" value={`${activeDays} 天`} />
        <StatCard label="访问站点" value={`${uniqueSites} 个`} />
      </div>

      <div className="grid grid-cols-2 gap-4 mb-6">
        <section className="bg-zinc-900/50 rounded-lg border border-zinc-800/50 p-4">
          <h3 className="text-sm font-medium text-zinc-300 mb-4">TOP 8 站点</h3>
          {topSites.length > 0 ? (
            <div className="space-y-2.5">
              {topSites.map(([host, seconds], i) => {
                const pct = totalSeconds > 0 ? (seconds / totalSeconds) * 100 : 0
                return (
                  <div key={host} className="flex items-center gap-2">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: TOP_COLORS[i] }}
                    />
                    <span className="text-xs text-zinc-300 w-32 truncate shrink-0">{host}</span>
                    <div className="flex-1 h-3 bg-zinc-800 rounded overflow-hidden">
                      <div
                        className="h-full rounded"
                        style={{ width: `${pct}%`, backgroundColor: TOP_COLORS[i] + '99' }}
                      />
                    </div>
                    <span className="text-[11px] text-zinc-400 font-mono tabular-nums w-14 text-right shrink-0">
                      {formatDuration(seconds)}
                    </span>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="text-sm text-zinc-500 text-center py-8">暂无数据</div>
          )}
        </section>

        <section className="bg-zinc-900/50 rounded-lg border border-zinc-800/50 p-4">
          <h3 className="text-sm font-medium text-zinc-300 mb-4">时间分布</h3>
          {topSites.length > 0 ? (
            <div style={{ height: 200, display: 'flex', justifyContent: 'center' }}>
              <Doughnut
                data={{
                  labels: topSites.map(([h]) => h),
                  datasets: [{
                    data: topSites.map(([, s]) => s),
                    backgroundColor: TOP_COLORS.map((c) => c.replace('rgb', 'rgba').replace(')', ',0.7)')),
                    borderColor: TOP_COLORS,
                    borderWidth: 1,
                  }],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { display: false },
                    tooltip: {
                      callbacks: {
                        label: (ctx) => {
                          const pct = totalSeconds > 0 ? ((ctx.raw as number) / totalSeconds * 100).toFixed(1) : '0'
                          return `${ctx.label}: ${formatDuration(ctx.raw as number)} (${pct}%)`
                        },
                      },
                    },
                  },
                }}
              />
            </div>
          ) : (
            <div className="text-sm text-zinc-500 text-center py-8">暂无数据</div>
          )}
        </section>
      </div>

      {siteDailyData.length > 0 && dailySorted.length > 1 && (
        <section className="bg-zinc-900/50 rounded-lg border border-zinc-800/50 p-4 mb-6">
          <h3 className="text-sm font-medium text-zinc-300 mb-3">TOP 5 站点趋势</h3>
          <div style={{ height: 200 }}>
            <Bar
              data={{
                labels: dailySorted.map(([d]) => d.slice(5)),
                datasets: siteDailyData.map(({ host, data }, i) => ({
                  label: host,
                  data,
                  backgroundColor: TOP_COLORS[i] + '80',
                  borderColor: TOP_COLORS[i],
                  borderWidth: 1,
                  borderRadius: 2,
                })),
              }}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: {
                    position: 'bottom',
                    labels: { color: '#a1a1aa', font: { size: 10 }, boxWidth: 10, padding: 12 },
                  },
                  tooltip: {
                    callbacks: {
                      label: (ctx) => `${ctx.dataset.label}: ${ctx.raw}m`,
                    },
                  },
                },
                scales: {
                  x: {
                    stacked: true,
                    grid: { display: false },
                    ticks: { color: '#71717a', font: { size: 10 }, maxRotation: range === '30d' ? 45 : 0 },
                  },
                  y: {
                    stacked: true,
                    grid: { color: 'rgba(113,113,122,0.2)' },
                    ticks: { color: '#71717a', font: { size: 10 }, callback: (v) => `${v}m` },
                    beginAtZero: true,
                  },
                },
              }}
            />
          </div>
        </section>
      )}

      <div className="grid grid-cols-2 gap-4">
        <section className="bg-zinc-900/50 rounded-lg border border-zinc-800/50 p-4">
          <h3 className="text-sm font-medium text-zinc-300 mb-1">最繁忙的一天</h3>
          <div className="text-2xl font-bold text-indigo-400 tabular-nums">{formatDuration(busiestDay)}</div>
          {busiestDate && <div className="text-xs text-zinc-500 mt-1">{busiestDate}</div>}
        </section>
        <section className="bg-zinc-900/50 rounded-lg border border-zinc-800/50 p-4">
          <h3 className="text-sm font-medium text-zinc-300 mb-1">最安静的一天</h3>
          <div className="text-2xl font-bold text-emerald-400 tabular-nums">{formatDuration(quietestDay)}</div>
          {quietestDate && <div className="text-xs text-zinc-500 mt-1">{quietestDate}</div>}
        </section>
      </div>
    </div>
  )
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-zinc-900/50 rounded-lg border border-zinc-800/50 p-3">
      <div className="text-xs text-zinc-500 mb-1">{label}</div>
      <div className="text-lg font-bold text-zinc-100 tabular-nums">{value}</div>
    </div>
  )
}
