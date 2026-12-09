import api from '@/lib/api';
import { authFetch } from '@/lib/session';

export type ExitType = 'Resignation' | 'Dismissal' | 'EndOfContract' | 'Retirement' | 'Redundancy' | 'Death' | 'Other';
export type ExitStatus = 'Submitted' | 'Planned' | 'Completed' | 'Cancelled' | 'Withdrawn' | 'Reinstated';
export type ExitRehire = 'Yes' | 'No' | 'UponReview';
export type ExitTaskOwner = 'HR' | 'Supervisor' | 'Office';
export type ExitAccess = 'hr' | 'hrRead' | 'self' | 'supervisor';

export const EXIT_TYPE_OPTIONS: Array<{ value: ExitType; label: string }> = [
  { value: 'Resignation', label: 'Resignation' },
  { value: 'EndOfContract', label: 'End of contract' },
  { value: 'Retirement', label: 'Retirement' },
  { value: 'Dismissal', label: 'Dismissal' },
  { value: 'Redundancy', label: 'Redundancy' },
  { value: 'Death', label: 'Death' },
  { value: 'Other', label: 'Other' },
];

export const EXIT_STATUS_LABEL: Record<ExitStatus, string> = {
  Submitted: 'Waiting for HR',
  Planned: 'Leaving',
  Completed: 'Left',
  Cancelled: 'Cancelled',
  Withdrawn: 'Withdrawn',
  Reinstated: 'Reinstated',
};

export const EXIT_STATUS_STYLE: Record<ExitStatus, string> = {
  Submitted: 'bg-amber-100 text-amber-800',
  Planned: 'bg-blue-100 text-blue-800',
  Completed: 'bg-gray-200 text-gray-800',
  Cancelled: 'bg-gray-100 text-gray-600',
  Withdrawn: 'bg-gray-100 text-gray-600',
  Reinstated: 'bg-green-100 text-green-800',
};

export const REHIRE_OPTIONS: Array<{ value: ExitRehire; label: string }> = [
  { value: 'Yes', label: 'Yes' },
  { value: 'UponReview', label: 'Upon review' },
  { value: 'No', label: 'No' },
];

export const INTERVIEW_REASONS = [
  'Better pay or benefits elsewhere',
  'Career growth',
  'Workload or working conditions',
  'Relationship with supervisor or colleagues',
  'Further studies',
  'Family or personal reasons',
  'Relocation',
  'Retirement',
  'Other',
] as const;

export const HISTORY_LABEL: Record<string, string> = {
  Recorded: 'Recorded by HR',
  Submitted: 'Resignation sent',
  Withdrawn: 'Resignation withdrawn',
  Accepted: 'Accepted by HR',
  Changed: 'Details changed',
  Cancelled: 'Cancelled',
  Completed: 'Left KCU',
  Reinstated: 'Reinstated',
  TaskDone: 'Clearance item done',
  TaskNotApplicable: 'Clearance item not needed',
  TaskReopened: 'Clearance item reopened',
  InterviewSubmitted: 'Exit interview sent',
  DocumentAdded: 'Document added',
  DocumentRemoved: 'Document removed',
  CertificateIssued: 'Certificate of service issued',
};

export type ExitTask = {
  id: string;
  title: string;
  owner: ExitTaskOwner;
  ownerLabel: string;
  done: boolean;
  notApplicable: boolean;
  doneAt: string | null;
  doneByName: string | null;
  note: string | null;
  canTick: boolean;
};

export type ExitInterview = {
  mainReason: (typeof INTERVIEW_REASONS)[number];
  satisfaction: number;
  wouldRecommend: 'Yes' | 'No' | 'Not sure';
  whatWorkedWell?: string | null;
  whatToImprove?: string | null;
};

export type StaffExit = {
  id: string;
  staff: { id: string; name: string; staffNumber: string; jobTitle: string | null; status: string };
  type: ExitType;
  typeLabel: string;
  status: ExitStatus;
  statusLabel: string;
  reason: string | null;
  noticeDate: string | null;
  lastDay: string;
  daysLeft: number | null;
  rehire: ExitRehire | null;
  note: string | null;
  submittedByStaff: boolean;
  closedReason: string | null;
  completedAt: string | null;
  certificateIssuedAt: string | null;
  interviewSubmitted: boolean;
  interviewOpen: boolean;
  interview: ExitInterview | null;
  progress: { done: number; total: number };
  tasks: ExitTask[];
  documents: Array<{ id: string; name: string; createdAt: string }>;
  history: Array<{ action: string; byName: string | null; comment: string | null; at: string }>;
  access: ExitAccess;
};

export type ExitImpact = {
  service: { months: number; label: string; hireDate: string | null };
  notice: { serviceMonths: number; requiredDays: number; givenDays: number; short: boolean; applies: boolean; onProbation: boolean };
  unusedAnnualLeave: number | null;
  leavePeriodLabel: string | null;
  pendingLeaveRequests: number;
  leaveAfterLastDay: number;
  directReports: Array<{ id: string; name: string }>;
  posts: string[];
  contractEnds: string | null;
  /** Academic staff: classes this semester and lectures after the last day. */
  teaching: {
    classes: Array<{ classId: string; className: string; courseCode: string | null; courseName: string | null; termName: string | null }>;
    lecturesAfterLastDay: number;
    lecturesCovered: number;
    suggestedLastDay: { date: string; termName: string } | null;
  } | null;
  /** Service still owed after study leave or sponsored training. */
  developmentBonds: Array<{ id: string; kindLabel: string; programme: string; sponsor: string; bondUntil: string; monthsLeft: number }>;
};

export type ResignHint = { suggestedLastDay: string; termName: string; classCount: number };

export type ExitInput = { type: ExitType; noticeDate: string; lastDay: string; reason?: string | null; rehire?: ExitRehire | null; note?: string | null };
export type ClearanceItem = { title: string; owner: ExitTaskOwner; officeName?: string | null; academicOnly?: boolean };
export type NoticeRules = { probationDays: number; bands: Array<{ fromMonths: number; days: number }> };
export type ExitSettings = { clearanceItems: ClearanceItem[]; notice: NoticeRules };
export type ExitSummary = { leavingSoon: number; awaitingHr: number; leftThisYear: number; unfinishedClearance: number; year: number };
export type ExitListStatus = 'open' | 'all' | ExitStatus;
export type Certificate = { name: string; staffNumber: string; jobTitles: string[]; startDate: string | null; endDate: string; issuedOn: string };

const BASE = '/hr/exits';

function apiBase(): string {
  return (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
}

/** Sends JSON, or multipart when a document is attached. */
function body<T extends object>(input: T, file?: File | null): FormData | T {
  if (!file) return input;
  const form = new FormData();
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) form.append(key, value === null ? '' : String(value));
  }
  form.append('document', file);
  return form;
}

export const hrStaffExitService = {
  // Own exit
  myExit: () => api.get<{ exit: StaffExit | null; resignHint: ResignHint | null }>(`${BASE}/me`),
  resign: (input: { lastDay: string; reason?: string | null }, file?: File | null) => api.post<StaffExit>(`${BASE}/me/resign`, body(input, file)),
  withdraw: (id: string) => api.post<StaffExit>(`${BASE}/${id}/withdraw`),
  sendInterview: (id: string, answers: ExitInterview) => api.post<StaffExit>(`${BASE}/${id}/interview`, answers),

  // Supervisor
  myTasks: () => api.get<StaffExit[]>(`${BASE}/my-tasks`),

  // HR
  list: (query: { status?: ExitListStatus; type?: ExitType; search?: string; from?: string; to?: string; page?: number; limit?: number }) =>
    api.get<{ items: StaffExit[]; total: number; page: number; limit: number }>(BASE, query),
  summary: () => api.get<ExitSummary>(`${BASE}/summary`),
  settings: () => api.get<ExitSettings>(`${BASE}/settings`),
  saveSettings: (input: Partial<ExitSettings>) => api.put<ExitSettings>(`${BASE}/settings`, input),
  current: (staffId: string) => api.get<StaffExit | null>(`${BASE}/staff/${staffId}/current`),
  impact: (staffId: string, input: { type: ExitType; noticeDate: string; lastDay: string }) => api.post<ExitImpact>(`${BASE}/staff/${staffId}/impact`, input),
  record: (staffId: string, input: ExitInput, file?: File | null) => api.post<StaffExit>(`${BASE}/staff/${staffId}`, body(input, file)),
  get: (id: string) => api.get<StaffExit>(`${BASE}/${id}`),
  update: (id: string, input: Partial<ExitInput>) => api.put<StaffExit>(`${BASE}/${id}`, input),
  accept: (id: string, input: { lastDay?: string; rehire?: ExitRehire | null; note?: string | null }) => api.post<StaffExit>(`${BASE}/${id}/accept`, input),
  cancel: (id: string, reason: string) => api.post<StaffExit>(`${BASE}/${id}/cancel`, { reason }),
  reinstate: (id: string, reason: string) => api.post<StaffExit>(`${BASE}/${id}/reinstate`, { reason }),
  certificate: (id: string) => api.post<Certificate>(`${BASE}/${id}/certificate`),
  addDocument: (id: string, file: File) => api.post<StaffExit>(`${BASE}/${id}/documents`, body({}, file)),
  removeDocument: (documentId: string) => api.delete(`${BASE}/documents/${documentId}`),
  updateTask: (taskId: string, input: { done: boolean; notApplicable?: boolean; note?: string | null }) => api.put<StaffExit>(`${BASE}/tasks/${taskId}`, input),

  /** Opens an exit document in a new tab. */
  openDocument: async (documentId: string) => {
    const response = await authFetch(`${apiBase()}${BASE}/documents/${documentId}`);
    if (!response.ok) {
      const json = await response.json().catch(() => ({ message: response.statusText }));
      throw new Error(json.message || 'Could not open the document');
    }
    const url = URL.createObjectURL(await response.blob());
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
};
