export function getLogicalDate(resetHour: number, timezone?: string): string {
  const now = new Date()
  const tz = timezone || undefined
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const hourFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hour: '2-digit',
    hour12: false,
  })
  const currentHour = parseInt(hourFormatter.format(now), 10)
  const dateStr = formatter.format(now)
  if (currentHour < resetHour) {
    const adjusted = new Date(now.getTime() - 86400_000)
    return formatter.format(adjusted)
  }
  return dateStr
}

export function formatDuration(totalSeconds: number): string {
  const h = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const s = totalSeconds % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${s}s`
  return `${s}s`
}

export function formatBadgeTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60)
  if (m >= 60) return `${Math.floor(m / 60)}h`
  return `${m}m`
}
