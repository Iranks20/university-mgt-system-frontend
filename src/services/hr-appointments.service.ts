import api from '@/lib/api';
import { authFetch } from '@/lib/session';

/** Administrative appointments (Head of Department, Dean, Director...): register, terms and renewals. */

export type AppointmentTermStatus = 'Planned' | 'Active' | 'EndingSoon' | 'TermEnded' | 'Ended' | 'NoEndDate';
export type AppointmentEndReason = 'TermEnded' | 'SteppedDown' | 'Revoked' | 'LeftUniversity' | 'Renewed';

export const END_REASON_OPTIONS: Array<{ value: Exclude<AppointmentEndReason, 'Renewed'>; label: string }> = [
  { value: 'TermEnded', label: 'Term ended' },
  { value: 'SteppedDown', label: 'Stepped down' },
  { value: 'Revoked', label: 'Revoked' },
  { value: 'LeftUniversity', label: 'Left the university' },
];

export type AppointmentRules = {
  defaultTermYears: number;
  firstReminderDays: number;
  finalReminderDays: number;
  actingMaxMonths: number;
  maxConsecutiveTerms: number;
};

export type RegisterAppointment = {
  id: string;
  staffId: string;
  staffName: string;
  staffNumber: string | null;
  orgUnitId: string;
  unitName: string;
  unitType: string;
  title: string;
  isHead: boolean;
  isActing: boolean;
  isActive: boolean;
  startDate: string | null;
  endDate: string | null;
  daysLeft: number | null;
  status: AppointmentTermStatus;
  statusLabel: string;
  actingTooLong: boolean;
  termNumber: number;
  renewedFromId: string | null;
  canRenew: boolean;
  endReason: AppointmentEndReason | null;
  appointedBy: string | null;
  allowanceLabel: string | null;
  allowanceAmount: number | null;
  hasLetter: boolean;
  letterName: string | null;
  notes: string | null;
  needsAttention: boolean;
};

export type AppointmentSummary = {
  active: number;
  heads: number;
  acting: number;
  endingSoon: number;
  termEnded: number;
  actingTooLong: number;
  headsWithoutEndDate: number;
  needsAttention: number;
};

export type RegisterFilter = 'current' | 'attention' | 'EndingSoon' | 'TermEnded' | 'NoEndDate' | 'ActingTooLong' | 'Ended' | 'all';

export type RenewInput = {
  startDate?: string;
  endDate?: string;
  appointedBy?: string | null;
  allowanceLabel?: string | null;
  allowanceAmount?: number | null;
  overrideReason?: string;
};

export type EndInput = { endDate?: string; reason: Exclude<AppointmentEndReason, 'Renewed'>; note?: string };

const BASE = '/hr/appointments';

function apiBase(): string {
  return (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
}

export const hrAppointmentsService = {
  rules: () => api.get<AppointmentRules>(`${BASE}/settings`),
  saveRules: (rules: AppointmentRules) => api.put<AppointmentRules>(`${BASE}/settings`, rules),
  list: (query: { status?: RegisterFilter; orgUnitId?: string; headsOnly?: boolean; q?: string }) =>
    api.get<{ items: RegisterAppointment[]; rules: AppointmentRules }>(BASE, query),
  summary: () => api.get<AppointmentSummary>(`${BASE}/summary`),
  mine: () => api.get<RegisterAppointment[]>(`${BASE}/me`),
  renew: (id: string, input: RenewInput) => api.post<RegisterAppointment>(`${BASE}/${id}/renew`, input),
  end: (id: string, input: EndInput) => api.post<RegisterAppointment>(`${BASE}/${id}/end`, input),
  attachLetter: (id: string, file: File) => {
    const form = new FormData();
    form.append('letter', file);
    return api.post<RegisterAppointment>(`${BASE}/${id}/letter`, form);
  },
  /** Opens the appointment letter in a new tab. */
  openLetter: async (id: string) => {
    const response = await authFetch(`${apiBase()}${BASE}/${id}/letter`);
    if (!response.ok) {
      const body = await response.json().catch(() => ({ message: response.statusText }));
      throw new Error(body.message || 'Could not open the letter');
    }
    const url = URL.createObjectURL(await response.blob());
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
};

/** Last day of a term starting on `start` (YYYY-MM-DD) and lasting `years` years. */
export function termEndFor(start: string, years: number): string {
  const [y, m, d] = start.split('-').map(Number);
  const target = new Date(Date.UTC(y + years, m - 1, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, lastDay));
  target.setUTCDate(target.getUTCDate() - 1);
  return target.toISOString().slice(0, 10);
}

export function addDays(key: string, days: number): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function todayKey(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}
