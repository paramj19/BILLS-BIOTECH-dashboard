export const REQUEST_STATUS = {
  PENDING: 'Pending Acceptance',
  ACCEPTED: 'Accepted',
  SAMPLING_SCHEDULED: 'Sampling Scheduled',
  SAMPLE_COLLECTED: 'Sample Collected',
  IN_TESTING: 'In Testing',
  APPROVED: 'QC Approved',
  REJECTED: 'QC Rejected',
  ON_HOLD: 'On Hold',
  FURTHER_TESTING: 'Further Testing Required',
  REQUEST_REJECTED: 'Request Rejected',
}

export const REQUEST_STATUS_TONE = {
  [REQUEST_STATUS.PENDING]: 'warning',
  [REQUEST_STATUS.ACCEPTED]: 'info',
  [REQUEST_STATUS.SAMPLING_SCHEDULED]: 'info',
  [REQUEST_STATUS.SAMPLE_COLLECTED]: 'indigo',
  [REQUEST_STATUS.IN_TESTING]: 'indigo',
  [REQUEST_STATUS.APPROVED]: 'success',
  [REQUEST_STATUS.REJECTED]: 'danger',
  [REQUEST_STATUS.ON_HOLD]: 'warning',
  [REQUEST_STATUS.FURTHER_TESTING]: 'indigo',
  [REQUEST_STATUS.REQUEST_REJECTED]: 'danger',
}

export const SAMPLING_STATUS = {
  PENDING: 'Pending Sampling',
  SCHEDULED: 'Sampling Scheduled',
  COLLECTED: 'Sample Collected',
  COMPLETED: 'Sampling Completed',
}

export const SAMPLING_STATUS_TONE = {
  [SAMPLING_STATUS.PENDING]: 'warning',
  [SAMPLING_STATUS.SCHEDULED]: 'info',
  [SAMPLING_STATUS.COLLECTED]: 'indigo',
  [SAMPLING_STATUS.COMPLETED]: 'success',
}

export const TEST_STATUS = {
  NOT_STARTED: 'Not Started',
  IN_PROGRESS: 'In Progress',
  COMPLETED: 'Completed',
  REQUIRES_REVIEW: 'Requires Review',
}

export const TEST_STATUS_TONE = {
  [TEST_STATUS.NOT_STARTED]: 'neutral',
  [TEST_STATUS.IN_PROGRESS]: 'info',
  [TEST_STATUS.COMPLETED]: 'success',
  [TEST_STATUS.REQUIRES_REVIEW]: 'warning',
}

export const DECISION_OUTCOMES = {
  APPROVED: 'QC Approved',
  REJECTED: 'QC Rejected',
  FURTHER_TESTING: 'Further Testing Required',
  ON_HOLD: 'On Hold',
}

export const DECISION_TONE = {
  [DECISION_OUTCOMES.APPROVED]: 'success',
  [DECISION_OUTCOMES.REJECTED]: 'danger',
  [DECISION_OUTCOMES.FURTHER_TESTING]: 'indigo',
  [DECISION_OUTCOMES.ON_HOLD]: 'warning',
}

export const SAMPLE_UNITS = ['g', 'mL', 'kg', 'L', 'Units', 'Vials', 'Packs']

export const SAMPLING_LOCATIONS = [
  'Sampling Booth A — Clean Zone (Demo)',
  'Quarantine Zone A — Rack 1',
  'Quarantine Zone A — Rack 2',
  'Cold Room Sampling Area (Demo)',
  'Packaging Sampling Table',
]

/**
 * Maximum retest attempts allowed for failed incoming material (Dec 29, 2026 notes).
 */
export const MAX_RETESTS = 2

export const QC_TRACKS = ['Chemistry', 'Micro']

export const SAMPLE_RECEIPT_CHECKS = [
  { key: 'labelOk', label: 'Sample Label Intact & Legible' },
  { key: 'quantityOk', label: 'Sample Quantity Adequate' },
  { key: 'containerOk', label: 'Container Sealed & Undamaged' },
  { key: 'temperatureOk', label: 'Temperature Condition Acceptable' },
  { key: 'formOk', label: 'Request Form Attached & Matched' },
]

export const LAB_INSTRUMENTS = [
  { id: 'HPLC-01', name: 'HPLC System 01 (Demo)', track: 'Chemistry' },
  { id: 'GC-01', name: 'Gas Chromatograph 01 (Demo)', track: 'Chemistry' },
  { id: 'UV-01', name: 'UV-Vis Spectrophotometer (Demo)', track: 'Chemistry' },
  { id: 'LAF-01', name: 'Laminar Air Flow Bench 01 (Demo)', track: 'Micro' },
  { id: 'INC-01', name: 'Microbiology Incubator 01 (Demo)', track: 'Micro' },
]

/**
 * Clearly labeled demonstration test templates ONLY.
 * No official pharmaceutical specifications, limits, or analytical methods are invented.
 */
export const DEMO_CHEMISTRY_TEMPLATES = [
  'Demo Visual Appearance Check',
  'Demo Identification Test (Placeholder)',
  'Demo pH Observation (Placeholder)',
  'Demo HPLC Chromatography Check (Placeholder)',
  'Demo GC Analysis (Placeholder)',
  'Demo Moisture Observation (Placeholder)',
]

export const DEMO_MICRO_TEMPLATES = [
  'Demo Bioburden Check (Placeholder)',
  'Demo MLT Observation (Placeholder)',
  'Demo Sterile Distribution Check (Placeholder)',
  'Demo Environmental Monitoring (EM) Check',
  'Demo Incubation Colony Reading (Placeholder)',
]

export const DEMO_TEST_TEMPLATES = [
  ...DEMO_CHEMISTRY_TEMPLATES,
  ...DEMO_MICRO_TEMPLATES,
]

/**
 * Structured failure root-cause categories (demo classification only).
 * Selecting a category marks it as Suspected by default — never auto-concludes root cause.
 */
export const FAILURE_CAUSE_CATEGORIES = [
  'Pending investigation',
  'Instrument-related',
  'Analyst-related',
  'Sampling-related',
  'Reagent/standard-related',
  'Material-related',
  'Other',
]

export const CAUSE_CLASSIFICATIONS = ['Suspected', 'Confirmed']

/**
 * Demo QC reviewer options so independent 2nd-person review can be demonstrated
 * while strictly blocking the original analyst from approving their own work.
 */
export const DEMO_QC_REVIEWERS = [
  'Rohan Deshmukh (Demo QC Reviewer)',
  'Ananya Joshi (Demo QC Lead)',
]

/**
 * Extensible sample intake source types for future Production integration.
 * Only WAREHOUSE_INCOMING is active right now; Production is NOT implemented yet.
 */
export const SAMPLE_SOURCES = {
  WAREHOUSE_INCOMING: 'Warehouse Incoming Material',
  PRODUCTION_IN_PROCESS: 'Production In-Process Sample',
  PRODUCTION_FINAL_BATCH: 'Production Final Batch Sample',
}

export const LAB_ITEM_TYPES = ['Reagent', 'Reference Standard', 'Glassware', 'Micro Media']

export const LAB_ITEM_STATUSES = ['Available', 'In Use', 'Expired / Hold', 'Retired']

export const LAB_ITEM_STATUS_TONE = {
  Available: 'success',
  'In Use': 'info',
  'Expired / Hold': 'warning',
  Retired: 'neutral',
}

