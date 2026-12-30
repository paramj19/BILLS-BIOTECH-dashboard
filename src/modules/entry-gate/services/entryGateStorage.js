import { readStorage, removeStorage, writeStorage } from '../../../core/storage/storageService'
import { createSeedData } from '../data/seedData'

const MODULE_SCOPE = 'entry_gate'
const DATA_KEY = 'state_v1'

export function loadEntryGateState() {
  const saved = readStorage(MODULE_SCOPE, DATA_KEY, null)
  if (
    saved &&
    Array.isArray(saved.visitors) &&
    Array.isArray(saved.vehicles) &&
    Array.isArray(saved.materials) &&
    Array.isArray(saved.gatePasses) &&
    Array.isArray(saved.activities)
  ) {
    return saved
  }
  const seeded = createSeedData()
  writeStorage(MODULE_SCOPE, DATA_KEY, seeded)
  return seeded
}

export function saveEntryGateState(state) {
  return writeStorage(MODULE_SCOPE, DATA_KEY, state)
}

export function resetEntryGateState() {
  removeStorage(MODULE_SCOPE, DATA_KEY)
  const seeded = createSeedData()
  writeStorage(MODULE_SCOPE, DATA_KEY, seeded)
  return seeded
}
