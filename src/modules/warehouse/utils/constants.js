export const UNITS = ['kg', 'L', 'Drums', 'Boxes', 'Packs', 'Units']

export const MATERIAL_CLASSES = ['Raw Material (RM)', 'Packaging Material (PM)']

export const STORAGE_LOCATIONS = [
  'Quarantine Zone A — Rack 1 (RM)',
  'Quarantine Zone A — Rack 2 (PM)',
  'Quarantine Zone B — Cold Room (Demo)',
  'Approved RM Store — Rack A',
  'Approved RM Store — Rack B',
  'Approved PM Store — Bay 1',
  'Rejected Hold Cage — Locked',
  'Returns Assessment Bay',
]

export const ISSUE_DEPARTMENTS = [
  'Production',
  'Quality Control (QC)',
  'Quality Assurance (QA)',
  'Engineering & Maintenance',
  'R&D / Demo Line',
]

export const INWARD_STATUS = {
  PENDING_VERIFICATION: 'Pending Verification',
  VERIFIED: 'PO Verified',
  DISCREPANCY: 'Discrepancy Recorded',
  RECEIPT_CONFIRMED: 'Receipt Confirmed',
  IN_QUARANTINE: 'Moved to Quarantine',
}

export const INWARD_STATUS_TONE = {
  [INWARD_STATUS.PENDING_VERIFICATION]: 'warning',
  [INWARD_STATUS.VERIFIED]: 'info',
  [INWARD_STATUS.DISCREPANCY]: 'danger',
  [INWARD_STATUS.RECEIPT_CONFIRMED]: 'indigo',
  [INWARD_STATUS.IN_QUARANTINE]: 'success',
}

export const QUARANTINE_STATUS = {
  PENDING_VERIFICATION: 'Pending Verification',
  QUARANTINED: 'Quarantined',
  AWAITING_SAMPLING: 'Awaiting QC Sampling',
  QC_TESTING: 'QC Testing',
  QC_APPROVED: 'QC Approved',
  QC_REJECTED: 'QC Rejected',
  ON_HOLD: 'On Hold',
  FURTHER_TESTING: 'Further Testing Required',
}

export const QUARANTINE_STATUS_TONE = {
  [QUARANTINE_STATUS.PENDING_VERIFICATION]: 'neutral',
  [QUARANTINE_STATUS.QUARANTINED]: 'warning',
  [QUARANTINE_STATUS.AWAITING_SAMPLING]: 'info',
  [QUARANTINE_STATUS.QC_TESTING]: 'indigo',
  [QUARANTINE_STATUS.QC_APPROVED]: 'success',
  [QUARANTINE_STATUS.QC_REJECTED]: 'danger',
  [QUARANTINE_STATUS.ON_HOLD]: 'warning',
  [QUARANTINE_STATUS.FURTHER_TESTING]: 'indigo',
}

export const QC_HANDOVER_STATUS = {
  AWAITING_QC: 'Awaiting QC',
  QC_TESTING: 'QC Testing',
  QC_APPROVED: 'QC Approved',
  QC_REJECTED: 'QC Rejected',
  ON_HOLD: 'On Hold',
  FURTHER_TESTING: 'Further Testing Required',
  REQUEST_REJECTED: 'Request Rejected',
}

export const QC_HANDOVER_STATUS_TONE = {
  [QC_HANDOVER_STATUS.AWAITING_QC]: 'warning',
  [QC_HANDOVER_STATUS.QC_TESTING]: 'indigo',
  [QC_HANDOVER_STATUS.QC_APPROVED]: 'success',
  [QC_HANDOVER_STATUS.QC_REJECTED]: 'danger',
  [QC_HANDOVER_STATUS.ON_HOLD]: 'warning',
  [QC_HANDOVER_STATUS.FURTHER_TESTING]: 'indigo',
  [QC_HANDOVER_STATUS.REQUEST_REJECTED]: 'danger',
}

export const ISSUE_STATUS = {
  PENDING: 'Pending Issue',
  ISSUED: 'Issued',
  CANCELLED: 'Cancelled',
}

export const ISSUE_STATUS_TONE = {
  [ISSUE_STATUS.PENDING]: 'warning',
  [ISSUE_STATUS.ISSUED]: 'success',
  [ISSUE_STATUS.CANCELLED]: 'neutral',
}

export const RETURN_STATUS = {
  AWAITING_ASSESSMENT: 'Awaiting Assessment',
}
