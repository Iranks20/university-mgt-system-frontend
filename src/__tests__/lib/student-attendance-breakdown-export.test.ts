import { describe, expect, it } from 'vitest';
import {
  breakdownFileBase,
  breakdownPeriodLabel,
  buildBreakdownExportRows,
  buildStudentAttendanceBreakdownHtml,
} from '@/lib/student-attendance-breakdown-export';
import type { ClassAttendanceStudentBreakdown } from '@/types/student';

function sample(over: Partial<ClassAttendanceStudentBreakdown> = {}): ClassAttendanceStudentBreakdown {
  return {
    student: { studentId: 's1', studentName: 'Jane <Doe>', registrationNumber: '2021/BMS/001' },
    filters: { startDate: '2026-01-05', endDate: '2026-03-27' },
    summary: {
      totalAttendedClasses: 3,
      totalLateClasses: 1,
      totalMissedClasses: 1,
      totalExcusedClasses: 0,
      totalNotMarkedClasses: 1,
      expectedAttendance: 5,
      percentage: 60,
      presentSessions: 2,
      absentSessions: 1,
      mergedSessions: 1,
      marksWithoutActiveEnrollment: 0,
    },
    byCourse: [
      {
        courseKey: 'c1',
        courseId: 'c1',
        courseCode: 'ANA101',
        courseName: 'Anatomy',
        classNames: ['ANA Y1 A'],
        basis: 'marked',
        expected: 5,
        present: 2,
        late: 1,
        absent: 1,
        excused: 0,
        notMarked: 1,
        attended: 3,
        percentage: 60,
      },
    ],
    sessions: [
      { sessionKey: 'a', courseId: 'c1', courseCode: 'ANA101', courseName: 'Anatomy', date: '2026-01-05', status: 'Present', remarks: null, classNames: ['ANA Y1 A'], marks: [{ classId: 'k1', className: 'ANA Y1 A', status: 'Present', enrolled: true }] },
      { sessionKey: 'b', courseId: 'c1', courseCode: 'ANA101', courseName: 'Anatomy', date: '2026-01-12', status: 'Absent', remarks: 'Sick', classNames: ['ANA Y1 A'], marks: [{ classId: 'k1', className: 'ANA Y1 A', status: 'Absent', enrolled: false }] },
      { sessionKey: 'c', courseId: 'c1', courseCode: 'ANA101', courseName: 'Anatomy', date: '2026-01-19', status: 'NotMarked', remarks: null, classNames: ['ANA Y1 A', 'ANA Y1 B'], marks: [] },
    ],
    excludedCourses: [{ courseKey: 'x', courseId: 'x', courseCode: 'PHY101', courseName: null, classNames: ['PHY Y1'], marks: 4 }],
    ...over,
  };
}

describe('student attendance breakdown export', () => {
  it('builds the summary, formula and course rows the dialog shows', () => {
    const rows = buildBreakdownExportRows(sample(), { reportTitle: '  Class Attendance Summary  ' });
    expect(rows.studentLine).toBe('Jane <Doe> · 2021/BMS/001');
    expect(rows.periodLabel).toBe('2026-01-05 to 2026-03-27');
    expect(rows.reportTitle).toBe('Class Attendance Summary');
    expect(rows.summary).toContainEqual(['Percentage', '60.00%']);
    expect(rows.formula.at(-1)).toBe('Percentage = Attended ÷ Expected × 100 = 3 ÷ 5 = 60.00%');
    expect(rows.notes.join(' ')).toMatch(/1 session\(s\) had marks in more than one class/);
    expect(rows.courseRows[0]).toEqual(['ANA101 · Anatomy', 'ANA Y1 A (marked in)', 5, 2, 1, 1, 0, 1, '60.00%']);
    expect(rows.excludedRows).toEqual([['PHY101', 'PHY Y1', 4]]);
  });

  it('lists every session, with class marks and status labels', () => {
    const rows = buildBreakdownExportRows(sample());
    expect(rows.sessionsLabel).toBe('Sessions (3)');
    expect(rows.sessionRows[1]).toEqual([2, '2026-01-12', 'ANA101 · Anatomy', 'ANA Y1 A (no active enrollment)', 'Absent (missed)', 'Sick']);
    expect(rows.sessionRows[2][3]).toBe('ANA Y1 A, ANA Y1 B');
  });

  it('exports only the filtered status when a filter is active', () => {
    const rows = buildBreakdownExportRows(sample(), { statusFilter: 'Absent' });
    expect(rows.sessionRows).toHaveLength(1);
    expect(rows.sessionsLabel).toBe('Sessions: Absent (missed) only (1)');
    expect(buildBreakdownExportRows(sample(), { statusFilter: 'all' }).sessionRows).toHaveLength(3);
  });

  it('labels open-ended and all-dates periods', () => {
    expect(breakdownPeriodLabel(sample({ filters: { startDate: null, endDate: null } }))).toBe('All dates');
    expect(breakdownPeriodLabel(sample({ filters: { startDate: '2026-01-05', endDate: null } }))).toBe('2026-01-05 to …');
  });

  it('makes a safe file name', () => {
    expect(breakdownFileBase(sample())).toBe('Attendance_details_2021-BMS-001_Jane_-Doe-');
  });

  it('escapes student data in the printable view', () => {
    const html = buildStudentAttendanceBreakdownHtml(sample());
    expect(html).toContain('Jane &lt;Doe&gt;');
    expect(html).not.toContain('Jane <Doe>');
    expect(html).toContain('Sessions (3)');
    expect(html).toContain('Unenrolled, not counted');
  });
});
