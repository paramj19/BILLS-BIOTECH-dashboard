export const DEPARTMENTS = [
  'Production',
  'Warehouse',
  'Quality Assurance (QA)',
  'Quality Control (QC)',
  'Engineering & Maintenance',
  'HR & Administration',
  'Security Office',
]

export const VISITOR_STATUS = {
  DRAFT: 'Draft',
  PENDING: 'Pending Host Approval',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  INSIDE: 'Inside Premises',
  CHECKED_OUT: 'Checked Out',
}

export const VISITOR_STATUS_TONE = {
  [VISITOR_STATUS.DRAFT]: 'neutral',
  [VISITOR_STATUS.PENDING]: 'warning',
  [VISITOR_STATUS.APPROVED]: 'info',
  [VISITOR_STATUS.REJECTED]: 'danger',
  [VISITOR_STATUS.INSIDE]: 'success',
  [VISITOR_STATUS.CHECKED_OUT]: 'neutral',
}

export const VEHICLE_TYPES = [
  'Pickup',
  'Bolero',
  'Auto',
  'Eicher',
  'Truck / Heavy Carrier',
  'Light Commercial Vehicle (LCV)',
  'Insulated / Refrigerated Van',
  'Tanker',
  'Courier Van',
  'Passenger Car / Cab',
  'Two-Wheeler',
]

export const VEHICLE_DIRECTIONS = ['Incoming', 'Outgoing']

export const VEHICLE_STATUS = {
  PENDING_INSPECTION: 'Pending Inspection',
  INSPECTED: 'Inspected',
  INSIDE: 'Inside Premises',
  CHECKED_OUT: 'Checked Out',
}

export const VEHICLE_STATUS_TONE = {
  [VEHICLE_STATUS.PENDING_INSPECTION]: 'warning',
  [VEHICLE_STATUS.INSPECTED]: 'info',
  [VEHICLE_STATUS.INSIDE]: 'success',
  [VEHICLE_STATUS.CHECKED_OUT]: 'neutral',
}

export const VEHICLE_INSPECTION_ITEMS = [
  { key: 'docsVerified', label: 'Registration & Driver License Verified' },
  { key: 'safetyGear', label: 'Safety Equipment / Fire Extinguisher Present' },
  { key: 'loadSecured', label: 'Load Secured / Seal Integrity Checked' },
  { key: 'cleanCondition', label: 'Cleanliness & No Visible Leakage' },
  { key: 'entryAuthorized', label: 'Gate Entry Authorization Verified' },
]

export const MATERIAL_DIRECTIONS = {
  INCOMING: 'Incoming',
  OUTGOING: 'Outgoing',
}

export const MATERIAL_CATEGORIES = [
  'Finished Goods',
  'Raw Material / Excipient',
  'Packaging Material',
  'Returnable / Equipment',
]

export const QA_STATUS = {
  PENDING: 'Pending',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  NOT_REQUIRED: 'Not Required',
}

export const QA_STATUS_TONE = {
  [QA_STATUS.PENDING]: 'warning',
  [QA_STATUS.APPROVED]: 'success',
  [QA_STATUS.REJECTED]: 'danger',
  [QA_STATUS.NOT_REQUIRED]: 'neutral',
}

export const MATERIAL_STATUS = {
  REGISTERED: 'Registered',
  PENDING_QA: 'Pending QA Verification',
  READY_FOR_DISPATCH: 'QA Cleared for Dispatch',
  QA_REJECTED: 'QA Hold / Rejected',
  RECEIVED: 'Inside / At Warehouse Dock',
  DISPATCHED: 'Cleared & Dispatched',
  EXITED: 'Completed / Exited',
}

export const MATERIAL_STATUS_TONE = {
  [MATERIAL_STATUS.REGISTERED]: 'info',
  [MATERIAL_STATUS.PENDING_QA]: 'warning',
  [MATERIAL_STATUS.READY_FOR_DISPATCH]: 'indigo',
  [MATERIAL_STATUS.QA_REJECTED]: 'danger',
  [MATERIAL_STATUS.RECEIVED]: 'success',
  [MATERIAL_STATUS.DISPATCHED]: 'success',
  [MATERIAL_STATUS.EXITED]: 'neutral',
}

export const GATE_PASS_TYPES = ['Visitor', 'Vendor', 'Employee']

export const GATE_PASS_STATUS = {
  PENDING: 'Pending Approval',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  ACTIVE: 'Checked In',
  CLOSED: 'Checked Out',
}

export const GATE_PASS_STATUS_TONE = {
  [GATE_PASS_STATUS.PENDING]: 'warning',
  [GATE_PASS_STATUS.APPROVED]: 'info',
  [GATE_PASS_STATUS.REJECTED]: 'danger',
  [GATE_PASS_STATUS.ACTIVE]: 'success',
  [GATE_PASS_STATUS.CLOSED]: 'neutral',
}
