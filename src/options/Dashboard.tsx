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
import type { TimeRecord, BlockEvent, SiteRule, Group } from '../shared/types'
import { formatDuration, getLogicalDate } from '../shared/date-utils'

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend)

type DateRange = '7d' | '30d'

interface Props {
  rules: SiteRule[]
  groups: Group[]
  settings: { dayResetHour: number }
}

function getDateNDaysAgo(n: number, resetHour: number): string {
  const base = getLogicalDate(resetHour)
  const d = new Date(base)
  d.setDate(d.getDate() - n)
  return d.toISOString().slice(0, 10)
}

function getDateList(days: number, resetHour: number): string[] {
  const result: string[] = []
  for (let i = days - 1; i >= 0; i--) {
    result.push(getDateNDaysAgo(i, resetHour))
  }
  return result
}

const PIE_COLORS = [
  'rgba(99,102,241,0.7)', 'rgba(168,85,247,0.7)', 'rgba(236,72,153,0.7)', 'rgba(239,68,68,0.7)',
  'rgba(245,158,11,0.7)', 'rgba(16,185,129,0.7)', 'rgba(6,182,212,0.7)', 'rgba(59,130,246,0.7)',
]

export default function Dashboard({ rules, groups, settings }: Props) {
  const [todayStats, setTodayStats] = useState<{ host: string; seconds: number }[]>([])
  const [range, setRange] = useState<DateRange>('7d')
  const [historyRecords, setHistoryRecords] = useState<TimeRecord[]>([])
  const [blockEvents, setBlockEvents] = useState<BlockEvent[]>([])

  const today = getLogicalDate(settings.dayResetHour)
  const days = range === '7d' ? 7 : 30

  useEffect(() => {
    browser.runtime.sendMessage({ type: 'GET_TODAY_STATS' }).then((stats: any) => {
      setTodayStats(stats ?? [])
    })
  }, [])

  useEffect(() => {
    const startDate = getDateNDaysAgo(days - 1, settings.dayResetHour)
    Promise.all([
      browser.runtime.sendMessage({ type: 'GET_RECORDS_RANGE', startDate, endDate: today }),
      browser.runtime.sendMessage({ type: 'GET_BLOCK_EVENTS_RANGE', startDate, endDate: today }),
    ]).then(([records, events]) => {
      setHistoryRecords(records ?? [])
      setBlockEvents(events ?? [])
    })
  }, [range, today, days, settings.dayResetHour])

  const todayTotal = todayStats.reduce((s, r) => s + r.seconds, 0)
  const topToday = todayStats.slice(0, 8)
  const otherToday = todayStats.slice(8).reduce((s, r) => s + r.seconds, 0)

  const groupStats = groups.map((group) => {
    const groupRules = rules.filter((r) => r.groupId === group.id)
    const patterns = groupRules.map((r) => ({ pattern: r.pattern, includeSubdomains: r.includeSubdomains }))
    let used = 0
    for (const stat of todayStats) {
      for (const p of patterns) {
        if (stat.host === p.pattern || (p.includeSubdomains && stat.host.endsWith('.' + p.pattern))) {
          used += stat.seconds
          break
        }
      }
    }
    const budget = group.dailyBudgetMinutes * 60
    return { group, used, budget, pct: Math.min(100, (used / budget) * 100) }
  })

  const dateList = getDateList(days, settings.dayResetHour)
  const dailyTotals = dateList.map((date) => {
    if (date === today) return todayTotal
    return historyRecords.filter((r) => r.date === date).reduce((s, r) => s + r.seconds, 0)
  })

  const softCount = blockEvents.filter((e) => e.type === 'soft').length
  const hardCount = blockEvents.filter((e) => e.type === 'hard').length
  const passCount = blockEvents.filter((e) => e.outcome === 'passed').length

  return (
    <div>
      <h2 className="text-lg font-semibold mb-6">仪表盘</h2>

      <div className="grid grid-cols-4 gap-3 mb-6">
        <SummaryCard label="今日总时长" value={formatDuration(todayTotal)} />
        <SummaryCard label="今日站点数" value={`${todayStats.length}`} />
        <SummaryCard label="软摩擦" value={`${softCount}`} sub={range === '7d' ? '近7天' : '近30天'} />
        <SummaryCard label="硬门槛" value={`${hardCount}`} sub={range === '7d' ? '近7天' : '近30天'} />
      </div>

      <div className="grid grid-cols-5 gap-4 mb-6">
        <section className="col-span-3 bg-zinc-900/50 rounded-lg border border-zinc-800/50 p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-medium text-zinc-300">今日用时排行</h3>
            <span className="text-xs text-zinc-500">{todayStats.length} 个站点</span>
          </div>
          {todayStats.length > 0 ? (
            <div className="space-y-2">
              {todayStats.slice(0, 8).map((site) => {
                const pct = todayTotal > 0 ? (site.seconds / todayTotal) * 100 : 0
                return (
                  <div key={site.host} className="flex items-center gap-3">
                    <span className="text-xs text-zinc-300 w-32 truncate shrink-0">{site.host}</span>
                    <div className="flex-1 h-4 bg-zinc-800 rounded overflow-hidden">
                      <div
                        className="h-full bg-indigo-500/50 rounded transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-[11px] text-zinc-400 font-mono tabular-nums w-14 text-right shrink-0">
                      {formatDuration(site.seconds)}
                    </span>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="text-sm text-zinc-500 text-center py-8">暂无数据</div>
          )}
        </section>

        <section className="col-span-2 bg-zinc-900/50 rounded-lg border border-zinc-800/50 p-4">
          <h3 className="text-sm font-medium text-zinc-300 mb-3">今日分布</h3>
          {topToday.length > 0 ? (
            <div style={{ height: 200, display: 'flex', justifyContent: 'center' }}>
              <Doughnut
                data={{
                  labels: [...topToday.map((s) => s.host), ...(otherToday > 0 ? ['其他'] : [])],
                  datasets: [{
                    data: [...topToday.map((s) => s.seconds), ...(otherToday > 0 ? [otherToday] : [])],
                    backgroundColor: [...PIE_COLORS, 'rgba(113,113,122,0.5)'],
                    borderWidth: 0,
                  }],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  cutout: '55%',
                  plugins: {
                    legend: { display: false },
                    tooltip: {
                      callbacks: {
                        label: (ctx) => {
                          const pct = todayTotal > 0 ? ((ctx.raw as number) / todayTotal * 100).toFixed(1) : '0'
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

      {groupStats.length > 0 && (
        <section className="bg-zinc-900/50 rounded-lg border border-zinc-800/50 p-4 mb-6">
          <h3 className="text-sm font-medium text-zinc-300 mb-3">分组预算</h3>
          <div className="grid gap-3">
            {groupStats.map(({ group, used, budget, pct }) => (
              <div key={group.id} className="flex items-center gap-4">
                <div className="flex items-center gap-2 w-28 shrink-0">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: group.color }} />
                  <span className="text-sm text-zinc-200 truncate">{group.name}</span>
                </div>
                <div className="flex-1 h-3 bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${pct >= 100 ? 'bg-red-500' : pct >= 80 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-xs text-zinc-400 font-mono tabular-nums w-28 text-right shrink-0">
                  {formatDuration(used)} / {formatDuration(budget)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="bg-zinc-900/50 rounded-lg border border-zinc-800/50 p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-medium text-zinc-300">浏览趋势</h3>
          <div className="flex gap-1 bg-zinc-800 rounded-md p-0.5">
            {([['7d', '7天'], ['30d', '30天']] as const).map(([key, label]) => (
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
        <div style={{ height: 200 }}>
          <Bar
            data={{
              labels: dateList.map((d) => d.slice(5)),
              datasets: [{
                label: '浏览时长（分钟）',
                data: dailyTotals.map((s) => Math.round(s / 60)),
                backgroundColor: 'rgba(99,102,241,0.5)',
                borderColor: 'rgb(99,102,241)',
                borderWidth: 1,
                borderRadius: 3,
              }],
            }}
            options={{
              responsive: true,
              maintainAspectRatio: false,
              plugins: {
                legend: { display: false },
                tooltip: {
                  callbacks: {
                    label: (ctx) => formatDuration((ctx.raw as number) * 60),
                  },
                },
              },
              scales: {
                x: {
                  grid: { display: false },
                  ticks: { color: '#71717a', font: { size: 10 }, maxRotation: range === '30d' ? 45 : 0 },
                },
                y: {
                  grid: { color: 'rgba(113,113,122,0.2)' },
                  ticks: {
                    color: '#71717a',
                    font: { size: 10 },
                    callback: (v) => `${v}m`,
                  },
                  beginAtZero: true,
                },
              },
            }}
          />
        </div>
      </section>
    </div>
  )
}

function SummaryCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-zinc-900/50 rounded-lg border border-zinc-800/50 p-3">
      <div className="text-xs text-zinc-500 mb-1">{label}</div>
      <div className="text-xl font-bold text-zinc-100 tabular-nums">{value}</div>
      {sub && <div className="text-[10px] text-zinc-600 mt-0.5">{sub}</div>}
    </div>
  )
}
