/**
 * Role definitions for the simulated authentication layer.
 */

export const ROLE_IDS = {
  SECURITY: 'security',
  WAREHOUSE: 'warehouse',
  QC: 'qc',
  QA: 'qa',
  HR_ADMIN: 'hr_admin',
}

export const ROLES = {
  [ROLE_IDS.SECURITY]: {
    id: ROLE_IDS.SECURITY,
    label: 'Security Office',
    shortLabel: 'Security',
    department: 'Plant Security Office',
    description:
      'Primary operator role for the Entry Gate module: visitors, vehicles, material movements, gate passes, registers, and reports.',
    badgeClass: 'bg-blue-50 text-blue-900 border-blue-300',
    accentDot: 'bg-blue-700',
    demoUser: {
      name: 'Vikram Rathore',
      title: 'Chief Security Officer',
      employeeId: 'BB-DEMO-702',
      email: 'security@demo.billsbiotech.local',
      initials: 'VR',
      shift: 'Shift A (06:00 – 14:00)',
    },
  },
  [ROLE_IDS.WAREHOUSE]: {
    id: ROLE_IDS.WAREHOUSE,
    label: 'Warehouse',
    shortLabel: 'Warehouse',
    department: 'Warehouse & Materials',
    description:
      'Primary operator role for Warehouse: inward verification, quarantine, sending testing requests to QC, inventory, issues, returns, and reports.',
    badgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-300',
    accentDot: 'bg-emerald-700',
    demoUser: {
      name: 'Sanjay Verma',
      title: 'Warehouse Supervisor',
      employeeId: 'BB-DEMO-519',
      email: 'warehouse@demo.billsbiotech.local',
      initials: 'SV',
      shift: 'Shift A (06:00 – 14:00)',
    },
  },
  [ROLE_IDS.QC]: {
    id: ROLE_IDS.QC,
    label: 'Quality Control (QC)',
    shortLabel: 'QC',
    department: 'Quality Control Laboratory',
    description:
      'Primary operator role for QC: accept testing requests, schedule & collect samples, record analytical test results, and issue QC decisions.',
    badgeClass: 'bg-cyan-50 text-cyan-950 border-cyan-300',
    accentDot: 'bg-cyan-700',
    demoUser: {
      name: 'Meera Kulkarni',
      title: 'Senior QC Analyst',
      employeeId: 'BB-DEMO-308',
      email: 'qc.lab@demo.billsbiotech.local',
      initials: 'MK',
      shift: 'Shift A (06:00 – 14:00)',
    },
  },
  [ROLE_IDS.QA]: {
    id: ROLE_IDS.QA,
    label: 'Quality Assurance (QA)',
    shortLabel: 'QA',
    department: 'Quality Assurance',
    description:
      'Independent COA review & authorisation, quality release decisions, Entry Gate dispatch clearance, and read-only review of QC records.',
    badgeClass: 'bg-sky-50 text-sky-900 border-sky-300',
    accentDot: 'bg-sky-700',
    demoUser: {
      name: 'Dr. Arjun Mehta',
      title: 'Quality Assurance Manager',
      employeeId: 'BB-DEMO-204',
      email: 'qa.lead@demo.billsbiotech.local',
      initials: 'AM',
      shift: 'General (09:00 – 17:30)',
    },
  },
  [ROLE_IDS.HR_ADMIN]: {
    id: ROLE_IDS.HR_ADMIN,
    label: 'HR / Admin',
    shortLabel: 'HR/Admin',
    department: 'Human Resources & Administration',
    description:
      'Administrative oversight role across enabled modules and cross-module notifications.',
    badgeClass: 'bg-indigo-50 text-indigo-900 border-indigo-300',
    accentDot: 'bg-indigo-700',
    demoUser: {
      name: 'Priya Nair',
      title: 'Head of HR & Administration',
      employeeId: 'BB-DEMO-101',
      email: 'hr.admin@demo.billsbiotech.local',
      initials: 'PN',
      shift: 'General (09:00 – 17:30)',
    },
  },
}

export const ROLE_LIST = Object.values(ROLES)

export function getRoleById(roleId) {
  return ROLES[roleId] ?? null
}
