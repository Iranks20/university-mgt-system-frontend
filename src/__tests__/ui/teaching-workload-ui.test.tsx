import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import TeachingWorkloadPage, { attentionText } from '@/screens/hr/pages/TeachingWorkloadPage';
import { draftErrors } from '@/components/hr/workload/WorkloadRulesDialog';
import { WorkloadImpactNote } from '@/components/hr/workload/WorkloadImpactNote';
import { AuthProvider } from '@/contexts/AuthContext';
import type { WorkloadList, WorkloadPerson } from '@/services/hr-workload.service';

vi.mock('@/lib/api', () => ({
  default: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  getApiErrorMessage: (_e: unknown, fallback: string) => fallback,
  getApiErrorCode: () => undefined,
}));

import api from '@/lib/api';

const norms = { min: 12, max: 14 };
const rules = {
  norms: { Professor: norms, AssociateProfessor: norms, SeniorLecturer: norms, Lecturer: norms, AssistantLecturer: norms, TeachingAssistant: norms, Unranked: norms },
  deanReduction: 6,
  headOfDepartmentReduction: 3,
  otherHeadReduction: 0,
};

function person(id: string, name: string, status: WorkloadPerson['status'], hours: number, dept = 'd1'): WorkloadPerson {
  const labels = { Over: 'Over load', Under: 'Under load', NoClasses: 'No classes', Normal: 'Normal', PartTime: 'Part-time' } as const;
  return {
    staffId: id,
    staffNumber: `S-${id}`,
    name,
    rank: 'Lecturer',
    employmentType: 'Full-time',
    departmentId: dept,
    departmentName: dept === 'd1' ? 'Nursing' : 'Medicine',
    schoolId: 'sc1',
    schoolName: 'Health Sciences',
    posts: [],
    expected: { min: 12, max: 14, rankKey: 'Lecturer', reduction: 0, reducedFor: null, partTime: false, noTeachingExpected: false },
    allocatedHours: hours,
    classCount: 2,
    deliveredHours: 4,
    deliveredSessions: 2,
    deliveredPerWeek: 2,
    status,
    statusLabel: labels[status],
    summary: `${hours} of 12–14 hours a week`,
    needsAttention: status === 'Over' || status === 'Under' || status === 'NoClasses',
  };
}

const items = [
  person('a', 'Alice Over', 'Over', 16),
  person('b', 'Bob Normal', 'Normal', 13),
  person('c', 'Carol Under', 'Under', 6, 'd2'),
];

const list: WorkloadList = {
  term: { id: 't1', name: 'Semester 1 2026/27', status: 'Active', startDate: '2026-08-10', endDate: '2026-12-11', weeksSoFar: 10 },
  terms: [{ id: 't1', name: 'Semester 1 2026/27', status: 'Active', startDate: '2026-08-10', endDate: '2026-12-11' }],
  rules,
  summary: { people: 3, over: 1, under: 1, noClasses: 0, normal: 1, partTime: 0, needsAttention: 2, averageHours: 11.7, totalHours: 35 },
  departments: [
    { key: 'd2', departmentId: 'd2', departmentName: 'Medicine', schoolName: 'Health Sciences', people: 1, over: 0, under: 1, noClasses: 0, normal: 0, partTime: 0, needsAttention: 1, averageHours: 6, totalHours: 6 },
    { key: 'd1', departmentId: 'd1', departmentName: 'Nursing', schoolName: 'Health Sciences', people: 2, over: 1, under: 0, noClasses: 0, normal: 1, partTime: 0, needsAttention: 1, averageHours: 14.5, totalHours: 29 },
  ],
  items,
};

function signIn(permissions: string[]) {
  localStorage.setItem('kcu-token', 'test');
  localStorage.setItem('kcu-user', JSON.stringify({ id: 'u1', email: 'a@b.com', name: 'Head', role: 'Staff', permissions }));
  localStorage.setItem('kcu-role', 'Staff');
}

function renderPage() {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <TeachingWorkloadPage />
      </AuthProvider>
    </MemoryRouter>
  );
}

describe('Teaching workload page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    vi.mocked(api.get).mockImplementation(async (url: string) => {
      if (url === '/hr/workload') return list as never;
      if (url.startsWith('/hr/workload/staff/')) return { term: list.term, terms: list.terms, person: { ...items[0], classes: [] }, teaches: true } as never;
      return {} as never;
    });
  });

  it('opens on the people who need attention, with a plain summary', async () => {
    signIn(['academic.workload']);
    renderPage();
    expect(await screen.findByText(/1 person over load, 1 person under load/)).toBeInTheDocument();
    expect(screen.getAllByText('Alice Over').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Carol Under').length).toBeGreaterThan(0);
    expect(screen.queryByText('Bob Normal')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Needs attention (2)' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Everyone (3)' }));
    expect(screen.getAllByText('Bob Normal').length).toBeGreaterThan(0);
  });

  it('hides the rules button from people who cannot change HR settings', async () => {
    signIn(['academic.workload']);
    renderPage();
    await screen.findByText(/1 person over load/);
    expect(screen.queryByRole('button', { name: /Workload rules/ })).not.toBeInTheDocument();
  });

  it('shows the rules button to HR', async () => {
    signIn(['academic.workload', 'hr.write']);
    renderPage();
    expect(await screen.findByRole('button', { name: /Workload rules/ })).toBeInTheDocument();
  });

  it('narrows to one department from the department summary', async () => {
    signIn(['academic.workload']);
    renderPage();
    await screen.findByText('By department');
    fireEvent.click(screen.getAllByText('Medicine')[0]);
    await waitFor(() => expect(screen.queryByText('Alice Over')).not.toBeInTheDocument());
    expect(screen.getAllByText('Carol Under').length).toBeGreaterThan(0);
  });

  it('opens a lecturer to show the classes behind the hours', async () => {
    signIn(['academic.workload']);
    renderPage();
    fireEvent.click((await screen.findAllByText('Alice Over'))[0]);
    expect(await screen.findByText('No classes assigned this semester.')).toBeInTheDocument();
    expect(api.get).toHaveBeenCalledWith('/hr/workload/staff/a', { academicTermId: 't1' });
  });

  it('shows an error with a way to try again', async () => {
    vi.mocked(api.get).mockRejectedValueOnce(new Error('down'));
    signIn(['academic.workload']);
    renderPage();
    expect(await screen.findByText('Could not load the teaching workload')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Try again/ })).toBeInTheDocument();
  });
});

describe('workload helpers', () => {
  it('summarises who needs attention', () => {
    expect(attentionText(items)).toBe('1 person over load, 1 person under load');
    expect(attentionText([items[1]])).toBeNull();
    expect(attentionText([person('x', 'X', 'NoClasses', 0), person('y', 'Y', 'NoClasses', 0)])).toBe('2 people with no classes');
  });

  it('checks the rules form before saving', () => {
    const draft = {
      norms: Object.fromEntries(Object.keys(rules.norms).map((k) => [k, { min: '12', max: '14' }])) as never,
      deanReduction: '6',
      headOfDepartmentReduction: '3',
      otherHeadReduction: '0',
    };
    expect(draftErrors(draft)).toEqual({});
    const bad = { ...draft, norms: { ...(draft.norms as object), Lecturer: { min: '14', max: '12' }, Professor: { min: '', max: '10.3' } } as never, deanReduction: '50' };
    expect(draftErrors(bad)).toEqual({
      'Lecturer.max': 'Must not be below the lowest',
      'Professor.min': 'Enter hours',
      'Professor.max': 'Whole or half hours',
      deanReduction: 'At most 40',
    });
  });
});

describe('workload warning while assigning classes', () => {
  beforeEach(() => vi.clearAllMocks());

  it('shows the load after saving and warns when it is over', async () => {
    vi.mocked(api.post).mockResolvedValue({
      term: list.term,
      before: { hours: 13.5, status: 'Normal', statusLabel: 'Normal', summary: '13.5 of 12–14 hours a week', expected: items[0].expected, classCount: 2 },
      after: { hours: 16.5, status: 'Over', statusLabel: 'Over load', summary: '16.5 of 12–14 hours a week', expected: items[0].expected, classCount: 3 },
      warning: 'x',
      note: null,
    } as never);
    render(<WorkloadImpactNote staffId="s1" addClassIds={['c9']} removeClassIds={[]} />);
    expect(await screen.findByText('16.5 of 12–14 hours a week')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('You can still save');
    expect(api.post).toHaveBeenCalledWith('/hr/workload/preview', { staffId: 's1', addClassIds: ['c9'], removeClassIds: [] });
  });

  it('stays quiet when nothing changes or the preview is not allowed', async () => {
    const { container, rerender } = render(<WorkloadImpactNote staffId="s1" addClassIds={[]} removeClassIds={[]} />);
    expect(container).toBeEmptyDOMElement();
    vi.mocked(api.post).mockRejectedValue(new Error('403'));
    rerender(<WorkloadImpactNote staffId="s1" addClassIds={['c1']} removeClassIds={[]} />);
    await new Promise((r) => setTimeout(r, 400));
    expect(container).toBeEmptyDOMElement();
  });
});
