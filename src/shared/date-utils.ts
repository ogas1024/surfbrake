export function getLogicalDate(resetHour: number): string {
  const now = new Date()
  const adjusted = new Date(now.getTime())
  if (now.getHours() < resetHour) {
    adjusted.setDate(adjusted.getDate() - 1)
  }
  return adjusted.toISOString().slice(0, 10)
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
