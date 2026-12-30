/**
 * Namespaced localStorage wrapper used across core services and independent modules.
 * Swapping to a backend API later only requires replacing service callers.
 */

const APP_NAMESPACE = 'bbms'

function buildKey(scope, key) {
  return `${APP_NAMESPACE}:${scope}:${key}`
}

export function readStorage(scope, key, fallback = null) {
  try {
    const raw = window.localStorage.getItem(buildKey(scope, key))
    if (raw === null) return fallback
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

export function writeStorage(scope, key, value) {
  try {
    if (value === null || value === undefined) {
      window.localStorage.removeItem(buildKey(scope, key))
      return true
    }
    window.localStorage.setItem(buildKey(scope, key), JSON.stringify(value))
    return true
  } catch {
    return false
  }
}

export function removeStorage(scope, key) {
  try {
    window.localStorage.removeItem(buildKey(scope, key))
    return true
  } catch {
    return false
  }
}
