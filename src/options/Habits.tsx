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

function getDateNDaysAgo(n: number, resetHour: number, timezone?: string): string {
  const base = getLogicalDate(resetHour, timezone)
  const d = new Date(base)
  d.setDate(d.getDate() - n)
  return d.toISOString().slice(0, 10)
}

const TOP_COLORS = [
  '#C49A85', '#A594C0', '#C29BA0', '#BBA97E',
  '#82AD95', '#92A4BF', '#C0A080', '#8AABAF',
]

const CHART_TOOLTIP = {
  backgroundColor: '#FDFCFB',
  titleColor: '#1A1918',
  bodyColor: '#706E69',
  borderColor: '#E3E1DC',
  borderWidth: 1,
  cornerRadius: 10,
  padding: 10,
} as const

export default function Habits({ settings }: Props) {
  const [range, setRange] = useState<DateRange>('7d')
  const [records, setRecords] = useState<TimeRecord[]>([])
  const [todayStats, setTodayStats] = useState<{ host: string; seconds: number }[]>([])

  const days = range === '7d' ? 7 : 30
  const today = getLogicalDate(settings.dayResetHour, settings.timezone)

  useEffect(() => {
    const startDate = getDateNDaysAgo(days - 1, settings.dayResetHour, settings.timezone)
    Promise.all([
      browser.runtime.sendMessage({ type: 'GET_RECORDS_RANGE', startDate, endDate: today }),
      browser.runtime.sendMessage({ type: 'GET_TODAY_STATS' }),
    ]).then(([r, stats]) => {
      setRecords(r ?? [])
      setTodayStats(stats ?? [])
    })
  }, [range, days, settings.dayResetHour, settings.timezone, today])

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
      <div className="flex items-center justify-between mb-8">
        <h2 className="text-xl font-display font-medium">习惯分析</h2>
        <div className="inline-flex bg-sand-100 rounded-xl p-0.5">
          {([['7d', '近7天'], ['30d', '近30天']] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setRange(key)}
              className={`text-xs h-7 px-3.5 rounded-[9px] font-medium transition-all ${
                range === key ? 'bg-white text-sand-900 shadow-sm' : 'text-sand-500 hover:text-sand-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3 mb-8">
        <StatCard label="总浏览时间" value={formatDuration(totalSeconds)} />
        <StatCard label="日均浏览" value={formatDuration(avgDaily)} />
        <StatCard label="活跃天数" value={`${activeDays} 天`} />
        <StatCard label="访问站点" value={`${uniqueSites} 个`} />
      </div>

      <div className="grid grid-cols-2 gap-4 mb-8">
        <section className="bg-white rounded-2xl border border-sand-200/60 shadow-sm p-5">
          <h3 className="text-sm font-medium text-sand-700 mb-4">TOP 8 站点</h3>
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
                    <span className="text-xs text-sand-600 w-32 truncate shrink-0">{host}</span>
                    <div className="flex-1 h-3 bg-sand-100 rounded-lg overflow-hidden">
                      <div
                        className="h-full rounded-lg"
                        style={{ width: `${pct}%`, backgroundColor: TOP_COLORS[i] }}
                      />
                    </div>
                    <span className="text-[11px] text-sand-400 font-mono tabular-nums w-14 text-right shrink-0">
                      {formatDuration(seconds)}
                    </span>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="text-sm text-sand-400 text-center py-8">暂无数据</div>
          )}
        </section>

        <section className="bg-white rounded-2xl border border-sand-200/60 shadow-sm p-5">
          <h3 className="text-sm font-medium text-sand-700 mb-4">时间分布</h3>
          {topSites.length > 0 ? (
            <div style={{ height: 200, display: 'flex', justifyContent: 'center' }}>
              <Doughnut
                data={{
                  labels: topSites.map(([h]) => h),
                  datasets: [{
                    data: topSites.map(([, s]) => s),
                    backgroundColor: TOP_COLORS,
                    borderWidth: 0,
                  }],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { display: false },
                    tooltip: {
                      ...CHART_TOOLTIP,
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
            <div className="text-sm text-sand-400 text-center py-8">暂无数据</div>
          )}
        </section>
      </div>

      {siteDailyData.length > 0 && dailySorted.length > 1 && (
        <section className="bg-white rounded-2xl border border-sand-200/60 shadow-sm p-5 mb-8">
          <h3 className="text-sm font-medium text-sand-700 mb-4">TOP 5 站点趋势</h3>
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
                  borderRadius: 4,
                })),
              }}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: {
                    position: 'bottom',
                    labels: { color: '#706E69', font: { size: 10 }, boxWidth: 10, padding: 12 },
                  },
                  tooltip: {
                    ...CHART_TOOLTIP,
                    callbacks: {
                      label: (ctx) => `${ctx.dataset.label}: ${ctx.raw}m`,
                    },
                  },
                },
                scales: {
                  x: {
                    stacked: true,
                    grid: { display: false },
                    ticks: { color: '#9C9A95', font: { size: 10 }, maxRotation: range === '30d' ? 45 : 0 },
                  },
                  y: {
                    stacked: true,
                    grid: { color: '#F0EEEB' },
                    ticks: { color: '#9C9A95', font: { size: 10 }, callback: (v) => `${v}m` },
                    beginAtZero: true,
                  },
                },
              }}
            />
          </div>
        </section>
      )}

      <div className="grid grid-cols-2 gap-4">
        <section className="bg-white rounded-2xl border border-sand-200/60 shadow-sm p-5">
          <h3 className="text-[13px] text-sand-500 mb-2">最繁忙的一天</h3>
          <div className="text-2xl font-semibold text-terra-400 tabular-nums">{formatDuration(busiestDay)}</div>
          {busiestDate && <div className="text-xs text-sand-400 mt-1">{busiestDate}</div>}
        </section>
        <section className="bg-white rounded-2xl border border-sand-200/60 shadow-sm p-5">
          <h3 className="text-[13px] text-sand-500 mb-2">最安静的一天</h3>
          <div className="text-2xl font-semibold text-emerald-600 tabular-nums">{formatDuration(quietestDay)}</div>
          {quietestDate && <div className="text-xs text-sand-400 mt-1">{quietestDate}</div>}
        </section>
      </div>
    </div>
  )
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white rounded-2xl border border-sand-200/60 shadow-sm p-4">
      <div className="text-[11px] text-sand-400 mb-2">{label}</div>
      <div className="text-lg font-semibold text-sand-900 tabular-nums">{value}</div>
    </div>
  )
}
