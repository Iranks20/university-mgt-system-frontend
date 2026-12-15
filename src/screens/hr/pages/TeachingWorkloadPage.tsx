import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Loader2, RefreshCw, Search, Settings2 } from 'lucide-react';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import { HrPageShell } from '@/components/hr/HrPageShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { WorkloadBar } from '@/components/hr/workload/WorkloadBar';
import { WorkloadPersonDialog } from '@/components/hr/workload/WorkloadPersonDialog';
import { WorkloadRulesDialog } from '@/components/hr/workload/WorkloadRulesDialog';
import { usePermissions } from '@/contexts/AuthContext';
import { getApiErrorMessage } from '@/lib/api';
import { UNIVERSITY_NAME } from '@/lib/institution';
import {
  expectedLabel,
  formatHours,
  hrWorkloadService,
  STATUS_STYLE,
  type LoadStatus,
  type WorkloadFilter,
  type WorkloadList,
  type WorkloadPerson,
  type WorkloadRules,
} from '@/services/hr-workload.service';

const ALL_DEPARTMENTS = 'all';

const FILTERS: Array<{ value: WorkloadFilter; label: string }> = [
  { value: 'attention', label: 'Needs attention' },
  { value: 'Over', label: 'Over load' },
  { value: 'Under', label: 'Under load' },
  { value: 'NoClasses', label: 'No classes' },
  { value: 'all', label: 'Everyone' },
];

function matchesFilter(p: WorkloadPerson, filter: WorkloadFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'attention') return p.needsAttention;
  return p.status === filter;
}

function countFor(people: WorkloadPerson[], filter: WorkloadFilter): number {
  return people.filter((p) => matchesFilter(p, filter)).length;
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/** Short summary for the banner: "3 lecturers over load, 2 under load". */
export function attentionText(people: WorkloadPerson[]): string | null {
  const over = people.filter((p) => p.status === 'Over').length;
  const under = people.filter((p) => p.status === 'Under').length;
  const none = people.filter((p) => p.status === 'NoClasses').length;
  const parts = [
    over ? `${plural(over, 'person', 'people')} over load` : '',
    under ? `${plural(under, 'person', 'people')} under load` : '',
    none ? `${plural(none, 'person', 'people')} with no classes` : '',
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : null;
}

function exportExcel(data: WorkloadList, people: WorkloadPerson[], scopeLabel: string) {
  const header = [[UNIVERSITY_NAME], [`Teaching workload · ${data.term.name}`], [`${scopeLabel} · exported ${new Date().toLocaleDateString('en-GB')}`], []];
  const personRows = people.map((p) => [
    p.name,
    p.staffNumber,
    p.rank,
    p.employmentType,
    p.schoolName ?? '',
    p.departmentName ?? '',
    p.posts.join('; '),
    expectedLabel(p.expected),
    p.expected.reduction ? p.expected.reduction : '',
    p.allocatedHours,
    p.classCount,
    p.deliveredHours,
    p.deliveredSessions,
    p.deliveredPerWeek ?? '',
    p.statusLabel,
  ]);
  const peopleSheet = XLSX.utils.aoa_to_sheet([
    ...header,
    ['Name', 'Staff no.', 'Rank', 'Employment', 'School', 'Department', 'Posts held', 'Normal load (h/week)', 'Reduction for post (h)', 'Allocated (h/week)', 'Classes', 'Taught so far (h)', 'Sessions taught', 'Taught per week (h)', 'Status'],
    ...personRows,
  ]);
  peopleSheet['!cols'] = [26, 14, 20, 12, 26, 26, 28, 14, 12, 12, 8, 12, 10, 12, 12].map((wch) => ({ wch }));
  const departmentSheet = XLSX.utils.aoa_to_sheet([
    ...header,
    ['School', 'Department', 'Academic staff', 'Average (h/week)', 'Over load', 'Under load', 'No classes', 'Normal', 'Part-time'],
    ...data.departments.map((d) => [d.schoolName ?? '', d.departmentName, d.people, d.averageHours, d.over, d.under, d.noClasses, d.normal, d.partTime]),
  ]);
  departmentSheet['!cols'] = [26, 30, 12, 14, 10, 10, 10, 8, 10].map((wch) => ({ wch }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, peopleSheet, 'By person');
  XLSX.utils.book_append_sheet(book, departmentSheet, 'By department');
  const out = XLSX.write(book, { bookType: 'xlsx', type: 'array' });
  const slug = data.term.name.replace(/[^A-Za-z0-9]+/g, '_');
  saveAs(new Blob([out], { type: 'application/octet-stream' }), `Teaching_workload_${slug}.xlsx`);
}

function StatusBadge({ status, label }: { status: LoadStatus; label: string }) {
  return (
    <Badge variant="secondary" className={STATUS_STYLE[status]}>
      {label}
    </Badge>
  );
}

/**
 * Teaching workload for Heads of Department, Deans, HR, the Registrar, QA and management. Each
 * person sees the lecturers in their own area; the people who need action come first.
 */
export default function TeachingWorkloadPage() {
  const { can } = usePermissions();
  const canEditRules = can('hr.write');
  const [termId, setTermId] = useState<string | undefined>(undefined);
  const [data, setData] = useState<WorkloadList | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<WorkloadFilter>('attention');
  const [departmentKey, setDepartmentKey] = useState(ALL_DEPARTMENTS);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<WorkloadPerson | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const firstLoad = useRef(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await hrWorkloadService.list({ academicTermId: termId });
      setData(res);
      setError('');
      // Nobody needs attention on first open: show everyone instead of an empty list.
      if (firstLoad.current && !res.items.some((p) => p.needsAttention)) setFilter('all');
      firstLoad.current = false;
    } catch (e) {
      setError(getApiErrorMessage(e, 'Could not load the teaching workload'));
    } finally {
      setLoading(false);
    }
  }, [termId]);

  useEffect(() => {
    void load();
  }, [load]);

  const inDepartment = useMemo(() => {
    const items = data?.items ?? [];
    const dept = data?.departments.find((d) => d.key === departmentKey);
    const scoped = dept ? items.filter((p) => (p.departmentId ?? `school:${p.schoolId ?? 'none'}`) === dept.key) : items;
    const term = q.trim().toLowerCase();
    return term
      ? scoped.filter((p) => [p.name, p.staffNumber, p.departmentName ?? '', p.rank].some((v) => v.toLowerCase().includes(term)))
      : scoped;
  }, [data, departmentKey, q]);

  const shown = useMemo(() => inDepartment.filter((p) => matchesFilter(p, filter)), [inDepartment, filter]);
  const banner = attentionText(inDepartment);
  const departmentLabel = data?.departments.find((d) => d.key === departmentKey)?.departmentName ?? 'All departments in your area';
  const showDepartments = (data?.departments.length ?? 0) > 1;

  const onRulesSaved = (rules: WorkloadRules) => {
    setRulesOpen(false);
    setData((d) => (d ? { ...d, rules } : d));
    void load();
  };

  return (
    <HrPageShell
      title="Teaching workload"
      description={
        data
          ? `${data.term.name} · contact hours a week from the classes each lecturer is assigned (1 credit unit = 1 hour a week)`
          : 'Contact hours a week from the classes each lecturer is assigned'
      }
      actions={
        <>
          <Button variant="outline" size="sm" disabled={!data || !shown.length} onClick={() => data && exportExcel(data, shown, `${departmentLabel} · ${FILTERS.find((f) => f.value === filter)?.label ?? ''}`)}>
            <FileSpreadsheet className="mr-2 h-4 w-4" /> Export Excel
          </Button>
          {canEditRules && (
            <Button variant="outline" size="sm" onClick={() => setRulesOpen(true)} disabled={!data}>
              <Settings2 className="mr-2 h-4 w-4" /> Workload rules
            </Button>
          )}
        </>
      }
    >
      {loading && !data ? (
        <p className="flex items-center gap-2 py-8 text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading teaching workload…
        </p>
      ) : error && !data ? (
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-gray-700">{error}</p>
            <Button variant="outline" className="mt-4" onClick={() => void load()}>
              <RefreshCw className="mr-2 h-4 w-4" /> Try again
            </Button>
          </CardContent>
        </Card>
      ) : data ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Select value={data.term.id} onValueChange={(v) => setTermId(v)}>
              <SelectTrigger className="w-full sm:w-64" aria-label="Semester">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {data.terms.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                    {t.status === 'Active' ? ' (current)' : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {showDepartments && (
              <Select value={departmentKey} onValueChange={setDepartmentKey}>
                <SelectTrigger className="w-full sm:w-72" aria-label="Department">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL_DEPARTMENTS}>All departments in your area</SelectItem>
                  {data.departments.map((d) => (
                    <SelectItem key={d.key} value={d.key}>
                      {d.departmentName}
                      {d.needsAttention ? ` (${d.needsAttention} need attention)` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <div className="relative w-full min-w-[200px] flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or staff number" />
            </div>
            {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Updating" />}
          </div>

          {inDepartment.length > 0 &&
            (banner ? (
              <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {banner}. Move classes before the semester gets going, or agree the extra hours.
                </span>
              </div>
            ) : (
              <div className="flex items-start gap-2 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>Everyone here is within their normal load.</span>
              </div>
            ))}

          <Card>
            <CardHeader className="space-y-3 pb-3">
              <div className="flex flex-wrap gap-2">
                {FILTERS.map((f) => (
                  <Button key={f.value} size="sm" variant={filter === f.value ? 'default' : 'outline'} onClick={() => setFilter(f.value)}>
                    {f.label} ({countFor(inDepartment, f.value)})
                  </Button>
                ))}
              </div>
            </CardHeader>
            <CardContent>
              {!data.items.length ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No academic staff in your area for {data.term.name}. Lecturers appear here once HR records them as academic staff or classes are assigned to them.
                </p>
              ) : !shown.length ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  {filter === 'attention' ? 'Nobody needs attention here.' : 'Nobody matches.'}{' '}
                  {filter !== 'all' && (
                    <button type="button" className="text-primary underline" onClick={() => setFilter('all')}>
                      Show everyone
                    </button>
                  )}
                </p>
              ) : (
                <>
                  <div className="hidden overflow-x-auto md:block">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Lecturer</TableHead>
                          <TableHead className="w-[34%]">Hours a week</TableHead>
                          <TableHead className="text-right">Taught so far</TableHead>
                          <TableHead>Status</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {shown.map((p) => (
                          <TableRow key={p.staffId} className="cursor-pointer" onClick={() => setOpen(p)}>
                            <TableCell>
                              <button type="button" className="text-left font-medium hover:underline" onClick={() => setOpen(p)}>
                                {p.name}
                              </button>
                              <div className="text-xs text-muted-foreground">
                                {p.rank}
                                {p.departmentName ? ` · ${p.departmentName}` : ''}
                              </div>
                              {p.posts.length > 0 && <div className="text-xs text-muted-foreground">{p.posts.join(', ')}</div>}
                            </TableCell>
                            <TableCell>
                              <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                                <span className="font-medium">{formatHours(p.allocatedHours)} h</span>
                                <span className="text-xs text-muted-foreground">normal {expectedLabel(p.expected)}</span>
                              </div>
                              <WorkloadBar hours={p.allocatedHours} expected={p.expected} status={p.status} />
                              <div className="mt-1 text-xs text-muted-foreground">{plural(p.classCount, 'class', 'classes')}</div>
                            </TableCell>
                            <TableCell className="text-right text-sm">
                              {formatHours(p.deliveredHours)} h
                              <div className="text-xs text-muted-foreground">{plural(p.deliveredSessions, 'session')}</div>
                            </TableCell>
                            <TableCell>
                              <StatusBadge status={p.status} label={p.statusLabel} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                  <ul className="space-y-2 md:hidden">
                    {shown.map((p) => (
                      <li key={p.staffId}>
                        <button type="button" className="w-full rounded-md border p-3 text-left" onClick={() => setOpen(p)}>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-medium">{p.name}</div>
                              <div className="text-xs text-muted-foreground">
                                {p.rank}
                                {p.departmentName ? ` · ${p.departmentName}` : ''}
                              </div>
                            </div>
                            <StatusBadge status={p.status} label={p.statusLabel} />
                          </div>
                          <div className="mt-2 mb-1 flex items-baseline justify-between text-sm">
                            <span className="font-medium">{formatHours(p.allocatedHours)} h a week</span>
                            <span className="text-xs text-muted-foreground">normal {expectedLabel(p.expected)}</span>
                          </div>
                          <WorkloadBar hours={p.allocatedHours} expected={p.expected} status={p.status} />
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </CardContent>
          </Card>

          {showDepartments && departmentKey === ALL_DEPARTMENTS && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-base">By department</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Department</TableHead>
                        <TableHead className="text-right">Staff</TableHead>
                        <TableHead className="text-right">Average h/week</TableHead>
                        <TableHead className="text-right">Over</TableHead>
                        <TableHead className="text-right">Under</TableHead>
                        <TableHead className="text-right">No classes</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.departments.map((d) => (
                        <TableRow key={d.key} className="cursor-pointer" onClick={() => setDepartmentKey(d.key)}>
                          <TableCell>
                            <div className="font-medium">{d.departmentName}</div>
                            {d.schoolName && <div className="text-xs text-muted-foreground">{d.schoolName}</div>}
                          </TableCell>
                          <TableCell className="text-right">{d.people}</TableCell>
                          <TableCell className="text-right">{formatHours(d.averageHours)}</TableCell>
                          <TableCell className={`text-right ${d.over ? 'font-medium text-red-700' : ''}`}>{d.over}</TableCell>
                          <TableCell className={`text-right ${d.under ? 'font-medium text-amber-700' : ''}`}>{d.under}</TableCell>
                          <TableCell className="text-right">{d.noClasses}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}

          <p className="text-xs text-muted-foreground">
            A class counts its weekly timetable slot, or its credit units when it has no slot yet; a shared class is split equally between its lecturers.
            Heads of department and deans have a lower normal load. &ldquo;Taught so far&rdquo; comes from the lecture records.
          </p>
        </div>
      ) : null}

      <WorkloadPersonDialog person={open} academicTermId={data?.term.id} onClose={() => setOpen(null)} />
      {canEditRules && <WorkloadRulesDialog open={rulesOpen} rules={data?.rules ?? null} onClose={() => setRulesOpen(false)} onSaved={onRulesSaved} />}
    </HrPageShell>
  );
}
