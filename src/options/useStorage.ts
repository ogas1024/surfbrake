import { useState, useEffect, useCallback } from 'react'
import type { SiteRule, Group, Settings } from '../shared/types'
import { DEFAULT_SETTINGS } from '../shared/types'

function useStorageKey<T>(key: string, fallback: T): [T, (val: T) => Promise<void>] {
  const [value, setValue] = useState<T>(fallback)

  useEffect(() => {
    browser.storage.local.get(key).then((stored) => {
      if (stored[key] != null) setValue(stored[key])
    })

    const listener = (changes: Record<string, browser.Storage.StorageChange>) => {
      if (changes[key]?.newValue != null) setValue(changes[key].newValue)
    }
    browser.storage.onChanged.addListener(listener)
    return () => browser.storage.onChanged.removeListener(listener)
  }, [key])

  const save = useCallback(
    async (val: T) => {
      setValue(val)
      await browser.storage.local.set({ [key]: val })
    },
    [key],
  )

  return [value, save]
}

export function useRules() {
  return useStorageKey<SiteRule[]>('rules', [])
}

export function useGroups() {
  return useStorageKey<Group[]>('groups', [])
}

export function useSettings() {
  return useStorageKey<Settings>('settings', DEFAULT_SETTINGS)
}
