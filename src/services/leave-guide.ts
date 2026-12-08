// ---------------------------------------------------------------------------
// Leave guide (mobile) — same content as the web src/lib/leave-guide.ts.
// Based on CS Form No. 6, Revised 2020 "Instructions and Requirements"
// (CSC Omnibus Rules on Leave, as amended by CSC MC No. 05, s. 2021),
// plus MSU's own requirements for Study and Maternity Leave.
// Keyed by the display labels used in ApplyLeaveScreen.
// ---------------------------------------------------------------------------

export interface LeaveGuideEntry {
  key: string;            // internal key sent to the backend as leave_type_key
  basis: string;          // legal basis
  days: string;
  summary: string;
  filing: string;
  requirements: string[];
  requiredUploads?: string[];
  checkedBy?: string;
  sex?: 'male' | 'female';
}

export const LEAVE_GUIDE: Record<string, LeaveGuideEntry> = {
  'Vacation Leave': {
    key: 'vacation',
    basis: 'Sec. 51, Rule XVI, Omnibus Rules Implementing E.O. No. 292',
    days: 'Based on earned credits (1.25 days/month)',
    summary: 'Personal time off for rest, travel, or personal matters.',
    filing: 'File at least 5 days before your start date, whenever possible.',
    requirements: [
      'Accomplished leave application',
      'If going abroad: clearance from money, property and work-related accountabilities',
    ],
  },
  'Mandatory/Forced Leave': {
    key: 'forced',
    basis: 'Sec. 25, Rule XVI, Omnibus Rules Implementing E.O. No. 292',
    days: '5 working days per year',
    summary: 'The mandatory 5-day vacation leave everyone with 10+ VL credits must take each year.',
    filing: 'Scheduled within the year. Unused forced leave is forfeited.',
    requirements: ['Accomplished leave application'],
  },
  'Sick Leave': {
    key: 'sick',
    basis: 'Sec. 43, Rule XVI, Omnibus Rules Implementing E.O. No. 292',
    days: 'Based on earned credits (1.25 days/month)',
    summary: 'Time off because you are sick or injured, or for a medical check-up.',
    filing: 'File immediately upon your return. May also be filed in advance (e.g. scheduled surgery).',
    requirements: [
      'Medical certificate if filed in advance or if the leave exceeds 5 days',
      'If you did not consult a doctor: an affidavit stating the illness',
    ],
  },
  'Special Privilege Leave': {
    key: 'special_privilege',
    basis: 'Sec. 21, Rule XVI, Omnibus Rules Implementing E.O. No. 292',
    days: '3 working days per year',
    summary: 'For birthdays, anniversaries, graduations, enrollment, family hospitalization, relocation and other milestones.',
    filing: 'File at least 1 week before, except in emergencies.',
    requirements: [
      'Accomplished leave application',
      'If going abroad: clearance from money, property and work-related accountabilities',
    ],
  },
  'Maternity Leave': {
    key: 'maternity',
    sex: 'female',
    basis: 'R.A. No. 11210 / IRR issued by CSC, DOLE and SSS',
    days: '105 days (+15 days for solo parents)',
    summary: 'Paid leave for pregnancy, childbirth, or miscarriage/emergency termination of pregnancy (60 days).',
    filing: 'Notify the agency at least 30 days before, whenever possible.',
    requirements: [
      'Clearance (money, property and work-related accountabilities)',
      'Medical certificate / proof of pregnancy (ultrasound or doctor’s certificate with expected delivery date)',
      'Notice of Allocation of Maternity Leave Credits (CS Form No. 6a), if allocating up to 7 days',
    ],
    requiredUploads: ['Clearance', 'Medical certificate'],
    checkedBy: 'HR confirms the clearance and medical certificate',
  },
  'Paternity Leave': {
    key: 'paternity',
    sex: 'male',
    basis: 'R.A. No. 8187 / CSC MC No. 71, s. 1998, as amended',
    days: '7 working days',
    summary: 'For a married male employee during the first 4 deliveries of his legitimate spouse.',
    filing: 'Avail within 60 days from the delivery.',
    requirements: ['Proof of child’s delivery (birth certificate or medical certificate)', 'Marriage contract'],
  },
  'Solo Parent Leave': {
    key: 'solo_parent',
    basis: 'R.A. No. 8972 / CSC MC No. 8, s. 2004',
    days: '7 working days per year',
    summary: 'For solo parents with at least 1 year of service.',
    filing: 'File at least 5 days in advance, whenever possible.',
    requirements: ['Updated Solo Parent Identification Card'],
  },
  'Study Leave': {
    key: 'study',
    basis: 'Sec. 68, Rule XVI, Omnibus Rules Implementing E.O. No. 292',
    days: 'Up to 6 months',
    summary: 'Paid leave to finish a master’s degree or prepare for a bar or board exam.',
    filing: 'File in advance. You must meet the agency’s internal requirements.',
    requirements: [
      'Recommendation from the Dean',
      'Letter of intent',
      'Contract between the agency head and the employee (service obligation)',
      'Permanent appointment with at least 2 years of service',
      'At least Very Satisfactory performance in the last 2 rating periods',
      'No pending administrative or criminal case and no current scholarship grant',
    ],
    requiredUploads: ['Recommendation from the Dean', 'Letter of intent'],
    checkedBy: 'Checked by HR and OVCAA',
  },
  'VAWC Leave': {
    key: 'vawc',
    basis: 'R.A. No. 9262 / CSC MC No. 15, s. 2005',
    days: '10 working days',
    summary: 'For women employees who are victims of violence under R.A. 9262.',
    filing: 'File in advance or immediately upon return.',
    requirements: [
      'Barangay Protection Order (BPO), or Temporary/Permanent Protection Order (TPO/PPO)',
      'If none: certification that a BPO/TPO/PPO application has been filed',
      'If none of the above: police report and medical certificate',
    ],
  },
  'Rehabilitation Leave': {
    key: 'rehabilitation',
    basis: 'Sec. 55, Rule XVI, Omnibus Rules Implementing E.O. No. 292',
    days: 'Up to 6 months',
    summary: 'For injuries sustained while performing official duties.',
    filing: 'Apply within 1 week from the accident, unless a longer period is warranted.',
    requirements: [
      'Letter request with supporting reports, e.g. police report',
      'Medical certificate on the injuries, treatment and recovery period',
      'Written concurrence of a government physician if a private physician attended',
    ],
  },
  'Special Emergency Leave': {
    key: 'special_emergency',
    basis: 'R.A. No. 9710 / CSC MC No. 25, s. 2010',
    days: 'Up to 5 working days per year',
    summary: 'For employees directly affected by natural calamities or disasters.',
    filing: 'Avail within 30 days from the calamity, straight or staggered.',
    requirements: ['Proof of residence in an area declared under a state of calamity'],
  },
  'Adoption Leave': {
    key: 'adoption',
    basis: 'R.A. No. 8552',
    days: '60 days (female) / 7 days (male)',
    summary: 'For employees who adopt a child under R.A. 8552.',
    filing: 'File in advance.',
    requirements: ['Authenticated Pre-Adoptive Placement Authority issued by the DSWD'],
  },
  'Calamity Leave': {
    key: 'calamity',
    basis: 'CSC MC No. 2, s. 2012, as amended',
    days: 'Up to 5 working days per year',
    summary: 'For employees affected by a calamity declared by the proper government agency.',
    filing: 'Avail within 30 days from the calamity, straight or staggered.',
    requirements: ['Proof that the area was declared under a state of calamity'],
  },
  'Terminal Leave': {
    key: 'terminal',
    basis: 'Terminal Leave',
    days: 'All accumulated leave credits',
    summary: 'Cash value of accumulated leave credits upon separation from service.',
    filing: 'File upon resignation, retirement, or separation.',
    requirements: ['Proof of resignation, retirement, or separation from service'],
  },
  'Other': {
    key: 'other',
    basis: 'Other types of leave',
    days: 'Depends on the leave',
    summary: 'Any leave not listed above. Specify the type of leave in the form.',
    filing: 'Follow the rules of the leave you specify.',
    requirements: ['Documents required by the specific leave'],
  },
};

export const MONETIZATION_GUIDE = {
  days: 'At least 10 days VL credits must remain after monetizing',
  summary: 'Convert unused VL/SL credits to cash: Salary × days × 0.0481927.',
  filing: 'Only open in January (start of the year) and December (end of the year).',
  requirements: ['Letter request to the head of agency with valid reasons if monetizing 50% or more of your credits'],
};

/** Months (1-12) when monetization is open. Keep in sync with backend config/leaveRules.js. */
export const MONETIZATION_MONTHS = [1, 12];