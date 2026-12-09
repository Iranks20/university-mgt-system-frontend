import api from '@/lib/api';

/** HR rules tied to the academic calendar, and the salary scale list used on contracts. */
export type LeaveAcademicRules = {
  categories: string[];
  typeCodes: string[];
  examPeriod: 'block' | 'warn' | 'allow';
  teachingWeeks: 'warn' | 'allow';
  defaultExamDays: number;
};
export type ExitAcademicRules = { categories: string[]; semesterEnd: boolean };
export type AcademicHrSettings = { leave: LeaveAcademicRules; exit: ExitAcademicRules; salaryScales: string[] };

export type AcademicTermRow = {
  id: string;
  name: string;
  academicYear: number;
  semester: number;
  startDate: string;
  endDate: string;
  status: 'Draft' | 'Active' | 'Closed';
  examFrom: string;
  examTo: string;
  examDatesSet: boolean;
};

const BASE = '/hr/academic';

export const hrAcademicService = {
  settings: () => api.get<AcademicHrSettings>(`${BASE}/settings`),
  updateSettings: (input: Partial<AcademicHrSettings>) => api.put<AcademicHrSettings>(`${BASE}/settings`, input),
  terms: () => api.get<AcademicTermRow[]>(`${BASE}/terms`),
  setExamDates: (termId: string, input: { examStartDate: string | null; examEndDate: string | null }) =>
    api.put<AcademicTermRow>(`${BASE}/terms/${termId}/exams`, input),
};
