import api from '@/lib/api';
import { authFetch } from '@/lib/session';
import type { FileAccess } from './hr-staff-file.service';

export type ResearchKind = 'JournalArticle' | 'BookChapter' | 'Book' | 'ConferencePaper' | 'Grant' | 'Patent' | 'Other';

export const RESEARCH_KIND_OPTIONS: Array<{ value: ResearchKind; label: string }> = [
  { value: 'JournalArticle', label: 'Journal article' },
  { value: 'BookChapter', label: 'Book chapter' },
  { value: 'Book', label: 'Book' },
  { value: 'ConferencePaper', label: 'Conference paper' },
  { value: 'Grant', label: 'Research grant' },
  { value: 'Patent', label: 'Patent' },
  { value: 'Other', label: 'Other' },
];
export const RESEARCH_KIND_LABEL = Object.fromEntries(RESEARCH_KIND_OPTIONS.map((o) => [o.value, o.label])) as Record<ResearchKind, string>;
export const PUBLICATION_STATUSES = ['Published', 'Accepted', 'Under review'] as const;
export const GRANT_STATUSES = ['Ongoing', 'Completed'] as const;

export type ResearchItem = {
  id: string;
  staffId: string;
  kind: ResearchKind;
  title: string;
  outlet: string | null;
  year: number;
  authors: string | null;
  link: string | null;
  status: string;
  role: string | null;
  peerReviewed: boolean;
  verified: boolean;
  verifiedAt: string | null;
};

export type ResearchCounts = {
  total: number;
  verified: number;
  unverified: number;
  publications: number;
  peerReviewed: number;
  lastFiveYears: number;
  grants: number;
};

export type ResearchProfile = { items: ResearchItem[]; counts: ResearchCounts };
export type ResearchList = ResearchProfile & { access: FileAccess; canAdd: boolean; canVerify: boolean };

export type ResearchInput = {
  kind: ResearchKind;
  title: string;
  outlet?: string | null;
  year: number;
  authors?: string | null;
  link?: string | null;
  status?: string;
  role?: string | null;
  peerReviewed?: boolean;
};

export type DevelopmentKind = 'StudyLeave' | 'Sabbatical' | 'ShortCourse';
export type DevelopmentSponsor = 'KCU' | 'External' | 'Shared' | 'Self';
export type DevelopmentStatus = 'Active' | 'Returned' | 'Completed' | 'Withdrawn' | 'Defaulted';

export const DEVELOPMENT_KIND_OPTIONS: Array<{ value: DevelopmentKind; label: string }> = [
  { value: 'StudyLeave', label: 'Study leave' },
  { value: 'Sabbatical', label: 'Sabbatical' },
  { value: 'ShortCourse', label: 'Short course or training' },
];
export const SPONSOR_OPTIONS: Array<{ value: DevelopmentSponsor; label: string }> = [
  { value: 'KCU', label: 'KCU' },
  { value: 'External', label: 'External sponsor' },
  { value: 'Shared', label: 'KCU and a sponsor' },
  { value: 'Self', label: 'Self-sponsored' },
];
export const DEVELOPMENT_STATUS_LABEL: Record<DevelopmentStatus, string> = {
  Active: 'Away',
  Returned: 'Back, serving bond',
  Completed: 'Completed',
  Withdrawn: 'Withdrawn',
  Defaulted: 'Defaulted',
};
export const DEVELOPMENT_STATUS_STYLE: Record<DevelopmentStatus, string> = {
  Active: 'bg-blue-100 text-blue-800',
  Returned: 'bg-amber-100 text-amber-800',
  Completed: 'bg-green-100 text-green-800',
  Withdrawn: 'bg-gray-100 text-gray-700',
  Defaulted: 'bg-red-100 text-red-800',
};

export type DevelopmentAgreement = {
  id: string;
  staffId: string;
  staff?: { id: string; name: string; staffNumber: string | null };
  kind: DevelopmentKind;
  kindLabel: string;
  programme: string;
  institution: string | null;
  sponsor: DevelopmentSponsor;
  support: string | null;
  startDate: string;
  expectedEndDate: string;
  returnedOn: string | null;
  bondMonths: number;
  bondUntil: string | null;
  bondMonthsLeft: number;
  owing: boolean;
  status: DevelopmentStatus;
  overdue: boolean;
  daysToReturn: number | null;
  leaveRequestId: string | null;
  notes: string | null;
  hasDocument: boolean;
  documentName: string | null;
  createdAt: string;
};

export type DevelopmentInput = {
  kind: DevelopmentKind;
  programme: string;
  institution?: string | null;
  sponsor: DevelopmentSponsor;
  support?: string | null;
  startDate: string;
  expectedEndDate: string;
  bondMonths: number;
  notes?: string | null;
};

export type DevelopmentClose = { outcome: 'Returned'; returnedOn: string } | { outcome: 'Withdrawn' | 'Defaulted'; note: string };
export type DevelopmentSummary = { away: number; dueBack: number; overdue: number; owingService: number };

const BASE = '/hr/development';

function apiBase(): string {
  return (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
}

function withDocument(input: Record<string, unknown>, file?: File | null) {
  if (!file) return input;
  const form = new FormData();
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) form.append(key, value === null ? '' : String(value));
  }
  form.append('document', file);
  return form;
}

export const hrStaffDevelopmentService = {
  // Research
  myResearch: () => api.get<ResearchList>(`${BASE}/research/me`),
  addMyResearch: (input: ResearchInput) => api.post<ResearchItem>(`${BASE}/research/me`, input),
  staffResearch: (staffId: string) => api.get<ResearchList>(`${BASE}/research/staff/${staffId}`),
  addResearch: (staffId: string, input: ResearchInput) => api.post<ResearchItem>(`${BASE}/research/staff/${staffId}`, input),
  updateResearch: (id: string, input: ResearchInput) => api.put<ResearchItem>(`${BASE}/research/${id}`, input),
  verifyResearch: (id: string) => api.post<ResearchItem>(`${BASE}/research/${id}/verify`),
  removeResearch: (id: string) => api.delete(`${BASE}/research/${id}`),

  // Agreements
  myAgreements: () => api.get<{ access: FileAccess; canEdit: boolean; items: DevelopmentAgreement[] }>(`${BASE}/agreements/me`),
  staffAgreements: (staffId: string) => api.get<{ access: FileAccess; canEdit: boolean; items: DevelopmentAgreement[] }>(`${BASE}/agreements/staff/${staffId}`),
  listAgreements: (query: { status?: string; kind?: DevelopmentKind; search?: string; page?: number; limit?: number }) =>
    api.get<{ items: DevelopmentAgreement[]; total: number; page: number; limit: number }>(`${BASE}/agreements`, query),
  summary: () => api.get<DevelopmentSummary>(`${BASE}/agreements/summary`),
  createAgreement: (staffId: string, input: DevelopmentInput, file?: File | null) =>
    api.post<DevelopmentAgreement>(`${BASE}/agreements/staff/${staffId}`, withDocument(input, file)),
  updateAgreement: (id: string, input: Partial<DevelopmentInput>) => api.put<DevelopmentAgreement>(`${BASE}/agreements/${id}`, input),
  closeAgreement: (id: string, input: DevelopmentClose) => api.post<DevelopmentAgreement>(`${BASE}/agreements/${id}/close`, input),
  attachAgreement: (id: string, file: File) => api.post<DevelopmentAgreement>(`${BASE}/agreements/${id}/document`, withDocument({}, file)),

  /** Opens the signed agreement in a new tab. */
  openAgreementDocument: async (id: string) => {
    const response = await authFetch(`${apiBase()}${BASE}/agreements/${id}/document`);
    if (!response.ok) {
      const body = await response.json().catch(() => ({ message: response.statusText }));
      throw new Error(body.message || 'Could not open the agreement');
    }
    const url = URL.createObjectURL(await response.blob());
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
};
