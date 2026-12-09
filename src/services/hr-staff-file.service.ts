import api from '@/lib/api';
import { authFetch } from '@/lib/session';
import type { DevelopmentAgreement, ResearchProfile } from './hr-staff-development.service';

export type ContractType = 'Permanent' | 'FixedTerm' | 'Probation' | 'PartTime' | 'Visiting';
export type ContractStatus = 'Planned' | 'Active' | 'EndingSoon' | 'Ended';
export type FileAccess = 'hr' | 'hrRead' | 'self' | 'supervisor';

export const CONTRACT_TYPE_OPTIONS: Array<{ value: ContractType; label: string; needsEnd: boolean }> = [
  { value: 'Permanent', label: 'Permanent', needsEnd: false },
  { value: 'FixedTerm', label: 'Fixed-term', needsEnd: true },
  { value: 'Probation', label: 'Probation', needsEnd: true },
  { value: 'PartTime', label: 'Part-time', needsEnd: false },
  { value: 'Visiting', label: 'Visiting', needsEnd: true },
];

export const CONTRACT_STATUS_LABEL: Record<ContractStatus, string> = {
  Planned: 'Starts later',
  Active: 'Active',
  EndingSoon: 'Ending soon',
  Ended: 'Ended',
};

export const CONTRACT_STATUS_STYLE: Record<ContractStatus, string> = {
  Planned: 'bg-blue-100 text-blue-800',
  Active: 'bg-green-100 text-green-800',
  EndingSoon: 'bg-amber-100 text-amber-800',
  Ended: 'bg-gray-100 text-gray-700',
};

export const MARITAL_STATUSES = ['Single', 'Married', 'Divorced', 'Widowed', 'Separated'] as const;
export const QUALIFICATION_LEVELS = ['Certificate', 'Diploma', "Bachelor's", "Master's", 'PhD', 'Other'] as const;

/** Fields staff ask HR to correct; they change the rest themselves. */
export const CORRECTABLE_FIELDS: Record<string, string> = {
  firstName: 'First name',
  lastName: 'Last name',
  dateOfBirth: 'Date of birth',
  gender: 'Gender',
  nationality: 'Nationality',
  nationalId: 'National ID (NIN)',
  nssfNumber: 'NSSF number',
  tinNumber: 'TIN',
  maritalStatus: 'Marital status',
};

export type StaffContract = {
  id: string;
  staffId: string;
  type: ContractType;
  typeLabel: string;
  startDate: string;
  endDate: string | null;
  endedOn: string | null;
  endReason: string | null;
  jobTitle: string;
  grade: string | null;
  notes: string | null;
  hasDocument: boolean;
  documentName: string | null;
  status: ContractStatus;
  daysLeft: number | null;
  renewedFromId: string | null;
  renewedById: string | null;
  /** Semester engagement (part-time and visiting lecturers). */
  academicTermId: string | null;
  academicTermName: string | null;
};

export type StaffContact = {
  id: string;
  name: string;
  relationship: string;
  phone: string;
  altPhone: string | null;
  address: string | null;
  isNextOfKin: boolean;
};

export type StaffQualification = {
  id: string;
  kind: 'Education' | 'Registration';
  level: string;
  field: string | null;
  institution: string | null;
  year: number | null;
  reference: string | null;
  expiresOn: string | null;
  expired: boolean;
};

export type CorrectionRequest = {
  id: string;
  staffId: string;
  field: string;
  fieldLabel: string;
  currentValue: string | null;
  requestedValue: string;
  note: string | null;
  status: 'Pending' | 'Approved' | 'Declined' | 'Withdrawn';
  declineReason: string | null;
  createdAt: string;
  decidedAt: string | null;
  staffName?: string;
  staffNumber?: string;
};

export type PersonalDetails = {
  dateOfBirth: string | null;
  nationality: string | null;
  nationalId: string | null;
  nssfNumber: string | null;
  tinNumber: string | null;
  maritalStatus: string | null;
  homeAddress: string | null;
  personalEmail: string | null;
};

export type StaffFile = {
  access: FileAccess;
  canEdit: boolean;
  staff: {
    id: string;
    staffNumber: string;
    firstName: string;
    lastName: string;
    email: string;
    phone: string | null;
    jobTitle: string;
    staffCategory: string | null;
    academicRank: string | null;
    gender: string | null;
    hasPhd: boolean;
    employmentType: string | null;
    status: string | null;
    hireDate: string | null;
    placement: string | null;
    supervisorName: string | null;
    hasLogin: boolean;
  };
  personal: PersonalDetails | null;
  contacts: StaffContact[];
  qualifications: StaffQualification[];
  contracts: StaffContract[];
  currentContract: StaffContract | null;
  missing: string[];
  changeRequests: CorrectionRequest[];
  highestQualification: { level: string; field: string | null; institution: string | null; year: number | null } | null;
  research: ResearchProfile;
  /** Study leave, sabbatical and training agreements (empty for supervisors). */
  development: DevelopmentAgreement[];
  /** Current administrative roles (Head of Department, Dean...). */
  appointments?: StaffFileAppointment[];
};

export type StaffFileAppointment = {
  id: string;
  title: string;
  unitName: string;
  isHead: boolean;
  isActing: boolean;
  startDate: string | null;
  endDate: string | null;
  termNumber: number;
  status: 'Planned' | 'Active' | 'EndingSoon' | 'TermEnded' | 'Ended' | 'NoEndDate';
  statusLabel: string;
  daysLeft: number | null;
  appointedBy: string | null;
  allowanceLabel: string | null;
  hasLetter: boolean;
};

/** What HR looks at before renewing a contract. */
export type RenewalContext = {
  staffId: string;
  staffCategory: string | null;
  academicRank: string | null;
  hasPhd: boolean;
  highestQualification: { level: string; field: string | null } | null;
  appraisal: { cycle: string; period: string; type: string; score: number | null; completedOn: string | null } | null;
  lectures: { delivered: number; missed: number; late: number; total: number; since: string };
  research: { verified: number; publications: number; lastFiveYears: number; grants: number };
  bonds: Array<{ id: string; kindLabel: string; programme: string; bondUntil: string; monthsLeft: number }>;
};

export type ContactInput = { name: string; relationship: string; phone: string; altPhone?: string | null; address?: string | null; isNextOfKin?: boolean };
export type QualificationInput = {
  kind: 'Education' | 'Registration';
  level: string;
  field?: string | null;
  institution?: string | null;
  year?: number | null;
  reference?: string | null;
  expiresOn?: string | null;
};
export type ContractInput = {
  type: ContractType;
  startDate?: string;
  endDate?: string | null;
  jobTitle: string;
  grade?: string | null;
  notes?: string | null;
  academicTermId?: string | null;
};

export type ContractListStatus = 'all' | 'Active' | 'EndingSoon' | 'Ended' | 'Planned' | 'None';
export type ContractListItem = {
  staff: { id: string; name: string; staffNumber: string; jobTitle: string; hireDate: string | null };
  contract: StaffContract | null;
};
export type ContractSummary = { active: number; endingSoon: number; endingSoonNotRenewed: number; withoutContract: number; endingSoonDays: number };

const BASE = '/hr/staff-file';

function apiBase(): string {
  return (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
}

/** Sends JSON, or multipart when a document is attached. */
function contractBody(input: Partial<ContractInput>, file?: File | null): FormData | Partial<ContractInput> {
  if (!file) return input;
  const form = new FormData();
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) form.append(key, value === null ? '' : String(value));
  }
  form.append('document', file);
  return form;
}

export const hrStaffFileService = {
  // Own file
  myFile: () => api.get<StaffFile>(`${BASE}/me`),
  updateMyDetails: (input: { phone?: string | null; personalEmail?: string | null; homeAddress?: string | null }) => api.put<StaffFile>(`${BASE}/me/details`, input),
  addMyContact: (input: ContactInput) => api.post<StaffContact>(`${BASE}/me/contacts`, input),
  requestCorrection: (input: { field: string; requestedValue: string; note?: string | null }) => api.post<CorrectionRequest>(`${BASE}/me/corrections`, input),
  withdrawCorrection: (id: string) => api.post<CorrectionRequest>(`${BASE}/me/corrections/${id}/withdraw`),

  // One staff member
  getFile: (staffId: string) => api.get<StaffFile>(`${BASE}/${staffId}`),
  updatePersonal: (staffId: string, input: Partial<PersonalDetails> & { phone?: string | null }) => api.put<StaffFile>(`${BASE}/${staffId}/personal`, input),
  addContact: (staffId: string, input: ContactInput) => api.post<StaffContact>(`${BASE}/${staffId}/contacts`, input),
  updateContact: (id: string, input: ContactInput) => api.put<StaffContact>(`${BASE}/contacts/${id}`, input),
  removeContact: (id: string) => api.delete(`${BASE}/contacts/${id}`),
  addQualification: (staffId: string, input: QualificationInput) => api.post<StaffQualification>(`${BASE}/${staffId}/qualifications`, input),
  updateQualification: (id: string, input: QualificationInput) => api.put<StaffQualification>(`${BASE}/qualifications/${id}`, input),
  removeQualification: (id: string) => api.delete(`${BASE}/qualifications/${id}`),

  // Contracts
  createContract: (staffId: string, input: ContractInput, file?: File | null) => api.post<StaffContract>(`${BASE}/${staffId}/contracts`, contractBody(input, file)),
  updateContract: (id: string, input: Partial<ContractInput>, file?: File | null) => api.put<StaffContract>(`${BASE}/contracts/${id}`, contractBody(input, file)),
  renewContract: (id: string, input: { type?: ContractType; endDate?: string | null; jobTitle?: string; grade?: string | null; academicTermId?: string | null }) =>
    api.post<StaffContract>(`${BASE}/contracts/${id}/renew`, input),
  renewalContext: (id: string) => api.get<RenewalContext>(`${BASE}/contracts/${id}/renewal-context`),
  endContract: (id: string, input: { endedOn: string; reason: string }) => api.post<StaffContract>(`${BASE}/contracts/${id}/end`, input),
  removeContract: (id: string) => api.delete(`${BASE}/contracts/${id}`),
  listContracts: (query: { status?: ContractListStatus; type?: ContractType; search?: string; page?: number; limit?: number }) =>
    api.get<{ items: ContractListItem[]; total: number; page: number; limit: number }>(`${BASE}/contracts`, query),
  contractSummary: () => api.get<ContractSummary>(`${BASE}/contracts/summary`),
  reminderDays: () => api.get<{ days: number[] }>(`${BASE}/contract-reminders`),
  setReminderDays: (days: number[]) => api.put<{ days: number[] }>(`${BASE}/contract-reminders`, { days }),

  // Corrections (HR)
  pendingCorrections: () => api.get<CorrectionRequest[]>(`${BASE}/corrections`),
  approveCorrection: (id: string) => api.post<CorrectionRequest>(`${BASE}/corrections/${id}/approve`),
  declineCorrection: (id: string, reason: string) => api.post<CorrectionRequest>(`${BASE}/corrections/${id}/decline`, { reason }),

  /** Opens the signed contract in a new tab. */
  openContractDocument: async (id: string) => {
    const response = await authFetch(`${apiBase()}${BASE}/contracts/${id}/document`);
    if (!response.ok) {
      const body = await response.json().catch(() => ({ message: response.statusText }));
      throw new Error(body.message || 'Could not open the contract');
    }
    const url = URL.createObjectURL(await response.blob());
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
};
