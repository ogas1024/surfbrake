import Dexie, { type Table } from 'dexie'
import type { TimeRecord, BlockEvent, Settings, SiteRule, Group } from '../shared/types'
import { DEFAULT_SETTINGS, migrateRule } from '../shared/types'

class SurfBrakeDB extends Dexie {
  timeRecords!: Table<TimeRecord, number>
  blockEvents!: Table<BlockEvent, number>

  constructor() {
    super('surfbrake')
    this.version(1).stores({
      timeRecords: '++id, [date+host], date',
      blockEvents: '++id, date, host, timestamp',
    })
  }
}

export const db = new SurfBrakeDB()

export async function getOrCreateTimeRecord(date: string, host: string): Promise<TimeRecord> {
  const existing = await db.timeRecords.where({ date, host }).first()
  if (existing) return existing
  const id = await db.timeRecords.add({ date, host, seconds: 0 })
  return { id, date, host, seconds: 0 }
}

export async function incrementTime(date: string, host: string, deltaSeconds: number): Promise<number> {
  const record = await getOrCreateTimeRecord(date, host)
  const newSeconds = record.seconds + deltaSeconds
  await db.timeRecords.update(record.id!, { seconds: newSeconds })
  return newSeconds
}

export async function getTodayRecords(date: string): Promise<TimeRecord[]> {
  return db.timeRecords.where({ date }).toArray()
}

export async function getSettings(): Promise<Settings> {
  const stored = await browser.storage.local.get('settings')
  return { ...DEFAULT_SETTINGS, ...stored.settings }
}

export async function saveSettings(settings: Settings): Promise<void> {
  await browser.storage.local.set({ settings })
}

export async function getRules(): Promise<SiteRule[]> {
  const stored = await browser.storage.local.get('rules')
  return (stored.rules ?? []).map(migrateRule)
}

export async function saveRules(rules: SiteRule[]): Promise<void> {
  await browser.storage.local.set({ rules })
}

export async function getGroups(): Promise<Group[]> {
  const stored = await browser.storage.local.get('groups')
  return stored.groups ?? []
}

export async function saveGroups(groups: Group[]): Promise<void> {
  await browser.storage.local.set({ groups })
}

export async function getRecordsForDateRange(startDate: string, endDate: string): Promise<TimeRecord[]> {
  return db.timeRecords
    .where('date')
    .between(startDate, endDate, true, true)
    .toArray()
}

export async function addBlockEvent(event: Omit<BlockEvent, 'id'>): Promise<void> {
  await db.blockEvents.add(event as BlockEvent)
}

export async function getBlockEventsForDateRange(startDate: string, endDate: string): Promise<BlockEvent[]> {
  return db.blockEvents
    .where('date')
    .between(startDate, endDate, true, true)
    .toArray()
}

export async function getAllTimeRecords(): Promise<TimeRecord[]> {
  return db.timeRecords.toArray()
}

export async function getAllBlockEvents(): Promise<BlockEvent[]> {
  return db.blockEvents.toArray()
}

export async function purgeOldData(cutoffDate: string): Promise<number> {
  const oldRecords = await db.timeRecords.where('date').below(cutoffDate).count()
  const oldEvents = await db.blockEvents.where('date').below(cutoffDate).count()
  await db.transaction('rw', db.timeRecords, db.blockEvents, async () => {
    await db.timeRecords.where('date').below(cutoffDate).delete()
    await db.blockEvents.where('date').below(cutoffDate).delete()
  })
  return oldRecords + oldEvents
}

export async function replaceAllData(
  timeRecords: TimeRecord[],
  blockEvents: BlockEvent[],
): Promise<void> {
  await db.transaction('rw', db.timeRecords, db.blockEvents, async () => {
    await db.timeRecords.clear()
    await db.blockEvents.clear()
    await db.timeRecords.bulkAdd(timeRecords.map(({ id, ...r }) => r))
    await db.blockEvents.bulkAdd(blockEvents.map(({ id, ...r }) => r))
  })
}
