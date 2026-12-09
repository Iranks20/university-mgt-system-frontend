/**
 * Excel and PDF export of one student's "Attendance calculation details" (Reports → Student
 * Attendance → Details). Both formats use the same rows so they always agree with each other
 * and with the dialog.
 */
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import { UNIVERSITY_NAME } from '@/lib/institution';
import { formatWeightedAttendedCount } from '@/lib/attendance-metrics';
import type { ClassAttendanceSessionStatus, ClassAttendanceStudentBreakdown } from '@/types/student';

export const SESSION_STATUS_LABEL: Record<ClassAttendanceSessionStatus, string> = {
  Present: 'Present',
  Late: 'Late (counts as attended)',
  Absent: 'Absent (missed)',
  Excused: 'Excused (not attended)',
  NotMarked: 'Not marked (not attended)',
};

export type BreakdownExportOptions = {
  /** Title of the report the student row came from, e.g. "Class Attendance Summary – MBChB Year 2". */
  reportTitle?: string | null;
  /** Only export sessions with this status ("all" or undefined = every session). */
  statusFilter?: ClassAttendanceSessionStatus | 'all';
};

type Cell = string | number;

export type BreakdownExportRows = {
  title: string;
  studentLine: string;
  periodLabel: string;
  reportTitle: string | null;
  summary: Array<[string, Cell]>;
  formula: string[];
  notes: string[];
  courseHeader: string[];
  courseRows: Cell[][];
  excludedRows: Cell[][];
  sessionsLabel: string;
  sessionHeader: string[];
  sessionRows: Cell[][];
};

function courseLabel(row: { courseCode: string | null; courseName: string | null }): string {
  return [row.courseCode, row.courseName].filter(Boolean).join(' · ') || '—';
}

export function breakdownPeriodLabel(data: ClassAttendanceStudentBreakdown): string {
  const { startDate, endDate } = data.filters;
  if (!startDate && !endDate) return 'All dates';
  return `${startDate ?? '…'} to ${endDate ?? '…'}`;
}

/** The rows both exports are built from (pure, unit-tested). */
export function buildBreakdownExportRows(data: ClassAttendanceStudentBreakdown, options: BreakdownExportOptions = {}): BreakdownExportRows {
  const s = data.summary;
  const attended = formatWeightedAttendedCount(s.totalAttendedClasses);
  const filter = options.statusFilter && options.statusFilter !== 'all' ? options.statusFilter : null;
  const sessions = filter ? data.sessions.filter((x) => x.status === filter) : data.sessions;

  const notes: string[] = [
    'Excused and not-marked sessions are not attended, so they lower the percentage.',
  ];
  if (s.mergedSessions > 0) {
    notes.push(`${s.mergedSessions} session(s) had marks in more than one class for the same course unit on the same day; each is counted once, using the best mark.`);
  }
  if (s.marksWithoutActiveEnrollment > 0) {
    notes.push(`${s.marksWithoutActiveEnrollment} counted mark(s) are in classes where the student is not enrolled.`);
  }

  return {
    title: 'Attendance calculation details',
    studentLine: `${data.student.studentName} · ${data.student.registrationNumber}`,
    periodLabel: breakdownPeriodLabel(data),
    reportTitle: options.reportTitle?.trim() || null,
    summary: [
      ['Expected', s.expectedAttendance],
      ['Attended', attended],
      ['Late', s.totalLateClasses],
      ['Missed', s.totalMissedClasses],
      ['Excused', s.totalExcusedClasses],
      ['Not marked', s.totalNotMarkedClasses],
      ['Percentage', `${s.percentage.toFixed(2)}%`],
    ],
    formula: [
      `Expected = every session the student's class was marked for, per course unit they take (a course unit on the same day counts once) = ${s.expectedAttendance}`,
      `Of these: Present ${s.presentSessions} · Late ${s.totalLateClasses} · Absent ${s.absentSessions} · Excused ${s.totalExcusedClasses} · Not marked ${s.totalNotMarkedClasses}`,
      `Attended = Present (${s.presentSessions}) + Late (${s.totalLateClasses}) = ${attended}`,
      `Missed = sessions marked Absent = ${s.totalMissedClasses}`,
      `Percentage = Attended ÷ Expected × 100 = ${attended} ÷ ${s.expectedAttendance} = ${s.percentage.toFixed(2)}%`,
    ],
    notes,
    courseHeader: ['Course unit', 'Class(es) used', 'Expected', 'Present', 'Late', 'Absent', 'Excused', 'Not marked', '%'],
    courseRows: data.byCourse.map((c) => [
      courseLabel(c),
      `${c.classNames.join(', ')} (${c.basis === 'marked' ? 'marked in' : 'enrolled, never marked'})`,
      c.expected,
      c.present,
      c.late,
      c.absent,
      c.excused,
      c.notMarked,
      c.expected > 0 ? `${c.percentage.toFixed(2)}%` : '—',
    ]),
    excludedRows: (data.excludedCourses ?? []).map((c) => [courseLabel(c), c.classNames.join(', '), c.marks]),
    sessionsLabel: filter ? `Sessions: ${SESSION_STATUS_LABEL[filter]} only (${sessions.length})` : `Sessions (${sessions.length})`,
    sessionHeader: ['No.', 'Date', 'Course unit', 'Class', 'Counted as', 'Remarks'],
    sessionRows: sessions.map((x, i) => [
      i + 1,
      x.date,
      courseLabel(x),
      x.marks.length > 0
        ? x.marks
            .map((m) => `${m.className}${x.marks.length > 1 ? ` — ${m.status}` : ''}${m.enrolled ? '' : ' (no active enrollment)'}`)
            .join('; ')
        : x.classNames.join(', '),
      SESSION_STATUS_LABEL[x.status],
      x.remarks ?? '',
    ]),
  };
}

/** File name without extension, e.g. "Attendance_details_2021-BMS-001_Jane_Doe". */
export function breakdownFileBase(data: ClassAttendanceStudentBreakdown): string {
  const raw = `Attendance_details_${data.student.registrationNumber}_${data.student.studentName}`;
  return raw.replace(/[<>:"/\\|?*]+/g, '-').replace(/\s+/g, '_').slice(0, 120);
}

// ---------------------------------------------------------------------------------------------
// Excel
// ---------------------------------------------------------------------------------------------

export function exportStudentAttendanceBreakdownExcel(data: ClassAttendanceStudentBreakdown, options: BreakdownExportOptions = {}): void {
  const rows = buildBreakdownExportRows(data, options);
  const generated = new Date().toISOString().slice(0, 10);
  const header: Cell[][] = [
    [UNIVERSITY_NAME],
    [rows.title],
    [rows.studentLine],
    [`Period: ${rows.periodLabel}${rows.reportTitle ? ` | Report: ${rows.reportTitle}` : ''} | Generated: ${generated}`],
    [],
  ];

  // Sheet 1: summary, formula and per-course-unit subtotals.
  const summarySheet: Cell[][] = [
    ...header,
    ['Summary'],
    ...rows.summary.map(([label, value]) => [label, value]),
    [],
    ['How these numbers were worked out'],
    ...rows.formula.map((line) => [line]),
    ...rows.notes.map((line) => [line]),
    [],
    ['By course unit'],
    rows.courseHeader,
    ...(rows.courseRows.length ? rows.courseRows : [['No marks or active enrollments in the classes covered by this report.']]),
  ];
  if (rows.excludedRows.length) {
    summarySheet.push([], ['Unenrolled, not counted'], ['Course unit', 'Class(es)', 'Marks kept'], ...rows.excludedRows);
  }
  const ws1 = XLSX.utils.aoa_to_sheet(summarySheet);
  ws1['!cols'] = [{ wch: 40 }, { wch: 40 }, { wch: 10 }, { wch: 10 }, { wch: 8 }, { wch: 9 }, { wch: 9 }, { wch: 11 }, { wch: 9 }];
  ws1['!merges'] = [0, 1, 2, 3].map((r) => ({ s: { r, c: 0 }, e: { r, c: 8 } }));

  // Sheet 2: every session.
  const ws2 = XLSX.utils.aoa_to_sheet([
    ...header,
    [rows.sessionsLabel],
    rows.sessionHeader,
    ...(rows.sessionRows.length ? rows.sessionRows : [['', 'No sessions.']]),
  ]);
  ws2['!cols'] = [{ wch: 6 }, { wch: 12 }, { wch: 40 }, { wch: 40 }, { wch: 26 }, { wch: 30 }];
  ws2['!merges'] = [0, 1, 2, 3].map((r) => ({ s: { r, c: 0 }, e: { r, c: 5 } }));

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws1, 'Summary');
  XLSX.utils.book_append_sheet(wb, ws2, 'Sessions');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  saveAs(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${breakdownFileBase(data)}_${generated}.xlsx`);
}

// ---------------------------------------------------------------------------------------------
// PDF (print view; the browser's "Save as PDF")
// ---------------------------------------------------------------------------------------------

function escapeHtml(value: Cell): string {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function tableHtml(head: string[], body: Cell[][], numeric: (i: number) => boolean, empty: string): string {
  const thead = `<tr>${head.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr>`;
  const tbody = body.length
    ? body.map((r) => `<tr>${r.map((c, i) => `<td${numeric(i) ? ' class="num"' : ''}>${escapeHtml(c)}</td>`).join('')}</tr>`).join('')
    : `<tr><td colspan="${head.length}" class="empty">${escapeHtml(empty)}</td></tr>`;
  return `<table><thead>${thead}</thead><tbody>${tbody}</tbody></table>`;
}

export function buildStudentAttendanceBreakdownHtml(data: ClassAttendanceStudentBreakdown, options: BreakdownExportOptions = {}): string {
  const rows = buildBreakdownExportRows(data, options);
  const generated = new Date().toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(breakdownFileBase(data))}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 24px; font-size: 11px; }
    h1 { font-size: 18px; margin: 0 0 4px; color: #015F2B; }
    h2 { font-size: 13px; margin: 18px 0 6px; }
    .meta { color: #555; margin-bottom: 14px; line-height: 1.5; }
    .stats { display: grid; grid-template-columns: repeat(7, 1fr); gap: 8px; margin-bottom: 14px; }
    .stat { border: 1px solid #ddd; border-radius: 4px; padding: 8px; text-align: center; }
    .stat label { display: block; font-size: 9px; color: #666; text-transform: uppercase; margin-bottom: 3px; }
    .stat strong { font-size: 15px; }
    ul { margin: 4px 0 6px; padding-left: 18px; }
    li { margin: 2px 0; }
    .note { font-size: 10px; color: #666; margin: 2px 0; }
    table { width: 100%; border-collapse: collapse; margin-top: 4px; }
    th, td { border: 1px solid #ccc; padding: 4px 6px; text-align: left; vertical-align: top; }
    th { background: #f3f4f6; font-size: 10px; }
    td.num { text-align: right; }
    td.empty { text-align: center; color: #666; }
    thead { display: table-header-group; }
    tr { page-break-inside: avoid; }
    @media print { body { margin: 10px; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(UNIVERSITY_NAME)}</h1>
  <div class="meta">
    <div><strong>${escapeHtml(rows.title)}</strong></div>
    <div>${escapeHtml(rows.studentLine)} · ${escapeHtml(rows.periodLabel)}</div>
    ${rows.reportTitle ? `<div>Report: ${escapeHtml(rows.reportTitle)}</div>` : ''}
    <div>Generated: ${escapeHtml(generated)}</div>
  </div>
  <div class="stats">
    ${rows.summary.map(([label, value]) => `<div class="stat"><label>${escapeHtml(label)}</label><strong>${escapeHtml(value)}</strong></div>`).join('')}
  </div>
  <h2>How these numbers were worked out</h2>
  <ul>${rows.formula.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul>
  ${rows.notes.map((n) => `<p class="note">${escapeHtml(n)}</p>`).join('')}
  <h2>By course unit</h2>
  ${tableHtml(rows.courseHeader, rows.courseRows, (i) => i >= 2, 'No marks or active enrollments in the classes covered by this report.')}
  ${rows.excludedRows.length ? `<h2>Unenrolled, not counted</h2>${tableHtml(['Course unit', 'Class(es)', 'Marks kept'], rows.excludedRows, (i) => i === 2, '')}` : ''}
  <h2>${escapeHtml(rows.sessionsLabel)}</h2>
  ${tableHtml(rows.sessionHeader, rows.sessionRows, (i) => i === 0, 'No sessions.')}
</body>
</html>`;
}

/** Opens the print dialog with the details laid out for paper; users choose "Save as PDF". */
export function printStudentAttendanceBreakdown(data: ClassAttendanceStudentBreakdown, options: BreakdownExportOptions = {}): void {
  const html = buildStudentAttendanceBreakdownHtml(data, options);
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  Object.assign(iframe.style, { position: 'fixed', width: '0', height: '0', border: '0', opacity: '0', pointerEvents: 'none' });
  document.body.appendChild(iframe);
  const frameWindow = iframe.contentWindow;
  const frameDocument = frameWindow?.document;
  const remove = () => iframe.parentNode?.removeChild(iframe);
  if (!frameWindow || !frameDocument) {
    remove();
    throw new Error('Could not prepare print view');
  }
  frameDocument.open();
  frameDocument.write(html);
  frameDocument.close();
  const trigger = () => {
    frameWindow.focus();
    frameWindow.print();
    frameWindow.addEventListener('afterprint', remove, { once: true });
    setTimeout(remove, 2000);
  };
  if (frameDocument.readyState === 'complete') requestAnimationFrame(trigger);
  else iframe.onload = () => requestAnimationFrame(trigger);
}
