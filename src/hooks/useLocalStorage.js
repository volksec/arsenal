import { useEffect, useState } from 'react'

/**
 * Persists state into localStorage under a key.
 * Handles JSON serialization and gracefully falls back if storage is unavailable.
 */
export function useLocalStorage(key, initialValue) {
  const [value, setValue] = useState(() => {
    try {
      const raw = window.localStorage.getItem(key)
      if (raw === null || raw === undefined) {
        return typeof initialValue === 'function' ? initialValue() : initialValue
      }
      return JSON.parse(raw)
    } catch (err) {
      console.warn(`[useLocalStorage] failed to read ${key}`, err)
      return typeof initialValue === 'function' ? initialValue() : initialValue
    }
  })

  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value))
    } catch (err) {
      console.warn(`[useLocalStorage] failed to write ${key}`, err)
    }
  }, [key, value])

  return [value, setValue]
}

export function exportAllData() {
  const dump = {}
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)
    if (k && k.startsWith('pa::')) {
      try {
        dump[k] = JSON.parse(localStorage.getItem(k))
      } catch {
        dump[k] = localStorage.getItem(k)
      }
    }
  }
  return dump
}

export function importAllData(dump) {
  if (!dump || typeof dump !== 'object') return false
  Object.entries(dump).forEach(([k, v]) => {
    if (k.startsWith('pa::')) {
      localStorage.setItem(k, JSON.stringify(v))
    }
  })
  return true
}

export function clearAllData() {
  const keys = []
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)
    if (k && k.startsWith('pa::')) keys.push(k)
  }
  keys.forEach((k) => localStorage.removeItem(k))
}
