import api from '@/lib/api';

/** Academic teaching workload: hours a week from class assignments against the normal load by rank. */

export type LoadStatus = 'NoClasses' | 'Under' | 'Normal' | 'Over' | 'PartTime';
export type WorkloadFilter = 'all' | 'attention' | LoadStatus;

export const RANK_KEYS = [
  'Professor',
  'AssociateProfessor',
  'SeniorLecturer',
  'Lecturer',
  'AssistantLecturer',
  'TeachingAssistant',
  'Unranked',
] as const;
export type RankKey = (typeof RANK_KEYS)[number];

export const RANK_LABELS: Record<RankKey, string> = {
  Professor: 'Professor',
  AssociateProfessor: 'Associate Professor',
  SeniorLecturer: 'Senior Lecturer',
  Lecturer: 'Lecturer',
  AssistantLecturer: 'Assistant Lecturer',
  TeachingAssistant: 'Teaching Assistant',
  Unranked: 'Rank not recorded',
};

export type LoadRange = { min: number; max: number };

export type WorkloadRules = {
  norms: Record<RankKey, LoadRange>;
  deanReduction: number;
  headOfDepartmentReduction: number;
  otherHeadReduction: number;
};

export type ExpectedLoad = {
  min: number | null;
  max: number | null;
  rankKey: RankKey;
  reduction: number;
  reducedFor: string | null;
  partTime: boolean;
  noTeachingExpected: boolean;
};

export type WorkloadClassLine = {
  classId: string;
  className: string;
  courseCode: string | null;
  courseName: string | null;
  dayOfWeek: number | null;
  startTime: string | null;
  endTime: string | null;
  classHours: number;
  hoursSource: 'timetable' | 'creditUnits';
  lecturerCount: number;
  hours: number;
  deliveredHours: number;
  deliveredSessions: number;
};

export type WorkloadPerson = {
  staffId: string;
  staffNumber: string;
  name: string;
  rank: string;
  employmentType: string;
  departmentId: string | null;
  departmentName: string | null;
  schoolId: string | null;
  schoolName: string | null;
  posts: string[];
  expected: ExpectedLoad;
  allocatedHours: number;
  classCount: number;
  deliveredHours: number;
  deliveredSessions: number;
  deliveredPerWeek: number | null;
  status: LoadStatus;
  statusLabel: string;
  summary: string;
  needsAttention: boolean;
  classes?: WorkloadClassLine[];
};

export type WorkloadSummary = {
  people: number;
  over: number;
  under: number;
  noClasses: number;
  normal: number;
  partTime: number;
  needsAttention: number;
  averageHours: number;
  totalHours: number;
};

export type WorkloadDepartment = WorkloadSummary & {
  key: string;
  departmentId: string | null;
  departmentName: string;
  schoolName: string | null;
};

export type WorkloadTerm = { id: string; name: string; status: string; startDate: string; endDate: string; weeksSoFar?: number };

export type WorkloadList = {
  term: WorkloadTerm & { weeksSoFar: number };
  terms: WorkloadTerm[];
  rules: WorkloadRules;
  summary: WorkloadSummary;
  departments: WorkloadDepartment[];
  items: WorkloadPerson[];
};

export type PersonWorkload = {
  term: WorkloadTerm & { weeksSoFar: number };
  terms: WorkloadTerm[];
  person: WorkloadPerson | null;
  teaches: boolean;
};

export type LoadSnapshot = {
  hours: number;
  status: LoadStatus;
  statusLabel: string;
  summary: string;
  expected: ExpectedLoad;
  classCount: number;
};

export type WorkloadPreview = {
  term: WorkloadTerm;
  before: LoadSnapshot | null;
  after: LoadSnapshot | null;
  warning: string | null;
  note: string | null;
};

export type WorkloadListQuery = {
  academicTermId?: string;
  schoolId?: string;
  departmentId?: string;
  status?: WorkloadFilter;
  q?: string;
};

const BASE = '/hr/workload';

export const hrWorkloadService = {
  list: (query: WorkloadListQuery) => api.get<WorkloadList>(BASE, query),
  mine: (academicTermId?: string) => api.get<PersonWorkload>(`${BASE}/me`, { academicTermId }),
  forStaff: (staffId: string, academicTermId?: string) => api.get<PersonWorkload>(`${BASE}/staff/${staffId}`, { academicTermId }),
  rules: () => api.get<WorkloadRules>(`${BASE}/settings`),
  saveRules: (rules: WorkloadRules) => api.put<WorkloadRules>(`${BASE}/settings`, rules),
  preview: (input: { staffId: string; addClassIds: string[]; removeClassIds: string[] }) =>
    api.post<WorkloadPreview>(`${BASE}/preview`, input),
};

export const STATUS_STYLE: Record<LoadStatus, string> = {
  Over: 'bg-red-100 text-red-800',
  Under: 'bg-amber-100 text-amber-800',
  NoClasses: 'bg-slate-100 text-slate-700',
  Normal: 'bg-green-100 text-green-800',
  PartTime: 'bg-blue-100 text-blue-800',
};

export function formatHours(value: number | null | undefined): string {
  if (value == null) return '—';
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

/** "12–14 h" style range for the expected load. */
export function expectedLabel(expected: ExpectedLoad): string {
  if (expected.partTime) return 'No set load';
  if (expected.noTeachingExpected) return 'None expected';
  if (expected.min === expected.max) return `${formatHours(expected.max)} h`;
  return `${formatHours(expected.min)}–${formatHours(expected.max)} h`;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function slotLabel(line: Pick<WorkloadClassLine, 'dayOfWeek' | 'startTime' | 'endTime'>): string {
  if (line.dayOfWeek == null || !line.startTime || !line.endTime) return 'No weekly slot';
  return `${DAYS[line.dayOfWeek] ?? ''} ${line.startTime.slice(0, 5)}–${line.endTime.slice(0, 5)}`;
}
