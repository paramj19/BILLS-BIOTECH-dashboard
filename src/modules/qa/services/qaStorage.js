import { readStorage, removeStorage, writeStorage } from '../../../core/storage/storageService'

const MODULE_SCOPE = 'qa'
const DATA_KEY = 'state_v1'

function defaultQaState() {
  return {
    coaReviews: [],
    qualityReleases: [],
    activities: [],
  }
}

export function migrateQaState(saved) {
  return {
    coaReviews: Array.isArray(saved?.coaReviews) ? saved.coaReviews : [],
    qualityReleases: Array.isArray(saved?.qualityReleases) ? saved.qualityReleases : [],
    activities: Array.isArray(saved?.activities) ? saved.activities : [],
  }
}

export function loadQaState() {
  const saved = readStorage(MODULE_SCOPE, DATA_KEY, null)
  if (saved && typeof saved === 'object') {
    const migrated = migrateQaState(saved)
    writeStorage(MODULE_SCOPE, DATA_KEY, migrated)
    return migrated
  }
  const initial = defaultQaState()
  writeStorage(MODULE_SCOPE, DATA_KEY, initial)
  return initial
}

export function saveQaState(state) {
  return writeStorage(MODULE_SCOPE, DATA_KEY, state)
}

export function resetQaState() {
  removeStorage(MODULE_SCOPE, DATA_KEY)
  const initial = defaultQaState()
  writeStorage(MODULE_SCOPE, DATA_KEY, initial)
  return initial
}
