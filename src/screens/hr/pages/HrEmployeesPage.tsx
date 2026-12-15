import { useCallback, useEffect, useMemo, useState } from 'react';
import { HrPageShell } from '@/components/hr/HrPageShell';
import {
  StaffFormDialog,
  type OfficeOption,
  type StaffFormValues,
  type SupervisorOption,
} from '@/components/hr/StaffFormDialog';
import { organizationService } from '@/services/organization.service';
import { buildOfficeOptions } from '@/lib/office-options';
import { STAFF_CATEGORY_OPTIONS, type Staff } from '@/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Combobox } from '@/components/ui/combobox';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { Search, UserPlus, Download, Eye, MoreHorizontal, Pencil, QrCode, Trash2 } from 'lucide-react';
import { staffAttendanceService } from '@/services/staff-attendance.service';
import { printStaffBadge } from '@/lib/staff-badge-print';
import { toast } from 'sonner';
import { staffService } from '@/services/staff.service';
import { academicService } from '@/services/academic.service';
import { hrReportsService } from '@/services/hr-reports.service';
import { getApiErrorMessage } from '@/lib/api';
import { useDebounced } from '@/hooks/useDebounced';
import { useSearchParams } from 'react-router';
import { TemporaryCredentialsDialog, type TemporaryCredential } from '@/components/TemporaryCredentialsDialog';
import { StaffProfileSheet } from '@/components/hr/staff/StaffProfileSheet';
import { DeclineCorrectionDialog } from '@/components/hr/staff/StaffFileDialogs';
import { hrStaffFileService, type CorrectionRequest } from '@/services/hr-staff-file.service';
import { usePermissions } from '@/contexts/AuthContext';
import { formatDay } from '@/components/hr/leave/LeaveShared';

const STATUS_FILTER_TO_API: Record<string, string> = {
  active: 'Active',
  'on leave': 'On Leave',
  probation: 'Probation',
  suspended: 'Suspended',
  inactive: 'Inactive',
  left: 'Terminated',
};

const HR_ASSIGNABLE_ACCOUNT_ROLES = new Set(['Staff', 'Lecturer', 'Timekeeper']);

type StaffRecord = Omit<Staff, 'phone' | 'status' | 'employmentType'> & {
  phone?: string | null;
  status?: string;
  employmentType?: string;
};

type DeptOption = { id: string; name: string; schoolId: string | null };
type SchoolOption = { id: string; name: string };

const SUPERVISOR_EXCLUDED_STATUSES = new Set(['Terminated', 'Inactive', 'Suspended']);

const CATEGORY_LABEL = Object.fromEntries(STAFF_CATEGORY_OPTIONS.map((c) => [c.value, c.label.split(' (')[0]]));

export default function HrEmployeesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [employees, setEmployees] = useState<StaffRecord[]>([]);
  const [departments, setDepartments] = useState<DeptOption[]>([]);
  const [schools, setSchools] = useState<SchoolOption[]>([]);
  const [offices, setOffices] = useState<OfficeOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search.trim());
  const [schoolFilter, setSchoolFilter] = useState('all');
  const [deptFilter, setDeptFilter] = useState('all');
  const [officeFilter, setOfficeFilter] = useState(searchParams.get('unit') ?? 'all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  // "Needs attention" filter: supervisor, placement or missing file details.
  const [supervisionFilter, setSupervisionFilter] = useState(
    searchParams.get('supervision') === 'missing'
      ? 'missing'
      : searchParams.get('placement') === 'unplaced'
        ? 'unplaced'
        : searchParams.get('details') === 'missing'
          ? 'details'
          : 'all'
  );

  const { can } = usePermissions();
  const canEditFiles = can('staff.write', 'hr.write');
  const [viewingId, setViewingId] = useState<string | null>(searchParams.get('staff'));
  const [corrections, setCorrections] = useState<CorrectionRequest[]>([]);
  const [declining, setDeclining] = useState<CorrectionRequest | null>(null);
  const [deciding, setDeciding] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editTarget, setEditTarget] = useState<StaffRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<StaffRecord | null>(null);
  const [staffDirectory, setStaffDirectory] = useState<SupervisorOption[]>([]);
  const [issuedCredentials, setIssuedCredentials] = useState<TemporaryCredential[]>([]);
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const pageSize = 50;

  const loadData = useCallback(async (pageNum = 1) => {
    setLoading(true);
    try {
      const statusApi = statusFilter !== 'all' ? STATUS_FILTER_TO_API[statusFilter] : undefined;
      const [staffRes, schoolRes, levelRes, departmentRes, orgTree] = await Promise.all([
        staffService.getStaff({
          page: pageNum,
          limit: pageSize,
          ...(debouncedSearch ? { search: debouncedSearch } : {}),
          ...(statusApi ? { status: statusApi } : {}),
          ...(supervisionFilter === 'missing' ? { missingSupervisor: true } : {}),
          ...(supervisionFilter === 'unplaced' ? { unplaced: true } : {}),
          ...(supervisionFilter === 'details' ? { missingDetails: true } : {}),
          ...(categoryFilter !== 'all' ? { category: categoryFilter } : {}),
          ...(officeFilter !== 'all' ? { orgUnitId: officeFilter } : {}),
          ...(schoolFilter !== 'all' ? { schoolId: schoolFilter } : {}),
          ...(deptFilter !== 'all' ? { department: deptFilter } : {}),
        }),
        academicService.getSchools(),
        academicService.getLevels(),
        academicService.getDepartments(),
        organizationService.getTree().catch(() => null),
      ]);

      const levelToSchool = new Map(levelRes.map((l: any) => [l.id, l.schoolId]));

      const deptList: DeptOption[] = departmentRes.map((d: any) => ({
        id: d.id,
        name: d.name,
        schoolId: (d.schoolId ?? null) || levelToSchool.get(d.levelId) || null,
      }));
      const deptMap = new Map(deptList.map((d) => [d.id, d]));

      const mapped: StaffRecord[] = ((staffRes.data ?? []) as StaffRecord[]).map((s) => {
        const dept = s.departmentId ? deptMap.get(s.departmentId) : undefined;
        return {
          ...s,
          departmentName: s.departmentName || dept?.name || null,
          schoolId: s.schoolId || dept?.schoolId || null,
          status: s.status || 'Active',
          employmentType: s.employmentType || 'Full-time',
        };
      });

      setSchools(schoolRes.map((s: any) => ({ id: s.id, name: s.name })));
      setDepartments(deptList);
      if (orgTree) setOffices(buildOfficeOptions(orgTree.units));
      setEmployees(mapped);
      setTotal(staffRes.total ?? mapped.length);
      setPage(pageNum);
    } finally {
      setLoading(false);
    }
  }, [
    debouncedSearch,
    statusFilter,
    supervisionFilter,
    categoryFilter,
    officeFilter,
    schoolFilter,
    deptFilter,
  ]);

  useEffect(() => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (supervisionFilter === 'missing') next.set('supervision', 'missing');
      else next.delete('supervision');
      if (supervisionFilter === 'unplaced') next.set('placement', 'unplaced');
      else next.delete('placement');
      if (supervisionFilter === 'details') next.set('details', 'missing');
      else next.delete('details');
      if (officeFilter !== 'all') next.set('unit', officeFilter);
      else next.delete('unit');
      return next;
    });
    loadData(1);
  }, [loadData, setSearchParams, supervisionFilter, officeFilter]);

  const loadCorrections = useCallback(async () => {
    try {
      setCorrections(await hrStaffFileService.pendingCorrections());
    } catch {
      setCorrections([]);
    }
  }, []);

  useEffect(() => {
    void loadCorrections();
  }, [loadCorrections]);

  const openFile = (staffId: string | null) => {
    setViewingId(staffId);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (staffId) next.set('staff', staffId);
      else next.delete('staff');
      return next;
    });
  };

  const approveCorrection = async (request: CorrectionRequest) => {
    setDeciding(request.id);
    try {
      await hrStaffFileService.approveCorrection(request.id);
      toast.success(`${request.staffName}'s ${request.fieldLabel.toLowerCase()} was updated`);
      await Promise.all([loadCorrections(), loadData(page)]);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Could not approve the correction'));
    } finally {
      setDeciding(null);
    }
  };

  const visibleDepts = useMemo(() => {
    if (schoolFilter === 'all') return departments;
    return departments.filter((d) => d.schoolId === schoolFilter);
  }, [departments, schoolFilter]);

  const schoolName = (id?: string | null) => schools.find((s) => s.id === id)?.name || '-';
  const placementOf = (e: StaffRecord) =>
    e.departmentName || e.orgUnitName || e.placementLabel || null;

  const openCreate = () => {
    setEditTarget(null);
    setFormMode('create');
    setFormOpen(true);
  };

  const printBadge = async (staffId: string) => {
    try {
      printStaffBadge(await staffAttendanceService.getBadge(staffId));
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Could not print the badge'));
    }
  };

  const openEdit = (record: StaffRecord) => {
    setEditTarget(record);
    setFormMode('edit');
    setFormOpen(true);
  };

  useEffect(() => {
    if (!formOpen || staffDirectory.length) return;
    let cancelled = false;
    staffService.getStaff({ limit: 5000 }).then((res) => {
      if (cancelled) return;
      const eligible = ((res.data ?? []) as Array<SupervisorOption & { status?: string }>).filter(
        (s) => !SUPERVISOR_EXCLUDED_STATUSES.has(s.status ?? 'Active')
      );
      setStaffDirectory(eligible);
    });
    return () => {
      cancelled = true;
    };
  }, [formOpen, staffDirectory.length]);

  const handleFormSubmit = async (values: StaffFormValues) => {
    const { placement, userRole, tempPassword, ...rest } = values;
    const assignableRole =
      userRole && HR_ASSIGNABLE_ACCOUNT_ROLES.has(userRole) ? userRole : undefined;
    const payload = {
      ...rest,
      phone: values.phone || null,
      departmentId: placement === 'academic' ? values.departmentId : null,
      schoolId: placement === 'academic' ? values.schoolId || null : null,
      orgUnitId: placement === 'office' ? values.orgUnitId : null,
      academicRank: values.staffCategory === 'Academic' ? values.academicRank || null : null,
      gender: values.gender || null,
      hireDate: values.hireDate || undefined,
      supervisorId: values.supervisorId || null,
      ...(assignableRole ? { userRole: assignableRole } : {}),
      ...(tempPassword.trim() ? { tempPassword: tempPassword.trim() } : {}),
    };
    if (formMode === 'create') {
      const created = (await staffService.createStaff(payload as any)) as {
        temporaryPassword?: string | null;
      } | null;
      toast.success('Employee created successfully.');
      if (created?.temporaryPassword) {
        setIssuedCredentials([
          {
            name: `${values.firstName} ${values.lastName}`.trim(),
            login: values.email.trim(),
            temporaryPassword: created.temporaryPassword,
          },
        ]);
      }
    } else if (editTarget) {
      const updated = (await staffService.updateStaff(editTarget.id, payload as any)) as {
        loginChange?: 'deactivated' | 'reactivated' | null;
      } | null;
      toast.success('Employee updated successfully.');
      if (updated?.loginChange === 'deactivated') {
        toast.info('Their sign-in has been disabled because they are no longer active.');
      } else if (updated?.loginChange === 'reactivated') {
        toast.info('Their sign-in has been re-enabled.');
      }
    }
    setStaffDirectory([]);
    await loadData(page);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await staffService.deleteStaff(deleteTarget.id);
      toast.success(`${deleteTarget.firstName} ${deleteTarget.lastName} deleted.`);
      setDeleteTarget(null);
      await loadData(page);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const result = await hrReportsService.downloadExport({ type: 'headcount' });
      toast.success(`Downloaded ${result.filename}`);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Export failed'));
    } finally {
      setExporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  const rowActions = (e: StaffRecord) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="h-8 w-8 p-0" aria-label={`Actions for ${e.firstName} ${e.lastName}`}>
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => openFile(e.id)}>
          <Eye className="mr-2 h-4 w-4" /> Open file
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => openEdit(e)}>
          <Pencil className="mr-2 h-4 w-4" /> Edit job details
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void printBadge(e.id)}>
          <QrCode className="mr-2 h-4 w-4" /> Print attendance badge
        </DropdownMenuItem>
        <DropdownMenuItem className="text-red-600" onClick={() => setDeleteTarget(e)}>
          <Trash2 className="mr-2 h-4 w-4" /> Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const formInitial = useMemo<Partial<StaffFormValues> | undefined>(() => {
    if (!editTarget) return undefined;
    const category = editTarget.staffCategory || 'Administrative';
    const linkedRole = editTarget.userRole || '';
    const userRole = linkedRole
      ? linkedRole
      : category === 'Academic'
        ? 'Lecturer'
        : 'Staff';
    return {
      staffNumber: editTarget.staffNumber,
      firstName: editTarget.firstName,
      lastName: editTarget.lastName,
      email: editTarget.email,
      phone: editTarget.phone || '',
      placement: editTarget.orgUnitId && !editTarget.departmentId ? 'office' : 'academic',
      departmentId: editTarget.departmentId || '',
      schoolId: editTarget.schoolId || '',
      orgUnitId: editTarget.orgUnitId || '',
      role: editTarget.role,
      staffCategory: category,
      academicRank: editTarget.academicRank || '',
      gender: editTarget.gender || '',
      hireDate: editTarget.hireDate ? String(editTarget.hireDate).slice(0, 10) : '',
      hasPhd: Boolean(editTarget.hasPhd),
      employmentType: editTarget.employmentType || 'Full-time',
      status: editTarget.status || 'Active',
      supervisorId: editTarget.supervisorId || '',
      userRole,
    };
  }, [editTarget]);

  return (
    <HrPageShell
      title="Employee Directory"
      description="Everyone employed at KCU. Open a name to see their file, contacts, qualifications and contracts."
      actions={
        <>
          <Button variant="outline" onClick={handleExport} disabled={exporting}>
            <Download className="h-4 w-4 mr-2" /> {exporting ? 'Exporting…' : 'Export'}
          </Button>
          <Button onClick={openCreate}>
            <UserPlus className="h-4 w-4 mr-2" /> Add Employee
          </Button>
        </>
      }
    >
    <div className="w-full min-w-0 max-w-full space-y-4">
      {corrections.length > 0 && (
        <Card id="corrections" className="border-amber-200">
          <CardHeader>
            <CardTitle className="text-base">
              {corrections.length} profile correction{corrections.length === 1 ? '' : 's'} waiting for you
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {corrections.map((r) => (
              <div key={r.id} className="flex flex-col gap-2 rounded-md border p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <button type="button" className="font-medium hover:underline" onClick={() => openFile(r.staffId)}>
                    {r.staffName}
                  </button>
                  <span className="text-gray-500"> · {r.staffNumber} · asked {formatDay(r.createdAt.slice(0, 10))}</span>
                  <p>
                    {r.fieldLabel}: <span className="text-gray-500 line-through">{r.currentValue || 'blank'}</span> →{' '}
                    <span className="font-medium">{r.requestedValue}</span>
                  </p>
                  {r.note && <p className="text-gray-500">“{r.note}”</p>}
                </div>
                {canEditFiles && (
                  <div className="flex shrink-0 gap-2">
                    <Button size="sm" variant="outline" disabled={deciding === r.id} onClick={() => setDeclining(r)}>
                      Decline
                    </Button>
                    <Button size="sm" disabled={deciding === r.id} onClick={() => void approveCorrection(r)}>
                      Approve
                    </Button>
                  </div>
                )}
              </div>
            ))}
            <p className="text-xs text-gray-500">Check the change against the staff member's documents before approving.</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Search & filter</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <div className="relative w-full min-w-0">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input
              className="w-full pl-9"
              placeholder="Search by name, staff number, email or job title…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All categories</SelectItem>
                {STAFF_CATEGORY_OPTIONS.map((c) => (
                  <SelectItem key={c.value} value={c.value}>{CATEGORY_LABEL[c.value]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Combobox
              className="w-full sm:w-56"
              options={[
                { value: 'all', label: 'All offices' },
                ...offices.map((o) => ({ value: o.id, label: o.label })),
              ]}
              value={officeFilter}
              onValueChange={(v) => setOfficeFilter(v || 'all')}
              placeholder="Office / unit"
              searchPlaceholder="Search offices..."
              emptyText="No office found."
              initialDisplayCount={200}
            />
            <Combobox
              className="w-full sm:w-56"
              options={[
                { value: 'all', label: 'All schools' },
                ...schools.map((s) => ({ value: s.id, label: s.name })),
              ]}
              value={schoolFilter}
              onValueChange={(v) => {
                setSchoolFilter(v || 'all');
                setDeptFilter('all');
              }}
              placeholder="School"
              searchPlaceholder="Search schools..."
              emptyText="No school found."
              initialDisplayCount={50}
            />
            <Combobox
              className="w-full sm:w-48"
              options={[
                { value: 'all', label: 'All departments' },
                ...visibleDepts.map((d) => ({ value: d.id, label: d.name })),
              ]}
              value={deptFilter}
              onValueChange={(v) => setDeptFilter(v || 'all')}
              placeholder="Department"
              searchPlaceholder="Search departments..."
              emptyText="No department found."
              initialDisplayCount={50}
            />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="on leave">On Leave</SelectItem>
                <SelectItem value="probation">Probation</SelectItem>
                <SelectItem value="suspended">Suspended</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
                <SelectItem value="left">Left KCU</SelectItem>
              </SelectContent>
            </Select>
            <Select value={supervisionFilter} onValueChange={setSupervisionFilter}>
              <SelectTrigger className="w-full sm:w-56">
                <SelectValue placeholder="Needs attention" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Everyone</SelectItem>
                <SelectItem value="missing">Needs supervisor</SelectItem>
                <SelectItem value="unplaced">Not placed in a department or office</SelectItem>
                <SelectItem value="details">Missing file details or contract</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      <Card className="w-full min-w-0 max-w-full">
        <CardContent className="w-full min-w-0 max-w-full p-0">
          {loading ? (
            <div className="p-6 text-sm text-gray-500">Loading employees…</div>
          ) : employees.length === 0 ? (
            <div className="p-6 text-sm text-gray-500">No employees found for the selected filters.</div>
          ) : (
            <>
              {/* Phones: a stacked list; open a name for the full file. */}
              <ul className="divide-y sm:hidden">
                {employees.map((e) => (
                  <li key={e.id} className="flex items-start justify-between gap-2 p-4">
                    <button type="button" className="min-w-0 text-left" onClick={() => openFile(e.id)}>
                      <p className="font-medium text-[#015F2B]">{e.firstName} {e.lastName}</p>
                      <p className="text-sm text-gray-600">{e.role}</p>
                      <p className="text-xs text-gray-500">
                        {e.staffNumber} · {placementOf(e) || 'Not placed'}
                      </p>
                      {!e.supervisorName && <Badge variant="destructive" className="mt-1">Needs supervisor</Badge>}
                    </button>
                    <div className="flex shrink-0 flex-col items-end gap-2">
                      <Badge variant="secondary">{e.status === 'Terminated' ? 'Left KCU' : e.status || 'Active'}</Badge>
                      {rowActions(e)}
                    </div>
                  </li>
                ))}
              </ul>
              <div className="hidden w-full min-w-0 max-w-full overflow-x-auto sm:block">
              <Table className="w-full table-fixed">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-20 whitespace-normal">Staff No.</TableHead>
                    <TableHead className="w-32 whitespace-normal">Name</TableHead>
                    <TableHead className="w-64 whitespace-normal">Job Title</TableHead>
                    <TableHead className="w-24 whitespace-normal">Category</TableHead>
                    <TableHead className="w-40 whitespace-normal">Department / Office</TableHead>
                    <TableHead className="w-32 whitespace-normal">Supervisor</TableHead>
                    <TableHead className="w-24 whitespace-normal">Status</TableHead>
                    <TableHead className="w-16 whitespace-normal text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {employees.map((e) => (
                    <TableRow key={e.id}>
                      <TableCell className="font-mono text-xs whitespace-normal">{e.staffNumber}</TableCell>
                      <TableCell className="font-medium whitespace-normal">
                        <button type="button" className="text-left hover:text-[#015F2B] hover:underline" onClick={() => openFile(e.id)}>
                          {e.firstName} {e.lastName}
                        </button>
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <div>{e.role}</div>
                        {(e.leadershipRoles ?? []).map((r) => (
                          <Badge key={r} variant="outline" className="mt-1 mr-1 text-[11px] font-normal">
                            {r}
                          </Badge>
                        ))}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <div>{e.staffCategory ? CATEGORY_LABEL[e.staffCategory] : '-'}</div>
                        {e.academicRankLabel && (
                          <div className="text-xs text-muted-foreground">{e.academicRankLabel}</div>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        {placementOf(e) ? (
                          <>
                            <div>{placementOf(e)}</div>
                            {e.departmentId && (
                              <div className="text-xs text-muted-foreground">
                                {e.schoolName || schoolName(e.schoolId)}
                              </div>
                            )}
                          </>
                        ) : (
                          <Badge variant="destructive">Not placed</Badge>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        {e.supervisorName ? (
                          <>
                            <div>{e.supervisorName}</div>
                            {e.supervisorSource !== 'explicit' && (
                              <div className="text-xs text-muted-foreground">
                                {e.supervisorSource === 'department' ? 'Head of department' : 'From organisation structure'}
                              </div>
                            )}
                          </>
                        ) : (
                          <Badge variant="destructive">Missing</Badge>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <Badge variant="secondary">{e.status === 'Terminated' ? 'Left KCU' : e.status || 'Active'}</Badge>
                      </TableCell>
                      <TableCell className="text-right">{rowActions(e)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              </div>
              {total > pageSize && (
                <div className="flex items-center justify-between border-t px-4 py-2">
                  <span className="text-sm text-muted-foreground">{total} total</span>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => loadData(page - 1)}>
                      Previous
                    </Button>
                    <span className="text-sm">Page {page} of {totalPages}</span>
                    <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => loadData(page + 1)}>
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      {/* Employee file */}
      <StaffProfileSheet
        staffId={viewingId}
        initialTab={searchParams.get('tab') ?? undefined}
        onOpenChange={(open) => !open && openFile(null)}
        onChanged={() => {
          void loadData(page);
          void loadCorrections();
        }}
      />

      <DeclineCorrectionDialog
        open={declining !== null}
        onOpenChange={(open) => !open && setDeclining(null)}
        onDecline={async (reason) => {
          if (!declining) return;
          await hrStaffFileService.declineCorrection(declining.id, reason);
          toast.success('Correction declined. The staff member has been told why.');
          await loadCorrections();
        }}
      />

      {/* Create / Edit form dialog */}
      <StaffFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        mode={formMode}
        initial={formInitial}
        departments={departments}
        schools={schools}
        offices={offices}
        supervisors={staffDirectory.length ? staffDirectory : employees}
        excludeStaffId={editTarget?.id}
        onSubmit={handleFormSubmit}
      />

      {/* Delete confirmation dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={() => !deleting && setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Employee</DialogTitle>
            <DialogDescription>
              This will permanently remove{' '}
              <strong>{deleteTarget?.firstName} {deleteTarget?.lastName}</strong> and their linked
              user account. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <TemporaryCredentialsDialog credentials={issuedCredentials} onClose={() => setIssuedCredentials([])} />
      </div>
    </HrPageShell>
  );
}
