import type { BudgetStats } from './types'

export type ContentMessage =
  | { type: 'HEARTBEAT' }
  | { type: 'IDLE_STATE'; idle: boolean }
  | { type: 'QUERY_STATUS'; host: string }

export type BackgroundMessage =
  | { type: 'SHOW_SOFT'; stats: BudgetStats }
  | { type: 'SHOW_HARD'; stats: BudgetStats; passCount: number }
  | { type: 'CHALLENGE_RESULT'; correct: boolean; cooldownSeconds?: number }
  | { type: 'GRANT_PASS'; passMinutes: number; passCount: number }
  | { type: 'UNBLOCK' }
  | { type: 'PING' }

export interface StatusResponse {
  host: string
  todaySeconds: number
  isTracking: boolean
}
