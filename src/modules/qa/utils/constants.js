export const COA_QA_STATUS = {
  PENDING: 'Pending QA',
  AUTHORISED: 'Authorised',
  REJECTED: 'Rejected',
}

export const COA_QA_STATUS_TONE = {
  [COA_QA_STATUS.PENDING]: 'warning',
  [COA_QA_STATUS.AUTHORISED]: 'success',
  [COA_QA_STATUS.REJECTED]: 'danger',
}

export const RELEASE_STATUS = {
  PENDING: 'Pending Release',
  RELEASED: 'Released',
  HELD: 'Held',
  REJECTED: 'Rejected',
}

export const RELEASE_STATUS_TONE = {
  [RELEASE_STATUS.PENDING]: 'warning',
  [RELEASE_STATUS.RELEASED]: 'success',
  [RELEASE_STATUS.HELD]: 'indigo',
  [RELEASE_STATUS.REJECTED]: 'danger',
}

export const RELEASE_SOURCE_TYPES = {
  MATERIAL_LOT: 'Incoming Material Lot',
  PRODUCTION_BATCH: 'Production Batch (Future)',
}
