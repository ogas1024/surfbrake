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
import { hostMatchesRule, hasMatchingRule } from '../shared/match-utils'

ChartJS.register(CategoryScale, LinearScale, BarElement, ArcElement, Tooltip, Legend)

type DateRange = '7d' | '30d'

interface Props {
  rules: SiteRule[]
  groups: Group[]
  settings: { dayResetHour: number; timezone: string }
  onSaveRules?: (rules: SiteRule[]) => void
}

function getDateNDaysAgo(n: number, resetHour: number, timezone?: string): string {
  const base = getLogicalDate(resetHour, timezone)
  const d = new Date(base)
  d.setDate(d.getDate() - n)
  return d.toISOString().slice(0, 10)
}

function getDateList(days: number, resetHour: number, timezone?: string): string[] {
  const result: string[] = []
  for (let i = days - 1; i >= 0; i--) {
    result.push(getDateNDaysAgo(i, resetHour, timezone))
  }
  return result
}

const PIE_COLORS = [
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

export default function Dashboard({ rules, groups, settings, onSaveRules }: Props) {
  const [todayStats, setTodayStats] = useState<{ host: string; seconds: number }[]>([])
  const [range, setRange] = useState<DateRange>('7d')
  const [historyRecords, setHistoryRecords] = useState<TimeRecord[]>([])
  const [calendarRecords, setCalendarRecords] = useState<TimeRecord[]>([])
  const [blockEvents, setBlockEvents] = useState<BlockEvent[]>([])

  const today = getLogicalDate(settings.dayResetHour, settings.timezone)
  const days = range === '7d' ? 7 : 30

  useEffect(() => {
    browser.runtime.sendMessage({ type: 'GET_TODAY_STATS' }).then((stats: any) => {
      setTodayStats(stats ?? [])
    })
  }, [])

  useEffect(() => {
    const startDate = getDateNDaysAgo(days * 2 - 1, settings.dayResetHour, settings.timezone)
    Promise.all([
      browser.runtime.sendMessage({ type: 'GET_RECORDS_RANGE', startDate, endDate: today }),
      browser.runtime.sendMessage({ type: 'GET_BLOCK_EVENTS_RANGE', startDate, endDate: today }),
    ]).then(([records, events]) => {
      setHistoryRecords(records ?? [])
      setBlockEvents(events ?? [])
    })
  }, [range, today, days, settings.dayResetHour, settings.timezone])

  useEffect(() => {
    const startDate = `${today.slice(0, 4)}-01-01`
    browser.runtime.sendMessage({ type: 'GET_RECORDS_RANGE', startDate, endDate: today }).then((r: any) => {
      setCalendarRecords(r ?? [])
    })
  }, [today, settings.dayResetHour, settings.timezone])

  const todayTotal = todayStats.reduce((s, r) => s + r.seconds, 0)
  const topToday = todayStats.slice(0, 8)
  const otherToday = todayStats.slice(8).reduce((s, r) => s + r.seconds, 0)

  const groupStats = groups.map((group) => {
    const groupRules = rules.filter((r) => r.groupId === group.id)
    let used = 0
    for (const stat of todayStats) {
      if (groupRules.some((r) => hostMatchesRule(stat.host, r))) {
        used += stat.seconds
      }
    }
    const budget = group.dailyBudgetMinutes * 60
    return { group, used, budget, pct: Math.min(100, (used / budget) * 100) }
  })

  const dateList = getDateList(days, settings.dayResetHour, settings.timezone)
  const dailyTotals = dateList.map((date) => {
    if (date === today) return todayTotal
    return historyRecords.filter((r) => r.date === date).reduce((s, r) => s + r.seconds, 0)
  })

  const prevPeriodStart = getDateNDaysAgo(days * 2 - 1, settings.dayResetHour, settings.timezone)
  const prevPeriodEnd = getDateNDaysAgo(days, settings.dayResetHour, settings.timezone)
  const currentTotal = dailyTotals.reduce((s, v) => s + v, 0)
  const prevTotal = historyRecords
    .filter((r) => r.date >= prevPeriodStart && r.date <= prevPeriodEnd)
    .reduce((s, r) => s + r.seconds, 0)
  const changePercent = prevTotal > 0 ? Math.round(((currentTotal - prevTotal) / prevTotal) * 100) : null

  const currentPeriodStart = getDateNDaysAgo(days - 1, settings.dayResetHour, settings.timezone)
  const currentEvents = blockEvents.filter((e) => e.date >= currentPeriodStart)
  const softCount = currentEvents.filter((e) => e.type === 'soft').length
  const hardCount = currentEvents.filter((e) => e.type === 'hard').length
  const passCount = currentEvents.filter((e) => e.outcome === 'passed').length

  function quickAdd(host: string) {
    if (!onSaveRules) return
    const rule: SiteRule = {
      id: crypto.randomUUID(),
      pattern: host,
      matchMode: 'domain',
      dailyBudgetMinutes: null,
      groupId: groups.length > 0 ? groups[0].id : null,
    }
    onSaveRules([...rules, rule])
  }

  const calendarDailyMap = new Map<string, number>()
  for (const r of calendarRecords) {
    calendarDailyMap.set(r.date, (calendarDailyMap.get(r.date) ?? 0) + r.seconds)
  }
  if (todayTotal > 0) {
    calendarDailyMap.set(today, todayTotal)
  }

  return (
    <div>
      <h2 className="text-xl font-display font-medium mb-8">仪表盘</h2>

      <div className="grid grid-cols-5 gap-3 mb-8">
        <SummaryCard label="今日总时长" value={formatDuration(todayTotal)} />
        <SummaryCard label="今日站点数" value={`${todayStats.length}`} />
        <SummaryCard
          label={range === '7d' ? '本周 vs 上周' : '本月 vs 上月'}
          value={changePercent !== null ? `${changePercent > 0 ? '+' : ''}${changePercent}%` : '--'}
          valueColor={changePercent !== null ? (changePercent > 0 ? 'text-red-500' : 'text-emerald-600') : undefined}
        />
        <SummaryCard label="软摩擦" value={`${softCount}`} sub={range === '7d' ? '近7天' : '近30天'} />
        <SummaryCard label="硬门槛 / 放行" value={`${hardCount} / ${passCount}`} sub={range === '7d' ? '近7天' : '近30天'} />
      </div>

      <div className="grid grid-cols-5 gap-4 mb-8">
        <section className="col-span-3 bg-white rounded-2xl border border-sand-200/60 shadow-sm p-5">
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-sm font-medium text-sand-700">今日用时排行</h3>
            <span className="text-xs text-sand-400">{todayStats.length} 个站点</span>
          </div>
          {todayStats.length > 0 ? (
            <div className="space-y-2.5">
              {todayStats.slice(0, 8).map((site) => {
                const pct = todayTotal > 0 ? (site.seconds / todayTotal) * 100 : 0
                const managed = hasMatchingRule(site.host, rules)
                return (
                  <div key={site.host} className="flex items-center gap-2.5 group">
                    <span className="text-xs text-sand-600 w-28 truncate shrink-0">{site.host}</span>
                    <div className="flex-1 h-4 bg-sand-100 rounded-lg overflow-hidden">
                      <div
                        className="h-full bg-terra-200 rounded-lg transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="text-[11px] text-sand-400 font-mono tabular-nums w-14 text-right shrink-0">
                      {formatDuration(site.seconds)}
                    </span>
                    {onSaveRules && !managed && (
                      <button
                        onClick={() => quickAdd(site.host)}
                        className="text-[10px] text-terra-400 hover:text-terra-500 opacity-0 group-hover:opacity-100 transition-all shrink-0"
                        title={groups.length > 0 ? `加入「${groups[0].name}」` : '添加规则'}
                      >
                        +
                      </button>
                    )}
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="text-sm text-sand-400 text-center py-8">暂无数据</div>
          )}
        </section>

        <section className="col-span-2 bg-white rounded-2xl border border-sand-200/60 shadow-sm p-5">
          <h3 className="text-sm font-medium text-sand-700 mb-4">今日分布</h3>
          {topToday.length > 0 ? (
            <div style={{ height: 200, display: 'flex', justifyContent: 'center' }}>
              <Doughnut
                data={{
                  labels: [...topToday.map((s) => s.host), ...(otherToday > 0 ? ['其他'] : [])],
                  datasets: [{
                    data: [...topToday.map((s) => s.seconds), ...(otherToday > 0 ? [otherToday] : [])],
                    backgroundColor: [...PIE_COLORS, '#E3E1DC'],
                    borderWidth: 0,
                  }],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  cutout: '58%',
                  plugins: {
                    legend: { display: false },
                    tooltip: {
                      ...CHART_TOOLTIP,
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
            <div className="text-sm text-sand-400 text-center py-8">暂无数据</div>
          )}
        </section>
      </div>

      {groupStats.length > 0 && (
        <section className="bg-white rounded-2xl border border-sand-200/60 shadow-sm p-5 mb-8">
          <h3 className="text-sm font-medium text-sand-700 mb-4">分组预算</h3>
          <div className="grid gap-4">
            {groupStats.map(({ group, used, budget, pct }) => (
              <div key={group.id} className="flex items-center gap-4">
                <div className="flex items-center gap-2.5 w-28 shrink-0">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: group.color }} />
                  <span className="text-sm text-sand-700 truncate">{group.name}</span>
                </div>
                <div className="flex-1 h-2.5 bg-sand-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${pct >= 100 ? 'bg-red-500' : pct >= 80 ? 'bg-amber-500' : 'bg-terra-400'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-xs text-sand-400 font-mono tabular-nums w-28 text-right shrink-0">
                  {formatDuration(used)} / {formatDuration(budget)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="bg-white rounded-2xl border border-sand-200/60 shadow-sm p-5 mb-8">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-sm font-medium text-sand-700">浏览趋势</h3>
          <div className="inline-flex bg-sand-100 rounded-xl p-0.5">
            {([['7d', '7天'], ['30d', '30天']] as const).map(([key, label]) => (
              <button
                key={key}
                onClick={() => setRange(key)}
                className={`text-xs h-6 px-3 rounded-[9px] font-medium transition-all ${
                  range === key ? 'bg-white text-sand-900 shadow-sm' : 'text-sand-500 hover:text-sand-700'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div style={{ height: 180 }}>
          <Bar
            data={{
              labels: dateList.map((d) => d.slice(5)),
              datasets: [{
                label: '浏览时长（分钟）',
                data: dailyTotals.map((s) => Math.round(s / 60)),
                backgroundColor: '#E4D3C6',
                borderColor: '#C49A85',
                borderWidth: 1,
                borderRadius: 4,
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
                    label: (ctx) => formatDuration((ctx.raw as number) * 60),
                  },
                },
              },
              scales: {
                x: {
                  grid: { display: false },
                  ticks: { color: '#9C9A95', font: { size: 10 }, maxRotation: range === '30d' ? 45 : 0 },
                },
                y: {
                  grid: { color: '#F0EEEB' },
                  ticks: { color: '#9C9A95', font: { size: 10 }, callback: (v) => `${v}m` },
                  beginAtZero: true,
                },
              },
            }}
          />
        </div>
      </section>

      <section className="bg-white rounded-2xl border border-sand-200/60 shadow-sm p-5">
        <h3 className="text-sm font-medium text-sand-700 mb-4">活跃日历</h3>
        <ContributionCalendar dailyMap={calendarDailyMap} resetHour={settings.dayResetHour} timezone={settings.timezone} />
      </section>
    </div>
  )
}

function SummaryCard({ label, value, sub, valueColor }: { label: string; value: string; sub?: string; valueColor?: string }) {
  return (
    <div className="bg-white rounded-2xl border border-sand-200/60 shadow-sm p-4">
      <div className="text-[11px] text-sand-400 mb-2">{label}</div>
      <div className={`text-xl font-semibold tabular-nums ${valueColor ?? 'text-sand-900'}`}>{value}</div>
      {sub && <div className="text-[10px] text-sand-400 mt-1">{sub}</div>}
    </div>
  )
}

function ContributionCalendar({ dailyMap, resetHour, timezone }: { dailyMap: Map<string, number>; resetHour: number; timezone?: string }) {
  const today = getLogicalDate(resetHour, timezone)
  const todayDate = new Date(today)
  const year = todayDate.getFullYear()

  const jan1 = new Date(year, 0, 1)
  const jan1Dow = jan1.getDay()
  const gridStart = new Date(jan1)
  gridStart.setDate(gridStart.getDate() - jan1Dow)

  const cells: { date: string; seconds: number; dow: number; outside: boolean }[] = []
  const cursor = new Date(gridStart)
  while (cursor <= todayDate) {
    const dateStr = cursor.toISOString().slice(0, 10)
    cells.push({
      date: dateStr,
      seconds: dailyMap.get(dateStr) ?? 0,
      dow: cursor.getDay(),
      outside: cursor < jan1,
    })
    cursor.setDate(cursor.getDate() + 1)
  }

  const maxSeconds = Math.max(1, ...cells.filter((c) => !c.outside).map((c) => c.seconds))

  function getColor(seconds: number): string {
    if (seconds === 0) return '#F0EEEB'
    const ratio = seconds / maxSeconds
    if (ratio < 0.25) return '#E6D9CF'
    if (ratio < 0.5) return '#D4BFB0'
    if (ratio < 0.75) return '#C2A592'
    return '#B08E78'
  }

  const weeks: { date: string; seconds: number; dow: number; outside: boolean }[][] = []
  let wi = 0
  for (const cell of cells) {
    if (cell.dow === 0 && weeks.length > 0) wi++
    if (!weeks[wi]) weeks[wi] = []
    weeks[wi].push(cell)
  }

  const MONTHS = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月']
  const monthLabels: { label: string; col: number }[] = []
  let lastMonth = -1
  weeks.forEach((week, colIdx) => {
    for (const c of week) {
      if (c.outside) continue
      const m = new Date(c.date).getMonth()
      if (m !== lastMonth) {
        lastMonth = m
        monthLabels.push({ label: MONTHS[m], col: colIdx })
        break
      }
    }
  })

  const dayLabels = ['', '一', '', '三', '', '五', '']
  const cellSize = 11
  const gap = 2

  return (
    <div>
      <div className="overflow-x-auto">
        <div style={{ display: 'inline-flex', flexDirection: 'column', minWidth: 'fit-content' }}>
          <div className="flex" style={{ marginLeft: cellSize + gap + 4, marginBottom: 2 }}>
            {monthLabels.map(({ label, col }, i) => {
              const nextCol = monthLabels[i + 1]?.col ?? weeks.length
              const span = nextCol - col
              return (
                <div
                  key={`${label}-${col}`}
                  className="text-[9px] text-sand-400"
                  style={{ width: span * (cellSize + gap), flexShrink: 0 }}
                >
                  {label}
                </div>
              )
            })}
          </div>

          <div className="flex" style={{ gap }}>
            <div className="flex flex-col" style={{ gap, marginRight: 4 }}>
              {dayLabels.map((label, i) => (
                <div key={i} style={{ height: cellSize, fontSize: 9, lineHeight: `${cellSize}px` }} className="text-sand-400 text-right w-3">
                  {label}
                </div>
              ))}
            </div>
            {weeks.map((week, wi) => (
              <div key={wi} className="flex flex-col" style={{ gap }}>
                {Array.from({ length: 7 }, (_, dow) => {
                  const cell = week.find((c) => c.dow === dow)
                  if (!cell || cell.outside) return <div key={dow} style={{ width: cellSize, height: cellSize }} />
                  return (
                    <div
                      key={cell.date}
                      className="rounded-sm"
                      style={{ width: cellSize, height: cellSize, backgroundColor: getColor(cell.seconds) }}
                      title={`${cell.date}: ${formatDuration(cell.seconds)}`}
                    />
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-1 mt-2">
        <span className="text-[9px] text-sand-400">少</span>
        {[0, 0.25, 0.5, 0.75, 1].map((r, i) => (
          <div
            key={i}
            className="rounded-sm"
            style={{ width: 10, height: 10, backgroundColor: getColor(r * maxSeconds) }}
          />
        ))}
        <span className="text-[9px] text-sand-400">多</span>
      </div>
    </div>
  )
}
