import api from '@/lib/api';
import { authFetch } from '@/lib/session';

export type LeaveStatus = 'PendingSupervisor' | 'PendingHR' | 'Approved' | 'Rejected' | 'Withdrawn' | 'Cancelled';
export type LeaveDayCount = 'WorkingDays' | 'CalendarDays';

export type LeaveBalanceCard = {
  leaveTypeId: string;
  code: string;
  name: string;
  description: string | null;
  isPaid: boolean;
  allowHalfDay: boolean;
  documentAfterDays: number | null;
  dayCount: LeaveDayCount;
  unlimited: boolean;
  periodYear: number;
  periodLabel: string;
  /** Unlimited types only. */
  used?: number;
  entitled?: number;
  carriedOver?: number;
  carryOverExpiresOn?: string | null;
  carryOverExpired?: boolean;
  adjusted?: number;
  approved?: number;
  pending?: number;
  available?: number;
};

export type LeaveRequestRow = {
  id: string;
  staffId: string;
  staffName: string;
  staffNumber: string | null;
  unitName: string | null;
  leaveType: { id: string; code: string; name: string };
  startDate: string;
  endDate: string;
  halfDay: boolean;
  days: number;
  periodYear: number;
  reason: string | null;
  status: LeaveStatus;
  statusLabel: string;
  hasAttachment: boolean;
  attachmentName: string | null;
  actingStaffId: string | null;
  actingStaffName: string | null;
  supervisorStaffId: string | null;
  supervisorName: string | null;
  recordedByHr: boolean;
  returnedEarlyOn: string | null;
  createdAt?: string;
  canCancel?: boolean;
};

export type LeaveHistoryEvent = { action: string; byName: string | null; comment: string | null; at: string };
export type LeaveRequestDetail = LeaveRequestRow & { history: LeaveHistoryEvent[]; teaching?: TeachingCover | null };

export type TeamAway = { name: string; leaveType: string; startDate: string; endDate: string; status: LeaveStatus };

export type LeavePreview = {
  leaveType: { id: string; code: string; name: string; needsSupervisor: boolean; needsHr: boolean };
  days: number;
  periodYear: number;
  periodLabel: string;
  available: number | null;
  availableAfter: number | null;
  documentRequired: boolean;
  errors: string[];
  warnings: string[];
  teamAway: TeamAway[];
  classes: { sessions: number; classes: Array<{ id: string; name: string; sessions: number }> };
};

export type LeaveDelegation = { id: string; fromStaffId: string; fromName: string; toStaffId: string; toName: string; startDate: string; endDate: string };

export type MyLeave = {
  staff: { id: string; name: string; staffNumber: string };
  periodYear: number;
  periodLabel: string;
  balances: LeaveBalanceCard[];
  requests: LeaveRequestRow[];
  delegations: { given: LeaveDelegation[]; received: LeaveDelegation[] };
};

export type ApprovalCard = LeaveRequestRow & {
  step: 'supervisor' | 'hr';
  availableBefore: number | null;
  availableAfter: number | null;
  teamAway: TeamAway[];
  classSessions: number;
};

export type LeaveType = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  daysPerYear: number | null;
  daysByCategory: Record<string, number> | null;
  dayCount: LeaveDayCount;
  isPaid: boolean;
  documentAfterDays: number | null;
  eligibleGender: 'Female' | 'Male' | null;
  /** Comma-separated staff categories (for example "Academic"); null = everyone. */
  eligibleCategories: string | null;
  minServiceMonths: number;
  allowHalfDay: boolean;
  needsSupervisor: boolean;
  needsHr: boolean;
  maxCarryOverDays: number;
  carryOverExpiryMonths: number | null;
  noticeDays: number;
  maxBackdateDays: number;
  isActive: boolean;
  sortOrder: number;
};

export type LeaveTypeInput = Omit<LeaveType, 'id' | 'eligibleCategories'> & { eligibleCategories: string[] | null };

export const STAFF_CATEGORIES = ['Academic', 'Administrative', 'Support', 'Clinical'] as const;

/** Lecturer's classes during the leave and how many already have cover arranged. */
export type TeachingCover = { sessions: number; classes: Array<{ id: string; name: string; sessions: number }>; timetabled: number; covered: number };
export type PublicHoliday = { id: string; date: string; name: string };
export type LeaveSettings = { yearStartMonth: number; workWeek: number[] };
export type Colleague = { id: string; name: string; staffNumber: string; unitName: string | null; hasLogin: boolean };

export type LeaveRequestInput = {
  leaveTypeId: string;
  startDate: string;
  endDate: string;
  halfDay?: boolean;
  reason?: string;
  actingStaffId?: string;
};

export type LeaveListQuery = {
  status?: LeaveStatus | 'pending';
  leaveTypeId?: string;
  staffId?: string;
  from?: string;
  to?: string;
  search?: string;
  page?: number;
  limit?: number;
};

export type Paged<T> = { data: T[]; total: number; page: number; pageSize: number; totalPages: number };

const BASE = '/hr/leave';

export type OpeningBalanceResult = {
  leaveTypeId: string;
  leaveTypeName: string;
  periodYear: number;
  dryRun: boolean;
  ok: number;
  errors: number;
  results: Array<{ row: number; staffNumber: string; name: string | null; daysTaken: number; status: 'ok' | 'error'; message: string; availableAfter?: number }>;
};

function toForm(input: LeaveRequestInput & { staffId?: string }, file?: File | null): FormData | (LeaveRequestInput & { staffId?: string }) {
  if (!file) return input;
  const form = new FormData();
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined && value !== null && value !== '') form.append(key, String(value));
  }
  form.append('attachment', file);
  return form;
}

function apiBase(): string {
  return (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
}

export const LEAVE_STATUS_STYLE: Record<LeaveStatus, string> = {
  PendingSupervisor: 'bg-amber-100 text-amber-800',
  PendingHR: 'bg-amber-100 text-amber-800',
  Approved: 'bg-green-100 text-green-800',
  Rejected: 'bg-red-100 text-red-800',
  Withdrawn: 'bg-gray-100 text-gray-700',
  Cancelled: 'bg-gray-100 text-gray-700',
};

export const LEAVE_EVENT_LABEL: Record<string, string> = {
  Submitted: 'Submitted',
  SupervisorApproved: 'Approved by supervisor',
  HrApproved: 'Approved by HR',
  Approved: 'Approved',
  Rejected: 'Rejected',
  Withdrawn: 'Withdrawn',
  Cancelled: 'Cancelled',
  Recorded: 'Recorded by HR',
  ReturnedEarly: 'Returned early',
};

export const hrLeaveService = {
  myLeave: () => api.get<MyLeave>(`${BASE}/me`),
  preview: (input: LeaveRequestInput) => api.post<LeavePreview>(`${BASE}/me/preview`, input),
  submit: (input: LeaveRequestInput, file?: File | null) => api.post<LeaveRequestDetail>(`${BASE}/me/requests`, toForm(input, file)),
  cancel: (id: string, comment?: string) => api.post<LeaveRequestDetail>(`${BASE}/requests/${id}/cancel`, { comment }),
  getRequest: (id: string) => api.get<LeaveRequestDetail>(`${BASE}/requests/${id}`),

  approvals: () => api.get<{ items: ApprovalCard[]; count: number }>(`${BASE}/approvals`),
  approve: (id: string, comment?: string) => api.post<LeaveRequestDetail>(`${BASE}/requests/${id}/approve`, { comment }),
  reject: (id: string, comment: string) => api.post<LeaveRequestDetail>(`${BASE}/requests/${id}/reject`, { comment }),

  delegations: () => api.get<{ given: LeaveDelegation[]; received: LeaveDelegation[] }>(`${BASE}/me/delegations`),
  createDelegation: (input: { toStaffId: string; startDate: string; endDate: string }) => api.post<LeaveDelegation>(`${BASE}/me/delegations`, input),
  deleteDelegation: (id: string) => api.delete<{ id: string }>(`${BASE}/me/delegations/${id}`),

  colleagues: (search?: string) => api.get<Colleague[]>(`${BASE}/colleagues`, search ? { search } : undefined),
  calendar: (from: string, to: string) => api.get<Array<Pick<LeaveRequestRow, 'id' | 'staffId' | 'staffName' | 'unitName' | 'leaveType' | 'startDate' | 'endDate' | 'halfDay' | 'status'>>>(`${BASE}/calendar`, { from, to }),

  // HR
  listRequests: (query: LeaveListQuery) => api.get<Paged<LeaveRequestRow>>(`${BASE}/requests`, query),
  awayToday: () => api.get<{ date: string; count: number; staff: LeaveRequestRow[] }>(`${BASE}/away-today`),
  staffBalances: (staffId: string) =>
    api.get<{ staff: { id: string; name: string; staffNumber: string }; periodYear: number; periodLabel: string; balances: LeaveBalanceCard[] }>(`${BASE}/staff/${staffId}/balances`),
  previewForStaff: (input: LeaveRequestInput & { staffId: string }) => api.post<LeavePreview>(`${BASE}/staff-preview`, input),
  record: (input: LeaveRequestInput & { staffId: string }, file?: File | null) => api.post<LeaveRequestDetail>(`${BASE}/requests/record`, toForm(input, file)),
  earlyReturn: (id: string, returnDate: string) => api.post<LeaveRequestDetail>(`${BASE}/requests/${id}/early-return`, { returnDate }),
  openingBalanceTemplate: () => api.get<Array<{ staffNumber: string; name: string; staffCategory: string | null }>>(`${BASE}/balances/opening/template`),
  importOpeningBalances: (input: { leaveTypeId: string; dryRun: boolean; rows: Array<{ staffNumber: string; daysTaken: number }> }) =>
    api.post<OpeningBalanceResult>(`${BASE}/balances/opening`, input),
  adjustBalance: (input: { staffId: string; leaveTypeId: string; days: number; reason: string; periodYear?: number }) => api.post(`${BASE}/balances/adjust`, input),

  // Settings
  types: (includeInactive = false) => api.get<LeaveType[]>(`${BASE}/types`, includeInactive ? { all: 'true' } : undefined),
  createType: (input: LeaveTypeInput) => api.post<LeaveType>(`${BASE}/types`, input),
  updateType: (id: string, input: Partial<LeaveTypeInput> & { applyToCurrentYear?: boolean }) =>
    api.put<LeaveType & { balancesUpdate?: { periodLabel: string; updated: number; overdrawn: number } }>(`${BASE}/types/${id}`, input),
  typeBalanceCount: (id: string) => api.get<{ periodLabel: string; count: number }>(`${BASE}/types/${id}/balance-count`),
  holidays: (year?: number) => api.get<PublicHoliday[]>(`${BASE}/holidays`, year ? { year } : undefined),
  addHoliday: (input: { date: string; name: string }) => api.post<PublicHoliday>(`${BASE}/holidays`, input),
  deleteHoliday: (id: string) => api.delete<{ id: string }>(`${BASE}/holidays/${id}`),
  settings: () => api.get<LeaveSettings>(`${BASE}/settings`),
  updateSettings: (input: LeaveSettings) => api.put<LeaveSettings>(`${BASE}/settings`, input),

  /** Opens the supporting document in a new tab. */
  openAttachment: async (id: string) => {
    const response = await authFetch(`${apiBase()}/hr/leave/requests/${id}/attachment`);
    if (!response.ok) {
      const body = await response.json().catch(() => ({ message: response.statusText }));
      throw new Error(body.message || 'Could not open the attachment');
    }
    const url = URL.createObjectURL(await response.blob());
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
};
