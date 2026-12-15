import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { 
  Users, BookOpen, Calendar, Settings, Database, 
  Plus, Search, Filter, Edit, Trash2, MapPin, Building,
  MoreHorizontal, FileSpreadsheet, Shield, School,
  Upload, Download, BookMarked, Loader2, ChevronDown, ChevronRight,
  GraduationCap, TrendingUp, Eye, EyeOff, AlertCircle, RotateCcw, UserX
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Switch } from '@/components/ui/switch';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger 
} from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import { LabelWithInfo } from '@/components/ui/label-with-info';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { WorkloadImpactNote } from '@/components/hr/workload/WorkloadImpactNote';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { Combobox } from '@/components/ui/combobox';
import { studentService, staffService, academicService, enrollmentService } from '@/services';
import type { CohortPromotionStatusResult } from '@/services';
import { adminService, type DatabaseBackupRow } from '@/services/admin.service';
import { usePermissions } from '@/contexts/AuthContext';
import { timetableService, type TimetableClass } from '@/services/timetable.service';
import { downloadStudentImportTemplateExcel } from '@/utils/excel';
import { toast } from 'sonner';
import { KeyRound } from 'lucide-react';
import { useNavigate } from 'react-router';
import { ProgramIntakeScopeFilter } from '@/components/ProgramIntakeScopeFilter';
import { ResetFiltersButton } from '@/components/ui/reset-filters-button';
import { formatProgramIntakeOptionLabel, useProgramIntakeScope } from '@/hooks/useProgramIntakeScope';
import {
  buildLecturerComboboxOptions,
  extractEnrolledStudentIdsFromClassEnrollments,
  fetchAllLecturers,
  fetchStudentsForEnrollmentScope,
  searchStudentsUniversityWide,
  type EnrollCandidateRow,
  type LecturerOption,
} from '@/lib/class-admin-utils';
import { getApiErrorMessage } from '@/lib/api';
import { authFetch } from '@/lib/session';
import { computeNcheCourseHours } from '@/lib/nche-course-hours';
import { PASSWORD_POLICY_SUMMARY, passwordPolicyProblem } from '@/lib/password-policy';
import { TemporaryCredentialsDialog, type TemporaryCredential } from '@/components/TemporaryCredentialsDialog';
import { AcademicTermsPanel } from '@/components/admin/AcademicTermsPanel';
import { AcademicRolloverPanel } from '@/components/admin/AcademicRolloverPanel';
import { StudentStatusDialog } from '@/components/admin/StudentStatusDialog';
import { LecturerLoginDialog } from '@/components/admin/LecturerLoginDialog';
import { ProgramStreamsDialog } from '@/components/admin/ProgramStreamsDialog';
import { CourseStreamSelect } from '@/components/admin/CourseStreamSelect';
import { studentStatusBadgeClass, studentStatusLabel } from '@/lib/student-lifecycle';
import { AcademicRolloverWizard } from '@/components/admin/AcademicRolloverWizard';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  AcademicTermFilter,
  TERM_FILTER_ACTIVE,
  TERM_FILTER_ALL,
  type AcademicTermFilterValue,
} from '@/components/AcademicTermFilter';

type StudentRow = {
  id: string;
  name: string;
  email: string;
  studentId: string;
  dept: string;
  year: number;
  status: string;
  holdbackReason?: string | null;
  programId?: string;
  departmentId?: string;
  semester?: number;
  programStreamId?: string | null;
};
type StaffRow = {
  id: string;
  name: string;
  email: string;
  role: string;
  dept: string;
  departmentId?: string;
  status: string;
  assignedClassCount?: number;
  staffNumber?: string;
  phone?: string | null;
  category?: string | null;
  rankLabel?: string | null;
  placement?: string | null;
  supervisorName?: string | null;
  employmentType?: string | null;
  userId?: string | null;
};
type StaffListQuery = { role?: string; category?: string; excludeCategory?: string; search?: string };
type ClassRow = {
  id: string;
  name: string;
  course: string;
  courseId: string;
  lecturerId: string | null;
  lecturerName: string;
  lecturerIds?: string[];
  primaryLecturerId?: string | null;
  cohortProgramIntakeIds?: string[];
  students: number;
  room: string;
  isActive?: boolean;
};
type CourseRow = { id: string; code: string; name: string; dept: string; credits?: number };
type SchoolRow = { id: string; name: string; dean: string | null; depts: number; students: number; staff: number };
type VenueRow = { id: string; name: string; code: string; type: string; capacity: number; building: string; floor: number | null; facilities: string | null };

// -----------------------------------------------------------------------------
// SUB-COMPONENT: Student Management Tab (with Import, Add, Enroll in classes)
// -----------------------------------------------------------------------------
type StudentListFilters = {
  programId: string;
  year: string;
  semester: string;
  intakeType: string;
  status: string;
};

const DEFAULT_STUDENT_FILTERS: StudentListFilters = {
  programId: '__all__',
  year: '__all__',
  semester: '__all__',
  intakeType: '__all__',
  status: '__all__',
};

function StudentsTab({
  students,
  setStudents,
  classes,
  setClasses,
  studentsPage,
  studentsTotal,
  pageSize,
  loadStudents,
}: {
  students: StudentRow[];
  setStudents: React.Dispatch<React.SetStateAction<StudentRow[]>>;
  classes: ClassRow[];
  setClasses: React.Dispatch<React.SetStateAction<ClassRow[]>>;
  studentsPage: number;
  studentsTotal: number;
  pageSize: number;
  loadStudents: (
    page: number,
    params?: {
      search?: string;
      programId?: string;
      year?: number;
      semester?: number;
      intakeType?: 'Day' | 'Evening' | 'Weekend';
      status?: string;
      heldBack?: boolean;
    }
  ) => Promise<void>;
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [filters, setFilters] = useState<StudentListFilters>({ ...DEFAULT_STUDENT_FILTERS });
  const [filterPrograms, setFilterPrograms] = useState<any[]>([]);
  const [filtersLoading, setFiltersLoading] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [departments, setDepartments] = useState<{ id: string; name: string; code?: string; schoolId?: string; schoolName?: string }[]>([]);
  const [schools, setSchools] = useState<{ id: string; name: string }[]>([]);
  const [departmentsLoading, setDepartmentsLoading] = useState(true);
  const [addForm, setAddForm] = useState({ name: '', email: '', studentId: '', schoolId: '', departmentId: '', programId: '', programStreamId: '', year: 'Year 1', semester: '1', tempPassword: '' });
  const [issuedCredentials, setIssuedCredentials] = useState<TemporaryCredential[]>([]);
  const [addPreviewCourses, setAddPreviewCourses] = useState<any[]>([]);
  const [addPreviewLoading, setAddPreviewLoading] = useState(false);
  const [addSelectedCourseIds, setAddSelectedCourseIds] = useState<string[]>([]);
  const [editOpen, setEditOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentRow | null>(null);
  const [editForm, setEditForm] = useState({
    name: '',
    email: '',
    studentId: '',
    schoolId: '',
    departmentId: '',
    programId: '',
    programStreamId: '',
    year: 'Year 1',
    semester: '1',
    newPassword: '',
    clearHoldback: false,
  });
  const [editStudentPasswordVisible, setEditStudentPasswordVisible] = useState(false);
  const [statusDialogOpen, setStatusDialogOpen] = useState(false);
  const [statusDialogTargets, setStatusDialogTargets] = useState<StudentRow[]>([]);
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());
  const [programs, setPrograms] = useState<any[]>([]);
  const [programStreams, setProgramStreams] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [programsLoading, setProgramsLoading] = useState(false);
  const [previewCourses, setPreviewCourses] = useState<any[]>([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [selectedCourseIds, setSelectedCourseIds] = useState<string[]>([]);
  const [currentEnrollments, setCurrentEnrollments] = useState<string[]>([]);
  // Active enrollments of the student being edited (all classes, incl. retakes added from Classes).
  const [editActiveEnrollments, setEditActiveEnrollments] = useState<any[]>([]);
  // Other (outside program/semester) enrollments the admin unticked: removed on save.
  const [otherEnrollmentRemoveIds, setOtherEnrollmentRemoveIds] = useState<string[]>([]);
  // "+ Add class" picker in Other enrollments: classes chosen here are enrolled on save.
  const [addClassOpen, setAddClassOpen] = useState(false);
  const [addClassSearch, setAddClassSearch] = useState('');
  const [addClassResults, setAddClassResults] = useState<any[]>([]);
  const [addClassLoading, setAddClassLoading] = useState(false);
  const [pendingExtraClasses, setPendingExtraClasses] = useState<any[]>([]);
  // How "+ Add class" registers the classes: auto (server decides Regular / Retake / Extra) or forced.
  const [addClassType, setAddClassType] = useState<'auto' | 'Retake' | 'Extra'>('auto');
  const [addClassReason, setAddClassReason] = useState('');
  const [addClassOverride, setAddClassOverride] = useState(false);
  const [intakeLabelMap, setIntakeLabelMap] = useState<Map<string, string>>(new Map());
  const [importCreateAccounts, setImportCreateAccounts] = useState(true);
  const [importScope, setImportScope] = useState<{ programId: string; year: number; semester: number }>({ programId: '', year: 1, semester: 1 });
  const [importPrograms, setImportPrograms] = useState<any[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [cohortPromotionStatus, setCohortPromotionStatus] = useState<CohortPromotionStatusResult | null>(null);
  const [cohortPromotionLoading, setCohortPromotionLoading] = useState(false);

  const cohortScopeSelected =
    filters.programId !== '__all__' &&
    filters.year !== '__all__' &&
    filters.semester !== '__all__';

  useEffect(() => {
    if (!cohortScopeSelected) {
      setCohortPromotionStatus(null);
      return;
    }
    let cancelled = false;
    setCohortPromotionLoading(true);
    academicService
      .getCohortPromotionStatus({
        programId: filters.programId,
        year: parseInt(filters.year, 10),
        semester: parseInt(filters.semester, 10),
        intakeType: filters.intakeType !== '__all__' ? (filters.intakeType as 'Day' | 'Evening' | 'Weekend') : undefined,
      })
      .then((data) => {
        if (!cancelled) setCohortPromotionStatus(data);
      })
      .catch(() => {
        if (!cancelled) setCohortPromotionStatus(null);
      })
      .finally(() => {
        if (!cancelled) setCohortPromotionLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [cohortScopeSelected, filters.programId, filters.year, filters.semester, filters.intakeType]);

  useEffect(() => {
    const loadData = async () => {
      setDepartmentsLoading(true);
      try {
        const [schoolsList, depts] = await Promise.all([
          academicService.getSchools(),
          academicService.getDepartments(),
        ]);
        const schoolsData = Array.isArray(schoolsList) ? schoolsList : (schoolsList as any)?.data ?? [];
        const deptList = Array.isArray(depts) ? depts : (depts as any)?.data ?? [];
        const schoolMap = new Map(schoolsData.map((s: any) => [s.id, s.name]));
        const deptsWithSchools = deptList.map((d: any) => ({
          id: d.id || d.name,
          name: d.name,
          code: d.code,
          schoolId: d.schoolId,
          schoolName: d.schoolId ? schoolMap.get(d.schoolId) : undefined,
        }));
        setSchools(schoolsData.map((s: any) => ({ id: s.id, name: s.name })));
        setDepartments(deptsWithSchools);
        if (!addForm.schoolId && schoolsData.length > 0) {
          setAddForm(prev => ({ ...prev, schoolId: (schoolsData as any)[0].id }));
        }
      } catch (error) {
        console.error('Error loading schools/departments:', error);
      } finally {
        setDepartmentsLoading(false);
      }
    };
    loadData();
  }, []);

  useEffect(() => {
    const loadFilterPrograms = async () => {
      setFiltersLoading(true);
      try {
        const res = await academicService.getPrograms();
        const arr = Array.isArray(res) ? res : (res as any)?.data ?? [];
        setFilterPrograms(arr);
      } catch {
        setFilterPrograms([]);
      } finally {
        setFiltersLoading(false);
      }
    };
    loadFilterPrograms();
  }, []);

  const buildQueryParams = () => {
    const params: {
      search?: string;
      programId?: string;
      year?: number;
      semester?: number;
      intakeType?: 'Day' | 'Evening' | 'Weekend';
      status?: string;
      heldBack?: boolean;
    } = {};
    const s = searchTerm.trim();
    if (s) params.search = s;
    if (filters.programId !== '__all__') params.programId = filters.programId;
    if (filters.year !== '__all__') params.year = parseInt(filters.year, 10);
    if (filters.semester !== '__all__') params.semester = parseInt(filters.semester, 10);
    if (filters.intakeType !== '__all__') params.intakeType = filters.intakeType as 'Day' | 'Evening' | 'Weekend';
    if (filters.status === '__held_back__') {
      params.heldBack = true;
      params.status = 'Active';
    } else if (filters.status !== '__all__') {
      params.status = filters.status;
    }
    return params;
  };

  const buildExportFilename = () => {
    const parts: string[] = ['students'];
    const program = filters.programId !== '__all__' ? filterPrograms.find((p: any) => p.id === filters.programId) : null;
    if (program?.code) parts.push(String(program.code).replace(/\s+/g, ''));
    const y = filters.year !== '__all__' ? `Y${filters.year}` : '';
    const s = filters.semester !== '__all__' ? `S${filters.semester}` : '';
    if (y) parts.push(y);
    if (s) parts.push(s);
    if (filters.intakeType !== '__all__') parts.push(filters.intakeType);
    if (filters.status !== '__all__') {
      parts.push(filters.status === '__held_back__' ? 'HeldBack' : filters.status);
    }
    const today = new Date().toISOString().slice(0, 10);
    parts.push(today);
    return `${parts.join('_')}.xlsx`;
  };

  const runQuery = (pageNum: number) => {
    loadStudents(pageNum, buildQueryParams());
  };

  const resetStudentFilters = () => {
    setSearchTerm('');
    setFilters({ ...DEFAULT_STUDENT_FILTERS });
  };

  const hasStudentFiltersApplied =
    searchTerm.trim() !== '' ||
    filters.programId !== DEFAULT_STUDENT_FILTERS.programId ||
    filters.year !== DEFAULT_STUDENT_FILTERS.year ||
    filters.semester !== DEFAULT_STUDENT_FILTERS.semester ||
    filters.intakeType !== DEFAULT_STUDENT_FILTERS.intakeType ||
    filters.status !== DEFAULT_STUDENT_FILTERS.status;

  useEffect(() => {
    const handle = window.setTimeout(() => {
      runQuery(1);
    }, 300);
    return () => window.clearTimeout(handle);
  }, [searchTerm, filters.programId, filters.year, filters.semester, filters.intakeType, filters.status]);

  // Load all programs once when the import dialog is opened
  useEffect(() => {
    if (!importOpen) return;
    academicService.getPrograms().then((raw: any) => {
      const arr = Array.isArray(raw) ? raw : (raw?.data ?? []);
      setImportPrograms(arr);
    }).catch(() => setImportPrograms([]));
  }, [importOpen]);

  useEffect(() => {
    const deptId = addOpen ? addForm.departmentId : (editOpen ? editForm.departmentId : '');
    if (!deptId) {
      setPrograms([]);
      return;
    }
    setProgramsLoading(true);
    academicService.getPrograms(deptId).then((raw: any) => {
      const arr = Array.isArray(raw) ? raw : raw?.data ?? [];
      setPrograms(arr);
    }).finally(() => setProgramsLoading(false));
  }, [addOpen, editOpen, addForm.departmentId, editForm.departmentId]);

  useEffect(() => {
    const programId = addOpen ? addForm.programId : editOpen ? editForm.programId : '';
    if (!programId) {
      setProgramStreams([]);
      return;
    }
    academicService
      .getProgramStreams(programId)
      .then((rows) => setProgramStreams(rows.map((r) => ({ id: r.id, code: r.code, name: r.name }))))
      .catch(() => setProgramStreams([]));
  }, [addOpen, editOpen, addForm.programId, editForm.programId]);

  useEffect(() => {
    if (addForm.programId) {
      const prog = programs.find((p: any) => p.id === addForm.programId);
      const duration = prog?.duration ?? 4;
      const currentYear = parseInt(addForm.year.replace('Year ', ''), 10) || 1;
      if (currentYear > duration) {
        setAddForm(prev => ({ ...prev, year: 'Year 1' }));
      }
    }
  }, [addForm.programId, addForm.year, programs]);

  useEffect(() => {
    const loadAddPreview = async () => {
      if (!addForm.programId || !addForm.year || !addOpen) {
        setAddPreviewCourses([]);
        setAddSelectedCourseIds([]);
        return;
      }

      setAddPreviewLoading(true);
      try {
        const year = parseInt(addForm.year.replace('Year ', ''));
        const semester = parseInt(addForm.semester);

        const courses = await enrollmentService.previewCourses({
          departmentId: addForm.departmentId || undefined,
          programId: addForm.programId,
          year,
          semester,
          programStreamId: addForm.programStreamId || 'none',
        });

        setAddPreviewCourses(courses);
        setAddSelectedCourseIds((courses as any[]).filter((c: any) => !c.noClass).map((c: any) => c.id));
      } catch (error) {
        console.error('Error loading preview courses:', error);
        setAddPreviewCourses([]);
        setAddSelectedCourseIds([]);
      } finally {
        setAddPreviewLoading(false);
      }
    };

    if (addOpen) {
      loadAddPreview();
    }
  }, [addForm.programId, addForm.departmentId, addForm.year, addForm.semester, addForm.programStreamId, addOpen]);

  useEffect(() => {
    if (editForm.programId) {
      const prog = programs.find((p: any) => p.id === editForm.programId);
      const duration = prog?.duration ?? 4;
      const currentYear = parseInt(editForm.year.replace('Year ', ''), 10) || 1;
      if (currentYear > duration) {
        setEditForm(prev => ({ ...prev, year: 'Year 1' }));
      }
    }
  }, [editForm.programId, editForm.year, programs]);

  useEffect(() => {
    const loadPreview = async () => {
      const activeOnly = (rows: unknown) =>
        (Array.isArray(rows) ? rows : []).filter((e: any) => (e.status ?? 'Active') === 'Active');

      if (!editForm.programId || !editForm.year || !editingStudent) {
        setPreviewCourses([]);
        setSelectedCourseIds([]);
        setCurrentEnrollments([]);
        if (editingStudent) {
          const rows = await enrollmentService.getStudentEnrollments(editingStudent.id).catch(() => []);
          setEditActiveEnrollments(activeOnly(rows));
        } else {
          setEditActiveEnrollments([]);
        }
        return;
      }

      setPreviewLoading(true);
      try {
        const year = parseInt(editForm.year.replace('Year ', ''));
        const semester = parseInt(editForm.semester);

        const [courses, enrollments] = await Promise.all([
          enrollmentService.previewCourses({
            departmentId: editForm.departmentId || undefined,
            programId: editForm.programId,
            year,
            semester,
            programStreamId: editForm.programStreamId || 'none',
          }),
          enrollmentService.getStudentEnrollments(editingStudent.id),
        ]);

        setPreviewCourses(courses);
        // The API returns every enrollment row (Dropped/Inactive too); only Active ones are enrolled.
        const active = activeOnly(enrollments);
        setEditActiveEnrollments(active);
        const enrolledClassIds = active.map((e: any) => e.classId || e.class?.id).filter(Boolean);
        const enrollableIds = (courses as any[]).filter((c: any) => !c.noClass).map((c: any) => c.id);
        // The program/semester table manages only its own classes; everything else is listed
        // under "Other enrollments" (see otherEnrollments) and is only removed if unticked there.
        const shownEnrolledIds = enrolledClassIds.filter((id: string) => enrollableIds.includes(id));
        setCurrentEnrollments(shownEnrolledIds);
        // Specialization changed in the form: saving moves the student into the new stream's
        // classes, so show them ticked.
        const originalStream = ((editingStudent as any)?.programStreamId ?? '') as string;
        const streamChanged = (editForm.programStreamId || '') !== originalStream;
        const newStreamClassIds = streamChanged
          ? (courses as any[]).filter((c: any) => !c.noClass && c.programStream).map((c: any) => c.id)
          : [];
        setSelectedCourseIds([...new Set([...shownEnrolledIds, ...newStreamClassIds])]);
      } catch (error) {
        console.error('Error loading preview courses:', error);
        setPreviewCourses([]);
        setSelectedCourseIds([]);
        setCurrentEnrollments([]);
      } finally {
        setPreviewLoading(false);
      }
    };

    setOtherEnrollmentRemoveIds([]);
    if (editOpen && editingStudent) {
      loadPreview();
    }
  }, [editForm.programId, editForm.departmentId, editForm.year, editForm.semester, editForm.programStreamId, editOpen, editingStudent]);

  // Active enrollments outside the program/semester table above (retakes, classes added from
  // Academic → Classes → Enrollments, other semesters) so the admin sees everything the student is in.
  const otherEnrollments = useMemo(() => {
    const shownIds = new Set(previewCourses.filter((c: any) => !c.noClass).map((c: any) => c.id));
    return editActiveEnrollments
      .filter((e: any) => {
        const classId = e.classId || e.class?.id;
        return classId && !shownIds.has(classId) && e.class?.isActive !== false;
      })
      .sort((a: any, b: any) =>
        String(a.class?.course?.code ?? '').localeCompare(String(b.class?.course?.code ?? ''))
      );
  }, [editActiveEnrollments, previewCourses]);

  // Reset the "+ Add class" picker for each student opened.
  useEffect(() => {
    setAddClassOpen(false);
    setAddClassSearch('');
    setAddClassResults([]);
    setPendingExtraClasses([]);
  }, [editOpen, editingStudent?.id]);

  // Cohort labels for the picker (loaded once, when the picker is first opened).
  useEffect(() => {
    if (!addClassOpen || intakeLabelMap.size > 0) return;
    void (async () => {
      try {
        const [intakes, programsRes] = await Promise.all([
          academicService.getProgramIntakes(),
          academicService.getPrograms(),
        ]);
        const programList = Array.isArray(programsRes) ? programsRes : (programsRes as { data?: any[] })?.data ?? [];
        const programById = new Map(
          programList.map((p: { id: string; code?: string; name?: string }) => [p.id, { code: p.code, name: p.name }])
        );
        setIntakeLabelMap(
          new Map((Array.isArray(intakes) ? intakes : []).map((i: any) => [i.id, formatProgramIntakeOptionLabel(i, programById)]))
        );
      } catch {
        /* labels are optional */
      }
    })();
  }, [addClassOpen, intakeLabelMap.size]);

  // Search active-term classes by course code, course name or class name (debounced).
  useEffect(() => {
    if (!addClassOpen) return;
    const term = addClassSearch.trim();
    if (term.length < 2) {
      setAddClassResults([]);
      setAddClassLoading(false);
      return;
    }
    let cancelled = false;
    setAddClassLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await academicService.getClasses({ search: term, classStatus: 'active', limit: 25 });
        if (!cancelled) setAddClassResults((res as any)?.data ?? []);
      } catch {
        if (!cancelled) setAddClassResults([]);
      } finally {
        if (!cancelled) setAddClassLoading(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [addClassOpen, addClassSearch]);

  const toMinutes = (t?: string | null) => {
    const m = /^(\d{1,2}):(\d{2})/.exec(t ?? '');
    return m ? Number(m[1]) * 60 + Number(m[2]) : null;
  };

  /** Classes the student is (or will be after save) enrolled in, for clash / same-unit checks. */
  const studentPlannedClasses = useMemo(() => {
    const rows: Array<{ id: string; courseId?: string | null; dayOfWeek?: number | null; startTime?: string | null; endTime?: string | null; label: string }> = [];
    const seen = new Set<string>();
    const push = (c: any, label: string) => {
      if (!c?.id || seen.has(c.id)) return;
      seen.add(c.id);
      rows.push({ id: c.id, courseId: c.courseId ?? c.course?.id, dayOfWeek: c.dayOfWeek, startTime: c.startTime, endTime: c.endTime, label });
    };
    for (const e of editActiveEnrollments) {
      if (otherEnrollmentRemoveIds.includes(e.id)) continue;
      const classId = e.classId || e.class?.id;
      const inProgramTable = previewCourses.some((p: any) => p.id === classId);
      if (inProgramTable && !selectedCourseIds.includes(classId)) continue;
      push({ ...e.class, id: classId }, e.class?.course?.code ?? e.class?.name ?? 'class');
    }
    for (const p of previewCourses as any[]) {
      if (selectedCourseIds.includes(p.id)) push({ ...p, courseId: p.courseId ?? p.course?.id }, p.course?.code ?? p.name);
    }
    for (const c of pendingExtraClasses) push(c, c.course?.code ?? c.name);
    return rows;
  }, [editActiveEnrollments, otherEnrollmentRemoveIds, previewCourses, selectedCourseIds, pendingExtraClasses]);

  const classPickerStatus = (cls: any) => {
    const enrolledIds = new Set(
      editActiveEnrollments
        .filter((e: any) => !otherEnrollmentRemoveIds.includes(e.id))
        .map((e: any) => e.classId || e.class?.id)
    );
    const inProgramTable = previewCourses.some((p: any) => p.id === cls.id);
    if (pendingExtraClasses.some((c) => c.id === cls.id)) return { state: 'pending' as const, warnings: [] as string[] };
    if (inProgramTable ? selectedCourseIds.includes(cls.id) : enrolledIds.has(cls.id)) {
      return { state: 'enrolled' as const, warnings: [] as string[] };
    }
    const warnings: string[] = [];
    const others = studentPlannedClasses.filter((c) => c.id !== cls.id);
    const sameUnit = others.find((c) => c.courseId && c.courseId === (cls.courseId ?? cls.course?.id));
    if (sameUnit) warnings.push('Already in another class of this course unit');
    const start = toMinutes(cls.startTime);
    const end = toMinutes(cls.endTime);
    if (cls.dayOfWeek != null && start != null && end != null) {
      const clash = others.find((c) => {
        const s = toMinutes(c.startTime);
        const e = toMinutes(c.endTime);
        return c.dayOfWeek === cls.dayOfWeek && s != null && e != null && start < e && s < end;
      });
      if (clash) warnings.push(`Time clash with ${clash.label}`);
    }
    if (typeof cls.capacity === 'number' && typeof cls.enrolledCount === 'number' && cls.enrolledCount >= cls.capacity) {
      warnings.push(`Class is at capacity (${cls.enrolledCount}/${cls.capacity}); it will be raised by 1`);
    }
    return { state: inProgramTable ? ('program' as const) : ('available' as const), warnings };
  };

  const addClassFromPicker = (cls: any) => {
    if (previewCourses.some((p: any) => p.id === cls.id)) {
      // It belongs to the program table above: tick it there instead of duplicating it.
      setSelectedCourseIds((prev) => (prev.includes(cls.id) ? prev : [...prev, cls.id]));
      return;
    }
    const existing = editActiveEnrollments.find((e: any) => (e.classId || e.class?.id) === cls.id);
    if (existing && otherEnrollmentRemoveIds.includes(existing.id)) {
      // Re-adding a class unticked in this session: just keep it.
      setOtherEnrollmentRemoveIds((prev) => prev.filter((id) => id !== existing.id));
      return;
    }
    setPendingExtraClasses((prev) => (prev.some((c) => c.id === cls.id) ? prev : [...prev, cls]));
  };

  useEffect(() => {
    if (editOpen && editingStudent && programs.length > 0 && !editForm.programId && editingStudent.dept) {
      const match = programs.find((p: any) => p.name === editingStudent.dept || (p.name && editingStudent.dept && String(p.name).includes(editingStudent.dept)));
      if (match) {
        setEditForm(f => ({ ...f, programId: match.id }));
      }
    }
  }, [editOpen, editingStudent, programs, editForm.programId]);

  const listStudents = students;

  const openStatusDialog = (rows: StudentRow[]) => {
    setStatusDialogTargets(rows);
    setStatusDialogOpen(true);
  };

  const toggleStudentSelected = (id: string, checked: boolean) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const toggleSelectAllOnPage = (checked: boolean) => {
    if (!checked) {
      setSelectedStudentIds(new Set());
      return;
    }
    setSelectedStudentIds(new Set(listStudents.map((s) => s.id)));
  };

  const allOnPageSelected = listStudents.length > 0 && listStudents.every((s) => selectedStudentIds.has(s.id));

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const [firstName, ...lastNameParts] = addForm.name.split(' ');
      const lastName = lastNameParts.join(' ') || firstName;
      const year = parseInt(addForm.year.replace('Year ', ''));
      const semester = parseInt(addForm.semester);

      const prog = programs.find(p => p.id === addForm.programId);

      if (!prog) {
        toast.error('Please select a school, department and program');
        return;
      }

      const newStudent = await studentService.createStudent({
        firstName,
        lastName,
        email: addForm.email,
        studentNumber: addForm.studentId,
        programId: prog.id,
        program: prog.name,
        programStreamId: addForm.programStreamId || null,
        year,
        semester,
        departmentId: prog.departmentId ?? addForm.departmentId,
        createAccount: true,
        tempPassword: addForm.tempPassword || undefined,
      } as any);
      
      // Handle enrollments if courses are selected
      if (addSelectedCourseIds.length > 0) {
        let enrollmentSuccessCount = 0;
        let enrollmentSkippedCount = 0;
        const enrollmentErrors: string[] = [];

        for (const classId of addSelectedCourseIds) {
        try {
          await enrollmentService.createEnrollment({
              studentId: newStudent.id,
            classId,
            status: 'Active',
          });
            enrollmentSuccessCount++;
        } catch (error: any) {
          if (error?.code === 'ENROLLMENT_ALREADY_EXISTS') {
              enrollmentSkippedCount++;
          } else {
              enrollmentErrors.push(error?.message || 'Failed to enroll in class');
            }
          }
        }

        if (enrollmentSuccessCount > 0 || enrollmentSkippedCount > 0) {
          toast.success(`Student created. Enrollments: ${enrollmentSuccessCount} added${enrollmentSkippedCount > 0 ? `, ${enrollmentSkippedCount} skipped` : ''}`);
        }
        if (enrollmentErrors.length > 0) {
          toast.error(`Some enrollment operations failed: ${enrollmentErrors.slice(0, 3).join(', ')}`);
        }
      }
      
      runQuery(1); // keep the current search and filters
      
      setAddForm({ name: '', email: '', studentId: '', schoolId: schools[0]?.id || '', departmentId: '', programId: '', programStreamId: '', year: 'Year 1', semester: '1', tempPassword: '' });
      setAddPreviewCourses([]);
      setAddSelectedCourseIds([]);
      setAddOpen(false);
      toast.success('Student added successfully');
      const issuedPassword = (newStudent as { temporaryPassword?: string | null }).temporaryPassword;
      if (issuedPassword) {
        setIssuedCredentials([
          { name: addForm.name, login: addForm.email, temporaryPassword: issuedPassword },
        ]);
      }
    } catch (error: any) {
      console.error('Error adding student:', error);
      const errorMessage = error?.message || error?.errors?.[0]?.message || 'Failed to add student';
      toast.error(`Failed to add student: ${errorMessage}`);
    }
  };


  const handleImport = async () => {
    const file = fileInputRef.current?.files?.[0];
    if (!file) { toast.error('Please select a CSV or Excel file.'); return; }
    
    try {
      const scope = importScope.programId ? importScope : undefined;
      const result = await studentService.importStudents(file, importCreateAccounts, scope);
      const resultData = result as {
        imported: number;
        failed: number;
        errors?: string[];
        enrolled?: number;
        enrollmentSkipped?: number;
        enrollmentErrors?: string[];
        credentials?: { studentNumber: string; name: string; email: string; temporaryPassword: string }[];
      };
      if (resultData.credentials?.length) {
        setIssuedCredentials(
          resultData.credentials.map((c) => ({
            name: `${c.name} (${c.studentNumber})`,
            login: c.email,
            temporaryPassword: c.temporaryPassword,
          }))
        );
      }
      const enrolledMsg = (resultData.enrolled ?? 0) > 0 ? `, Enrolled: ${resultData.enrolled}` : '';
      const skippedMsg = (resultData.enrollmentSkipped ?? 0) > 0 ? `, Skipped: ${resultData.enrollmentSkipped}` : '';
      toast.success(`Import completed! Imported: ${resultData.imported}, Failed: ${resultData.failed}${enrolledMsg}${skippedMsg}${resultData.errors && resultData.errors.length > 0 ? `. Errors: ${resultData.errors.slice(0, 3).join(', ')}${resultData.errors.length > 3 ? '...' : ''}` : ''}`);
      if (resultData.enrollmentErrors && resultData.enrollmentErrors.length > 0) {
        toast.warning(`Some enrollment issues: ${resultData.enrollmentErrors.slice(0, 2).join(', ')}${resultData.enrollmentErrors.length > 2 ? '...' : ''}`);
      }
      
      runQuery(1); // keep the current search and filters
      setImportOpen(false);
    } catch (error: any) {
      console.error('Error importing students:', error);
      toast.error(`Failed to import students: ${error?.message || 'Unknown error'}`);
    }
  };

  const studentTemplateCsv = 'name,email,studentId,password\nJohn Doe,john.doe@student.kcu.ac.ug,2100101,\nJane Smith,jane.smith@student.kcu.ac.ug,2100102,';

  const cohortPromotionBadge = cohortScopeSelected ? (
    cohortPromotionLoading ? (
      <Badge variant="outline" className="shrink-0 text-muted-foreground font-normal">
        <Loader2 className="mr-1 h-3 w-3 animate-spin inline" />
        Checking promotion…
      </Badge>
    ) : cohortPromotionStatus?.status === 'promoted' ? (
      <Badge
        variant="outline"
        className="shrink-0 border-[#015F2B] text-[#015F2B] bg-[#015F2B]/5 font-normal"
        title={
          cohortPromotionStatus.activeTermName
            ? `Promoted from Y${cohortPromotionStatus.sourceYear} S${cohortPromotionStatus.sourceSemester} in ${cohortPromotionStatus.activeTermName} (${cohortPromotionStatus.promotedCount} students)`
            : undefined
        }
      >
        Promoted this term
      </Badge>
    ) : cohortPromotionStatus?.status === 'partial' ? (
      <Badge
        variant="outline"
        className="shrink-0 border-amber-600 text-amber-800 bg-amber-50 font-normal"
        title={`${cohortPromotionStatus.promotedCount} promoted · ${cohortPromotionStatus.pendingAtSource} still at Y${cohortPromotionStatus.sourceYear} S${cohortPromotionStatus.sourceSemester}`}
      >
        Partially promoted
      </Badge>
    ) : cohortPromotionStatus?.status === 'pending' ? (
      <Badge
        variant="outline"
        className="shrink-0 text-muted-foreground font-normal"
        title={`${cohortPromotionStatus.pendingAtSource} still at Y${cohortPromotionStatus.sourceYear} S${cohortPromotionStatus.sourceSemester}`}
      >
        Not promoted yet
      </Badge>
    ) : null
  ) : null;

  return (
    <div className="space-y-4">
      <TemporaryCredentialsDialog
        credentials={issuedCredentials}
        onClose={() => setIssuedCredentials([])}
        title={issuedCredentials.length > 1 ? 'Temporary passwords issued' : undefined}
      />
      <div className="flex flex-col gap-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Label className="sr-only">Search</Label>
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search students (name, email, student number)"
              className="pl-8"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
        </div>

          <div className="flex items-center gap-2 flex-wrap justify-end">
            <span className="lg:hidden">{cohortPromotionBadge}</span>
            <Button variant="outline" className="lg:hidden" onClick={() => setMobileFiltersOpen(true)}>
              <Filter className="mr-2 h-4 w-4" /> Filters
            </Button>

            <Button
              variant="outline"
              disabled={selectedStudentIds.size === 0}
              onClick={() =>
                openStatusDialog(listStudents.filter((s) => selectedStudentIds.has(s.id)))
              }
            >
              <UserX className="mr-2 h-4 w-4" />
              Change status ({selectedStudentIds.size || 0})
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline">
                  <MoreHorizontal className="mr-2 h-4 w-4" /> Actions
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={async () => {
                    setExporting(true);
                    try {
                      await studentService.exportStudentsExcel(buildQueryParams(), buildExportFilename());
                      toast.success('Export downloaded');
                    } catch (e: any) {
                      toast.error(e?.message || 'Export failed');
                    } finally {
                      setExporting(false);
                    }
                  }}
                  disabled={exporting}
                >
                  <FileSpreadsheet className="mr-2 h-4 w-4" /> Export (Excel)
                </DropdownMenuItem>
                <DropdownMenuItem onClick={resetStudentFilters} disabled={!hasStudentFiltersApplied}>
                  <Filter className="mr-2 h-4 w-4" /> Reset filters
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setImportOpen(true)}>
                  <Upload className="mr-2 h-4 w-4" /> Import students
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button className="bg-[#015F2B]" onClick={() => setAddOpen(true)}>
              <Plus className="mr-2 h-4 w-4" /> Add Student
            </Button>
        </div>
      </div>

        <div className="hidden lg:flex gap-3 flex-wrap">
          <div className="min-w-[240px]">
            <Label className="sr-only">Program</Label>
            <Combobox
              options={[
                { value: '__all__', label: 'All programs' },
                ...filterPrograms.map((p: any) => ({
                  value: p.id,
                  label: p.code ? `${p.code} — ${p.name}` : p.name,
                })),
              ]}
              value={filters.programId}
              onValueChange={(v) => setFilters((f) => ({ ...f, programId: v || '__all__' }))}
              disabled={filtersLoading}
              placeholder={filtersLoading ? 'Loading programs…' : 'Program (All)'}
              searchPlaceholder="Search programs..."
              emptyText="No program found."
              initialDisplayCount={50}
            />
          </div>

          <div className="min-w-[140px]">
            <Label className="sr-only">Year</Label>
            <Select value={filters.year} onValueChange={(v) => setFilters((f) => ({ ...f, year: v }))}>
              <SelectTrigger><SelectValue placeholder="Year (All)" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All years</SelectItem>
                {/* With a program selected, only that program's years (e.g. BBA: 1–3). */}
                {Array.from({
                  length:
                    (filters.programId !== '__all__'
                      ? Number((filterPrograms.find((p: any) => p.id === filters.programId) as any)?.duration) || 0
                      : 0) || 10,
                }).map((_, i) => (
                  <SelectItem key={i + 1} value={String(i + 1)}>{`Year ${i + 1}`}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-[160px]">
            <Label className="sr-only">Semester</Label>
            <Select value={filters.semester} onValueChange={(v) => setFilters((f) => ({ ...f, semester: v }))}>
              <SelectTrigger><SelectValue placeholder="Semester (All)" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All semesters</SelectItem>
                <SelectItem value="1">Semester 1</SelectItem>
                <SelectItem value="2">Semester 2</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-[150px]">
            <Label className="sr-only">Intake</Label>
            <Select value={filters.intakeType} onValueChange={(v) => setFilters((f) => ({ ...f, intakeType: v }))}>
              <SelectTrigger><SelectValue placeholder="Intake (All)" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">All intakes</SelectItem>
                <SelectItem value="Day">Day</SelectItem>
                <SelectItem value="Evening">Evening</SelectItem>
                <SelectItem value="Weekend">Weekend</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="min-w-[160px]">
            <Label className="sr-only">Status</Label>
            <Select value={filters.status} onValueChange={(v) => setFilters((f) => ({ ...f, status: v }))}>
              <SelectTrigger><SelectValue placeholder="Status (All)" /></SelectTrigger>
              <SelectContent>
              <SelectItem value="__all__">All statuses</SelectItem>
              <SelectItem value="Active">Active</SelectItem>
              <SelectItem value="OnLeave">On leave</SelectItem>
              <SelectItem value="Withdrawn">Withdrawn</SelectItem>
              <SelectItem value="__held_back__">Held back</SelectItem>
              <SelectItem value="Suspended">Suspended</SelectItem>
              <SelectItem value="Completed">Completed</SelectItem>
              <SelectItem value="Inactive">Inactive (legacy)</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <ResetFiltersButton onClick={resetStudentFilters} disabled={!hasStudentFiltersApplied} />

        <span className="hidden lg:contents">{cohortPromotionBadge}</span>
      </div>
    </div>

    <Dialog open={mobileFiltersOpen} onOpenChange={setMobileFiltersOpen}>
        <DialogContent className="w-[96vw] max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Filters</DialogTitle>
            <DialogDescription>Filter students by program, year, semester, intake and status.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 grid-cols-1 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label>Program</Label>
              <Combobox
                className="mt-1"
                options={[
                  { value: '__all__', label: 'All programs' },
                  ...filterPrograms.map((p: any) => ({
                    value: p.id,
                    label: p.code ? `${p.code} — ${p.name}` : p.name,
                  })),
                ]}
                value={filters.programId}
                onValueChange={(v) => setFilters((f) => ({ ...f, programId: v || '__all__' }))}
                disabled={filtersLoading}
                placeholder={filtersLoading ? 'Loading programs…' : 'All programs'}
                searchPlaceholder="Search programs..."
                emptyText="No program found."
                initialDisplayCount={50}
              />
            </div>
            <div>
              <Label>Year</Label>
              <Select value={filters.year} onValueChange={(v) => setFilters((f) => ({ ...f, year: v }))}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="All" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">All years</SelectItem>
                  {Array.from({ length: 10 }).map((_, i) => (
                    <SelectItem key={i + 1} value={String(i + 1)}>{`Year ${i + 1}`}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Semester</Label>
              <Select value={filters.semester} onValueChange={(v) => setFilters((f) => ({ ...f, semester: v }))}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="All" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">All semesters</SelectItem>
                  <SelectItem value="1">Semester 1</SelectItem>
                  <SelectItem value="2">Semester 2</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Intake</Label>
              <Select value={filters.intakeType} onValueChange={(v) => setFilters((f) => ({ ...f, intakeType: v }))}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="All" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">All intakes</SelectItem>
                  <SelectItem value="Day">Day</SelectItem>
                  <SelectItem value="Evening">Evening</SelectItem>
                  <SelectItem value="Weekend">Weekend</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Status</Label>
              <Select value={filters.status} onValueChange={(v) => setFilters((f) => ({ ...f, status: v }))}>
                <SelectTrigger className="mt-1"><SelectValue placeholder="All" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">All statuses</SelectItem>
                  <SelectItem value="Active">Active</SelectItem>
                  <SelectItem value="OnLeave">On leave</SelectItem>
                  <SelectItem value="Withdrawn">Withdrawn</SelectItem>
                  <SelectItem value="__held_back__">Held back</SelectItem>
                  <SelectItem value="Suspended">Suspended</SelectItem>
                  <SelectItem value="Completed">Completed</SelectItem>
                  <SelectItem value="Inactive">Inactive (legacy)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <ResetFiltersButton
              onClick={() => {
                resetStudentFilters();
                setMobileFiltersOpen(false);
              }}
              disabled={!hasStudentFiltersApplied}
            />
            <Button className="bg-[#015F2B]" onClick={() => setMobileFiltersOpen(false)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="rounded-md border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={allOnPageSelected}
                  onCheckedChange={(checked) => toggleSelectAllOnPage(checked === true)}
                  aria-label="Select all students on page"
                />
              </TableHead>
              <TableHead>Student</TableHead>
              <TableHead>ID</TableHead>
              <TableHead>Program</TableHead>
              <TableHead>Year</TableHead>
              <TableHead>Semester</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {listStudents.map((student) => (
              <TableRow key={student.id}>
                <TableCell>
                  <Checkbox
                    checked={selectedStudentIds.has(student.id)}
                    onCheckedChange={(checked) => toggleStudentSelected(student.id, checked === true)}
                    aria-label={`Select ${student.name}`}
                  />
                </TableCell>
                <TableCell className="font-medium">
                  <div className="flex items-center gap-3">
                    <Avatar className="h-8 w-8">
                      <AvatarFallback className="bg-[#015F2B]/10 text-[#015F2B]">{student.name.substring(0,2).toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div>
                      <div className="font-medium text-gray-900">{student.name}</div>
                      <div className="text-xs text-muted-foreground">{student.email}</div>
                    </div>
                  </div>
                </TableCell>
                <TableCell>{student.studentId}</TableCell>
                <TableCell>{student.dept}</TableCell>
                <TableCell>{student.year}</TableCell>
                <TableCell>{student.semester ?? '—'}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant={student.status === 'Active' ? 'default' : 'destructive'}
                      className={studentStatusBadgeClass(student.status) || undefined}
                    >
                      {studentStatusLabel(student.status)}
                    </Badge>
                    {student.holdbackReason ? (
                      <Badge
                        variant="outline"
                        className="border-amber-600 text-amber-800 bg-amber-50"
                        title={student.holdbackReason}
                      >
                        Held back
                      </Badge>
                    ) : null}
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="sm" className="h-8 w-8 p-0"><MoreHorizontal className="h-4 w-4" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuItem onClick={() => {
                        setEditingStudent(student);
                        const studentData = students.find(s => s.id === student.id);
                        const dept = studentData?.departmentId
                          ? departments.find(d => d.id === studentData.departmentId)
                          : departments.find(d => d.name === student.dept);
                        setEditForm({
                          name: student.name,
                          email: student.email,
                          studentId: student.studentId,
                          schoolId: dept?.schoolId ?? '',
                          departmentId: studentData?.departmentId ?? dept?.id ?? '',
                          programId: studentData?.programId ?? '',
                          programStreamId: studentData?.programStreamId ?? '',
                          year: `Year ${student.year}`,
                          semester: String(studentData?.semester ?? 1),
                          newPassword: '',
                          clearHoldback: false,
                        });
                        setEditStudentPasswordVisible(false);
                        setPreviewCourses([]);
                        setSelectedCourseIds([]);
                        setCurrentEnrollments([]);
                        setEditOpen(true);
                      }}><Edit className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => openStatusDialog([student])}>
                        <UserX className="mr-2 h-4 w-4" /> Change status
                      </DropdownMenuItem>
                      <DropdownMenuItem className="text-red-600" onClick={async () => {
                        if (confirm(`Delete student "${student.name}"?`)) {
                          try {
                            await studentService.deleteStudent(student.id);
                            setStudents(prev => prev.filter(s => s.id !== student.id));
                          } catch (error: any) {
                            console.error('Error deleting student:', error);
                            toast.error(`Failed to delete student: ${error?.message || 'Unknown error'}`);
                          }
                        }
                      }}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {studentsTotal > 0 && (
          <div className="flex items-center justify-between border-t px-4 py-2">
            <span className="text-sm text-muted-foreground">
              {studentsTotal} total
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={studentsPage <= 1}
                onClick={() => runQuery(studentsPage - 1)}
              >
                Previous
              </Button>
              <span className="text-sm">
                Page {studentsPage} of {Math.max(1, Math.ceil(studentsTotal / pageSize))}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={studentsPage >= Math.ceil(studentsTotal / pageSize)}
                onClick={() => runQuery(studentsPage + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Add Student Dialog */}
      <Dialog open={addOpen} onOpenChange={(open) => {
        setAddOpen(open);
        if (open && !addForm.schoolId && schools.length > 0) {
          setAddForm(prev => ({ ...prev, schoolId: schools[0].id }));
        }
        if (!open) {
          setAddPreviewCourses([]);
          setAddSelectedCourseIds([]);
        }
      }}>
        <DialogContent className="w-[98vw] max-w-[1600px] max-h-[95vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Student & Manage Enrollment</DialogTitle>
            <DialogDescription>Create a student record and manage course enrollments.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddStudent} className="space-y-6 px-1">
            {/* Personal Information Section */}
            <div className="space-y-4">
              <div className="border-b pb-2">
                <h3 className="text-sm font-semibold text-gray-900">Personal Information</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                <div className="space-y-2 min-w-0">
                  <Label>Full Name</Label>
                  <Input value={addForm.name} onChange={e => setAddForm(f => ({ ...f, name: e.target.value }))} required placeholder="e.g. John Doe" className="w-full" />
                </div>
                <div className="space-y-2 min-w-0">
                <Label>Email</Label>
                  <Input type="email" value={addForm.email} onChange={e => setAddForm(f => ({ ...f, email: e.target.value }))} required placeholder="name@student.kcu.ac.ug" className="w-full" />
              </div>
                <div className="space-y-2 min-w-0">
                  <Label>Registration / Student ID</Label>
                  <Input value={addForm.studentId} onChange={e => setAddForm(f => ({ ...f, studentId: e.target.value }))} required placeholder="e.g. 2100123" className="w-full" />
            </div>
                <div className="space-y-2 min-w-0">
                  <LabelWithInfo info={`Optional. Leave empty and a secure temporary password is generated and shown once after saving. ${PASSWORD_POLICY_SUMMARY} The student must change it at first sign-in.`}>
                    Temporary password (for first login)
                  </LabelWithInfo>
                  <Input type="password" value={addForm.tempPassword} onChange={e => setAddForm(f => ({ ...f, tempPassword: e.target.value }))} placeholder="Leave empty to generate" className="w-full" autoComplete="new-password" />
              </div>
              </div>
            </div>

            {/* Academic Information Section */}
            <div className="space-y-4">
              <div className="border-b pb-2">
                <h3 className="text-sm font-semibold text-gray-900">Academic Information</h3>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                <div className="space-y-2 min-w-0">
                  <Label>School</Label>
                  {departmentsLoading ? (
                    <div className="flex items-center gap-2 text-sm text-gray-500 py-2">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading...
                    </div>
                  ) : (
                    <Select value={addForm.schoolId} onValueChange={v => setAddForm(f => ({ ...f, schoolId: v, departmentId: '', programId: '' }))} required>
                      <SelectTrigger className="w-full truncate"><SelectValue placeholder="Select school" /></SelectTrigger>
                      <SelectContent className="max-h-[300px]">
                        {schools.map((school) => (
                          <SelectItem key={school.id} value={school.id}>
                            {school.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </div>
                <div className="space-y-2 min-w-0">
                  <Label>Department</Label>
                  {departmentsLoading ? (
                    <div className="flex items-center gap-2 text-sm text-gray-500 py-2">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading...
                    </div>
                  ) : (
                    <Select value={addForm.departmentId} onValueChange={v => setAddForm(f => ({ ...f, departmentId: v, programId: '' }))} required>
                      <SelectTrigger className="w-full truncate"><SelectValue placeholder="Select department" /></SelectTrigger>
                      <SelectContent className="max-h-[300px]">
                        {addForm.schoolId ? (
                          departments
                            .filter(d => String(d.schoolId) === String(addForm.schoolId))
                            .map((d) => (
                              <SelectItem key={d.id} value={d.id}>
                                {d.name} {d.code ? `(${d.code})` : ''}
                              </SelectItem>
                            ))
                        ) : (
                          <div className="px-2 py-1.5 text-sm text-gray-500">Select a school first</div>
                        )}
                        {addForm.schoolId && departments.filter(d => String(d.schoolId) === String(addForm.schoolId)).length === 0 && (
                          <div className="px-2 py-1.5 text-sm text-gray-500">No departments in this school</div>
                        )}
                      </SelectContent>
                    </Select>
                  )}
                </div>
                <div className="space-y-2 min-w-0">
                  <Label>Program</Label>
                  {programsLoading ? (
                    <div className="flex items-center gap-2 text-sm text-gray-500 py-2">
                      <Loader2 className="h-4 w-4 animate-spin" /> Loading...
                    </div>
                  ) : (
                    <Select value={addForm.programId} onValueChange={v => setAddForm(f => ({ ...f, programId: v, programStreamId: '' }))} required>
                      <SelectTrigger className="w-full truncate"><SelectValue placeholder="Select program" /></SelectTrigger>
                      <SelectContent className="max-h-[300px]">
                        {addForm.departmentId ? (
                          programs.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name} {p.code ? `(${p.code})` : ''}
                            </SelectItem>
                          ))
                        ) : (
                          <div className="px-2 py-1.5 text-sm text-gray-500">Select a department first</div>
                        )}
                        {addForm.departmentId && programs.length === 0 && !programsLoading && (
                          <div className="px-2 py-1.5 text-sm text-gray-500">No programs in this department</div>
                        )}
                      </SelectContent>
                    </Select>
                  )}
                </div>
                {programStreams.length > 0 ? (
                  <div className="space-y-2 min-w-0">
                    <Label>Specialization</Label>
                    <Select
                      value={addForm.programStreamId || '__none__'}
                      onValueChange={(v) => setAddForm((f) => ({ ...f, programStreamId: v === '__none__' ? '' : v }))}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="None (shared / pre-specialization)" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">None (shared / pre-specialization)</SelectItem>
                        {programStreams.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.name} ({s.code})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}
                <div className="space-y-2 min-w-0">
                <Label>Year</Label>
                <Select value={addForm.year} onValueChange={v => setAddForm(f => ({ ...f, year: v }))}>
                    <SelectTrigger className="w-full"><SelectValue placeholder="Select year" /></SelectTrigger>
                  <SelectContent>
                      {(addForm.programId ? Array.from({ length: Math.max(1, programs.find((p: any) => p.id === addForm.programId)?.duration ?? 4) }, (_, i) => i + 1) : [1, 2, 3, 4]).map((year) => (
                        <SelectItem key={year} value={`Year ${year}`}>
                          Year {year}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                  {addForm.programId && (() => {
                    const selectedProg = programs.find((p: any) => p.id === addForm.programId);
                    const dur = selectedProg?.duration ?? 4;
                  return (
                    <p className="text-xs text-gray-500 mt-1">
                        {selectedProg ? `${selectedProg.name} (${dur}-year program)` : ''}
                    </p>
                  );
                })()}
              </div>
                <div className="space-y-2 min-w-0">
                  <Label>Semester</Label>
                  <Select value={addForm.semester} onValueChange={v => setAddForm(f => ({ ...f, semester: v }))}>
                    <SelectTrigger className="w-full"><SelectValue placeholder="Select semester" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">Semester 1</SelectItem>
                      <SelectItem value="2">Semester 2</SelectItem>
                    </SelectContent>
                  </Select>
            </div>
              </div>
            </div>

            {/* Course Enrollment Section */}
            {addForm.programId && addForm.year && (
              <div className="space-y-4">
                <div className="border-b pb-2 flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-gray-900">Course Enrollment</h3>
                  {addPreviewLoading && <Loader2 className="h-4 w-4 animate-spin text-gray-500" />}
                </div>
                {addPreviewLoading ? (
                  <div className="text-sm text-gray-500 py-8 text-center">Loading available courses...</div>
                ) : addPreviewCourses.length === 0 ? (
                  <div className="text-sm text-gray-500 py-8 text-center border rounded-md bg-gray-50 space-y-1">
                    <p>No classes found for {programs.find((p: any) => p.id === addForm.programId)?.name || 'selected program'} — Year {addForm.year.replace('Year ', '')} — Semester {addForm.semester}.</p>
                    <p className="text-xs">Add courses under this program on the Schools page, then create classes in the Classes tab to enroll students.</p>
                </div>
              ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-gray-600">
                      <span>Select courses to enroll the student in:</span>
                      <span className="font-medium">{addSelectedCourseIds.length} of {addPreviewCourses.length} selected</span>
                    </div>
                    <div className="max-h-[60vh] overflow-y-auto border rounded-md">
                      <div className="overflow-x-visible">
                        <Table className="w-full table-auto">
                          <TableHeader className="sticky top-0 bg-white z-10 border-b">
                            <TableRow>
                              <TableHead className="w-12 px-3"></TableHead>
                              <TableHead className="w-[120px] px-3">Course Code</TableHead>
                              <TableHead className="min-w-[250px] px-3">Course Name</TableHead>
                              <TableHead className="w-[140px] px-3">Class</TableHead>
                              <TableHead className="min-w-[180px] px-3">Lecturer</TableHead>
                              <TableHead className="w-[130px] px-3">Schedule</TableHead>
                              <TableHead className="w-[140px] px-3">Venue</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {addPreviewCourses.map((cls) => {
                              const isCourseOnly = (cls as any).noClass === true;
                              const isChecked = !isCourseOnly && addSelectedCourseIds.includes(cls.id);
                        return (
                                <TableRow key={cls.id} className={isChecked ? 'bg-green-50/50' : ''}>
                                  <TableCell className="px-3">
                                    {isCourseOnly ? (
                                      <span className="text-xs text-muted-foreground">—</span>
                                    ) : (
                                      <Checkbox
                                        checked={isChecked}
                                        onCheckedChange={(checked) => {
                                          if (checked) {
                                            setAddSelectedCourseIds(prev => [...prev, cls.id]);
                                          } else {
                                            setAddSelectedCourseIds(prev => prev.filter(id => id !== cls.id));
                                          }
                                        }}
                                      />
                                    )}
                                  </TableCell>
                                  <TableCell className="font-medium px-3">{cls.course?.code || '—'}</TableCell>
                                  <TableCell className="px-3">
                                    <div className="text-sm break-words">{cls.course?.name || '—'}</div>
                                    {cls.programStream ? (
                                        <span className="ml-0 mt-0.5 inline-block rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                                          {cls.programStream.name} only
                                        </span>
                                      ) : null}
                                    {cls.course && (
                                      <div className="text-xs text-gray-500 mt-0.5">
                                        {cls.course.credits} credit{cls.course.credits !== 1 ? 's' : ''}
                            </div>
                                    )}
                                  </TableCell>
                                  <TableCell className="text-sm px-3 break-words">
                                    {isCourseOnly ? (
                                      <span className="text-amber-600">No class — create in Classes tab</span>
                                    ) : (
                                      cls.name
                                    )}
                                  </TableCell>
                                  <TableCell className="text-sm px-3 break-words">{cls.lecturer?.name || '—'}</TableCell>
                                  <TableCell className="text-sm px-3 whitespace-nowrap">
                                    {cls.dayOfWeek !== null && cls.startTime && cls.endTime ? (
                                      <div>
                                        <div className="font-medium">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][cls.dayOfWeek]}</div>
                                        <div className="text-xs text-gray-500">{cls.startTime} - {cls.endTime}</div>
                          </div>
                                    ) : (
                                      '—'
                                    )}
                                  </TableCell>
                                  <TableCell className="text-sm px-3 break-words">
                                    {cls.venue ? (
                                      <div>
                                        <div>{cls.venue.name}</div>
                                        {cls.venue.code && <div className="text-xs text-gray-500">{cls.venue.code}</div>}
                        </div>
                                    ) : (
                                      '—'
                                    )}
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-gray-500 pt-2 border-t">
                      <span>
                        {addSelectedCourseIds.length > 0 
                          ? `${addSelectedCourseIds.length} class${addSelectedCourseIds.length !== 1 ? 'es' : ''} selected for enrollment`
                          : 'No classes selected'}
                      </span>
                      {(() => {
                        const enrollableIds = addPreviewCourses.filter((c: any) => !c.noClass).map((c: any) => c.id);
                        return (
                          <>
                            {addSelectedCourseIds.length !== enrollableIds.length && enrollableIds.length > 0 && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 text-xs"
                                onClick={() => setAddSelectedCourseIds(enrollableIds)}
                              >
                                Select All
                              </Button>
                            )}
                            {addSelectedCourseIds.length > 0 && (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 text-xs"
                                onClick={() => setAddSelectedCourseIds([])}
                              >
                                Deselect All
                              </Button>
                            )}
                          </>
                        );
                      })()}
            </div>
            </div>
                )}
              </div>
            )}

            <DialogFooter className="flex-col sm:flex-row gap-2">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => {
                  setAddOpen(false);
                  setAddPreviewCourses([]);
                  setAddSelectedCourseIds([]);
                }}
                className="w-full sm:w-auto"
              >
                Cancel
              </Button>
              <Button 
                type="submit" 
                className="bg-[#015F2B] w-full sm:w-auto"
                disabled={addPreviewLoading}
              >
                {addPreviewLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Loading...
                  </>
                ) : (
                  `Add Student${addSelectedCourseIds.length > 0 ? ` & Enroll (${addSelectedCourseIds.length})` : ''}`
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Import Students Dialog */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="w-[98vw] max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Import Students</DialogTitle>
            <DialogDescription>
              Choose the program, year and semester for this list, then upload a CSV/Excel file with columns: <strong>name, email, studentId, password</strong>. All imported students will be created and auto-enrolled into that semester&apos;s courses.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-6">
            <div className="grid grid-cols-1 gap-4">
              <div>
                <Label>Program</Label>
                <Select
                  value={importScope.programId || '__all__'}
                  onValueChange={(v) =>
                    setImportScope(s => ({
                      ...s,
                      programId: v === '__all__' ? '' : v,
                    }))
                  }
                >
                  <SelectTrigger><SelectValue placeholder="Optional: select program" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__all__">All programs (use file columns)</SelectItem>
                    {importPrograms.map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.name} ({p.code})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label>Year</Label>
                  <Select
                    value={String(importScope.year)}
                    onValueChange={(v) => setImportScope(s => ({ ...s, year: parseInt(v, 10) || 1 }))}
                    disabled={!importScope.programId}
                  >
                    <SelectTrigger><SelectValue placeholder="Year" /></SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: 5 }, (_, i) => i + 1).map((y) => (
                        <SelectItem key={y} value={String(y)}>Year {y}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Semester</Label>
                  <Select
                    value={String(importScope.semester)}
                    onValueChange={(v) => setImportScope(s => ({ ...s, semester: parseInt(v, 10) || 1 }))}
                    disabled={!importScope.programId}
                  >
                    <SelectTrigger><SelectValue placeholder="Semester" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">Semester 1</SelectItem>
                      <SelectItem value="2">Semester 2</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <a href={`data:text/csv;charset=utf-8,${encodeURIComponent(studentTemplateCsv)}`} download="students_template.csv" className="flex items-center gap-2 text-sm text-[#015F2B] hover:underline">
                <Download className="h-4 w-4" /> Download CSV template
              </a>
              <span className="text-muted-foreground">or</span>
              <button type="button" onClick={downloadStudentImportTemplateExcel} className="flex items-center gap-2 text-sm text-[#015F2B] hover:underline">
                <Download className="h-4 w-4" /> Download Excel template
              </button>
            </div>
            <div className="space-y-2">
              <Label>Select file (CSV or Excel)</Label>
              <Input ref={fileInputRef} type="file" accept=".csv,.xlsx,.xls" onChange={() => {}} />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox id="import-accounts" checked={importCreateAccounts} onCheckedChange={(c) => setImportCreateAccounts(!!c)} />
              <Label htmlFor="import-accounts">Create login accounts (email + temporary password) for imported students</Label>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportOpen(false)}>Cancel</Button>
            <Button onClick={handleImport} className="bg-[#015F2B]"><Upload className="mr-2 h-4 w-4" /> Import</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Student Dialog */}
      <Dialog open={editOpen} onOpenChange={(open) => {
        setEditOpen(open);
        if (!open) {
          setEditingStudent(null);
          setPreviewCourses([]);
          setSelectedCourseIds([]);
          setCurrentEnrollments([]);
          setEditStudentPasswordVisible(false);
        }
      }}>
        <DialogContent className="w-[98vw] max-w-[1600px] max-h-[95vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Student & Manage Enrollment</DialogTitle>
            <DialogDescription>Update student information and manage course enrollments.</DialogDescription>
          </DialogHeader>
          <form onSubmit={async (e) => {
            e.preventDefault();
            if (!editingStudent) return;
            try {
              const [firstName, ...lastNameParts] = editForm.name.split(' ');
              const lastName = lastNameParts.join(' ') || firstName;
              const year = parseInt(editForm.year.replace('Year ', ''));
              const semester = parseInt(editForm.semester);
              
              const prog = programs.find(p => p.id === editForm.programId);

              if (!prog) {
                toast.error('Please select a school, department and program');
                return;
              }
              
              const newPw = editForm.newPassword.trim();
              await studentService.updateStudent(editingStudent.id, {
                firstName,
                lastName,
                email: editForm.email,
                studentNumber: editForm.studentId,
                programId: prog.id,
                program: prog.name,
                departmentId: prog.departmentId ?? editForm.departmentId,
                programStreamId: editForm.programStreamId || null,
                year,
                semester,
                ...(newPw ? { tempPassword: newPw } : {}),
                ...(editForm.clearHoldback ? { holdbackReason: null } : {}),
              } as any);
              
              // Handle enrollments
              const toRemove = currentEnrollments.filter(cid => !selectedCourseIds.includes(cid));
              const toAdd = selectedCourseIds.filter(cid => !currentEnrollments.includes(cid));

              let enrollmentSuccessCount = 0;
              let enrollmentSkippedCount = 0;
              const enrollmentErrors: string[] = [];

              for (const classId of toAdd) {
                try {
                  await enrollmentService.createEnrollment({
                    studentId: editingStudent.id,
                    classId,
                    status: 'Active',
                  });
                  enrollmentSuccessCount++;
                } catch (error: any) {
                  if (error?.code === 'ENROLLMENT_ALREADY_EXISTS') {
                    enrollmentSkippedCount++;
                  } else {
                    enrollmentErrors.push(error?.message || 'Failed to enroll in class');
                  }
                }
              }

              if (toRemove.length > 0) {
                let studentEnrollmentsList: any[] = [];
                try {
                  const enrollments = await enrollmentService.getStudentEnrollments(editingStudent.id);
                  const enrollmentsData = (enrollments as any)?.data || enrollments;
                  studentEnrollmentsList = Array.isArray(enrollmentsData) ? enrollmentsData : [];
                } catch (error: any) {
                  enrollmentErrors.push(`Failed to load enrollments: ${error?.message || 'Unknown error'}`);
                }
                for (const classId of toRemove) {
                  try {
                    const enrollment = studentEnrollmentsList.find(
                      (e: any) =>
                        (e.classId || e.class?.id) === classId && (e.status ?? 'Active') === 'Active'
                    );
                    if (enrollment?.id) {
                      await enrollmentService.deleteEnrollment(enrollment.id);
                    }
                  } catch (error: any) {
                    console.error('Error removing enrollment:', error);
                    enrollmentErrors.push(`Failed to remove enrollment: ${error?.message || 'Unknown error'}`);
                  }
                }
              }

              // "Other enrollments" the admin unticked (retakes / classes outside the program table).
              const otherToRemove = otherEnrollments.filter((e: any) => otherEnrollmentRemoveIds.includes(e.id));
              for (const enrollment of otherToRemove) {
                try {
                  await enrollmentService.deleteEnrollment(enrollment.id);
                } catch (error: any) {
                  enrollmentErrors.push(`Failed to remove enrollment: ${error?.message || 'Unknown error'}`);
                }
              }
              const removedCount = toRemove.length + otherToRemove.length;

              // Classes added with "+ Add class" (retakes / extra course units).
              let pendingRetakeCount = 0;
              for (const cls of pendingExtraClasses) {
                try {
                  // Enrolling refuses a full class; raise its capacity by one first (same as Classes → Enrollments).
                  if (typeof cls.capacity === 'number' && typeof cls.enrolledCount === 'number' && cls.enrolledCount >= cls.capacity) {
                    await academicService.updateClass(cls.id, { capacity: cls.enrolledCount + 1 } as any);
                  }
                  const created: any = await enrollmentService.createEnrollment({
                    studentId: editingStudent.id,
                    classId: cls.id,
                    status: 'Active',
                    ...(addClassType !== 'auto' ? { enrollmentType: addClassType } : {}),
                    ...(addClassReason.trim() ? { reason: addClassReason.trim() } : {}),
                    ...(addClassOverride ? { overrideRetakeRules: true } : {}),
                  });
                  enrollmentSuccessCount++;
                  if (created?.status === 'Pending') pendingRetakeCount++;
                } catch (error: any) {
                  if (error?.code === 'ENROLLMENT_ALREADY_EXISTS') {
                    enrollmentSkippedCount++;
                  } else {
                    enrollmentErrors.push(`${cls.course?.code ?? cls.name}: ${error?.message || 'Failed to enroll'}`);
                  }
                }
              }

              if (pendingRetakeCount > 0) {
                toast.info(
                  `${pendingRetakeCount} retake(s) sent for approval. They appear on class lists once approved (Reports → Retakers).`
                );
              }
              runQuery(studentsPage); // stay on the same page with the current filters
              
              setEditOpen(false);
              setEditingStudent(null);
              setPreviewCourses([]);
              setSelectedCourseIds([]);
              setCurrentEnrollments([]);
              setEditActiveEnrollments([]);
              setOtherEnrollmentRemoveIds([]);
              setPendingExtraClasses([]);
              setAddClassType('auto');
              setAddClassReason('');
              setAddClassOverride(false);
              setEditStudentPasswordVisible(false);

              if (enrollmentSuccessCount > 0 || enrollmentSkippedCount > 0 || removedCount > 0) {
                toast.success(`Student updated. Enrollments: ${enrollmentSuccessCount} added, ${enrollmentSkippedCount} skipped${removedCount > 0 ? `, ${removedCount} removed` : ''}`);
              } else {
                toast.success('Student updated successfully');
              }
              if (enrollmentErrors.length > 0) {
                toast.error(`Some enrollment operations failed: ${enrollmentErrors.slice(0, 3).join(', ')}`);
              }
            } catch (error: any) {
              console.error('Error updating student:', error);
              toast.error(`Failed to update student: ${error?.message || 'Unknown error'}`);
            }
          }} className="space-y-6">
            <div className="grid gap-6 py-4">
              {/* Personal Information Section */}
              <div className="space-y-4">
                <div className="border-b pb-2">
                  <h3 className="text-sm font-semibold text-gray-900">Personal Information</h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  <div className="space-y-2 min-w-0">
                  <Label>Full Name</Label>
                    <Input value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} required placeholder="e.g. John Doe" className="w-full" />
                </div>
                  <div className="space-y-2 min-w-0">
                  <Label>Email</Label>
                    <Input type="email" value={editForm.email} onChange={e => setEditForm(f => ({ ...f, email: e.target.value }))} required placeholder="name@student.kcu.ac.ug" className="w-full" />
                </div>
                  <div className="space-y-2 min-w-0">
                    <Label>Registration / Student ID</Label>
                    <Input value={editForm.studentId} onChange={e => setEditForm(f => ({ ...f, studentId: e.target.value }))} required placeholder="e.g. 2100123" className="w-full" />
              </div>
                  <div className="space-y-2 min-w-0 sm:col-span-2 xl:col-span-3">
                    <Label>New password (optional)</Label>
                    <div className="relative max-w-md">
                      <Input
                        type={editStudentPasswordVisible ? 'text' : 'password'}
                        className="pr-10 w-full"
                        value={editForm.newPassword}
                        onChange={e => setEditForm(f => ({ ...f, newPassword: e.target.value }))}
                        placeholder="Leave blank to keep current password"
                        autoComplete="new-password"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="absolute right-0 top-0 h-full px-3 py-2 hover:bg-transparent"
                        onClick={() => setEditStudentPasswordVisible(v => !v)}
                        aria-label={editStudentPasswordVisible ? 'Hide password' : 'Show password'}
                      >
                        {editStudentPasswordVisible ? (
                          <EyeOff className="h-4 w-4 text-muted-foreground" />
                        ) : (
                          <Eye className="h-4 w-4 text-muted-foreground" />
                        )}
                      </Button>
                </div>
                  </div>
                  {editingStudent?.holdbackReason ? (
                    <div className="space-y-2 min-w-0 sm:col-span-2 xl:col-span-3 rounded-md border border-amber-200 bg-amber-50/60 p-3">
                      <p className="text-sm text-amber-900">
                        <span className="font-medium">Held back:</span> {editingStudent.holdbackReason}
                      </p>
                      <label className="flex items-center gap-2 text-sm">
                        <Checkbox
                          checked={editForm.clearHoldback}
                          onCheckedChange={(v) =>
                            setEditForm((f) => ({ ...f, clearHoldback: v === true }))
                          }
                        />
                        Clear holdback (allow promote on next run)
                      </label>
                </div>
                  ) : null}
              </div>
              </div>

              {/* Academic Information Section */}
              <div className="space-y-4">
                <div className="border-b pb-2">
                  <h3 className="text-sm font-semibold text-gray-900">Academic Information</h3>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  <div className="space-y-2 min-w-0">
                    <Label>School</Label>
                {departmentsLoading ? (
                      <div className="flex items-center gap-2 text-sm text-gray-500 py-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Loading...
                  </div>
                ) : (
                      <Select value={editForm.schoolId} onValueChange={v => setEditForm(f => ({ ...f, schoolId: v, departmentId: '', programId: '' }))} required>
                        <SelectTrigger className="w-full truncate"><SelectValue placeholder="Select school" /></SelectTrigger>
                    <SelectContent className="max-h-[300px]">
                          {schools.map((school) => (
                            <SelectItem key={school.id} value={school.id}>
                                {school.name}
                                </SelectItem>
                              ))}
                        </SelectContent>
                      </Select>
                    )}
                            </div>
                  <div className="space-y-2 min-w-0">
                    <Label>Department</Label>
                    {departmentsLoading ? (
                      <div className="flex items-center gap-2 text-sm text-gray-500 py-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Loading...
                      </div>
                    ) : (
                      <Select value={editForm.departmentId} onValueChange={v => setEditForm(f => ({ ...f, departmentId: v, programId: '' }))} required>
                        <SelectTrigger className="w-full truncate"><SelectValue placeholder="Select department" /></SelectTrigger>
                        <SelectContent className="max-h-[300px]">
                          {editForm.schoolId ? (
                            departments
                              .filter(d => String(d.schoolId) === String(editForm.schoolId))
                              .map((d) => (
                                <SelectItem key={d.id} value={d.id}>
                                  {d.name} {d.code ? `(${d.code})` : ''}
                          </SelectItem>
                        ))
                          ) : (
                            <div className="px-2 py-1.5 text-sm text-gray-500">Select a school first</div>
                          )}
                          {editForm.schoolId && departments.filter(d => String(d.schoolId) === String(editForm.schoolId)).length === 0 && (
                            <div className="px-2 py-1.5 text-sm text-gray-500">No departments in this school</div>
                      )}
                    </SelectContent>
                  </Select>
                )}
              </div>
                  <div className="space-y-2 min-w-0">
                    <Label>Program</Label>
                    {programsLoading ? (
                      <div className="flex items-center gap-2 text-sm text-gray-500 py-2">
                        <Loader2 className="h-4 w-4 animate-spin" /> Loading...
            </div>
                    ) : (
                      <Select value={editForm.programId} onValueChange={v => setEditForm(f => ({ ...f, programId: v, programStreamId: '' }))} required>
                        <SelectTrigger className="w-full truncate"><SelectValue placeholder="Select program" /></SelectTrigger>
                        <SelectContent className="max-h-[300px]">
                          {editForm.departmentId ? (
                            programs.map((p) => (
                              <SelectItem key={p.id} value={p.id}>
                                {p.name} {p.code ? `(${p.code})` : ''}
                              </SelectItem>
                            ))
                          ) : (
                            <div className="px-2 py-1.5 text-sm text-gray-500">Select a department first</div>
                          )}
                          {editForm.departmentId && programs.length === 0 && !programsLoading && (
                            <div className="px-2 py-1.5 text-sm text-gray-500">No programs in this department</div>
                          )}
                        </SelectContent>
                      </Select>
                    )}
              </div>
                  {programStreams.length > 0 ? (
                    <div className="space-y-2 min-w-0">
                      <Label>Specialization</Label>
                      <Select
                        value={editForm.programStreamId || '__none__'}
                        onValueChange={(v) => setEditForm((f) => ({ ...f, programStreamId: v === '__none__' ? '' : v }))}
                      >
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="None (shared / pre-specialization)" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">None (shared / pre-specialization)</SelectItem>
                          {programStreams.map((s) => (
                            <SelectItem key={s.id} value={s.id}>
                              {s.name} ({s.code})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
          </div>
                  ) : null}
                  <div className="space-y-2 min-w-0">
                  <Label>Year</Label>
                  <Select value={editForm.year} onValueChange={v => setEditForm(f => ({ ...f, year: v }))}>
                      <SelectTrigger className="w-full"><SelectValue placeholder="Select year" /></SelectTrigger>
                    <SelectContent>
                        {(editForm.programId ? Array.from({ length: Math.max(1, programs.find((p: any) => p.id === editForm.programId)?.duration ?? 4) }, (_, i) => i + 1) : [1, 2, 3, 4]).map((year) => (
                          <SelectItem key={year} value={`Year ${year}`}>
                            Year {year}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                    {editForm.programId && (() => {
                      const selectedProg = programs.find((p: any) => p.id === editForm.programId);
                      const dur = selectedProg?.duration ?? 4;
                      return selectedProg ? (
                      <p className="text-xs text-gray-500 mt-1">
                          {selectedProg.name} ({dur}-year program)
                      </p>
                      ) : null;
                  })()}
    </div>
                  <div className="space-y-2 min-w-0">
                    <Label>Semester</Label>
                    <Select value={editForm.semester} onValueChange={v => setEditForm(f => ({ ...f, semester: v }))}>
                      <SelectTrigger className="w-full"><SelectValue placeholder="Select semester" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">Semester 1</SelectItem>
                        <SelectItem value="2">Semester 2</SelectItem>
                      </SelectContent>
                    </Select>
              </div>
                </div>
              </div>

              {/* Course Enrollment Section */}
              {editForm.programId && editForm.year && (
    <div className="space-y-4">
                  <div className="border-b pb-2 flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-gray-900">Course Enrollment</h3>
                    {previewLoading && <Loader2 className="h-4 w-4 animate-spin text-gray-500" />}
            </div>
                  {previewLoading ? (
                    <div className="text-sm text-gray-500 py-8 text-center">Loading available courses...</div>
                  ) : previewCourses.length === 0 ? (
                    <div className="text-sm text-gray-500 py-8 text-center border rounded-md bg-gray-50 space-y-1">
                      <p>No classes found for {programs.find((p: any) => p.id === editForm.programId)?.name || 'selected program'} — Year {editForm.year.replace('Year ', '')} — Semester {editForm.semester}.</p>
                      <p className="text-xs">Add courses under this program on the Schools page, then create classes in the Classes tab to enroll students.</p>
            </div>
                ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between text-xs text-gray-600">
                        <span>Select classes to enroll the student in:</span>
                        <span className="font-medium">{selectedCourseIds.length} of {previewCourses.filter((c: any) => !c.noClass).length} selected</span>
          </div>
                      <div className="max-h-[60vh] overflow-y-auto border rounded-md">
                        <div className="overflow-x-visible">
                          <Table className="w-full table-auto">
                            <TableHeader className="sticky top-0 bg-white z-10 border-b">
                <TableRow>
                                <TableHead className="w-12 px-3"></TableHead>
                                <TableHead className="w-[120px] px-3">Course Code</TableHead>
                                <TableHead className="min-w-[250px] px-3">Course Name</TableHead>
                                <TableHead className="w-[140px] px-3">Class</TableHead>
                                <TableHead className="min-w-[180px] px-3">Lecturer</TableHead>
                                <TableHead className="w-[130px] px-3">Schedule</TableHead>
                                <TableHead className="w-[140px] px-3">Venue</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                              {previewCourses.map((cls) => {
                                const isCourseOnly = (cls as any).noClass === true;
                                const isChecked = !isCourseOnly && selectedCourseIds.includes(cls.id);
                          return (
                                  <TableRow key={cls.id} className={isChecked ? 'bg-green-50/50' : ''}>
                                    <TableCell className="px-3">
                                      {isCourseOnly ? (
                                        <span className="text-xs text-muted-foreground">—</span>
                                      ) : (
                                        <Checkbox
                                          checked={isChecked}
                                          onCheckedChange={(checked) => {
                                            if (checked) {
                                              setSelectedCourseIds(prev => [...prev, cls.id]);
                                            } else {
                                              setSelectedCourseIds(prev => prev.filter(id => id !== cls.id));
                                            }
                                          }}
                                        />
                                      )}
                    </TableCell>
                                    <TableCell className="font-medium px-3">{cls.course?.code || '—'}</TableCell>
                                    <TableCell className="px-3">
                                      <div className="text-sm break-words">{cls.course?.name || '—'}</div>
                                      {cls.programStream ? (
                                        <span className="ml-0 mt-0.5 inline-block rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                                          {cls.programStream.name} only
                                        </span>
                                      ) : null}
                                      {cls.course && (
                                        <div className="text-xs text-gray-500 mt-0.5">
                                          {cls.course.credits} credit{cls.course.credits !== 1 ? 's' : ''}
                              </div>
                                      )}
                                    </TableCell>
                                    <TableCell className="text-sm px-3 break-words">
                                      {isCourseOnly ? (
                                        <span className="text-amber-600">No class — create in Classes tab</span>
                                      ) : (
                                        cls.name
                                      )}
                                    </TableCell>
                                    <TableCell className="text-sm px-3 break-words">{cls.lecturer?.name || '—'}</TableCell>
                                    <TableCell className="text-sm px-3 whitespace-nowrap">
                                      {cls.dayOfWeek !== null && cls.startTime && cls.endTime ? (
                          <div>
                                          <div className="font-medium">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][cls.dayOfWeek]}</div>
                                          <div className="text-xs text-gray-500">{cls.startTime} - {cls.endTime}</div>
                          </div>
                                      ) : (
                                        '—'
                                      )}
                                    </TableCell>
                                    <TableCell className="text-sm px-3 break-words">
                                      {cls.venue ? (
                                        <div>
                                          <div>{cls.venue.name}</div>
                                          {cls.venue.code && <div className="text-xs text-gray-500">{cls.venue.code}</div>}
                        </div>
                                      ) : (
                                        '—'
                                      )}
                      </TableCell>
                    </TableRow>
                                );
                              })}
              </TableBody>
            </Table>
          </div>
              </div>
                      <div className="flex items-center justify-between text-xs text-gray-500 pt-2 border-t">
                        <span>
                          {selectedCourseIds.length > 0 
                            ? `${selectedCourseIds.length} class${selectedCourseIds.length !== 1 ? 'es' : ''} selected for enrollment`
                            : 'No classes selected'}
                        </span>
                        {(() => {
                          const enrollableIds = previewCourses.filter((c: any) => !c.noClass).map((c: any) => c.id);
                          return (
                            <>
                              {selectedCourseIds.length !== enrollableIds.length && enrollableIds.length > 0 && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 text-xs"
                                  onClick={() => setSelectedCourseIds(enrollableIds)}
                                >
                                  Select All
                                </Button>
                              )}
                              {selectedCourseIds.length > 0 && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 text-xs"
                                  onClick={() => setSelectedCourseIds([])}
                                >
                                  Deselect All
                                </Button>
                              )}
                            </>
                          );
                        })()}
              </div>
            </div>
                  )}
              </div>
              )}

              {/* Other enrollments: retakes / classes added from Academic → Classes → Enrollments or "+ Add class" */}
              {!previewLoading && editingStudent && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-2">
                    <div>
                      <h3 className="text-sm font-semibold text-gray-900">
                        Other enrollments ({otherEnrollments.length + pendingExtraClasses.length})
                      </h3>
                      <p className="text-xs text-gray-500 mt-0.5">
                        Classes outside this program, year and semester (such as retakes) and classes of another specialization. Untick a class to unenroll the
                        student, or add a class from any course unit. Changes apply when you save.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant={addClassOpen ? 'secondary' : 'outline'}
                      size="sm"
                      className="h-8"
                      onClick={() => setAddClassOpen((v) => !v)}
                    >
                      <Plus className="mr-1 h-3.5 w-3.5" /> {addClassOpen ? 'Close' : 'Add class'}
                    </Button>
                  </div>

                  {addClassOpen && (
                    <div className="space-y-2 rounded-md border bg-muted/30 p-3">
                      <div className="relative">
                        <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                        <Input
                          autoFocus
                          placeholder="Search active-term classes by course code or name (e.g. NSG 2105, Mental Health)"
                          className="h-9 bg-white pl-8"
                          value={addClassSearch}
                          onChange={(e) => setAddClassSearch(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') e.preventDefault();
                          }}
                        />
                      </div>
                      <div className="flex flex-wrap items-end gap-2">
                        <div className="space-y-1">
                          <Label className="text-xs">Register as</Label>
                          <Select value={addClassType} onValueChange={(v) => setAddClassType(v as 'auto' | 'Retake' | 'Extra')}>
                            <SelectTrigger className="h-8 w-[200px] bg-white text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="auto">Automatic (retake if repeated)</SelectItem>
                              <SelectItem value="Retake">Retake</SelectItem>
                              <SelectItem value="Extra">Extra (elective / special)</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="min-w-[200px] flex-1 space-y-1">
                          <Label className="text-xs">Reason (optional)</Label>
                          <Input
                            className="h-8 bg-white text-xs"
                            placeholder="e.g. Failed in 2025/26 Sem 1"
                            value={addClassReason}
                            onChange={(e) => setAddClassReason(e.target.value)}
                          />
                        </div>
                        <label className="flex items-center gap-2 pb-1 text-xs">
                          <Checkbox checked={addClassOverride} onCheckedChange={(v) => setAddClassOverride(v === true)} />
                          Override retake limits (needs a reason)
                        </label>
                      </div>
                      <div className="max-h-[38vh] overflow-y-auto rounded-md border bg-white">
                        {addClassLoading ? (
                          <div className="py-6 text-center">
                            <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
                          </div>
                        ) : addClassSearch.trim().length < 2 ? (
                          <p className="py-6 text-center text-sm text-muted-foreground">
                            Type at least 2 characters to find a class.
                          </p>
                        ) : addClassResults.length === 0 ? (
                          <p className="py-6 text-center text-sm text-muted-foreground">
                            No active classes in the current term match.
                          </p>
                        ) : (
                          <ul className="divide-y">
                            {addClassResults.map((cls: any) => {
                              const status = classPickerStatus(cls);
                              const cohortIds: string[] = cls.cohortProgramIntakeIds ?? (cls.programIntakeId ? [cls.programIntakeId] : []);
                              const cohorts = cohortIds.map((id) => intakeLabelMap.get(id)).filter(Boolean).join(', ');
                              const lecturerName = cls.lecturer
                                ? `${cls.lecturer.firstName ?? ''} ${cls.lecturer.lastName ?? ''}`.trim()
                                : '';
                              const schedule =
                                cls.dayOfWeek != null && cls.startTime && cls.endTime
                                  ? `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][cls.dayOfWeek]} ${cls.startTime}–${cls.endTime}`
                                  : 'No schedule';
                              return (
                                <li key={cls.id} className="flex flex-wrap items-start justify-between gap-3 px-3 py-2.5">
                                  <div className="min-w-0 flex-1">
                                    <div className="text-sm font-medium">
                                      {cls.course?.code ?? '—'} · {cls.course?.name ?? cls.name}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                      {cls.name}
                                      {cohorts ? ` · ${cohorts}` : ''} · {lecturerName || 'No lecturer'} · {schedule}
                                      {typeof cls.enrolledCount === 'number' ? ` · ${cls.enrolledCount} enrolled` : ''}
                                    </div>
                                    {status.warnings.map((w) => (
                                      <div key={w} className="mt-0.5 flex items-center gap-1 text-xs text-amber-700">
                                        <AlertCircle className="h-3 w-3 shrink-0" /> {w}
                                      </div>
                                    ))}
                                  </div>
                                  <div className="shrink-0">
                                    {status.state === 'enrolled' ? (
                                      <span className="text-xs font-medium text-green-700">Enrolled</span>
                                    ) : status.state === 'pending' ? (
                                      <span className="text-xs font-medium text-green-700">To add</span>
                                    ) : (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-7"
                                        onClick={() => addClassFromPicker(cls)}
                                      >
                                        <Plus className="mr-1 h-3.5 w-3.5" />
                                        {status.state === 'program' ? 'Tick in program list' : 'Add'}
                                      </Button>
                                    )}
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}

                  {otherEnrollments.length + pendingExtraClasses.length === 0 ? (
                    <p className="rounded-md border border-dashed py-4 text-center text-xs text-muted-foreground">
                      No enrollments outside this program, year and semester.
                    </p>
                  ) : (
                  <div className="max-h-[40vh] overflow-y-auto border rounded-md">
                    <Table className="w-full table-auto">
                      <TableHeader className="sticky top-0 bg-white z-10 border-b">
                        <TableRow>
                          <TableHead className="w-12 px-3"></TableHead>
                          <TableHead className="w-[120px] px-3">Course Code</TableHead>
                          <TableHead className="min-w-[220px] px-3">Course Name</TableHead>
                          <TableHead className="w-[140px] px-3">Class</TableHead>
                          <TableHead className="min-w-[160px] px-3">Lecturer</TableHead>
                          <TableHead className="w-[130px] px-3">Schedule</TableHead>
                          <TableHead className="w-[140px] px-3">Venue</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {[
                          ...pendingExtraClasses.map((cls: any) => ({ key: `new-${cls.id}`, pending: true, enrollmentId: null as string | null, cls })),
                          ...otherEnrollments.map((e: any) => ({
                            key: e.id,
                            pending: false,
                            enrollmentId: e.id as string | null,
                            cls: e.class ?? {},
                            enrollmentType: (e.enrollmentType ?? 'Regular') as string,
                            attemptNumber: (e.attemptNumber ?? 1) as number,
                          })),
                        ].map(({ key, pending, enrollmentId, cls, ...rowMeta }) => {
                          const rowType = (rowMeta as any).enrollmentType as string | undefined;
                          const rowAttempt = (rowMeta as any).attemptNumber as number | undefined;
                          // Specialization changed in the form: the old stream's classes of the student's
                          // own program/year/semester are unenrolled by the server on save.
                          const classStream = cls.programStreamId ?? cls.course?.programStreamId ?? null;
                          const originalStream = (editingStudent?.programStreamId ?? null) || null;
                          const newStream = editForm.programStreamId || null;
                          const droppedByStreamChange =
                            !pending &&
                            newStream !== originalStream &&
                            !!classStream &&
                            classStream !== newStream &&
                            cls.course?.programId === editForm.programId &&
                            Number(cls.course?.level) === parseInt(editForm.year.replace('Year ', ''), 10) &&
                            Number(cls.course?.semester) === parseInt(editForm.semester, 10);
                          const keep =
                            !droppedByStreamChange && (pending || !otherEnrollmentRemoveIds.includes(enrollmentId as string));
                          const lecturerName = cls.lecturer
                            ? `${cls.lecturer.firstName ?? ''} ${cls.lecturer.lastName ?? ''}`.trim()
                            : '';
                          return (
                            <TableRow key={key} className={pending ? 'bg-green-50/60' : keep ? 'bg-amber-50/40' : 'opacity-60'}>
                              <TableCell className="px-3">
                                <Checkbox
                                  checked={keep}
                                  disabled={droppedByStreamChange}
                                  aria-label={`Keep enrollment in ${cls.course?.code ?? cls.name ?? 'class'}`}
                                  onCheckedChange={(checked) => {
                                    if (pending) {
                                      if (!checked) setPendingExtraClasses((prev) => prev.filter((c) => c.id !== cls.id));
                                      return;
                                    }
                                    setOtherEnrollmentRemoveIds((prev) =>
                                      checked ? prev.filter((id) => id !== enrollmentId) : [...prev, enrollmentId as string]
                                    );
                                  }}
                                />
                              </TableCell>
                              <TableCell className="font-medium px-3">{cls.course?.code || '—'}</TableCell>
                              <TableCell className="px-3">
                                <div className="text-sm break-words">
                                  {cls.course?.name || '—'}
                                  {!pending && rowType && rowType !== 'Regular' ? (
                                    <span
                                      className={`ml-2 rounded px-1.5 py-0.5 text-[10px] font-medium ${
                                        rowType === 'Retake' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'
                                      }`}
                                    >
                                      {rowType === 'Retake' ? `Retake · attempt ${rowAttempt ?? 2}` : 'Extra'}
                                    </span>
                                  ) : null}
                                </div>
                                {(() => {
                                  const sid = cls.programStreamId ?? cls.course?.programStreamId ?? null;
                                  if (!sid) return null;
                                  const st = programStreams.find((x) => x.id === sid);
                                  const otherStream = sid !== (editForm.programStreamId || null);
                                  return (
                                    <div className={`text-xs mt-0.5 ${otherStream ? 'text-amber-700' : 'text-indigo-700'}`}>
                                      {st ? `${st.name} (${st.code})` : 'Specialization'} class
                                      {otherStream ? " · not the student's specialization" : ''}
                                    </div>
                                  );
                                })()}
                                {pending ? (
                                  <div className="text-xs text-green-700 mt-0.5">To add: enrolled when you save</div>
                                ) : droppedByStreamChange ? (
                                  <div className="text-xs text-red-600 mt-0.5">
                                    Will be unenrolled on save (specialization changed)
                                  </div>
                                ) : !keep ? (
                                  <div className="text-xs text-red-600 mt-0.5">Will be unenrolled on save</div>
                                ) : null}
                              </TableCell>
                              <TableCell className="text-sm px-3 break-words">{cls.name || '—'}</TableCell>
                              <TableCell className="text-sm px-3 break-words">{lecturerName || '—'}</TableCell>
                              <TableCell className="text-sm px-3 whitespace-nowrap">
                                {cls.dayOfWeek != null && cls.startTime && cls.endTime ? (
                                  <div>
                                    <div className="font-medium">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][cls.dayOfWeek]}</div>
                                    <div className="text-xs text-gray-500">{cls.startTime} - {cls.endTime}</div>
                                  </div>
                                ) : (
                                  '—'
                                )}
                              </TableCell>
                              <TableCell className="text-sm px-3 break-words">
                                {cls.venue ? (
                                  <div>
                                    <div>{cls.venue.name}</div>
                                    {cls.venue.code && <div className="text-xs text-gray-500">{cls.venue.code}</div>}
                                  </div>
                                ) : (
                                  '—'
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                  )}
                </div>
              )}
                  </div>
            <DialogFooter className="flex-col sm:flex-row gap-2">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => {
                  setEditOpen(false);
                  setEditingStudent(null);
                  setPreviewCourses([]);
                  setSelectedCourseIds([]);
                  setCurrentEnrollments([]);
                  setEditStudentPasswordVisible(false);
                }}
                className="w-full sm:w-auto"
              >
                Cancel
              </Button>
              <Button 
                type="submit" 
                className="bg-[#015F2B] w-full sm:w-auto"
                disabled={previewLoading}
              >
                {previewLoading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Loading...
                  </>
                ) : (
                  `Save Changes${selectedCourseIds.length > 0 ? ` & Enroll (${selectedCourseIds.length})` : ''}`
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <StudentStatusDialog
        open={statusDialogOpen}
        onOpenChange={setStatusDialogOpen}
        targets={statusDialogTargets.map((s) => ({
                id: s.id,
          name: s.name,
          status: s.status,
          year: s.year,
          semester: s.semester,
        }))}
        onCompleted={() => {
          setSelectedStudentIds(new Set());
          void runQuery(studentsPage);
        }}
      />

    </div>
  );
}

// -----------------------------------------------------------------------------
// SUB-COMPONENT: Lecturers Management Tab (Teaching staff with class assignment)
// -----------------------------------------------------------------------------
const ASSIGN_DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

type AssignClassRow = {
  id: string;
  name: string;
  courseName: string;
  courseCode: string;
  dayOfWeek: number | null;
  startTime: string | null;
  endTime: string | null;
  venueName: string;
  lecturerId: string | null;
  lecturerIds: string[];
  lecturerName: string;
};

type AssignedClassSummaryRow = {
  id: string;
  name: string;
  courseName: string;
  courseCode: string;
  dayOfWeek: number | null;
  startTime: string | null;
  endTime: string | null;
  venueName: string;
  isPrimary: boolean;
};

function mapApiClassToAssignRow(c: any): AssignClassRow {
  const lecturer = c.lecturer;
  const lecturerIds: string[] = Array.isArray(c.lecturerIds)
    ? c.lecturerIds.filter((id: unknown): id is string => typeof id === 'string' && id.length > 0)
    : Array.isArray(c.lecturerPool)
      ? c.lecturerPool
          .map((p: any) => p.lecturerId)
          .filter((id: unknown): id is string => typeof id === 'string' && id.length > 0)
      : typeof c.lecturerId === 'string' && c.lecturerId
        ? [c.lecturerId]
        : [];
  return {
    id: c.id,
    name: c.name ?? '',
    courseName: c.course?.name ?? '',
    courseCode: c.course?.code ?? '',
    dayOfWeek: c.dayOfWeek ?? null,
    startTime: c.startTime ?? null,
    endTime: c.endTime ?? null,
    venueName: c.venue?.name ?? '',
    lecturerId: c.lecturerId ?? null,
    lecturerIds: [...new Set(lecturerIds)],
    lecturerName: lecturer ? `${lecturer.firstName || ''} ${lecturer.lastName || ''}`.trim() || '—' : '—',
  };
}

async function fetchAllClassesForIntake(programIntakeId: string): Promise<AssignClassRow[]> {
  const rows: AssignClassRow[] = [];
  let page = 1;
  const limit = 50;
  while (page <= 100) {
    const res = await academicService.getClasses({ programIntakeId, page, limit });
    const batch = res.data ?? [];
    rows.push(...batch.map(mapApiClassToAssignRow));
    const total = res.total ?? rows.length;
    if (batch.length === 0 || rows.length >= total) break;
    page += 1;
  }
  return rows;
}

function LecturersTab({
  staff,
  classes,
  setClasses,
  staffPage,
  staffTotal,
  pageSize,
  loadStaff,
  loadClasses,
}: {
  staff: StaffRow[];
  classes: ClassRow[];
  setClasses: React.Dispatch<React.SetStateAction<ClassRow[]>>;
  staffPage: number;
  staffTotal: number;
  pageSize: number;
  loadStaff: (page: number, options?: StaffListQuery) => Promise<void>;
  loadClasses: (page: number) => Promise<void>;
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [assignOpen, setAssignOpen] = useState(false);
  const [selectedLecturer, setSelectedLecturer] = useState<StaffRow | null>(null);
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [assignClasses, setAssignClasses] = useState<AssignClassRow[]>([]);
  const [assignClassesLoading, setAssignClassesLoading] = useState(false);
  const [assignSaving, setAssignSaving] = useState(false);
  const [assignClassSearch, setAssignClassSearch] = useState('');
  const [assignedClassesSummary, setAssignedClassesSummary] = useState<AssignedClassSummaryRow[]>([]);
  const [assignedClassesLoading, setAssignedClassesLoading] = useState(false);
  const assignScope = useProgramIntakeScope({ enabled: assignOpen, intakeField: 'type', showSchool: true });
  const [viewingLecturer, setViewingLecturer] = useState<StaffRow | null>(null);
  const [viewAssignedClasses, setViewAssignedClasses] = useState<AssignedClassSummaryRow[]>([]);
  const [viewAssignedClassesLoading, setViewAssignedClassesLoading] = useState(false);
  const [loginLecturer, setLoginLecturer] = useState<StaffRow | null>(null);

  const lecturers = staff;
  const lecturerQuery = (): StaffListQuery => ({ category: 'Academic', search: searchTerm.trim() || undefined });

  useEffect(() => {
    const handleImportComplete = () => {
      void loadStaff(1, lecturerQuery());
    };
    window.addEventListener('timetable-import-complete', handleImportComplete);
    return () => window.removeEventListener('timetable-import-complete', handleImportComplete);
  }, [searchTerm, loadStaff]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadStaff(1, lecturerQuery());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchTerm, loadStaff]);

  const clearAssignLoadedData = () => {
    setAssignClasses([]);
    setSelectedClassIds([]);
  };

  const loadAssignedClassesSummary = async (lecturerId: string) => {
    setAssignedClassesLoading(true);
    try {
      const rows = await staffService.getAssignedClasses(lecturerId);
      setAssignedClassesSummary(rows);
    } catch {
      setAssignedClassesSummary([]);
    } finally {
      setAssignedClassesLoading(false);
    }
  };

  const openAssign = (lecturer: StaffRow) => {
    setSelectedLecturer(lecturer);
    setSelectedClassIds([]);
    setAssignClasses([]);
    setAssignClassSearch('');
    setAssignedClassesSummary([]);
    assignScope.reset();
    setAssignOpen(true);
    void loadAssignedClassesSummary(lecturer.id);
  };

  const openViewLecturer = async (lecturer: StaffRow) => {
    setViewingLecturer(lecturer);
    setViewAssignedClasses([]);
    setViewAssignedClassesLoading(true);
    try {
      setViewAssignedClasses(await staffService.getAssignedClasses(lecturer.id));
    } catch {
      setViewAssignedClasses([]);
    } finally {
      setViewAssignedClassesLoading(false);
    }
  };

  const classHasLecturer = (cls: AssignClassRow, lecturerId: string) =>
    cls.lecturerId === lecturerId || cls.lecturerIds.includes(lecturerId);

  const loadAssignClassesForScope = async () => {
    if (!selectedLecturer) return;
    if (!assignScope.schoolId) {
      toast.error('Select a school first.');
      return;
    }
    if (!assignScope.programId) {
      toast.error('Select a program first.');
      return;
    }
    setAssignClassesLoading(true);
    try {
      const resolved = await assignScope.resolveProgramIntake();
      if (!resolved) {
        setAssignClasses([]);
        setSelectedClassIds([]);
        toast.error('No intake found for this scope. Create it in Timetable Builder first.');
        return;
      }
      const loaded = await fetchAllClassesForIntake(resolved.id);
      setAssignClasses(loaded);
      setSelectedClassIds(loaded.filter((c) => classHasLecturer(c, selectedLecturer.id)).map((c) => c.id));
      if (loaded.length === 0) {
        toast.info('No classes in this intake scope. Add classes in Timetable Builder or Classes tab.');
      }
    } catch (error: any) {
      setAssignClasses([]);
      setSelectedClassIds([]);
      toast.error(error?.message || 'Failed to load classes for this scope.');
    } finally {
      setAssignClassesLoading(false);
    }
  };

  const assignVisibleClasses = assignClasses.filter((c) => {
    if (!assignClassSearch.trim()) return true;
    const q = assignClassSearch.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      c.courseName.toLowerCase().includes(q) ||
      c.courseCode.toLowerCase().includes(q) ||
      c.venueName.toLowerCase().includes(q) ||
      c.lecturerName.toLowerCase().includes(q)
    );
  });

  const allVisibleSelected =
    assignVisibleClasses.length > 0 &&
    assignVisibleClasses.every((c) => selectedClassIds.includes(c.id));

  const toggleSelectAllVisible = (checked: boolean) => {
    if (checked) {
      setSelectedClassIds((prev) => {
        const next = new Set(prev);
        assignVisibleClasses.forEach((c) => next.add(c.id));
        return [...next];
      });
    } else {
      setSelectedClassIds((prev) => prev.filter((id) => !assignVisibleClasses.some((c) => c.id === id)));
    }
  };

  const saveAssignments = async () => {
    if (!selectedLecturer) return;
    if (assignClasses.length === 0) {
      toast.error('Load classes for a school, program, year, and semester first.');
      return; 
    }
    setAssignSaving(true);
    try {
      const lecturerId = selectedLecturer.id;
      const lecturerName = selectedLecturer.name;
      let updated = 0;
      for (const cls of assignClasses) {
        const shouldAssign = selectedClassIds.includes(cls.id);
        const currentlyAssigned = classHasLecturer(cls, lecturerId);
        if (shouldAssign === currentlyAssigned) continue;

        const nextLecturerIds = shouldAssign
          ? [...new Set([...cls.lecturerIds, lecturerId])]
          : cls.lecturerIds.filter((id) => id !== lecturerId);
        const nextPrimary =
          shouldAssign
            ? lecturerId
            : cls.lecturerId === lecturerId
              ? nextLecturerIds[0] ?? null
              : cls.lecturerId && nextLecturerIds.includes(cls.lecturerId)
                ? cls.lecturerId
                : nextLecturerIds[0] ?? null;

        await academicService.updateClass(cls.id, {
          lecturerIds: nextLecturerIds,
          primaryLecturerId: nextPrimary,
          lecturerId: nextPrimary,
        });
        updated += 1;
      }
      setClasses((prev) =>
        prev.map((c) => {
          const scoped = assignClasses.find((a) => a.id === c.id);
          if (!scoped) return c;
          if (selectedClassIds.includes(c.id)) {
            return { ...c, lecturerId, lecturerName };
          }
          if (c.lecturerId === lecturerId) {
            return { ...c, lecturerId: null, lecturerName: '—' };
          }
          return c;
        })
      );
      await loadStaff(staffPage, lecturerQuery());
      await loadClasses(1);
      window.dispatchEvent(new CustomEvent('class-updated'));
      setAssignOpen(false);
      setSelectedLecturer(null);
      setAssignClasses([]);
      setAssignedClassesSummary([]);
      toast.success(
        updated > 0
          ? `Class assignments saved (${updated} updated).`
          : 'No assignment changes were needed.'
      );
    } catch (error: any) {
      toast.error(error?.message || 'Failed to save class assignments.');
    } finally {
      setAssignSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5" />
            Lecturers
          </CardTitle>
          <CardDescription>
            Academic staff and the courses they teach. Admin assigns courses and can change a lecturer&apos;s login
            email and password; HR adds lecturers and edits their other details in Employees.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex justify-between gap-4 mb-4">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search lecturers..." className="pl-8" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
            </div>
          </div>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Lecturer Name</TableHead>
                  <TableHead>Job title</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Classes Assigned</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lecturers.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      No lecturers found. HR adds lecturers in Employees with the Academic staff category.
                    </TableCell>
                  </TableRow>
                ) : (
                  lecturers.map((lecturer) => {
                    const assignedCount = lecturer.assignedClassCount ?? 0;
                    return (
                      <TableRow key={lecturer.id}>
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-3">
                            <Avatar className="h-8 w-8">
                              <AvatarFallback className="bg-green-100 text-green-800">{lecturer.name.substring(0,2).toUpperCase()}</AvatarFallback>
                            </Avatar>
                            <div>
                              <div className="font-medium text-gray-900">{lecturer.name}</div>
                              <div className="text-xs text-muted-foreground">{lecturer.email}</div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>{lecturer.role}</TableCell>
                        <TableCell>{lecturer.dept}</TableCell>
                        <TableCell>
                          <Badge variant={lecturer.status === 'Active' ? 'outline' : 'secondary'} className={lecturer.status==='Active' ? 'text-[#015F2B] border-[#015F2B]/20 bg-[#015F2B]/5' : ''}>{lecturer.status}</Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">{assignedCount} {assignedCount === 1 ? 'class' : 'classes'}</Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="sm" className="h-8 w-8 p-0"><MoreHorizontal className="h-4 w-4" /></Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => void openViewLecturer(lecturer)}>
                                <Eye className="mr-2 h-4 w-4" /> View details
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => openAssign(lecturer)}><BookMarked className="mr-2 h-4 w-4" /> Assign courses</DropdownMenuItem>
                              <DropdownMenuItem
                                disabled={!lecturer.userId}
                                onClick={() => setLoginLecturer(lecturer)}
                              >
                                <KeyRound className="mr-2 h-4 w-4" />
                                {lecturer.userId ? 'Edit login (email, password)' : 'No login yet (HR creates it)'}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
            {staffTotal > 0 && (
              <div className="flex items-center justify-between border-t px-4 py-2">
                <span className="text-sm text-muted-foreground">{staffTotal} total</span>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" disabled={staffPage <= 1} onClick={() => loadStaff(staffPage - 1, lecturerQuery())}>Previous</Button>
                  <span className="text-sm">Page {staffPage} of {Math.max(1, Math.ceil(staffTotal / pageSize))}</span>
                  <Button variant="outline" size="sm" disabled={staffPage >= Math.ceil(staffTotal / pageSize)} onClick={() => loadStaff(staffPage + 1, lecturerQuery())}>Next</Button>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <LecturerLoginDialog
        lecturer={loginLecturer}
        onOpenChange={(open) => !open && setLoginLecturer(null)}
        onSaved={() => void loadStaff(staffPage, lecturerQuery())}
      />

      <Dialog
        open={Boolean(viewingLecturer)}
        onOpenChange={(open) => {
          if (!open) {
            setViewingLecturer(null);
            setViewAssignedClasses([]);
          }
        }}
      >
        <DialogContent className="w-[96vw] max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{viewingLecturer?.name ?? 'Lecturer'}</DialogTitle>
            <DialogDescription>
              Admin can change the login email and password and assign courses. HR edits the other details in
              Employees.
            </DialogDescription>
          </DialogHeader>
          {viewingLecturer && (
            <div className="space-y-5">
              <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                {[
                  ['Staff number', viewingLecturer.staffNumber],
                  ['Email', viewingLecturer.email],
                  ['Phone', viewingLecturer.phone],
                  ['Job title', viewingLecturer.role],
                  ['Academic rank', viewingLecturer.rankLabel],
                  ['Works in', viewingLecturer.placement],
                  ['Supervisor', viewingLecturer.supervisorName],
                  ['Employment type', viewingLecturer.employmentType],
                  ['Status', viewingLecturer.status],
                ].map(([label, value]) => (
                  <div key={label} className="space-y-0.5">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="font-medium break-words">{value || '—'}</dd>
              </div>
                ))}
              </dl>
              <div className="space-y-2">
                <Label>Classes assigned ({viewAssignedClasses.length})</Label>
                {viewAssignedClassesLoading ? (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading assigned classes...
              </div>
                ) : viewAssignedClasses.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No classes assigned to this lecturer.</p>
                ) : (
                  <div className="rounded-md border max-h-48 overflow-auto divide-y">
                    {viewAssignedClasses.map((cls) => (
                      <div key={cls.id} className="px-3 py-2 text-sm">
                        <div className="font-medium">
                          {cls.courseCode ? `${cls.courseCode} · ` : ''}
                          {cls.courseName || cls.name}
            </div>
                        <div className="text-xs text-muted-foreground">
                          {cls.name}
                          {cls.isPrimary ? ' · Primary' : ''}
                </div>
                      </div>
                    ))}
                  </div>
              )}
            </div>
            </div>
          )}
            <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setViewingLecturer(null)}>Close</Button>
            {viewingLecturer?.userId && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  const lecturer = viewingLecturer;
                  setViewingLecturer(null);
                  setLoginLecturer(lecturer);
                }}
              >
                <KeyRound className="mr-2 h-4 w-4" /> Edit login
              </Button>
            )}
            {viewingLecturer && (
              <Button
                type="button"
                className="bg-[#015F2B]"
                onClick={() => {
                  const lecturer = viewingLecturer;
                  setViewingLecturer(null);
                  openAssign(lecturer);
                }}
              >
                <BookMarked className="mr-2 h-4 w-4" /> Assign courses
              </Button>
            )}
            </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={assignOpen} onOpenChange={(open) => !open && setAssignOpen(false)}>
        <DialogContent className="w-[96vw] max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Assign courses
              {selectedLecturer ? ` — ${selectedLecturer.name}` : ''}
            </DialogTitle>
            <DialogDescription>
              Choose a school and program, load its classes, then tick the courses this lecturer teaches. Each row
              is one course taught to one class.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
                <div className="space-y-2">
              <Label>Currently teaching ({assignedClassesSummary.length})</Label>
              {assignedClassesLoading ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading assigned classes...
                </div>
              ) : assignedClassesSummary.length === 0 ? (
                <p className="text-sm text-muted-foreground">No classes assigned yet.</p>
              ) : (
                <div className="rounded-md border max-h-40 overflow-auto divide-y">
                  {assignedClassesSummary.map((cls) => (
                    <div key={cls.id} className="px-3 py-2 text-sm">
                      <div className="font-medium">
                        {cls.courseCode ? `${cls.courseCode} · ` : ''}
                        {cls.courseName || cls.name}
                </div>
                      <div className="text-xs text-muted-foreground">
                        {cls.name}
                        {cls.isPrimary ? ' · Primary' : ''}
              </div>
                  </div>
                  ))}
                </div>
                )}
              </div>
            <ProgramIntakeScopeFilter
              scope={assignScope}
              intakeField="type"
              onFieldChange={clearAssignLoadedData}
              actionButton={{
                label: 'Load classes',
                onClick: loadAssignClassesForScope,
                loading: assignClassesLoading,
                disabled: !assignScope.schoolId || !assignScope.programId,
              }}
            />
            {assignClasses.length > 0 ? (
              <>
                <div className="relative max-w-md">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search loaded classes..."
                    className="pl-8 h-9"
                    value={assignClassSearch}
                    onChange={(e) => setAssignClassSearch(e.target.value)}
                  />
            </div>
                <div className="rounded-md border max-h-[min(50vh,420px)] overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-10">
                          <Checkbox
                            checked={allVisibleSelected}
                            onCheckedChange={(c) => toggleSelectAllVisible(!!c)}
                            aria-label="Select all visible"
                          />
                        </TableHead>
                        <TableHead>Course</TableHead>
                        <TableHead>Class</TableHead>
                        <TableHead>Day</TableHead>
                        <TableHead>Time</TableHead>
                        <TableHead>Venue</TableHead>
                        <TableHead>Current lecturer</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {assignVisibleClasses.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} className="text-center text-muted-foreground py-6">
                            No classes match your search.
                          </TableCell>
                        </TableRow>
                      ) : (
                        assignVisibleClasses.map((cls) => {
                          const timeLabel =
                            cls.startTime || cls.endTime
                              ? `${cls.startTime ?? ''}${cls.startTime && cls.endTime ? ' – ' : ''}${cls.endTime ?? ''}`
                              : '—';
                          const otherLecturer =
                            selectedLecturer &&
                            !classHasLecturer(cls, selectedLecturer.id) &&
                            (cls.lecturerId || cls.lecturerIds.length > 0);
                          return (
                            <TableRow key={cls.id}>
                              <TableCell>
                  <Checkbox 
                    id={`assign-cls-${cls.id}`} 
                    checked={selectedClassIds.includes(cls.id)} 
                    onCheckedChange={(c) => {
                      if (c) {
                                      setSelectedClassIds((prev) => [...prev, cls.id]);
                      } else {
                                      setSelectedClassIds((prev) => prev.filter((id) => id !== cls.id));
                      }
                    }} 
                  />
                              </TableCell>
                              <TableCell>
                                <div className="font-medium text-sm">{cls.courseName || '—'}</div>
                                {cls.courseCode ? (
                                  <div className="text-xs text-muted-foreground font-mono">{cls.courseCode}</div>
                                ) : null}
                              </TableCell>
                              <TableCell className="text-sm">{cls.name}</TableCell>
                              <TableCell className="text-sm">
                                {cls.dayOfWeek !== null && cls.dayOfWeek >= 0 && cls.dayOfWeek <= 6
                                  ? ASSIGN_DAY_NAMES[cls.dayOfWeek]
                                  : '—'}
                              </TableCell>
                              <TableCell className="text-sm whitespace-nowrap">{timeLabel}</TableCell>
                              <TableCell className="text-sm">{cls.venueName || '—'}</TableCell>
                              <TableCell className="text-sm">
                                {otherLecturer ? (
                                  <span className="text-amber-700">{cls.lecturerName}</span>
                                ) : (
                                  cls.lecturerName
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })
                      )}
                    </TableBody>
                  </Table>
                </div>
              </>
            ) : assignClassesLoading ? (
              <div className="flex justify-center py-10">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : null}
            {selectedLecturer && assignClasses.length > 0 ? (
              <WorkloadImpactNote
                staffId={selectedLecturer.id}
                addClassIds={assignClasses
                  .filter((c) => selectedClassIds.includes(c.id) && !classHasLecturer(c, selectedLecturer.id))
                  .map((c) => c.id)}
                removeClassIds={assignClasses
                  .filter((c) => !selectedClassIds.includes(c.id) && classHasLecturer(c, selectedLecturer.id))
                  .map((c) => c.id)}
              />
            ) : null}
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
              setAssignOpen(false);
              setSelectedLecturer(null);
              setSelectedClassIds([]);
                setAssignClasses([]);
                setAssignedClassesSummary([]);
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={() => void saveAssignments()}
              className="bg-[#015F2B]"
              disabled={assignSaving || assignClasses.length === 0}
            >
              {assignSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Save assignments
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// -----------------------------------------------------------------------------
// SUB-COMPONENT: Course/Academic Tab
// -----------------------------------------------------------------------------
type CoursesTabRow = {
  id: string;
  code: string;
  name: string;
  departmentId: string;
  dept?: string;
  programId?: string | null;
  programName?: string;
  lectureHours: number;
  tutorialHours: number;
  practicalHours: number;
  contactHours: number;
  credits: number;
  level: number;
  semester: number;
};
const COURSES_PAGE_SIZE = 20;

function CoursesTab() {
  const [courses, setCourses] = useState<CoursesTabRow[]>([]);
  const [coursesPage, setCoursesPage] = useState(1);
  const [coursesTotal, setCoursesTotal] = useState(0);
  const [depts, setDepts] = useState<Record<string, string>>({});
  const [programs, setPrograms] = useState<Array<{ id: string; name: string; departmentId: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [courseSearchTerm, setCourseSearchTerm] = useState('');
  const didInitCourseSearch = useRef(false);
  const [addCourseOpen, setAddCourseOpen] = useState(false);
  const [editCourseOpen, setEditCourseOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<CoursesTabRow | null>(null);
  const [courseForm, setCourseForm] = useState({
    code: '',
    name: '',
    departmentId: '',
    programId: '',
    programStreamId: '',
    lectureHours: 0,
    tutorialHours: 0,
    practicalHours: 0,
    credits: 0,
    level: 1,
    semester: 1,
    enrollmentPolicy: 'Auto' as 'Auto' | 'Self' | 'StaffOnly',
  });
  const courseFormNche = computeNcheCourseHours(courseForm);
  const courseFormHasHours =
    courseForm.lectureHours > 0 || courseForm.tutorialHours > 0 || courseForm.practicalHours > 0;
  const courseFormDisplayCu = courseFormHasHours ? courseFormNche.creditUnits : courseForm.credits;

  const loadCourses = async (pageNum: number = 1, search?: string) => {
    setLoading(true);
    try {
      const [courseRes, departmentList, programList] = await Promise.all([
        academicService.getCourses({
          page: pageNum,
          limit: COURSES_PAGE_SIZE,
          ...(search && search.trim() ? { search: search.trim() } : {}),
        }),
        academicService.getDepartments(),
        academicService.getPrograms(),
      ]);
      const list = courseRes.data ?? [];
      const deptMap: Record<string, string> = {};
      (Array.isArray(departmentList) ? departmentList : (departmentList as any)?.data ?? []).forEach((d: any) => { deptMap[d.id] = d.name; });
      const progArr = Array.isArray(programList) ? programList : (programList as any)?.data ?? [];
      const progMap: Record<string, string> = {};
      progArr.forEach((p: any) => { progMap[p.id] = p.name; });
      setPrograms(progArr.map((p: any) => ({ id: p.id, name: p.name, departmentId: p.departmentId })));
      setDepts(deptMap);
      setCourses(list.map((c: any) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        departmentId: c.departmentId,
        dept: deptMap[c.departmentId],
        programId: c.programId ?? null,
        programName: c.programId ? progMap[c.programId] : undefined,
        lectureHours: c.lectureHours ?? 0,
        tutorialHours: c.tutorialHours ?? 0,
        practicalHours: c.practicalHours ?? 0,
        contactHours: c.contactHours ?? 0,
        credits: c.credits ?? 0,
        level: c.level ?? 1,
        semester: c.semester ?? 1,
      })));
      setCoursesTotal(courseRes.total ?? 0);
      setCoursesPage(courseRes.page ?? pageNum);
    } catch (error) {
      console.error('Error loading courses:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCourses(coursesPage, courseSearchTerm);
  }, [coursesPage]);

  useEffect(() => {
    const handleImportComplete = () => loadCourses(1, courseSearchTerm);
    window.addEventListener('timetable-import-complete', handleImportComplete);
    return () => window.removeEventListener('timetable-import-complete', handleImportComplete);
  }, []);

  useEffect(() => {
    if (!didInitCourseSearch.current) {
      didInitCourseSearch.current = true;
      return;
    }
    const timer = setTimeout(() => {
      setCoursesPage(1);
      loadCourses(1, courseSearchTerm);
    }, 250);
    return () => clearTimeout(timer);
  }, [courseSearchTerm]);

  const openAddCourse = () => {
    setEditingCourse(null);
    setCourseForm({
      code: '',
      name: '',
      departmentId: Object.keys(depts)[0] ?? '',
      programId: '',
      programStreamId: '',
      lectureHours: 0,
      tutorialHours: 0,
      practicalHours: 0,
      credits: 0,
      level: 1,
      semester: 1,
      enrollmentPolicy: 'Auto',
    });
    setAddCourseOpen(true);
  };

  const openEditCourse = async (course: CoursesTabRow) => {
    setEditingCourse(course);
    let courseData: any = course;
    try {
      const fresh = await academicService.getCourseById(course.id);
      if (fresh) courseData = fresh;
    } catch {
    }
    setCourseForm({ 
      code: courseData.code ?? course.code,
      name: courseData.name ?? course.name,
      departmentId: courseData.departmentId ?? course.departmentId,
      programId: courseData.programId ?? '',
      programStreamId: courseData.programStreamId ?? '',
      lectureHours: courseData.lectureHours ?? course.lectureHours ?? 0,
      tutorialHours: courseData.tutorialHours ?? course.tutorialHours ?? 0,
      practicalHours: courseData.practicalHours ?? course.practicalHours ?? 0,
      credits: courseData.credits ?? course.credits,
      level: courseData.level || 1,
      semester: courseData.semester || 1,
      enrollmentPolicy: (courseData.enrollmentPolicy as 'Auto' | 'Self' | 'StaffOnly') || 'Auto',
    });
    setEditCourseOpen(true);
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    const hourPayload = courseFormHasHours
      ? {
          lectureHours: courseForm.lectureHours,
          tutorialHours: courseForm.tutorialHours,
          practicalHours: courseForm.practicalHours,
          credits: courseFormNche.creditUnits,
        }
      : { credits: courseForm.credits };
    try {
      if (editingCourse) {
        await academicService.updateCourse(editingCourse.id, {
          code: courseForm.code,
          name: courseForm.name,
          departmentId: courseForm.departmentId || undefined,
          programId: courseForm.programId || null,
          programStreamId: courseForm.programId ? courseForm.programStreamId || null : null,
          ...hourPayload,
          level: courseForm.level,
          semester: courseForm.semester,
          enrollmentPolicy: courseForm.enrollmentPolicy,
        });
      } else {
        await academicService.createCourse({
          code: courseForm.code,
          name: courseForm.name,
          departmentId: courseForm.departmentId,
          programId: courseForm.programId || null,
          programStreamId: courseForm.programId ? courseForm.programStreamId || null : null,
          ...hourPayload,
          level: courseForm.level,
          semester: courseForm.semester,
          enrollmentPolicy: courseForm.enrollmentPolicy,
        });
      }
      await loadCourses(coursesPage, courseSearchTerm);
      setAddCourseOpen(false);
      setEditCourseOpen(false);
      setEditingCourse(null);
      window.dispatchEvent(new CustomEvent('course-updated'));
    } catch (error: any) {
      console.error('Error saving course:', error);
      toast.error(`Failed to save course: ${error?.message || 'Unknown error'}`);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search courses..."
            className="pl-8"
            value={courseSearchTerm}
            onChange={(e) => setCourseSearchTerm(e.target.value)}
          />
        </div>
      </div>
      <div className="rounded-md border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Code</TableHead>
              <TableHead>Course Name</TableHead>
              <TableHead>Department</TableHead>
              <TableHead>Credits</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <>
                <TableRow>
                  <TableCell colSpan={5} className="py-6 text-center text-muted-foreground">
                    <div className="inline-flex items-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Loading courses...</span>
                    </div>
                  </TableCell>
                </TableRow>
                {Array.from({ length: 3 }).map((_, idx) => (
                  <TableRow key={`course-loading-${idx}`} className="animate-pulse">
                    <TableCell><div className="h-4 w-20 rounded bg-muted" /></TableCell>
                    <TableCell><div className="h-4 w-48 rounded bg-muted" /></TableCell>
                    <TableCell><div className="h-4 w-36 rounded bg-muted" /></TableCell>
                    <TableCell><div className="h-4 w-10 rounded bg-muted" /></TableCell>
                    <TableCell className="text-right"><div className="ml-auto h-8 w-8 rounded bg-muted" /></TableCell>
                  </TableRow>
                ))}
              </>
            ) : (
              courses.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-8 text-center text-muted-foreground">
                    No courses found.
                  </TableCell>
                </TableRow>
              ) : (
                courses.map((course) => (
                <TableRow key={course.id}>
                  <TableCell className="font-bold">{course.code}</TableCell>
                  <TableCell>{course.name}</TableCell>
                  <TableCell>{course.dept ?? course.departmentId}</TableCell>
                  <TableCell>{course.credits}</TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0"><MoreHorizontal className="h-4 w-4" /></Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => openEditCourse(course)}><Edit className="mr-2 h-4 w-4" /> Edit</DropdownMenuItem>
                        <DropdownMenuItem className="text-red-600" onClick={async () => {
                          if (confirm(`Delete course "${course.name}"?`)) {
                            try {
                              await academicService.deleteCourse(course.id);
                                await loadCourses(coursesPage, courseSearchTerm);
                            } catch (error: any) {
                              console.error('Error deleting course:', error);
                              toast.error(`Failed to delete course: ${error?.message || 'Unknown error'}`);
                            }
                          }
                        }}><Trash2 className="mr-2 h-4 w-4" /> Delete</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))
              )
            )}
          </TableBody>
        </Table>
        {coursesTotal > 0 && (
          <div className="flex items-center justify-between border-t px-4 py-2">
            <span className="text-sm text-muted-foreground">{coursesTotal} total</span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={coursesPage <= 1} onClick={() => setCoursesPage(p => p - 1)}>Previous</Button>
              <span className="text-sm">Page {coursesPage} of {Math.max(1, Math.ceil(coursesTotal / COURSES_PAGE_SIZE))}</span>
              <Button variant="outline" size="sm" disabled={coursesPage >= Math.ceil(coursesTotal / COURSES_PAGE_SIZE)} onClick={() => setCoursesPage(p => p + 1)}>Next</Button>
            </div>
          </div>
        )}
      </div>

      <Dialog open={addCourseOpen} onOpenChange={setAddCourseOpen}>
        <DialogContent className="w-[96vw] max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Course</DialogTitle>
            <DialogDescription>Create a new course and assign it to a department.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveCourse} className="space-y-4">
            <div>
              <Label>Course Code</Label>
              <Input value={courseForm.code} onChange={e => setCourseForm(f => ({ ...f, code: e.target.value }))} placeholder="e.g. CSC3102" required />
            </div>
            <div>
              <Label>Course Name</Label>
              <Input value={courseForm.name} onChange={e => setCourseForm(f => ({ ...f, name: e.target.value }))} placeholder="e.g. Advanced Algorithms" required />
            </div>
            <div>
              <Label>Department</Label>
              <Combobox
                options={Object.entries(depts).map(([id, name]) => ({
                  value: id,
                  label: name as string,
                }))}
                value={courseForm.departmentId}
                onValueChange={(v) => setCourseForm((f) => ({ ...f, departmentId: v, programId: '' }))}
                placeholder="Select department"
                searchPlaceholder="Search departments..."
                emptyText="No department found."
                initialDisplayCount={10}
              />
            </div>
            <div>
              <Label>Program</Label>
              <Select value={courseForm.programId || '__none__'} onValueChange={v => setCourseForm(f => ({ ...f, programId: v === '__none__' ? '' : v }))}>
                <SelectTrigger><SelectValue placeholder={courseForm.departmentId ? 'Select program (optional)' : 'Select department first'} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">No program (Unassigned)</SelectItem>
                  {programs
                    .filter((p) => p.departmentId === courseForm.departmentId)
                    .map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Year</Label>
                <Select value={String(courseForm.level)} onValueChange={v => setCourseForm(f => ({ ...f, level: parseInt(v, 10) }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Year 1</SelectItem>
                    <SelectItem value="2">Year 2</SelectItem>
                    <SelectItem value="3">Year 3</SelectItem>
                    <SelectItem value="4">Year 4</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Semester</Label>
                <Select value={String(courseForm.semester)} onValueChange={v => setCourseForm(f => ({ ...f, semester: parseInt(v, 10) }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Semester 1</SelectItem>
                    <SelectItem value="2">Semester 2</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <CourseStreamSelect
              programId={courseForm.programId || null}
              level={courseForm.level}
              value={courseForm.programStreamId}
              onChange={(v) => setCourseForm((f) => ({ ...f, programStreamId: v }))}
            />
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
                <LabelWithInfo info="Lecture Hours (LH) from the NCHE curriculum. Entered manually.">
                  LH
                </LabelWithInfo>
                <Input
                  type="number"
                  min={0}
                  value={courseForm.lectureHours}
                  onChange={(e) =>
                    setCourseForm((f) => ({ ...f, lectureHours: parseInt(e.target.value, 10) || 0 }))
                  }
                />
              </div>
              <div>
                <LabelWithInfo info="Tutorial Hours (TH). Two tutorial hours count as one contact hour (CH = LH + TH/2 + PH/2).">
                  TH
                </LabelWithInfo>
                <Input
                  type="number"
                  min={0}
                  value={courseForm.tutorialHours}
                  onChange={(e) =>
                    setCourseForm((f) => ({ ...f, tutorialHours: parseInt(e.target.value, 10) || 0 }))
                  }
                />
              </div>
              <div>
                <LabelWithInfo info="Practical Hours (PH), when the curriculum includes labs or practicum. Two practical hours count as one contact hour.">
                  PH
                </LabelWithInfo>
                <Input
                  type="number"
                  min={0}
                  value={courseForm.practicalHours}
                  onChange={(e) =>
                    setCourseForm((f) => ({ ...f, practicalHours: parseInt(e.target.value, 10) || 0 }))
                  }
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <LabelWithInfo info="Contact Hours (CH) = LH + TH/2 + PH/2, per NCHE. Calculated automatically.">
                  CH
                </LabelWithInfo>
                <Input type="number" value={courseFormHasHours ? courseFormNche.contactHours : 0} readOnly className="bg-muted" />
              </div>
              <div>
                <LabelWithInfo info="Credit Units (CU) = CH ÷ 15, per NCHE. Calculated when LH/TH/PH are entered; otherwise the existing credit value is kept for older courses.">
                  CU
                </LabelWithInfo>
                <Input type="number" value={courseFormDisplayCu} readOnly className="bg-muted" />
              </div>
            </div>
            <div>
              <Label>Enrollment policy</Label>
              <Select
                value={courseForm.enrollmentPolicy}
                onValueChange={(v) =>
                  setCourseForm((f) => ({
                    ...f,
                    enrollmentPolicy: v as 'Auto' | 'Self' | 'StaffOnly',
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Auto">Auto (required — system seats)</SelectItem>
                  <SelectItem value="Self">Self (student registration)</SelectItem>
                  <SelectItem value="StaffOnly">Staff only</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddCourseOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-[#015F2B]">Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editCourseOpen} onOpenChange={setEditCourseOpen}>
        <DialogContent className="w-[96vw] max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Course</DialogTitle>
            <DialogDescription>Update course details.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveCourse} className="space-y-4">
            <div>
              <Label>Course Code</Label>
              <Input value={courseForm.code} onChange={e => setCourseForm(f => ({ ...f, code: e.target.value }))} required />
            </div>
            <div>
              <Label>Course Name</Label>
              <Input value={courseForm.name} onChange={e => setCourseForm(f => ({ ...f, name: e.target.value }))} required />
            </div>
            <div>
              <Label>Department</Label>
              <Combobox
                options={Object.entries(depts).map(([id, name]) => ({
                  value: id,
                  label: name as string,
                }))}
                value={courseForm.departmentId}
                onValueChange={(v) => setCourseForm((f) => ({ ...f, departmentId: v, programId: '' }))}
                placeholder="Select department"
                searchPlaceholder="Search departments..."
                emptyText="No department found."
                initialDisplayCount={10}
              />
            </div>
            <div>
              <Label>Program</Label>
              <Select value={courseForm.programId || '__none__'} onValueChange={v => setCourseForm(f => ({ ...f, programId: v === '__none__' ? '' : v }))}>
                <SelectTrigger><SelectValue placeholder={courseForm.departmentId ? 'Select program (optional)' : 'Select department first'} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">No program (Unassigned)</SelectItem>
                  {programs
                    .filter((p) => p.departmentId === courseForm.departmentId)
                    .map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Year</Label>
                <Select value={String(courseForm.level)} onValueChange={v => setCourseForm(f => ({ ...f, level: parseInt(v, 10) }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Year 1</SelectItem>
                    <SelectItem value="2">Year 2</SelectItem>
                    <SelectItem value="3">Year 3</SelectItem>
                    <SelectItem value="4">Year 4</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Semester</Label>
                <Select value={String(courseForm.semester)} onValueChange={v => setCourseForm(f => ({ ...f, semester: parseInt(v, 10) }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Semester 1</SelectItem>
                    <SelectItem value="2">Semester 2</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <CourseStreamSelect
              programId={courseForm.programId || null}
              level={courseForm.level}
              value={courseForm.programStreamId}
              onChange={(v) => setCourseForm((f) => ({ ...f, programStreamId: v }))}
            />
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
                <LabelWithInfo info="Lecture Hours (LH) from the NCHE curriculum. Entered manually.">
                  LH
                </LabelWithInfo>
                <Input
                  type="number"
                  min={0}
                  value={courseForm.lectureHours}
                  onChange={(e) =>
                    setCourseForm((f) => ({ ...f, lectureHours: parseInt(e.target.value, 10) || 0 }))
                  }
                />
              </div>
              <div>
                <LabelWithInfo info="Tutorial Hours (TH). Two tutorial hours count as one contact hour (CH = LH + TH/2 + PH/2).">
                  TH
                </LabelWithInfo>
                <Input
                  type="number"
                  min={0}
                  value={courseForm.tutorialHours}
                  onChange={(e) =>
                    setCourseForm((f) => ({ ...f, tutorialHours: parseInt(e.target.value, 10) || 0 }))
                  }
                />
              </div>
              <div>
                <LabelWithInfo info="Practical Hours (PH), when the curriculum includes labs or practicum. Two practical hours count as one contact hour.">
                  PH
                </LabelWithInfo>
                <Input
                  type="number"
                  min={0}
                  value={courseForm.practicalHours}
                  onChange={(e) =>
                    setCourseForm((f) => ({ ...f, practicalHours: parseInt(e.target.value, 10) || 0 }))
                  }
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <LabelWithInfo info="Contact Hours (CH) = LH + TH/2 + PH/2, per NCHE. Calculated automatically.">
                  CH
                </LabelWithInfo>
                <Input type="number" value={courseFormHasHours ? courseFormNche.contactHours : 0} readOnly className="bg-muted" />
              </div>
              <div>
                <LabelWithInfo info="Credit Units (CU) = CH ÷ 15, per NCHE. Calculated when LH/TH/PH are entered; otherwise the existing credit value is kept for older courses.">
                  CU
                </LabelWithInfo>
                <Input type="number" value={courseFormDisplayCu} readOnly className="bg-muted" />
              </div>
            </div>
            <div>
              <Label>Enrollment policy</Label>
              <Select
                value={courseForm.enrollmentPolicy}
                onValueChange={(v) =>
                  setCourseForm((f) => ({
                    ...f,
                    enrollmentPolicy: v as 'Auto' | 'Self' | 'StaffOnly',
                  }))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Auto">Auto (required — system seats)</SelectItem>
                  <SelectItem value="Self">Self (student registration)</SelectItem>
                  <SelectItem value="StaffOnly">Staff only</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditCourseOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-[#015F2B]">Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// -----------------------------------------------------------------------------
// SUB-COMPONENT: Venues Tab
// -----------------------------------------------------------------------------
function VenuesTab({
  venues,
  setVenues,
  venuesPage,
  venuesTotal,
  pageSize,
  loadVenues,
}: {
  venues: VenueRow[];
  setVenues: React.Dispatch<React.SetStateAction<VenueRow[]>>;
  venuesPage: number;
  venuesTotal: number;
  pageSize: number;
  loadVenues: (page: number) => Promise<void>;
}) {
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editingVenue, setEditingVenue] = useState<VenueRow | null>(null);
  const [form, setForm] = useState({ name: '', code: '', type: 'Lecture Hall', capacity: 50, building: '', floor: '', facilities: '' });

  const openAdd = () => {
    setEditingVenue(null);
    setForm({ name: '', code: '', type: 'Lecture Hall', capacity: 50, building: '', floor: '', facilities: '' });
    setAddOpen(true);
  };

  const openEdit = (venue: VenueRow) => {
    setEditingVenue(venue);
    setForm({ name: venue.name, code: venue.code || '', type: venue.type, capacity: venue.capacity, building: venue.building || '', floor: String(venue.floor || ''), facilities: venue.facilities || '' });
    setEditOpen(true);
  };

  const saveVenue = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingVenue) {
        await academicService.updateVenue(editingVenue.id, {
          name: form.name,
          code: form.code,
          type: form.type as 'Lecture Hall' | 'Laboratory' | 'Seminar Room' | 'Office',
          capacity: form.capacity,
          building: form.building,
          floor: form.floor ? parseInt(form.floor, 10) : undefined,
          facilities: form.facilities ? form.facilities.split(',').map(f => f.trim()) : undefined,
        });
      } else {
        await academicService.createVenue({
          name: form.name,
          code: form.code,
          type: form.type as 'Lecture Hall' | 'Laboratory' | 'Seminar Room' | 'Office',
          capacity: form.capacity,
          building: form.building,
          floor: form.floor ? parseInt(form.floor, 10) : undefined,
          facilities: form.facilities ? form.facilities.split(',').map(f => f.trim()) : undefined,
        });
      }
      await loadVenues(venuesPage);
      setAddOpen(false);
      setEditOpen(false);
    } catch (error) {
      console.error('Error saving venue:', error);
      toast.error('Failed to save venue');
    }
  };

  const deleteVenue = async (id: string) => {
    if (!confirm('Delete this venue?')) return;
    try {
      await academicService.deleteVenue(id);
      await loadVenues(venuesPage);
    } catch (error) {
      console.error('Error deleting venue:', error);
      toast.error('Failed to delete venue');
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Venues & Locations</CardTitle>
            <CardDescription>Manage lecture halls, labs, and offices.</CardDescription>
          </div>
          <Button size="sm" className="bg-[#015F2B]" onClick={openAdd}><Plus className="mr-2 h-4 w-4"/> Add Venue</Button>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Venue Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Capacity</TableHead>
                  <TableHead>Facilities</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {venues.length === 0 ? (
                  <TableRow><TableCell colSpan={5} className="text-center py-10 text-muted-foreground">No venues. Click "Add Venue" to create one.</TableCell></TableRow>
                ) : (
                  venues.map((venue) => (
                    <TableRow key={venue.id}>
                      <TableCell className="font-medium">{venue.name}</TableCell>
                      <TableCell>{venue.type}</TableCell>
                      <TableCell>{venue.capacity}</TableCell>
                      <TableCell>{venue.facilities || '—'}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button variant="ghost" size="sm" onClick={() => openEdit(venue)}><Edit className="h-4 w-4" /></Button>
                          <Button variant="ghost" size="sm" onClick={() => deleteVenue(venue.id)}><Trash2 className="h-4 w-4 text-red-600" /></Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
            {venuesTotal > 0 && (
              <div className="flex items-center justify-between border-t px-4 py-2">
                <span className="text-sm text-muted-foreground">{venuesTotal} total</span>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" disabled={venuesPage <= 1} onClick={() => loadVenues(venuesPage - 1)}>Previous</Button>
                  <span className="text-sm">Page {venuesPage} of {Math.max(1, Math.ceil(venuesTotal / pageSize))}</span>
                  <Button variant="outline" size="sm" disabled={venuesPage >= Math.ceil(venuesTotal / pageSize)} onClick={() => loadVenues(venuesPage + 1)}>Next</Button>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="w-[96vw] max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Venue</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveVenue} className="space-y-4">
            <div>
              <Label>Venue Name</Label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required />
            </div>
            <div>
              <Label>Code</Label>
              <Input value={form.code} onChange={e => setForm(f => ({ ...f, code: e.target.value }))} required />
            </div>
            <div>
              <Label>Type</Label>
              <Select value={form.type} onValueChange={v => setForm(f => ({ ...f, type: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Lecture Hall">Lecture Hall</SelectItem>
                  <SelectItem value="Laboratory">Laboratory</SelectItem>
                  <SelectItem value="Office">Office</SelectItem>
                  <SelectItem value="Seminar Room">Seminar Room</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Capacity</Label>
                <Input type="number" value={form.capacity} onChange={e => setForm(f => ({ ...f, capacity: parseInt(e.target.value, 10) }))} required />
              </div>
              <div>
                <Label>Floor</Label>
                <Input type="number" value={form.floor} onChange={e => setForm(f => ({ ...f, floor: e.target.value }))} />
              </div>
            </div>
            <div>
              <Label>Building</Label>
              <Input value={form.building} onChange={e => setForm(f => ({ ...f, building: e.target.value }))} required />
            </div>
            <div>
              <Label>Facilities</Label>
              <Input value={form.facilities} onChange={e => setForm(f => ({ ...f, facilities: e.target.value }))} placeholder="e.g. Projector, AC" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-[#015F2B]">Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="w-[96vw] max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Venue</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveVenue} className="space-y-4">
            <div>
              <Label>Venue Name</Label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required />
            </div>
            <div>
              <Label>Code</Label>
              <Input value={form.code} onChange={e => setForm(f => ({ ...f, code: e.target.value }))} required />
            </div>
            <div>
              <Label>Type</Label>
              <Select value={form.type} onValueChange={v => setForm(f => ({ ...f, type: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Lecture Hall">Lecture Hall</SelectItem>
                  <SelectItem value="Laboratory">Laboratory</SelectItem>
                  <SelectItem value="Office">Office</SelectItem>
                  <SelectItem value="Seminar Room">Seminar Room</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Capacity</Label>
                <Input type="number" value={form.capacity} onChange={e => setForm(f => ({ ...f, capacity: parseInt(e.target.value, 10) }))} required />
              </div>
              <div>
                <Label>Floor</Label>
                <Input type="number" value={form.floor} onChange={e => setForm(f => ({ ...f, floor: e.target.value }))} />
              </div>
            </div>
            <div>
              <Label>Building</Label>
              <Input value={form.building} onChange={e => setForm(f => ({ ...f, building: e.target.value }))} required />
            </div>
            <div>
              <Label>Facilities</Label>
              <Input value={form.facilities} onChange={e => setForm(f => ({ ...f, facilities: e.target.value }))} placeholder="e.g. Projector, AC" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-[#015F2B]">Update</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// -----------------------------------------------------------------------------
// SUB-COMPONENT: Settings / Config Tab
// -----------------------------------------------------------------------------
function SettingsTab() {
  const { can } = usePermissions();
  const canBackupDb = can('admin.database_backup');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [backups, setBackups] = useState<DatabaseBackupRow[]>([]);
  const [backupsLoading, setBackupsLoading] = useState(false);
  const [backupCreating, setBackupCreating] = useState(false);
  const [backupBusyId, setBackupBusyId] = useState<string | null>(null);
  const [confirmBackupOpen, setConfirmBackupOpen] = useState(false);
  const [form, setForm] = useState({
    geofenceName: 'Main Campus',
    geofenceLat: '0.3476',
    geofenceLng: '32.5825',
    geofenceRadius: '500',
    lateThreshold: '15',
    minAttendance: '75',
    autoMarkAbsent: 'true',
    studentExcellent: '80',
    studentGood: '70',
    studentWarning: '60',
    studentCritical: '50',
    lecturerExcellent: '90',
    lecturerGood: '80',
    lecturerWarning: '70',
    lecturerCritical: '60',
    attendancePresent: '75',
    attendanceAtRisk: '0',
  });

  const loadBackups = useCallback(async () => {
    if (!canBackupDb) {
      setBackups([]);
      return;
    }
    setBackupsLoading(true);
    try {
      setBackups(await adminService.listDatabaseBackups());
    } catch (error: any) {
      toast.error(getApiErrorMessage(error, 'Failed to load database backups'));
    } finally {
      setBackupsLoading(false);
    }
  }, [canBackupDb]);

  useEffect(() => {
    loadSettings();
  }, []);

  useEffect(() => {
    loadBackups();
  }, [loadBackups]);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const data = await adminService.getSettings();
      if (data.Geofence) {
        setForm(f => ({
          ...f,
          geofenceName: data.Geofence['geofence.name'] || f.geofenceName,
          geofenceLat: data.Geofence['geofence.latitude'] || f.geofenceLat,
          geofenceLng: data.Geofence['geofence.longitude'] || f.geofenceLng,
          geofenceRadius: data.Geofence['geofence.radius'] || f.geofenceRadius,
        }));
      }
      if (data.Attendance) {
        setForm(f => ({
          ...f,
          lateThreshold:
            data.Attendance['attendance.lateThreshold'] ||
            data.Attendance['attendance_late_minutes'] ||
            f.lateThreshold,
          minAttendance: data.Attendance['attendance.minAttendance'] || f.minAttendance,
          autoMarkAbsent: data.Attendance['attendance.autoMarkAbsent'] || f.autoMarkAbsent,
        }));
      }
      if (data.Performance) {
        setForm(f => ({
          ...f,
          studentExcellent: data.Performance['thresholds.student.excellent'] || f.studentExcellent,
          studentGood: data.Performance['thresholds.student.good'] || f.studentGood,
          studentWarning: data.Performance['thresholds.student.warning'] || f.studentWarning,
          studentCritical: data.Performance['thresholds.student.critical'] || f.studentCritical,
          lecturerExcellent: data.Performance['thresholds.lecturer.excellent'] || f.lecturerExcellent,
          lecturerGood: data.Performance['thresholds.lecturer.good'] || f.lecturerGood,
          lecturerWarning: data.Performance['thresholds.lecturer.warning'] || f.lecturerWarning,
          lecturerCritical: data.Performance['thresholds.lecturer.critical'] || f.lecturerCritical,
          attendancePresent: data.Performance['thresholds.attendance.present'] || f.attendancePresent,
          attendanceAtRisk: data.Performance['thresholds.attendance.atRisk'] || f.attendanceAtRisk,
        }));
      }
    } catch (error) {
      console.error('Error loading settings:', error);
      toast.error('Failed to load settings');
    } finally {
      setLoading(false);
    }
  };

  const saveGeofence = async () => {
    const lat = Number(form.geofenceLat);
    const lng = Number(form.geofenceLng);
    const radius = Number(form.geofenceRadius);
    if (!form.geofenceName.trim()) {
      toast.error('Campus zone name is required');
      return;
    }
    if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
      toast.error('Latitude must be a number between -90 and 90');
      return;
    }
    if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
      toast.error('Longitude must be a number between -180 and 180');
      return;
    }
    if (!Number.isFinite(radius) || radius <= 0) {
      toast.error('Radius must be a positive number of meters');
      return;
    }

    setSaving(true);
    try {
      await adminService.updateSettings({
        'geofence.name': form.geofenceName.trim(),
        'geofence.latitude': String(lat),
        'geofence.longitude': String(lng),
        'geofence.radius': String(radius),
      });
      await loadSettings();
      toast.success('Geofence settings saved — check-in now uses this zone');
    } catch (error) {
      console.error('Error saving geofence:', error);
      toast.error('Failed to save geofence settings');
    } finally {
      setSaving(false);
    }
  };

  const saveAttendanceRules = async () => {
    const late = Number(form.lateThreshold);
    const minAtt = Number(form.minAttendance);
    if (!Number.isFinite(late) || late < 0) {
      toast.error('Late threshold must be 0 or more minutes');
      return;
    }
    if (!Number.isFinite(minAtt) || minAtt < 0 || minAtt > 100) {
      toast.error('Minimum attendance must be between 0 and 100');
      return;
    }

    setSaving(true);
    try {
      await adminService.updateSettings({
        'attendance.lateThreshold': String(late),
        attendance_late_minutes: String(late),
        'attendance.minAttendance': String(minAtt),
        'attendance.autoMarkAbsent': form.autoMarkAbsent,
      });
      await loadSettings();
      toast.success('Attendance rules saved');
    } catch (error) {
      console.error('Error saving attendance rules:', error);
      toast.error('Failed to save attendance rules');
    } finally {
      setSaving(false);
    }
  };

  const savePerformanceThresholds = async () => {
    const values = [
      form.studentExcellent,
      form.studentGood,
      form.studentWarning,
      form.studentCritical,
      form.lecturerExcellent,
      form.lecturerGood,
      form.lecturerWarning,
      form.lecturerCritical,
      form.attendancePresent,
      form.attendanceAtRisk,
    ].map(Number);
    if (values.some((n) => !Number.isFinite(n) || n < 0 || n > 100)) {
      toast.error('All performance thresholds must be numbers between 0 and 100');
      return;
    }

    setSaving(true);
    try {
      await adminService.updateSettings({
        'thresholds.student.excellent': form.studentExcellent,
        'thresholds.student.good': form.studentGood,
        'thresholds.student.warning': form.studentWarning,
        'thresholds.student.critical': form.studentCritical,
        'thresholds.lecturer.excellent': form.lecturerExcellent,
        'thresholds.lecturer.good': form.lecturerGood,
        'thresholds.lecturer.warning': form.lecturerWarning,
        'thresholds.lecturer.critical': form.lecturerCritical,
        'thresholds.attendance.present': form.attendancePresent,
        'thresholds.attendance.atRisk': form.attendanceAtRisk,
      });
      const { settingsService } = await import('@/services/settings.service');
      settingsService.clearCache();
      await loadSettings();
      toast.success('Performance thresholds saved');
    } catch (error) {
      console.error('Error saving performance thresholds:', error);
      toast.error('Failed to save performance thresholds');
    } finally {
      setSaving(false);
    }
  };

  const radiusLabel = (() => {
    const n = Number(form.geofenceRadius);
    if (!Number.isFinite(n) || n <= 0) return '—';
    return n >= 1000 ? `${(n / 1000).toFixed(1)} km` : `${Math.round(n)} m`;
  })();

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Geofence Configuration</CardTitle>
          <CardDescription>
            Campus boundary used for lecturer and student check-in location verification.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <Label>Campus Zone Name</Label>
                <Input value={form.geofenceName} onChange={e => setForm(f => ({ ...f, geofenceName: e.target.value }))} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Latitude</Label>
                  <Input value={form.geofenceLat} onChange={e => setForm(f => ({ ...f, geofenceLat: e.target.value }))} />
                </div>
                <div className="space-y-2">
                  <Label>Longitude</Label>
                  <Input value={form.geofenceLng} onChange={e => setForm(f => ({ ...f, geofenceLng: e.target.value }))} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Radius (meters)</Label>
                <Input type="number" min={1} value={form.geofenceRadius} onChange={e => setForm(f => ({ ...f, geofenceRadius: e.target.value }))} />
              </div>
              <div className="rounded-md border bg-muted/40 p-3 text-sm space-y-1">
                <div className="flex items-center gap-2 font-medium">
                  <MapPin className="h-4 w-4 text-[#015F2B]" />
                  Active zone
                </div>
                <p className="text-muted-foreground">
                  {form.geofenceName || 'Unnamed'} · {form.geofenceLat}, {form.geofenceLng} · radius {radiusLabel}
                </p>
                <p className="text-xs text-muted-foreground">
                  Presence and student check-in validate against these saved coordinates.
                </p>
              </div>
              <Button className="w-full bg-[#015F2B]" onClick={saveGeofence} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null} Save Zone
              </Button>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Attendance Rules</CardTitle>
          <CardDescription>Configure late policies and thresholds.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label>Late Threshold</Label>
                  <div className="text-sm text-gray-500">Minutes after start time to mark as late</div>
                </div>
                <Input className="w-20" type="number" value={form.lateThreshold} onChange={e => setForm(f => ({ ...f, lateThreshold: e.target.value }))} />
              </div>
              <div className="flex items-center justify-between">
                 <div className="space-y-0.5">
                  <Label>Minimum Attendance</Label>
                  <div className="text-sm text-gray-500">Required % for exam eligibility</div>
                </div>
                <Input className="w-20" type="number" value={form.minAttendance} onChange={e => setForm(f => ({ ...f, minAttendance: e.target.value }))} />
              </div>
              <div className="flex items-center justify-between">
                 <div className="space-y-0.5">
                  <Label>Auto-mark Absent</Label>
                  <div className="text-sm text-gray-500">Mark absent if not checked in by session end</div>
                </div>
                <Switch checked={form.autoMarkAbsent === 'true'} onCheckedChange={v => setForm(f => ({ ...f, autoMarkAbsent: v ? 'true' : 'false' }))} />
              </div>
              <Button variant="outline" className="w-full" onClick={saveAttendanceRules} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null} Update Rules
              </Button>
            </>
          )}
        </CardContent>
      </Card>

      <Card className="md:col-span-2">
        <CardHeader>
          <CardTitle>Performance Thresholds</CardTitle>
          <CardDescription>
            Cut-offs used by oversight dashboards and reports for student and lecturer performance bands.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Student excellent %</Label>
                  <Input type="number" value={form.studentExcellent} onChange={e => setForm(f => ({ ...f, studentExcellent: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Student good %</Label>
                  <Input type="number" value={form.studentGood} onChange={e => setForm(f => ({ ...f, studentGood: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Student warning %</Label>
                  <Input type="number" value={form.studentWarning} onChange={e => setForm(f => ({ ...f, studentWarning: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Student critical %</Label>
                  <Input type="number" value={form.studentCritical} onChange={e => setForm(f => ({ ...f, studentCritical: e.target.value }))} />
                </div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Lecturer excellent %</Label>
                  <Input type="number" value={form.lecturerExcellent} onChange={e => setForm(f => ({ ...f, lecturerExcellent: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Lecturer good %</Label>
                  <Input type="number" value={form.lecturerGood} onChange={e => setForm(f => ({ ...f, lecturerGood: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Lecturer warning %</Label>
                  <Input type="number" value={form.lecturerWarning} onChange={e => setForm(f => ({ ...f, lecturerWarning: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Lecturer critical %</Label>
                  <Input type="number" value={form.lecturerCritical} onChange={e => setForm(f => ({ ...f, lecturerCritical: e.target.value }))} />
                </div>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Attendance present %</Label>
                  <Input type="number" value={form.attendancePresent} onChange={e => setForm(f => ({ ...f, attendancePresent: e.target.value }))} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Attendance at-risk %</Label>
                  <Input type="number" value={form.attendanceAtRisk} onChange={e => setForm(f => ({ ...f, attendanceAtRisk: e.target.value }))} />
                </div>
              </div>
              <Button className="bg-[#015F2B]" onClick={savePerformanceThresholds} disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null} Save thresholds
              </Button>
            </>
          )}
        </CardContent>
      </Card>
      
      <Card className="md:col-span-2">
        <CardHeader>
          <CardTitle>System Maintenance</CardTitle>
          <CardDescription>Database backups and critical system actions.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-4 border-b pb-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <LabelWithInfo info="Creates a full mysqldump of the live ERP database on the API server, then lets you download the .sql file in the browser. Dumps include personal data and credentials hashes — store and share them only through ICT-approved channels. Retention keeps the newest backups only.">
                  Database backup
                </LabelWithInfo>
                <p className="text-sm text-muted-foreground">
                  Full SQL snapshot of the production database used by this environment. Requires the Database backup permission.
                </p>
              </div>
              <Button
                variant="outline"
                className="shrink-0"
                disabled={!canBackupDb || backupCreating}
                onClick={() => setConfirmBackupOpen(true)}
              >
                {backupCreating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Database className="h-4 w-4 mr-2" />}
                Create backup
              </Button>
            </div>
            {!canBackupDb ? (
              <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                Your account can open Settings but does not have <span className="font-medium">admin.database_backup</span>. Ask an Admin to grant Database backup.
              </p>
            ) : backupsLoading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground py-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading backups…
              </div>
            ) : backups.length === 0 ? (
              <p className="text-sm text-muted-foreground">No backups on this server yet. Create one to download a `.sql` file without SSH.</p>
            ) : (
              <div className="rounded-md border overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Created</TableHead>
                      <TableHead>Database</TableHead>
                      <TableHead className="text-right">Size</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {backups.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="whitespace-nowrap text-sm">
                          {new Date(row.createdAt).toLocaleString()}
                        </TableCell>
                        <TableCell className="text-sm">
                          <div className="font-medium">{row.database}</div>
                          <div className="text-xs text-muted-foreground truncate max-w-[240px]" title={row.filename}>
                            {row.filename}
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-sm whitespace-nowrap">
                          {adminService.formatDatabaseBackupSize(row.sizeBytes)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex gap-1">
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={backupBusyId === row.id || backupCreating}
                              onClick={async () => {
                                setBackupBusyId(row.id);
                                try {
                                  await adminService.downloadDatabaseBackup(row.id, row.filename);
                                  toast.success('Backup download started');
                                } catch (error: any) {
                                  toast.error(getApiErrorMessage(error, 'Download failed'));
                                } finally {
                                  setBackupBusyId(null);
                                }
                              }}
                            >
                              {backupBusyId === row.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Download className="h-3.5 w-3.5" />
                              )}
                              <span className="ml-1.5">Download</span>
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-red-600"
                              disabled={backupBusyId === row.id || backupCreating}
                              onClick={async () => {
                                if (!confirm(`Delete backup ${row.filename}? This cannot be undone.`)) return;
                                setBackupBusyId(row.id);
                                try {
                                  await adminService.deleteDatabaseBackup(row.id);
                                  toast.success('Backup deleted');
                                  await loadBackups();
                                } catch (error: any) {
                                  toast.error(getApiErrorMessage(error, 'Delete failed'));
                                } finally {
                                  setBackupBusyId(null);
                                }
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </div>
          <div className="flex items-center justify-between pt-2">
            <div>
              <h4 className="font-medium text-red-600">Danger Zone</h4>
              <p className="text-sm text-gray-500">Reset academic year or archive old data.</p>
            </div>
            <Button
              variant="destructive"
              onClick={() => toast.info('Archive is not available in-app yet.')}
            >
              Archive Data
            </Button>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={confirmBackupOpen} onOpenChange={setConfirmBackupOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Create a full database backup?</AlertDialogTitle>
            <AlertDialogDescription>
              This exports the live database as a `.sql` file on the API server. The file contains confidential student, staff, and account data. Download and store it only on approved secure media. Creating backups is rate-limited.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={backupCreating}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={backupCreating}
              onClick={async (e) => {
                e.preventDefault();
                setBackupCreating(true);
                try {
                  const created = await adminService.createDatabaseBackup();
                  toast.success(`Backup ready (${adminService.formatDatabaseBackupSize(created.sizeBytes)})`);
                  setConfirmBackupOpen(false);
                  await loadBackups();
                  await adminService.downloadDatabaseBackup(created.id, created.filename);
                } catch (error: any) {
                  toast.error(getApiErrorMessage(error, 'Backup failed'));
                } finally {
                  setBackupCreating(false);
                }
              }}
            >
              {backupCreating ? 'Creating…' : 'Create and download'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// -----------------------------------------------------------------------------
// SUB-COMPONENT: Schools / Departments Tab (Moodle-like tree: School → Department → Program → Year/Semester → Courses)
// -----------------------------------------------------------------------------
type SchoolsTabRow = { id: string; name: string; dean: string | null; code?: string; deptCount?: number; studentCount?: number; staffCount?: number };
type LevelRow = { id: string; name: string; schoolId: string };
type DepartmentRow = { id: string; name: string; schoolId: string; levelId: string; head: string | null; headStaffId: string | null; duration?: number };
type ProgramRow = { id: string; name: string; code: string; departmentId: string; duration: number };
type SelectedNode =
  | { type: 'yearSemester'; programId: string; departmentId: string; level: number; semester: number; programName: string; programCode: string }
  | { type: 'unassignedCourses'; departmentId: string; departmentName: string };
function SchoolsTab() {
  const [schools, setSchools] = useState<SchoolsTabRow[]>([]);
  const [levels, setLevels] = useState<LevelRow[]>([]);
  const [departments, setDepartments] = useState<DepartmentRow[]>([]);
  const [staffOptions, setStaffOptions] = useState<{ id: string; label: string }[]>([]);
  const [departmentsBySchool, setDepartmentsBySchool] = useState<Record<string, DepartmentRow[]>>({});
  const [programsByDepartment, setProgramsByDepartment] = useState<Record<string, ProgramRow[]>>({});
  const [expandedSchools, setExpandedSchools] = useState<Set<string>>(new Set());
  const [expandedLevels, setExpandedLevels] = useState<Set<string>>(new Set());
  const [expandedDepartments, setExpandedDepartments] = useState<Set<string>>(new Set());
  const [expandedPrograms, setExpandedPrograms] = useState<Set<string>>(new Set());
  const [expandedProgramYears, setExpandedProgramYears] = useState<Set<string>>(new Set());
  const [deptCountBySchool, setDeptCountBySchool] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [schoolSearchTerm, setSchoolSearchTerm] = useState('');
  const [addSchoolOpen, setAddSchoolOpen] = useState(false);
  const [editSchoolOpen, setEditSchoolOpen] = useState(false);
  const [addLevelOpen, setAddLevelOpen] = useState(false);
  const [editLevelOpen, setEditLevelOpen] = useState(false);
  const [addDeptOpen, setAddDeptOpen] = useState(false);
  const [editDeptOpen, setEditDeptOpen] = useState(false);
  const [addProgramOpen, setAddProgramOpen] = useState(false);
  const [editProgramOpen, setEditProgramOpen] = useState(false);
  const [editingSchool, setEditingSchool] = useState<{ id: string; name: string; dean: string | null; code?: string } | null>(null);
  const [editingLevel, setEditingLevel] = useState<LevelRow | null>(null);
  const [editingDept, setEditingDept] = useState<DepartmentRow | null>(null);
  const [editingProgram, setEditingProgram] = useState<ProgramRow | null>(null);
  const [streamsDialogOpen, setStreamsDialogOpen] = useState(false);
  const [streamsProgram, setStreamsProgram] = useState<ProgramRow | null>(null);
  const [selectedSchoolForDept, setSelectedSchoolForDept] = useState<string>('');
  const [selectedDeptForProgram, setSelectedDeptForProgram] = useState<string>('');
  const [schoolForm, setSchoolForm] = useState({ name: '', dean: '' });
  const [levelForm, setLevelForm] = useState({ name: '', schoolId: '' });
  const [deptForm, setDeptForm] = useState({ name: '', head: '', headStaffId: '', schoolId: '', levelId: '', duration: 4 });
  const [programForm, setProgramForm] = useState({ name: '', code: '', departmentId: '', duration: 4 });
  const [selectedNode, setSelectedNode] = useState<SelectedNode | null>(null);
  // Specialization streams of the selected program (labels for stream-only course units).
  const [nodeStreams, setNodeStreams] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const nodeProgramId = (selectedNode as any)?.programId as string | undefined;
  useEffect(() => {
    if (!nodeProgramId) {
      setNodeStreams([]);
      return;
    }
    let cancelled = false;
    academicService
      .getProgramStreams(nodeProgramId, { includeInactive: true })
      .then((rows) => {
        if (!cancelled) setNodeStreams(rows.map((r) => ({ id: r.id, code: r.code, name: r.name })));
      })
      .catch(() => {
        if (!cancelled) setNodeStreams([]);
      });
    return () => {
      cancelled = true;
    };
  }, [nodeProgramId]);
  const nodeStreamLabel = (id: string) => {
    const st = nodeStreams.find((x) => x.id === id);
    return st ? st.name : 'Specialization';
  };
  const [coursesInNode, setCoursesInNode] = useState<any[]>([]);
  const [coursesInNodeLoading, setCoursesInNodeLoading] = useState(false);
  const [selectedCourseIds, setSelectedCourseIds] = useState<Set<string>>(new Set());
  const [moveTarget, setMoveTarget] = useState<string>('');
  const [moveCoursesLoading, setMoveCoursesLoading] = useState(false);
  const [addCourseOpen, setAddCourseOpen] = useState(false);
  const [addCourseForm, setAddCourseForm] = useState({
    code: '',
    name: '',
    lectureHours: 0,
    tutorialHours: 0,
    practicalHours: 0,
    credits: 3,
    programStreamId: '',
  });
  const [addCourseSaving, setAddCourseSaving] = useState(false);
  const [editingCourse, setEditingCourse] = useState<{
    id: string;
    code: string;
    name: string;
    /** The course unit's own program (a stream can only be set there). */
    programId?: string | null;
    lectureHours: number;
    tutorialHours: number;
    practicalHours: number;
    credits: number;
  } | null>(null);
  const addCourseNche = computeNcheCourseHours(addCourseForm);
  const addCourseHasHours =
    addCourseForm.lectureHours > 0 || addCourseForm.tutorialHours > 0 || addCourseForm.practicalHours > 0;
  const addCourseDisplayCu = addCourseHasHours ? addCourseNche.creditUnits : addCourseForm.credits;
  const [moveTargetOptions, setMoveTargetOptions] = useState<{ value: string; label: string }[]>([]);

  const loadSchools = async () => {
    setLoading(true);
    try {
      const [schoolList, levelsRaw, deptsRaw, staffRaw] = await Promise.all([
        academicService.getSchools(),
        academicService.getLevels(),
        academicService.getDepartments(),
        staffService.getStaff({ page: 1, limit: 500 }),
      ]);
      const list = Array.isArray(schoolList) ? schoolList : (schoolList as any)?.data ?? [];
      const levelList = Array.isArray(levelsRaw) ? levelsRaw : (levelsRaw as any)?.data ?? [];
      const deptList = Array.isArray(deptsRaw) ? deptsRaw : (deptsRaw as any)?.data ?? [];
      const staffList = Array.isArray(staffRaw?.data) ? staffRaw.data : [];
      setStaffOptions(
        staffList.map((s: any) => ({
          id: s.id,
          label: `${s.firstName} ${s.lastName} · ${s.role} (${s.staffNumber})`,
        }))
      );

      const levelById: Record<string, LevelRow> = {};
      const levelsBySchool: Record<string, LevelRow[]> = {};
      levelList.forEach((l: any) => {
      const row: LevelRow = { id: l.id, name: l.name, schoolId: l.schoolId };
        levelById[row.id] = row;
        if (!levelsBySchool[row.schoolId]) levelsBySchool[row.schoolId] = [];
        levelsBySchool[row.schoolId].push(row);
      });

      const deptMap: Record<string, DepartmentRow[]> = {};
      const count: Record<string, number> = {};
      const deptRows: DepartmentRow[] = [];
      deptList.forEach((d: any) => {
        const level = levelById[d.levelId];
        const schoolId = level?.schoolId;
        if (!schoolId) return;
        const row: DepartmentRow = {
          id: d.id,
          name: d.name,
          schoolId,
          levelId: d.levelId,
          head: d.head ?? null,
          headStaffId: d.headStaffId ?? null,
          duration: d.duration ?? 4,
        };
        deptRows.push(row);
        if (!deptMap[schoolId]) deptMap[schoolId] = [];
        deptMap[schoolId].push(row);
        count[schoolId] = (count[schoolId] || 0) + 1;
      });
      
      const withStats = await Promise.all(
        list.map(async (s: any) => {
          const stats = await academicService.getSchoolStats(s.id).catch(() => null);
          return {
            id: s.id,
            name: s.name,
            dean: s.dean ?? null,
            deptCount: count[s.id] ?? 0,
            studentCount: stats?.studentCount,
            staffCount: stats?.staffCount,
          };
        })
      );
      
      setLevels(Object.values(levelById));
      setDepartments(deptRows);
      setDepartmentsBySchool(deptMap);
      setDeptCountBySchool(count);
      setSchools(withStats);

      const programMap: Record<string, ProgramRow[]> = {};
      for (const d of deptList) {
        const progs = await academicService.getPrograms(d.id);
        const arr = Array.isArray(progs) ? progs : (progs as any)?.data ?? [];
        programMap[d.id] = arr.map((p: any) => ({
          id: p.id,
          name: p.name,
          code: p.code,
          departmentId: p.departmentId,
          duration: p.duration ?? 4,
        }));
      }
      setProgramsByDepartment(programMap);
    } catch (error) {
      console.error('Error loading schools:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSchools();
    const handleImportComplete = () => {
      loadSchools();
    };
    window.addEventListener('timetable-import-complete', handleImportComplete);
    return () => window.removeEventListener('timetable-import-complete', handleImportComplete);
  }, []);

  useEffect(() => {
    if (!selectedNode) {
      setCoursesInNode([]);
      return;
    }
    setCoursesInNodeLoading(true);
    if (selectedNode.type === 'unassignedCourses') {
      academicService
        .getCourses({
          departmentId: selectedNode.departmentId,
          unassigned: true,
          limit: 100,
        })
        .then((r) => setCoursesInNode(r.data ?? []))
        .catch(() => setCoursesInNode([]))
        .finally(() => setCoursesInNodeLoading(false));
    } else {
      academicService
        .getCourses({
          programId: selectedNode.programId,
          level: selectedNode.level,
          semester: selectedNode.semester,
          limit: 100,
        })
        .then((r) => setCoursesInNode(r.data ?? []))
        .catch(() => setCoursesInNode([]))
        .finally(() => setCoursesInNodeLoading(false));
    }
  }, [selectedNode]);

  useEffect(() => {
    if (!selectedNode) {
      setMoveTargetOptions([]);
      return;
    }
    const opts: { value: string; label: string }[] = [];
    const deptsToConsider = selectedNode.type === 'unassignedCourses'
      ? departments.filter((d) => d.id === selectedNode.departmentId)
      : departments;

    deptsToConsider.forEach(dept => {
      const progs = programsByDepartment[dept.id] ?? [];
      progs.forEach((prog: ProgramRow) => {
        for (let y = 1; y <= prog.duration; y++) {
          for (let s = 1; s <= 2; s++) {
            if (selectedNode.type === 'yearSemester' && prog.id === selectedNode.programId && y === selectedNode.level && s === selectedNode.semester) continue;
            opts.push({
              value: `${prog.id}|${y}|${s}|${prog.departmentId}`,
              label: `${prog.name} (${prog.code}) — Year ${y} Sem ${s}`,
            });
          }
        }
      });
    });
    setMoveTargetOptions(opts);
    if (opts.length) setMoveTarget(opts[0].value);
  }, [selectedNode, departments, programsByDepartment]);

  const toggleSchool = (schoolId: string) => {
    setExpandedSchools(prev => {
      const next = new Set(prev);
      if (next.has(schoolId)) next.delete(schoolId);
      else next.add(schoolId);
      return next;
    });
  };

  const toggleLevel = (levelId: string) => {
    setExpandedLevels(prev => {
      const next = new Set(prev);
      if (next.has(levelId)) next.delete(levelId);
      else next.add(levelId);
      return next;
    });
  };

  const toggleDepartment = (deptId: string) => {
    setExpandedDepartments(prev => {
      const next = new Set(prev);
      if (next.has(deptId)) next.delete(deptId);
      else next.add(deptId);
      return next;
    });
  };

  const toggleProgram = (programId: string) => {
    setExpandedPrograms(prev => {
      const next = new Set(prev);
      if (next.has(programId)) next.delete(programId);
      else next.add(programId);
      return next;
    });
  };

  const toggleProgramYear = (programId: string, year: number) => {
    const key = `${programId}|${year}`;
    setExpandedProgramYears(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const openAddProgram = (departmentId: string) => {
    setEditingProgram(null);
    setProgramForm({ name: '', code: '', departmentId, duration: 4 });
    setAddProgramOpen(true);
  };

  const openEditProgram = (prog: ProgramRow) => {
    setEditingProgram(prog);
    setProgramForm({ name: prog.name, code: prog.code, departmentId: prog.departmentId, duration: prog.duration });
    setEditProgramOpen(true);
  };

  const handleSaveProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingProgram) {
        await academicService.updateProgram(editingProgram.id, {
          name: programForm.name,
          code: programForm.code,
          departmentId: programForm.departmentId,
          duration: programForm.duration,
        });
      } else {
        await academicService.createProgram({
          name: programForm.name,
          code: programForm.code,
          departmentId: programForm.departmentId,
          duration: programForm.duration,
        });
      }
      await loadSchools();
      setAddProgramOpen(false);
      setEditProgramOpen(false);
      setEditingProgram(null);
      toast.success(`Degree program ${editingProgram ? 'updated' : 'created'} successfully`);
    } catch (error: any) {
      toast.error(error?.message || 'Failed to save program');
    }
  };

  const refreshCoursesInNode = async () => {
    if (!selectedNode) return;
    const r =
      selectedNode.type === 'unassignedCourses'
        ? await academicService.getCourses({ departmentId: selectedNode.departmentId, unassigned: true, limit: 100 })
        : await academicService.getCourses({ programId: selectedNode.programId, level: selectedNode.level, semester: selectedNode.semester, limit: 100 });
    setCoursesInNode(r.data ?? []);
  };

  const emptyAddCourseForm = () => ({
    code: '',
    name: '',
    lectureHours: 0,
    tutorialHours: 0,
    practicalHours: 0,
    credits: 3,
    programStreamId: '',
  });
  /** The stream can be set only on a course unit's own program (not on one linked from another). */
  const nodeCourseStreamProgramId = editingCourse
    ? editingCourse.programId && selectedNode?.type === 'yearSemester' && editingCourse.programId === selectedNode.programId
      ? editingCourse.programId
      : null
    : selectedNode?.type === 'yearSemester'
      ? selectedNode.programId
      : null;

  const handleAddCourseInNode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addCourseForm.code.trim() || !addCourseForm.name.trim()) return;
    const hourPayload = addCourseHasHours
      ? {
          lectureHours: addCourseForm.lectureHours,
          tutorialHours: addCourseForm.tutorialHours,
          practicalHours: addCourseForm.practicalHours,
          credits: addCourseNche.creditUnits,
        }
      : { credits: addCourseForm.credits };
    if (editingCourse) {
      setAddCourseSaving(true);
      try {
        await academicService.updateCourse(editingCourse.id, {
          code: addCourseForm.code.trim(),
          name: addCourseForm.name.trim(),
          ...hourPayload,
          ...(nodeCourseStreamProgramId ? { programStreamId: addCourseForm.programStreamId || null } : {}),
        } as any);
        toast.success('Course updated');
        setAddCourseOpen(false);
        setEditingCourse(null);
        setAddCourseForm(emptyAddCourseForm());
        await refreshCoursesInNode();
      } catch (err: any) {
        toast.error(err?.message || 'Failed to update course');
      } finally {
        setAddCourseSaving(false);
      }
      return;
    }
    if (!selectedNode) return;
    if (selectedNode.type !== 'yearSemester') return;
    setAddCourseSaving(true);
    try {
      const result = await academicService.addCourseToNode({
        code: addCourseForm.code.trim(),
        name: addCourseForm.name.trim(),
        departmentId: selectedNode.departmentId,
        programId: selectedNode.programId,
        year: selectedNode.level,
        semester: selectedNode.semester,
        ...hourPayload,
        programStreamId: addCourseForm.programStreamId || null,
      } as any);
      toast.success(result.linked ? 'Existing course linked to this program' : 'Course created');
      setAddCourseOpen(false);
      setAddCourseForm(emptyAddCourseForm());
      await refreshCoursesInNode();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to create course');
    } finally {
      setAddCourseSaving(false);
    }
  };

  const handleMoveCourses = async () => {
    if (!selectedNode || selectedCourseIds.size === 0 || !moveTarget) return;
    const [programId, levelStr, semesterStr, departmentId] = moveTarget.split('|');
    setMoveCoursesLoading(true);
    try {
      await academicService.moveCourses({
        courseIds: Array.from(selectedCourseIds),
        targetProgramId: programId,
        targetDepartmentId: departmentId,
        targetLevel: parseInt(levelStr, 10),
        targetSemester: parseInt(semesterStr, 10),
      });
      toast.success('Courses moved');
      setSelectedCourseIds(new Set());
      await refreshCoursesInNode();
    } catch (err: any) {
      toast.error(err?.message || 'Failed to move courses');
    } finally {
      setMoveCoursesLoading(false);
    }
  };

  const toggleCourseSelection = (id: string) => {
    setSelectedCourseIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openAddSchool = () => {
    setEditingSchool(null);
    setSchoolForm({ name: '', dean: '' });
    setAddSchoolOpen(true);
  };

  const openAddLevel = (schoolId: string) => {
    setEditingLevel(null);
    setLevelForm({ name: '', schoolId });
    setAddLevelOpen(true);
  };

  const openEditSchool = (school: { id: string; name: string; dean: string | null; code?: string }) => {
    setEditingSchool(school);
    setSchoolForm({ name: school.name, dean: school.dean || '' });
    setEditSchoolOpen(true);
  };

  const openEditLevel = (level: LevelRow) => {
    setEditingLevel(level);
    setLevelForm({ name: level.name, schoolId: level.schoolId });
    setEditLevelOpen(true);
  };

  const openAddDept = (schoolId: string, levelId?: string) => {
    setEditingDept(null);
    setSelectedSchoolForDept(schoolId);
    const targetLevel = levelId
      ? levels.find(l => l.id === levelId)
      : levels.find(l => l.schoolId === schoolId);
    setDeptForm({ name: '', head: '', headStaffId: '', schoolId, levelId: targetLevel?.id ?? '', duration: 4 });
    setAddDeptOpen(true);
  };

  const openEditDept = (dept: DepartmentRow) => {
    setEditingDept(dept);
    setDeptForm({
      name: dept.name,
      head: dept.head || '',
      headStaffId: dept.headStaffId || '',
      schoolId: dept.schoolId,
      levelId: dept.levelId,
      duration: dept.duration || 4,
    });
    setEditDeptOpen(true);
  };

  const handleSaveSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingSchool) {
        await academicService.updateSchool(editingSchool.id, {
          name: schoolForm.name,
        });
      } else {
        await academicService.createSchool({
          name: schoolForm.name,
          code: schoolForm.name,
        });
      }
      await loadSchools();
      setAddSchoolOpen(false);
      setEditSchoolOpen(false);
      setEditingSchool(null);
      toast.success(`School ${editingSchool ? 'updated' : 'created'} successfully`);
      window.dispatchEvent(new CustomEvent('school-updated'));
    } catch (error: any) {
      console.error('Error saving school:', error);
      toast.error(`Failed to save school: ${error?.message || 'Unknown error'}`);
    }
  };

  const handleSaveLevel = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingLevel) {
        await academicService.updateLevel(editingLevel.id, {
          name: levelForm.name,
          schoolId: levelForm.schoolId,
        });
      } else {
        await academicService.createLevel({
          name: levelForm.name,
          code: levelForm.name,
          schoolId: levelForm.schoolId,
        });
      }
      await loadSchools();
      setAddLevelOpen(false);
      setEditLevelOpen(false);
      setEditingLevel(null);
      toast.success(`Level ${editingLevel ? 'updated' : 'created'} successfully`);
    } catch (error: any) {
      toast.error(error?.message || 'Failed to save level');
    }
  };

  const handleSaveDept = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingDept) {
        await academicService.updateDepartment(editingDept.id, {
          name: deptForm.name,
          levelId: deptForm.levelId,
          headStaffId: deptForm.headStaffId || null,
          duration: deptForm.duration || 4,
        } as any);
      } else {
        await academicService.createDepartment({
          name: deptForm.name,
          code: deptForm.name,
          levelId: deptForm.levelId,
          headStaffId: deptForm.headStaffId || null,
          duration: deptForm.duration || 4,
        } as any);
      }
      await loadSchools();
      setAddDeptOpen(false);
      setEditDeptOpen(false);
      setEditingDept(null);
      toast.success(`Department ${editingDept ? 'updated' : 'created'} successfully`);
      window.dispatchEvent(new CustomEvent('department-updated'));
    } catch (error: any) {
      console.error('Error saving department:', error);
      toast.error(`Failed to save department: ${error?.message || 'Unknown error'}`);
    }
  };

  const filteredSchools = schools.filter(
    (s) =>
      s.name.toLowerCase().includes(schoolSearchTerm.toLowerCase()) ||
      (s.dean ?? '').toLowerCase().includes(schoolSearchTerm.toLowerCase())
  );

  const currentProgram =
    selectedNode?.type === 'yearSemester'
      ? (programsByDepartment[selectedNode.departmentId] ?? []).find((p) => p.id === selectedNode.programId) ?? null
      : null;

  return (
    <div className="space-y-4">
      <div className="flex justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search schools, departments..."
            className="pl-8"
            value={schoolSearchTerm}
            onChange={(e) => setSchoolSearchTerm(e.target.value)}
          />
        </div>
        <Button className="bg-[#015F2B]" onClick={openAddSchool}><Plus className="mr-2 h-4 w-4" /> Add School</Button>
      </div>
      
      <div className="grid grid-cols-1 gap-4">
      <Card>
        <CardHeader>
            <CardTitle>Schools, Levels, Departments & Courses</CardTitle>
            <CardDescription>School → Level (Undergraduate/Masters/PhD) → Department → Degree program → Year/Semester → Courses.</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-center py-8 text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
                Loading...
            </div>
          ) : filteredSchools.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">No schools found.</div>
          ) : (
            <div className="space-y-2">
              {filteredSchools.map((school) => {
                const schoolDepts = departmentsBySchool[school.id] || [];
                  const schoolLevels = levels.filter(l => l.schoolId === school.id);
                  const isSchoolExpanded = expandedSchools.has(school.id);
                return (
                  <div key={school.id} className="border rounded-lg">
                    <div className="flex items-center justify-between p-4 hover:bg-gray-50">
                      <div className="flex items-center gap-3 flex-1">
                          <Button variant="ghost" size="sm" className="h-8 w-8 p-0" onClick={() => toggleSchool(school.id)}>
                            {isSchoolExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        </Button>
                        <Building className="h-5 w-5 text-[#015F2B]" />
                        <div className="flex-1">
                          <div className="font-semibold text-gray-900">{school.name}</div>
                          <div className="text-sm text-gray-500">
                            {school.deptCount ?? 0} Dept{school.deptCount !== 1 ? 's' : ''} • {school.studentCount != null ? `${school.studentCount} students` : '—'}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                          <Button variant="outline" size="sm" onClick={() => openAddLevel(school.id)} className="text-[#015F2B] border-[#015F2B]">
                            <Plus className="h-4 w-4 mr-1" /> Add Level
                        </Button>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild><Button variant="ghost" size="sm" className="h-8 w-8 p-0"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => openEditSchool(school)}><Edit className="mr-2 h-4 w-4" /> Edit School</DropdownMenuItem>
                            <DropdownMenuItem className="text-red-600" onClick={async () => {
                                if (confirm(`Delete school "${school.name}"?`)) {
                                try {
                                  await academicService.deleteSchool(school.id);
                                  await loadSchools();
                                    toast.success('School deleted');
                                  } catch (err: any) { toast.error(err?.message); }
                                }
                              }}><Trash2 className="mr-2 h-4 w-4" /> Delete School</DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </div>
                      {isSchoolExpanded && (
                      <div className="border-t bg-gray-50/50">
                          {schoolLevels.length === 0 ? (
                            <div className="p-4 text-center text-sm text-gray-500">No levels for this school. Add a level (e.g. Undergraduate, Masters) before departments.</div>
                        ) : (
                          <div className="divide-y">
                              {schoolLevels.map(level => {
                                const levelDepts = schoolDepts.filter(d => d.levelId === level.id);
                                const isLevelExpanded = expandedLevels.has(level.id);
                                return (
                                  <div key={level.id}>
                                    <div className="flex items-center justify-between p-3 pl-12 hover:bg-white">
                                <div className="flex items-center gap-3 flex-1">
                                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => toggleLevel(level.id)}>
                                          {isLevelExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                                        </Button>
                                  <School className="h-4 w-4 text-gray-400" />
                                  <div>
                                          <div className="font-medium text-gray-900">{level.name}</div>
                                                <div className="text-xs text-gray-500">{level.name}</div>
                                    </div>
                                  </div>
                                      <div className="flex items-center gap-2 pr-2">
                                  <Button
                                          variant="outline"
                                    size="sm"
                                          onClick={() => openAddDept(school.id, level.id)}
                                          className="text-[#015F2B] border-[#015F2B] text-xs"
                                  >
                                          <Plus className="h-3 w-3 mr-1" /> Add Department
                                  </Button>
                                        <Button variant="ghost" size="sm" onClick={() => openEditLevel(level)}><Edit className="h-4 w-4" /></Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                          className="text-red-600"
                                    onClick={async () => {
                                            if (confirm(`Delete level "${level.name}"?`)) {
                                              try {
                                                await academicService.deleteLevel(level.id);
                                                await loadSchools();
                                                toast.success('Level deleted');
                                              } catch (err: any) {
                                                toast.error(err?.message || 'Failed to delete level');
                                              }
                                            }
                                          }}
                                        >
                                          <Trash2 className="h-4 w-4" />
                                        </Button>
                                      </div>
                                    </div>
                                    {isLevelExpanded && (
                                      <div className="pl-16 pr-4 pb-2 space-y-1">
                                        {levelDepts.length === 0 ? (
                                          <div className="text-xs text-gray-500 py-2">
                                            No departments under this level. Use &quot;Add Department&quot; to create one.
                                          </div>
                                        ) : (
                                          levelDepts.map((dept) => {
                                            const progs = programsByDepartment[dept.id] ?? [];
                                            const isDeptExpanded = expandedDepartments.has(dept.id);
                                            return (
                                              <div key={dept.id} className="border rounded bg-white">
                                                <div className="flex items-center justify-between p-3">
                                                  <div className="flex items-center gap-3 flex-1">
                                                    <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => toggleDepartment(dept.id)}>
                                                      {isDeptExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                                                    </Button>
                                                    <School className="h-4 w-4 text-gray-400" />
                                                    <div>
                                                      <div className="font-medium text-gray-900">{dept.name}</div>
                        <div className="text-xs text-gray-500">{dept.head ? dept.head : ''}</div>
                                                    </div>
                                                  </div>
                                                  <div className="flex items-center gap-1">
                                                    <Button variant="outline" size="sm" onClick={() => openAddProgram(dept.id)} className="text-[#015F2B] border-[#015F2B] text-xs">
                                                      <Plus className="h-3 w-3 mr-1" /> Degree
                                                    </Button>
                                                    <Button variant="ghost" size="sm" onClick={() => openEditDept(dept)}><Edit className="h-4 w-4" /></Button>
                                                    <Button variant="ghost" size="sm" className="text-red-600" onClick={async () => {
                                      if (confirm(`Delete department "${dept.name}"?`)) {
                                        try {
                                          await academicService.deleteDepartment(dept.id);
                                          await loadSchools();
                                                          toast.success('Department deleted');
                                                        } catch (err: any) { toast.error(err?.message); }
                                                      }
                                                    }}><Trash2 className="h-4 w-4" /></Button>
                                                  </div>
                                                </div>
                                                {isDeptExpanded && (
                                                  <div className="pl-8 pr-4 pb-2 space-y-1">
                                                    {progs.length === 0 ? (
                                                      <div className="text-xs text-gray-500 py-2">No degree programs. Add one with &quot;Degree&quot;.</div>
                                                    ) : (
                                                      progs.map((prog: ProgramRow) => {
                                                        const isProgExpanded = expandedPrograms.has(prog.id);
                                                        return (
                                                          <div key={prog.id} className="border rounded bg-white">
                                                            <div className="flex items-center justify-between p-2">
                                                              <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={() => toggleProgram(prog.id)}>
                                                                {isProgExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                                                              </Button>
                                                              <span className="font-medium text-sm">{prog.name} ({prog.code})</span>
                                                              <div className="flex gap-1">
                                                                <Button
                                                                  variant="ghost"
                                                                  size="sm"
                                                                  className="h-7 text-xs"
                                                                  onClick={() => {
                                                                    setStreamsProgram(prog);
                                                                    setStreamsDialogOpen(true);
                                                                  }}
                                                                >
                                                                  Streams
                                                                </Button>
                                                                <Button variant="ghost" size="sm" className="h-7" onClick={() => openEditProgram(prog)}><Edit className="h-3 w-3" /></Button>
                                                                <Button variant="ghost" size="sm" className="h-7 text-red-600" onClick={async () => {
                                                                  if (confirm(`Delete degree program "${prog.name}"?`)) {
                                                                    try {
                                                                      await academicService.deleteProgram(prog.id);
                                                                      await loadSchools();
                                                                      toast.success('Program deleted');
                                                                    } catch (err: any) { toast.error(err?.message); }
                                                                  }
                                                                }}><Trash2 className="h-3 w-3" /></Button>
                                                              </div>
                                                            </div>
                                                            {isProgExpanded && (
                                                              <div className="pl-6 pb-3 space-y-2">
                                                                {Array.from({ length: prog.duration }, (_, i) => i + 1).map((year) => {
                                                                  const yearKey = `${prog.id}|${year}`;
                                                                  const isYearExpanded = expandedProgramYears.has(yearKey);
                                                                  return (
                                                                    <div key={yearKey} className="border rounded bg-gray-50">
                                                                      <div className="flex items-center justify-between p-3 pl-6">
                                                                        <div className="flex items-center gap-3 flex-1">
                                                                          <Button
                                                                            variant="ghost"
                                                                            size="sm"
                                                                            className="h-7 w-7 p-0"
                                                                            onClick={() => toggleProgramYear(prog.id, year)}
                                                                          >
                                                                            {isYearExpanded ? (
                                                                              <ChevronDown className="h-3 w-3" />
                                                                            ) : (
                                                                              <ChevronRight className="h-3 w-3" />
                                                                            )}
                                                                          </Button>
                                                                          <div>
                                                                            <div className="font-medium text-gray-900">Year {year}</div>
                                                                          </div>
                                                                        </div>
                                                                      </div>
                                                                      {isYearExpanded && (
                                                                        <div className="pl-6 pr-2 pb-2 space-y-1">
                                                                          {[1, 2].map((sem) => {
                                                                            const active =
                                                                              selectedNode?.type === 'yearSemester' &&
                                                                              selectedNode.programId === prog.id &&
                                                                              selectedNode.level === year &&
                                                                              selectedNode.semester === sem;
                                                                            return (
                                                                              <div key={`${year}-${sem}`} className="border rounded bg-white">
                                                                                <div
                                                                                  className={`flex items-center justify-between p-3 pl-6 ${
                                                                                    active ? 'bg-gray-100' : 'hover:bg-gray-50'
                                                                                  }`}
                                                                                >
                                                                                  <div
                                                                                    role="button"
                                                                                    tabIndex={0}
                                                                                    className="flex items-center gap-3 flex-1 text-left min-w-0 cursor-pointer"
                                                                                    onClick={() =>
                                                                                      setSelectedNode({
                                                                                        type: 'yearSemester',
                                                                                        programId: prog.id,
                                                                                        departmentId: prog.departmentId,
                                                                                        level: year,
                                                                                        semester: sem,
                                                                                        programName: prog.name,
                                                                                        programCode: prog.code,
                                                                                      })
                                                                                    }
                                                                                    onKeyDown={(e) => {
                                                                                      if (e.key === 'Enter' || e.key === ' ') {
                                                                                        e.preventDefault();
                                                                                        setSelectedNode({
                                                                                          type: 'yearSemester',
                                                                                          programId: prog.id,
                                                                                          departmentId: prog.departmentId,
                                                                                          level: year,
                                                                                          semester: sem,
                                                                                          programName: prog.name,
                                                                                          programCode: prog.code,
                                                                                        });
                                                                                      }
                                                                                    }}
                                                                                  >
                                                                                    {active ? (
                                                                                      <ChevronDown className="h-3 w-3 shrink-0" />
                                                                                    ) : (
                                                                                      <ChevronRight className="h-3 w-3 shrink-0" />
                                                                                    )}
                                                                                    <div>
                                                                                      <div className="font-medium text-gray-900">Y{year} S{sem}</div>
                                                                                    </div>
                                                                                  </div>
                                                                                  {active && (
                                                                                    <Button
                                                                                      size="sm"
                                                                                      className="bg-[#015F2B] hover:bg-[#014022] h-7 text-xs shrink-0"
                                                                                      onClick={() => {
                                                                                        setEditingCourse(null);
                                                                                        setAddCourseForm(emptyAddCourseForm());
                                                                                        setAddCourseOpen(true);
                                                                                      }}
                                                                                    >
                                                                                      <Plus className="h-3 w-3 mr-1" /> Course
                                  </Button>
                                                                                  )}
                                                                                </div>
                                                                                {active && (
                                                                                  <div className="px-4 pb-3 space-y-3">
                                                                                    {coursesInNodeLoading ? (
                                                                                      <div className="py-2 text-center">
                                                                                        <Loader2 className="h-4 w-4 animate-spin mx-auto" />
                                                                                      </div>
                                                                                    ) : coursesInNode.length === 0 ? (
                                                                                      <p className="text-xs text-muted-foreground">
                                                                                        No courses in this semester yet.
                                                                                      </p>
                                                                                    ) : (
                                                                                      <>
                                                                                        <div className="rounded border divide-y max-h-72 overflow-auto bg-white">
                                                                                          {coursesInNode.map((c: any) => (
                                                                                            <div
                                                                                              key={c.id}
                                                                                              className="flex items-center gap-3 p-2 hover:bg-gray-50"
                                                                                            >
                                                                                              <Checkbox
                                                                                                checked={selectedCourseIds.has(c.id)}
                                                                                                onCheckedChange={() => toggleCourseSelection(c.id)}
                                                                                              />
                                                                                              <div className="flex-1 min-w-0">
                                                                                                <div className="text-xs font-semibold text-gray-900 truncate">{c.code}</div>
                                                                                                <div className="text-xs text-gray-700 truncate">{c.name}</div>
                                                                                                {c.programStreamId ? (
                                                                                                  <span className="mt-0.5 inline-block rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                                                                                                    {nodeStreamLabel(c.programStreamId)} only
                                                                                                  </span>
                                                                                                ) : null}
                                                                                              </div>
                                                                                              <div className="flex items-center gap-1 shrink-0">
                                                                                                <Button
                                                                                                  variant="ghost"
                                                                                                  size="sm"
                                                                                                  className="h-7 w-7 p-0"
                                                                                                  onClick={() => {
                                                                                                    const lectureHours = c.lectureHours ?? 0;
                                                                                                    const tutorialHours = c.tutorialHours ?? 0;
                                                                                                    const practicalHours = c.practicalHours ?? 0;
                                                                                                    const credits = c.credits ?? 3;
                                                                                                    setEditingCourse({
                                                                                                      id: c.id,
                                                                                                      code: c.code,
                                                                                                      name: c.name,
                                                                                                      programId: c.programId ?? null,
                                                                                                      lectureHours,
                                                                                                      tutorialHours,
                                                                                                      practicalHours,
                                                                                                      credits,
                                                                                                    });
                                                                                                    setAddCourseForm({
                                                                                                      code: c.code,
                                                                                                      name: c.name,
                                                                                                      lectureHours,
                                                                                                      tutorialHours,
                                                                                                      practicalHours,
                                                                                                      credits,
                                                                                                      programStreamId: c.programStreamId ?? '',
                                                                                                    });
                                                                                                    setAddCourseOpen(true);
                                                                                                  }}
                                                                                                >
                                                                                                  <Edit className="h-3 w-3" />
                                                                                                </Button>
                                                                                                <Button
                                                                                                  variant="ghost"
                                                                                                  size="sm"
                                                                                                  className="h-7 w-7 p-0 text-red-600"
                                                                                                  onClick={async () => {
                                                                                                    const isLinked = selectedNode?.type === 'yearSemester';
                                                                                                    const msg = isLinked
                                                                                                      ? `Remove course "${c.name}" (${c.code}) from this program? The course will remain in the catalog.`
                                                                                                      : `Delete course "${c.name}" (${c.code})?`;
                                                                                                    if (!confirm(msg)) return;
                                                                                                    try {
                                                                                                      if (isLinked && selectedNode) {
                                                                                                        await academicService.unlinkCourseFromProgram(c.id, selectedNode.programId);
                                                                                                        toast.success('Course removed from program');
                                                                                                      } else {
                                                                                                        await academicService.deleteCourse(c.id);
                                                                                                        toast.success('Course deleted');
                                                                                                      }
                                                                                                      await refreshCoursesInNode();
                                                                                                    } catch (err: any) {
                                                                                                      toast.error(err?.message || 'Failed to remove course');
                                                                                                    }
                                                                                                  }}
                                                                                                >
                                                                                                  <Trash2 className="h-3 w-3" />
                                                                                                </Button>
                                </div>
                              </div>
                            ))}
                                                                                        </div>
                                                                                        {selectedCourseIds.size > 0 && moveTargetOptions.length > 0 && (
                                                                                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t mt-1">
                                                                                            <Select
                                                                                              value={moveTarget || moveTargetOptions[0]?.value}
                                                                                              onValueChange={setMoveTarget}
                                                                                            >
                                                                                              <SelectTrigger className="w-[200px] h-8 text-xs">
                                                                                                <SelectValue placeholder="Move to..." />
                                                                                              </SelectTrigger>
                                                                                              <SelectContent>
                                                                                                {moveTargetOptions.map((o) => (
                                                                                                  <SelectItem key={o.value} value={o.value}>
                                                                                                    {o.label}
                                                                                                  </SelectItem>
                                                                                                ))}
                                                                                              </SelectContent>
                                                                                            </Select>
                                                                                            <Button
                                                                                              size="sm"
                                                                                              variant="outline"
                                                                                              disabled={moveCoursesLoading}
                                                                                              onClick={handleMoveCourses}
                                                                                              className="h-8 text-xs"
                                                                                            >
                                                                                              {moveCoursesLoading
                                                                                                ? 'Moving...'
                                                                                                : `Move ${selectedCourseIds.size} course(s)`}
                                                                                            </Button>
                                                                                          </div>
                                                                                        )}
                                                                                      </>
                                                                                    )}
                                                                                  </div>
                                                                                )}
                                                                              </div>
                                                                            );
                                                                          })}
                                                                        </div>
                                                                      )}
                                                                    </div>
                                                                  );
                                                                })}
                                                              </div>
                                                            )}
                                                          </div>
                                                        );
                                                      })
                                                    )}

                                                    {/* Unassigned courses bucket (courses created without programId) */}
                                                    {(() => {
                                                      const active =
                                                        selectedNode?.type === 'unassignedCourses' &&
                                                        selectedNode.departmentId === dept.id;
                                                      return (
                                                        <div className="border rounded bg-white">
                                                          <div
                                                            className={`flex items-center justify-between p-3 pl-6 ${
                                                              active ? 'bg-gray-100' : 'hover:bg-gray-50'
                                                            }`}
                                                          >
                                                            <div
                                                              role="button"
                                                              tabIndex={0}
                                                              className="flex items-center gap-3 flex-1 text-left min-w-0 cursor-pointer"
                                                              onClick={() =>
                                                                setSelectedNode({
                                                                  type: 'unassignedCourses',
                                                                  departmentId: dept.id,
                                                                  departmentName: dept.name,
                                                                })
                                                              }
                                                              onKeyDown={(e) => {
                                                                if (e.key === 'Enter' || e.key === ' ') {
                                                                  e.preventDefault();
                                                                  setSelectedNode({
                                                                    type: 'unassignedCourses',
                                                                    departmentId: dept.id,
                                                                    departmentName: dept.name,
                                                                  });
                                                                }
                                                              }}
                                                            >
                                                              {active ? (
                                                                <ChevronDown className="h-3 w-3 shrink-0" />
                                                              ) : (
                                                                <ChevronRight className="h-3 w-3 shrink-0" />
                                                              )}
                                                              <div className="min-w-0">
                                                                <div className="font-medium text-gray-900 truncate">Unassigned courses</div>
                                                                <div className="text-xs text-gray-500 truncate">
                                                                  Courses not yet linked to a degree program (will not appear under Year/Semester).
                                                                </div>
                                                              </div>
                                                            </div>
                                                          </div>

                                                          {active && (
                                                            <div className="px-4 pb-3 space-y-3">
                                                              {coursesInNodeLoading ? (
                                                                <div className="py-2 text-center">
                                                                  <Loader2 className="h-4 w-4 animate-spin mx-auto" />
                                                                </div>
                                                              ) : coursesInNode.length === 0 ? (
                                                                <p className="text-xs text-muted-foreground">
                                                                  No unassigned courses in this department.
                                                                </p>
                                                              ) : (
                                                                <>
                                                                  <div className="rounded border divide-y max-h-72 overflow-auto bg-white">
                                                                    {coursesInNode.map((c: any) => (
                                                                      <div key={c.id} className="flex items-center gap-3 p-2 hover:bg-gray-50">
                                                                        <Checkbox
                                                                          checked={selectedCourseIds.has(c.id)}
                                                                          onCheckedChange={() => toggleCourseSelection(c.id)}
                                                                        />
                                                                        <div className="flex-1 min-w-0">
                                                                          <div className="text-xs font-semibold text-gray-900 truncate">{c.code}</div>
                                                                          <div className="text-xs text-gray-700 truncate">{c.name}</div>
                                                                        </div>
                                                                      </div>
                                                                    ))}
                                                                  </div>

                                                                  {selectedCourseIds.size > 0 && moveTargetOptions.length > 0 && (
                                                                    <div className="flex items-center gap-2">
                                                                      <Select
                                                                        value={moveTarget || moveTargetOptions[0]?.value}
                                                                        onValueChange={(v) => setMoveTarget(v)}
                                                                      >
                                                                        <SelectTrigger className="h-8 text-xs">
                                                                          <SelectValue placeholder="Move selected to..." />
                                                                        </SelectTrigger>
                                                                        <SelectContent>
                                                                          {moveTargetOptions.map((o) => (
                                                                            <SelectItem key={o.value} value={o.value}>
                                                                              {o.label}
                                                                            </SelectItem>
                                                                          ))}
                                                                        </SelectContent>
                                                                      </Select>
                                                                      <Button
                                                                        size="sm"
                                                                        className="bg-[#015F2B] hover:bg-[#014022] h-8 text-xs"
                                                                        disabled={moveCoursesLoading}
                                                                        onClick={handleMoveCourses}
                                                                      >
                                                                        {moveCoursesLoading ? (
                                                                          <Loader2 className="h-3 w-3 animate-spin mr-2" />
                                                                        ) : null}
                                                                        Link to semester
                                                                      </Button>
                                                                    </div>
                                                                  )}
                                                                </>
                                                              )}
                                                            </div>
                                                          )}
                                                        </div>
                                                      );
                                                    })()}
                                                  </div>
                                                )}
                                              </div>
                                            );
                                          })
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
      </div>

      <Dialog open={addSchoolOpen} onOpenChange={setAddSchoolOpen}>
        <DialogContent className="w-[95vw] max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add School</DialogTitle>
            <DialogDescription>Create a new school/faculty. Programs will be added under schools.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveSchool} className="space-y-4">
            <div>
              <Label>School Name *</Label>
              <Input value={schoolForm.name} onChange={e => setSchoolForm(f => ({ ...f, name: e.target.value }))} required placeholder="e.g. School of Computing & Forensics" />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddSchoolOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-[#015F2B]">Create School</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editSchoolOpen} onOpenChange={setEditSchoolOpen}>
        <DialogContent className="w-[95vw] max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit School</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveSchool} className="space-y-4">
            <div>
              <Label>School Name *</Label>
              <Input value={schoolForm.name} onChange={e => setSchoolForm(f => ({ ...f, name: e.target.value }))} required />
            </div>
            <div className="space-y-1.5">
              <LabelWithInfo info="HR appoints deans from HR › Organisation Structure. The name shown here updates automatically.">
                Dean
              </LabelWithInfo>
              <Input value={schoolForm.dean || 'Not appointed'} readOnly disabled />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditSchoolOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-[#015F2B]">Update School</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={addLevelOpen} onOpenChange={setAddLevelOpen}>
        <DialogContent className="w-[95vw] max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Level</DialogTitle>
            <DialogDescription>Create an academic level (e.g. Undergraduate, Masters, PhD) under a school.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveLevel} className="space-y-4">
            <div>
              <Label>School *</Label>
              <Select
                value={levelForm.schoolId}
                onValueChange={v => setLevelForm(f => ({ ...f, schoolId: v }))}
                required
              >
                <SelectTrigger><SelectValue placeholder="Select a school" /></SelectTrigger>
                <SelectContent>
                  {schools.map((s) => (<SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Level Name *</Label>
              <Input
                value={levelForm.name}
                onChange={e => setLevelForm(f => ({ ...f, name: e.target.value }))}
                required
                placeholder="e.g. Undergraduate, Masters"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddLevelOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-[#015F2B]">Create Level</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editLevelOpen} onOpenChange={setEditLevelOpen}>
        <DialogContent className="w-[95vw] max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Level</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveLevel} className="space-y-4">
            <div>
              <Label>School *</Label>
              <Select
                value={levelForm.schoolId}
                onValueChange={v => setLevelForm(f => ({ ...f, schoolId: v }))}
                required
              >
                <SelectTrigger><SelectValue placeholder="Select a school" /></SelectTrigger>
                <SelectContent>
                  {schools.map((s) => (<SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Level Name *</Label>
              <Input
                value={levelForm.name}
                onChange={e => setLevelForm(f => ({ ...f, name: e.target.value }))}
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditLevelOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-[#015F2B]">Update Level</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={addDeptOpen} onOpenChange={setAddDeptOpen}>
        <DialogContent className="w-[95vw] max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Department</DialogTitle>
            <DialogDescription>Create a new department under a school and level.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveDept} className="space-y-4">
            <div>
              <Label>School *</Label>
              <Select
                value={deptForm.schoolId}
                onValueChange={v => {
                  const firstLevel = levels.find(l => l.schoolId === v);
                  setDeptForm(f => ({ ...f, schoolId: v, levelId: firstLevel?.id ?? '' }));
                }}
                required
              >
                <SelectTrigger><SelectValue placeholder="Select a school" /></SelectTrigger>
                <SelectContent>
                  {schools.map((s) => (<SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Level *</Label>
              <Select
                value={deptForm.levelId}
                onValueChange={v => setDeptForm(f => ({ ...f, levelId: v }))}
                required
              >
                <SelectTrigger><SelectValue placeholder="Select level (e.g. Undergraduate, Masters)" /></SelectTrigger>
                <SelectContent>
                  {levels
                    .filter(l => !deptForm.schoolId || l.schoolId === deptForm.schoolId)
                    .map(l => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name}
                      </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Department Name *</Label>
              <Input value={deptForm.name} onChange={e => setDeptForm(f => ({ ...f, name: e.target.value }))} required placeholder="e.g. Computing" />
            </div>
            <div>
              <Label>Head of Department</Label>
              <Select
                value={deptForm.headStaffId || '_none'}
                onValueChange={(v) => setDeptForm((f) => ({ ...f, headStaffId: v === '_none' ? '' : v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select staff member" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_none">— Not assigned —</SelectItem>
                  {staffOptions.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddDeptOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-[#015F2B]">Create Department</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editDeptOpen} onOpenChange={setEditDeptOpen}>
        <DialogContent className="w-[95vw] max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Department</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveDept} className="space-y-4">
            <div>
              <Label>School *</Label>
              <Select
                value={deptForm.schoolId}
                onValueChange={v => {
                  const firstLevel = levels.find(l => l.schoolId === v);
                  setDeptForm(f => ({ ...f, schoolId: v, levelId: firstLevel?.id ?? '' }));
                }}
                required
              >
                <SelectTrigger><SelectValue placeholder="Select a school" /></SelectTrigger>
                <SelectContent>
                  {schools.map((s) => (<SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Level *</Label>
              <Select
                value={deptForm.levelId}
                onValueChange={v => setDeptForm(f => ({ ...f, levelId: v }))}
                required
              >
                <SelectTrigger><SelectValue placeholder="Select level (e.g. Undergraduate, Masters)" /></SelectTrigger>
                <SelectContent>
                  {levels
                    .filter(l => !deptForm.schoolId || l.schoolId === deptForm.schoolId)
                    .map(l => (
                      <SelectItem key={l.id} value={l.id}>
                        {l.name}
                      </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Department Name *</Label>
              <Input value={deptForm.name} onChange={e => setDeptForm(f => ({ ...f, name: e.target.value }))} required />
            </div>
            <div>
              <Label>Head of Department</Label>
              <Select
                value={deptForm.headStaffId || '_none'}
                onValueChange={(v) => setDeptForm((f) => ({ ...f, headStaffId: v === '_none' ? '' : v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select staff member" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="_none">— Not assigned —</SelectItem>
                  {staffOptions.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditDeptOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-[#015F2B]">Update Department</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={addProgramOpen} onOpenChange={setAddProgramOpen}>
        <DialogContent className="w-[95vw] max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Degree Program</DialogTitle>
            <DialogDescription>Create a degree program (e.g. BSc, BCFCI) under this department.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveProgram} className="space-y-4">
            <div>
              <Label>Department *</Label>
              <Select value={programForm.departmentId} onValueChange={v => setProgramForm(f => ({ ...f, departmentId: v }))} required>
                <SelectTrigger><SelectValue placeholder="Select department" /></SelectTrigger>
                <SelectContent>
                  {departments.map((d) => (<SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Program Name *</Label>
              <Input value={programForm.name} onChange={e => setProgramForm(f => ({ ...f, name: e.target.value }))} required placeholder="e.g. Bachelor of Computer Forensics" />
            </div>
            <div>
              <Label>Program Code *</Label>
              <Input value={programForm.code} onChange={e => setProgramForm(f => ({ ...f, code: e.target.value }))} required placeholder="e.g. BCFCI" />
            </div>
            <div>
              <Label>Duration (years) *</Label>
              <Select value={programForm.duration.toString()} onValueChange={v => setProgramForm(f => ({ ...f, duration: parseInt(v, 10) }))} required>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4, 5, 6].map(y => (<SelectItem key={y} value={y.toString()}>{y} year{y !== 1 ? 's' : ''}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddProgramOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-[#015F2B]">Create Program</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editProgramOpen} onOpenChange={setEditProgramOpen}>
        <DialogContent className="w-[95vw] max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Degree Program</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveProgram} className="space-y-4">
            <div>
              <Label>Department *</Label>
              <Select value={programForm.departmentId} onValueChange={v => setProgramForm(f => ({ ...f, departmentId: v }))} required>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {departments.map((d) => (<SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Program Name *</Label>
              <Input value={programForm.name} onChange={e => setProgramForm(f => ({ ...f, name: e.target.value }))} required />
            </div>
            <div>
              <Label>Program Code *</Label>
              <Input value={programForm.code} onChange={e => setProgramForm(f => ({ ...f, code: e.target.value }))} required />
            </div>
            <div>
              <Label>Duration (years) *</Label>
              <Select value={programForm.duration.toString()} onValueChange={v => setProgramForm(f => ({ ...f, duration: parseInt(v, 10) }))} required>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4, 5, 6].map(y => (<SelectItem key={y} value={y.toString()}>{y} year{y !== 1 ? 's' : ''}</SelectItem>))}
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditProgramOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-[#015F2B]">Update Program</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ProgramStreamsDialog
        open={streamsDialogOpen}
        onOpenChange={setStreamsDialogOpen}
        program={streamsProgram}
      />

      <Dialog open={addCourseOpen} onOpenChange={(open) => {
        setAddCourseOpen(open);
        if (!open) setEditingCourse(null);
      }}>
        <DialogContent className="w-[95vw] max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingCourse ? 'Edit course' : 'Create course'}</DialogTitle>
            <DialogDescription>
              {editingCourse
                ? `Update course details`
                : selectedNode?.type === 'yearSemester'
                  ? `Add to ${selectedNode.programName} — Year ${selectedNode.level} Semester ${selectedNode.semester}`
                  : ''}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleAddCourseInNode} className="space-y-4">
            <div>
              <Label>Course code *</Label>
              <Input value={addCourseForm.code} onChange={e => setAddCourseForm(f => ({ ...f, code: e.target.value }))} required placeholder="e.g. CS101" />
            </div>
            <div>
              <Label>Course name *</Label>
              <Input value={addCourseForm.name} onChange={e => setAddCourseForm(f => ({ ...f, name: e.target.value }))} required placeholder="e.g. Introduction to Programming" />
            </div>
            <CourseStreamSelect
              programId={nodeCourseStreamProgramId}
              level={selectedNode?.type === 'yearSemester' ? selectedNode.level : 1}
              value={addCourseForm.programStreamId}
              onChange={(v) => setAddCourseForm((f) => ({ ...f, programStreamId: v }))}
            />
            {editingCourse && !nodeCourseStreamProgramId && selectedNode?.type === 'yearSemester' ? (
              <p className="text-xs text-muted-foreground">
                This course unit belongs to another program, so its specialization stream is set there.
              </p>
            ) : null}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <LabelWithInfo info="Lecture Hours (LH) from the NCHE curriculum. Entered manually.">
                  LH
                </LabelWithInfo>
                <Input
                  type="number"
                  min={0}
                  value={addCourseForm.lectureHours}
                  onChange={(e) =>
                    setAddCourseForm((f) => ({ ...f, lectureHours: parseInt(e.target.value, 10) || 0 }))
                  }
                />
              </div>
              <div>
                <LabelWithInfo info="Tutorial Hours (TH). Two tutorial hours count as one contact hour (CH = LH + TH/2 + PH/2).">
                  TH
                </LabelWithInfo>
                <Input
                  type="number"
                  min={0}
                  value={addCourseForm.tutorialHours}
                  onChange={(e) =>
                    setAddCourseForm((f) => ({ ...f, tutorialHours: parseInt(e.target.value, 10) || 0 }))
                  }
                />
              </div>
              <div>
                <LabelWithInfo info="Practical Hours (PH), when the curriculum includes labs or practicum. Two practical hours count as one contact hour.">
                  PH
                </LabelWithInfo>
                <Input
                  type="number"
                  min={0}
                  value={addCourseForm.practicalHours}
                  onChange={(e) =>
                    setAddCourseForm((f) => ({ ...f, practicalHours: parseInt(e.target.value, 10) || 0 }))
                  }
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <LabelWithInfo info="Contact Hours (CH) = LH + TH/2 + PH/2, per NCHE. Calculated automatically.">
                  CH
                </LabelWithInfo>
                <Input type="number" value={addCourseHasHours ? addCourseNche.contactHours : 0} readOnly className="bg-muted" />
              </div>
              <div>
                <LabelWithInfo info="Credit Units (CU) = CH ÷ 15, per NCHE. Calculated when LH/TH/PH are entered; otherwise the existing credit value is kept for older courses.">
                  CU
                </LabelWithInfo>
                <Input type="number" value={addCourseDisplayCu} readOnly className="bg-muted" />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => { setAddCourseOpen(false); setEditingCourse(null); setAddCourseForm(emptyAddCourseForm()); }}>Cancel</Button>
              <Button type="submit" className="bg-[#015F2B]" disabled={addCourseSaving}>
                {addCourseSaving ? (editingCourse ? 'Updating...' : 'Creating...') : (editingCourse ? 'Update course' : 'Create course')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// -----------------------------------------------------------------------------
// SUB-COMPONENT: Classes / Groups Tab (enrollments + lecturer assignment from Admin)
// -----------------------------------------------------------------------------

function ClassesTab({
  classes,
  setClasses,
  students,
  staff,
  classesPage,
  classesTotal,
  pageSize,
  loadClasses,
  programIntakeId,
  setProgramIntakeId,
}: {
  classes: ClassRow[];
  setClasses: React.Dispatch<React.SetStateAction<ClassRow[]>>;
  students: StudentRow[];
  staff: StaffRow[];
  classesPage: number;
  classesTotal: number;
  pageSize: number;
  loadClasses: (
    page: number,
    params?: {
      programIntakeId?: string | null;
      search?: string;
      academicTermId?: string;
      classStatus?: 'active' | 'inactive' | 'all';
    }
  ) => Promise<void>;
  programIntakeId: string | null;
  setProgramIntakeId: React.Dispatch<React.SetStateAction<string | null>>;
}) {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [termFilter, setTermFilter] = useState<AcademicTermFilterValue>(TERM_FILTER_ACTIVE);
  const [termClassStatus, setTermClassStatus] = useState<'active' | 'all'>('active');
  const [termQueryId, setTermQueryId] = useState<string | undefined>(undefined);
  const [lecturerFilter, setLecturerFilter] = useState<string>('all');
  const [assignmentFilter, setAssignmentFilter] = useState<'all' | 'assigned' | 'unassigned'>('all');
  const [addEditOpen, setAddEditOpen] = useState(false);
  const [classSaving, setClassSaving] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassRow | null>(null);
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [deactivatingClassRow, setDeactivatingClassRow] = useState<ClassRow | null>(null);
  const [deactivating, setDeactivating] = useState(false);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [enrollClass, setEnrollClass] = useState<ClassRow | null>(null);
  const [enrollCandidates, setEnrollCandidates] = useState<EnrollCandidateRow[]>([]);
  const [enrollLoading, setEnrollLoading] = useState(false);
  const [enrollSaving, setEnrollSaving] = useState(false);
  const [enrollSearch, setEnrollSearch] = useState('');
  const [enrollListFilter, setEnrollListFilter] = useState<'all' | 'enrolled' | 'not_enrolled'>('all');
  const [enrollScopeLabel, setEnrollScopeLabel] = useState('');
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  // Enrolled when the modal opened (to show pending changes) and the class's capacity.
  const [enrollOriginalIds, setEnrollOriginalIds] = useState<string[]>([]);
  const [enrollCapacity, setEnrollCapacity] = useState<number | null>(null);
  // "Add from other cohorts" finder: search any active student in the university.
  const [enrollView, setEnrollView] = useState<'cohort' | 'find'>('cohort');
  const [enrollFindSearch, setEnrollFindSearch] = useState('');
  const [enrollFindIntake, setEnrollFindIntake] = useState<string>('all');
  const [enrollFindResults, setEnrollFindResults] = useState<
    Awaited<ReturnType<typeof searchStudentsUniversityWide>>
  >([]);
  const [enrollFindLoading, setEnrollFindLoading] = useState(false);
  const [allLecturers, setAllLecturers] = useState<LecturerOption[]>([]);
  const [lecturersLoading, setLecturersLoading] = useState(false);
  const [form, setForm] = useState({ 
    name: '', 
    courseId: '', 
    lecturerId: '', 
    lecturerIds: [] as string[],
    primaryLecturerId: '',
    cohortProgramIntakeIds: [] as string[],
    programStreamId: '',
    venueId: '', 
    dayOfWeek: '1', 
    startTime: '08:00', 
    endTime: '10:00', 
    capacity: 50 
  });
  const [adminCourses, setAdminCourses] = useState<{ id: string; code: string; name: string; programId?: string | null }[]>([]);
  const [venues, setVenues] = useState<{ id: string; name: string; code: string }[]>([]);
  const [programIntakeOptions, setProgramIntakeOptions] = useState<Array<{ id: string; label: string }>>([]);
  const [classStreams, setClassStreams] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const classIntakeScope = useProgramIntakeScope({ showSchool: false, intakeField: 'type' });
  const [scopeEnabled, setScopeEnabled] = useState<boolean>(false);
  const [scopeLoading, setScopeLoading] = useState<boolean>(false);
  const classListParams = (overrides?: {
    programIntakeId?: string | null;
    search?: string;
  }) => ({
    programIntakeId:
      overrides && 'programIntakeId' in overrides ? overrides.programIntakeId : programIntakeId,
    search: overrides?.search ?? (searchTerm.trim() || undefined),
    ...(termQueryId ? { academicTermId: termQueryId } : {}),
    classStatus: termClassStatus,
  });

  const openTimetableBuilderForScope = () => {
    if (!scopeEnabled || !classIntakeScope.programId) {
      toast.error('Enable the intake scope filter and select a program first');
      return;
    }
    const qs = new URLSearchParams({
      programId: classIntakeScope.programId,
      year: classIntakeScope.year,
      semester: classIntakeScope.semester,
      intakeType: classIntakeScope.intakeType,
    });
    navigate(`/timetable-builder?${qs.toString()}`);
  };

  const resetClassListFilters = () => {
    setSearchTerm('');
    setTermFilter(TERM_FILTER_ACTIVE);
    setTermQueryId(undefined);
    setTermClassStatus('active');
    setLecturerFilter('all');
    setAssignmentFilter('all');
  };

  const hasClassListFiltersApplied =
    searchTerm.trim() !== '' ||
    termFilter !== TERM_FILTER_ACTIVE ||
    lecturerFilter !== 'all' ||
    assignmentFilter !== 'all';

  const refreshClassData = async () => {
    try {
      const allCourses: any[] = [];
      let coursePage = 1;
      while (true) {
        const res = await academicService.getCourses({ page: coursePage, limit: 100 });
        const arr = res.data ?? [];
        allCourses.push(...arr);
        if (arr.length === 0 || allCourses.length >= (res.total ?? allCourses.length)) break;
        coursePage += 1;
      }

      const allVenues: any[] = [];
      let venuePage = 1;
      while (true) {
        const res = await academicService.getVenues({ page: venuePage, limit: 100 });
        const arr = res.data ?? [];
        allVenues.push(...arr);
        if (arr.length === 0 || allVenues.length >= (res.total ?? allVenues.length)) break;
        venuePage += 1;
      }

      setAdminCourses(
        allCourses.map((c: any) => ({
          id: c.id,
          code: c.code ?? '',
          name: c.name ?? '',
          programId: c.programId ?? null,
        }))
      );
      setVenues(allVenues.map((v: any) => ({ id: v.id, name: v.name, code: v.code || '' })));
      const [intakes, programsRes] = await Promise.all([
        academicService.getProgramIntakes(),
        academicService.getPrograms(),
      ]);
      const programs = Array.isArray(programsRes) ? programsRes : (programsRes as { data?: any[] })?.data ?? [];
      const programById = new Map(
        programs.map((p: { id: string; code?: string; name?: string }) => [p.id, { code: p.code, name: p.name }])
      );
      setProgramIntakeOptions(
        (Array.isArray(intakes) ? intakes : []).map((i: any) => ({
          id: i.id,
          label: formatProgramIntakeOptionLabel(i, programById),
        }))
      );
      await loadClasses(classesPage, classListParams({ programIntakeId, search: searchTerm.trim() || undefined }));
    } catch (error) {
      console.error('Error refreshing class data:', error);
    }
  };

  useEffect(() => {
    refreshClassData();
    const handleImportComplete = () => {
      refreshClassData();
    };
    window.addEventListener('timetable-import-complete', handleImportComplete);
    return () => window.removeEventListener('timetable-import-complete', handleImportComplete);
  }, []);

  useEffect(() => {
    const course = adminCourses.find((c) => c.id === form.courseId);
    const programId = course?.programId;
    if (!programId) {
      setClassStreams([]);
      return;
    }
    academicService
      .getProgramStreams(programId)
      .then((rows) => setClassStreams(rows.map((r) => ({ id: r.id, code: r.code, name: r.name }))))
      .catch(() => setClassStreams([]));
  }, [form.courseId, adminCourses]);

  useEffect(() => {
    let cancelled = false;
    setLecturersLoading(true);
    fetchAllLecturers()
      .then((list) => {
        if (!cancelled) setAllLecturers(list);
      })
      .catch(() => {
        if (!cancelled) setAllLecturers([]);
      })
      .finally(() => {
        if (!cancelled) setLecturersLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadClasses(1, classListParams());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchTerm, programIntakeId, termFilter, termQueryId, termClassStatus, loadClasses]);

  const applyScopeFilter = async () => {
    if (!classIntakeScope.programId) {
      toast.error('Select a program to filter by intake');
      return;
    }
    setScopeLoading(true);
    try {
      const resolved = await classIntakeScope.resolveProgramIntake();
      if (!resolved) {
        toast.error('No intake found for that scope. Create it in Timetable Builder first.');
        return;
      }
      setProgramIntakeId(resolved.id);
      await loadClasses(1, classListParams({ programIntakeId: resolved.id }));
      toast.success('Filtered classes by intake scope');
    } catch (e: any) {
      toast.error(e?.message || 'Failed to apply intake filter');
    } finally {
      setScopeLoading(false);
    }
  };

  const clearScopeFilter = async () => {
    setProgramIntakeId(null);
    await loadClasses(1, classListParams({ programIntakeId: null }));
    toast.success('Showing all classes');
  };

  const filteredClasses = classes.filter(c => {
    const lecturerIds = c.lecturerIds || (c.lecturerId ? [c.lecturerId] : []);
    if (lecturerFilter !== 'all' && !lecturerIds.includes(lecturerFilter)) return false;
    if (assignmentFilter === 'assigned' && lecturerIds.length === 0) return false;
    if (assignmentFilter === 'unassigned' && lecturerIds.length > 0) return false;
    return true;
  });

  const assignLecturerToClass = async (classId: string, lecturerId: string | null) => {
    try {
      await academicService.updateClass(classId, {
        lecturerId: lecturerId ?? null,
        lecturerIds: lecturerId ? [lecturerId] : [],
        primaryLecturerId: lecturerId ?? null,
      });
      await refreshClassData();
      toast.success(lecturerId ? 'Lecturer assigned' : 'Lecturer removed');
      window.dispatchEvent(new CustomEvent('class-updated'));
    } catch (error: any) {
      toast.error(`Failed to update lecturer: ${error?.message || 'Unknown error'}`);
    }
  };

  const visibleEnrollCandidates = useMemo(() => {
    const q = enrollSearch.trim().toLowerCase();
    return enrollCandidates.filter((st) => {
      const enrolled = selectedStudentIds.includes(st.id);
      if (enrollListFilter === 'enrolled' && !enrolled) return false;
      if (enrollListFilter === 'not_enrolled' && enrolled) return false;
      if (!q) return true;
      return (
        st.name.toLowerCase().includes(q) ||
        st.studentId.toLowerCase().includes(q) ||
        st.email.toLowerCase().includes(q)
      );
    });
  }, [enrollCandidates, enrollSearch, enrollListFilter, selectedStudentIds]);

  const intakeLabelById = useMemo(
    () => new Map(programIntakeOptions.map((o) => [o.id, o.label])),
    [programIntakeOptions]
  );

  // University-wide student search for the "Add from other cohorts" view (debounced).
  useEffect(() => {
    if (!enrollOpen || enrollView !== 'find') return;
    const term = enrollFindSearch.trim();
    const intake = enrollFindIntake === 'all' ? null : enrollFindIntake;
    if (term.length < 2 && !intake) {
      setEnrollFindResults([]);
      setEnrollFindLoading(false);
      return;
    }
    let cancelled = false;
    setEnrollFindLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const rows = await searchStudentsUniversityWide({ search: term, programIntakeId: intake, limit: 30 });
        if (!cancelled) setEnrollFindResults(rows);
      } catch {
        if (!cancelled) setEnrollFindResults([]);
      } finally {
        if (!cancelled) setEnrollFindLoading(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [enrollOpen, enrollView, enrollFindSearch, enrollFindIntake]);

  const enrollCohortIds = useMemo(
    () => new Set(enrollCandidates.filter((c) => !c.outsideCohort).map((c) => c.id)),
    [enrollCandidates]
  );

  const addStudentFromFinder = (row: (typeof enrollFindResults)[number]) => {
    setSelectedStudentIds((prev) => (prev.includes(row.id) ? prev : [...prev, row.id]));
    setEnrollCandidates((prev) => {
      if (prev.some((c) => c.id === row.id)) return prev;
      const cohortLabel =
        (row.programIntakeId && intakeLabelById.get(row.programIntakeId)) ||
        [row.program, row.year ? `Year ${row.year}` : '', row.semester ? `Sem ${row.semester}` : '']
          .filter(Boolean)
          .join(' · ');
      return [...prev, { id: row.id, name: row.name, studentId: row.studentId, email: row.email, outsideCohort: true, cohortLabel }].sort(
        (a, b) => a.name.localeCompare(b.name)
      );
    });
  };

  const removeStudentFromSelection = (studentId: string) => {
    setSelectedStudentIds((prev) => prev.filter((id) => id !== studentId));
  };

  const enrollPendingAdds = selectedStudentIds.filter((id) => !enrollOriginalIds.includes(id));
  const enrollPendingRemovals = enrollOriginalIds.filter((id) => !selectedStudentIds.includes(id));
  const enrollOutsideCount = enrollCandidates.filter((c) => c.outsideCohort && selectedStudentIds.includes(c.id)).length;
  const enrollCapacityShortfall =
    enrollCapacity != null && enrollPendingAdds.length > 0 && selectedStudentIds.length > enrollCapacity
      ? selectedStudentIds.length
      : null;

  const resetEnrollModal = () => {
    setEnrollOpen(false);
    setEnrollClass(null);
    setEnrollCandidates([]);
    setSelectedStudentIds([]);
    setEnrollOriginalIds([]);
    setEnrollCapacity(null);
    setEnrollSearch('');
    setEnrollListFilter('all');
    setEnrollView('cohort');
    setEnrollFindSearch('');
    setEnrollFindIntake('all');
    setEnrollFindResults([]);
  };

  const allVisibleEnrollSelected =
    visibleEnrollCandidates.length > 0 &&
    visibleEnrollCandidates.every((st) => selectedStudentIds.includes(st.id));

  const toggleEnrollSelectAllVisible = (checked: boolean) => {
    if (checked) {
      setSelectedStudentIds((prev) => {
        const next = new Set(prev);
        visibleEnrollCandidates.forEach((st) => next.add(st.id));
        return [...next];
      });
    } else {
      setSelectedStudentIds((prev) =>
        prev.filter((id) => !visibleEnrollCandidates.some((st) => st.id === id))
      );
    }
  };

  const openAdd = () => {
    setClassSaving(false);
    setEditingClass(null);
    setForm({ 
      name: '', 
      courseId: '', 
      lecturerId: '', 
      lecturerIds: [],
      primaryLecturerId: '',
      cohortProgramIntakeIds: [],
      programStreamId: '',
      venueId: '', 
      dayOfWeek: '1', 
      startTime: '08:00', 
      endTime: '10:00', 
      capacity: 50 
    });
    setAddEditOpen(true);
  };

  const openEdit = async (cls: ClassRow) => {
    setClassSaving(false);
    setEditingClass(cls);
    // Fetch class details to get full information
    try {
      const classDetails = await academicService.getClassById(cls.id);
      setForm({ 
        name: cls.name, 
        courseId: cls.courseId, 
        lecturerId: cls.lecturerId || '', 
        lecturerIds: ((classDetails as any)?.lecturerIds || (cls.lecturerId ? [cls.lecturerId] : [])) as string[],
        primaryLecturerId:
          ((classDetails as any)?.primaryLecturerId || cls.lecturerId || '') as string,
        cohortProgramIntakeIds:
          ((classDetails as any)?.cohortProgramIntakeIds ||
            ((classDetails as any)?.programIntakeId ? [(classDetails as any).programIntakeId] : [])) as string[],
        programStreamId: ((classDetails as any)?.programStreamId || '') as string,
        venueId: (classDetails as any)?.venueId || '', 
        dayOfWeek: String((classDetails as any)?.dayOfWeek ?? 1), 
        startTime: (classDetails as any)?.startTime || '08:00', 
        endTime: (classDetails as any)?.endTime || '10:00', 
        capacity: (classDetails as any)?.capacity ?? 50 
      });
    } catch (error) {
      // Fallback to basic info if API fails
      setForm({ 
        name: cls.name, 
        courseId: cls.courseId, 
        lecturerId: cls.lecturerId || '', 
        lecturerIds: cls.lecturerId ? [cls.lecturerId] : [],
        primaryLecturerId: cls.lecturerId || '',
        cohortProgramIntakeIds: [],
        programStreamId: '',
        venueId: '', 
        dayOfWeek: '1', 
        startTime: '08:00', 
        endTime: '10:00', 
        capacity: 50 
      });
    }
    setAddEditOpen(true);
  };

  const saveClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (classSaving) return;

    const trimmedName = form.name.trim();
    if (!trimmedName) {
      toast.error('Please enter a class name');
      return;
    }
    if (!form.courseId) {
      toast.error('Please select a course');
      return;
    }

    const effectiveLecturerIds = [...new Set((form.lecturerIds || []).filter(Boolean))];
    if (!editingClass && effectiveLecturerIds.length === 0 && !form.lecturerId) {
      toast.error('Please select at least one lecturer');
      return;
    }
    const primaryLecturerId =
      form.primaryLecturerId || form.lecturerId || effectiveLecturerIds[0] || '';
    if (effectiveLecturerIds.length > 0 && primaryLecturerId && !effectiveLecturerIds.includes(primaryLecturerId)) {
      toast.error('Primary lecturer must be in lecturer pool');
      return;
    }

    const wasEditing = Boolean(editingClass);
    setClassSaving(true);
    try {
      if (editingClass) {
        await academicService.updateClass(editingClass.id, {
          name: trimmedName,
          courseId: form.courseId,
          lecturerId: primaryLecturerId || undefined,
          lecturerIds: effectiveLecturerIds.length > 0 ? effectiveLecturerIds : undefined,
          primaryLecturerId: primaryLecturerId || undefined,
          programIntakeIds: form.cohortProgramIntakeIds,
          programIntakeId: form.cohortProgramIntakeIds[0] || undefined,
          programStreamId: form.programStreamId || null,
          venueId: form.venueId || undefined,
          dayOfWeek: parseInt(form.dayOfWeek, 10),
          startTime: form.startTime,
          endTime: form.endTime,
          capacity: form.capacity,
        });
      } else {
        await academicService.createClass({
          name: trimmedName,
          courseId: form.courseId,
          lecturerId: primaryLecturerId || undefined,
          lecturerIds: effectiveLecturerIds.length > 0 ? effectiveLecturerIds : undefined,
          primaryLecturerId: primaryLecturerId || undefined,
          programIntakeIds: form.cohortProgramIntakeIds,
          programIntakeId: form.cohortProgramIntakeIds[0] || undefined,
          programStreamId: form.programStreamId || null,
          venueId: form.venueId || '',
          capacity: form.capacity,
          dayOfWeek: parseInt(form.dayOfWeek, 10),
          startTime: form.startTime,
          endTime: form.endTime,
          enrolledCount: 0,
        } as any);
      }

      setAddEditOpen(false);
      setEditingClass(null);
      toast.success(wasEditing ? 'Class updated successfully' : 'Class created successfully');
      window.dispatchEvent(new CustomEvent('class-updated'));
      void refreshClassData().catch((error) => {
        console.error('Error refreshing class data:', error);
      });
    } catch (error) {
      console.error('Error saving class:', error);
      toast.error(getApiErrorMessage(error, 'Failed to save class. Please try again.'));
    } finally {
      setClassSaving(false);
    }
  };

  const openEnrollForClass = async (cls: ClassRow) => {
    setEnrollClass(cls);
    setEnrollOpen(true);
    setEnrollLoading(true);
    setEnrollSearch('');
    setEnrollListFilter('all');
    setEnrollCandidates([]);
    setEnrollScopeLabel('');
    setEnrollOriginalIds([]);
    setEnrollCapacity(null);
    setEnrollView('cohort');
    setEnrollFindSearch('');
    setEnrollFindIntake('all');
    setEnrollFindResults([]);
    try {
      const classDetails = (await academicService.getClassById(cls.id)) as {
        programIntakeId?: string | null;
        cohortProgramIntakeIds?: string[];
        capacity?: number | null;
      } | null;
      setEnrollCapacity(typeof classDetails?.capacity === 'number' ? classDetails.capacity : null);
      const programIntakeIds = [
        ...(classDetails?.cohortProgramIntakeIds || []),
        ...(classDetails?.programIntakeId ? [classDetails.programIntakeId] : []),
      ].filter((v, i, a) => !!v && a.indexOf(v) === i);
      const primaryProgramIntakeId = programIntakeIds[0] ?? null;
      setEnrollScopeLabel(
        programIntakeIds.length > 1
          ? `Students in ${programIntakeIds.length} linked intake cohorts`
          : primaryProgramIntakeId
            ? 'Students in this class intake cohort'
            : ''
      );

      const enrollmentRows = await enrollmentService.getClassEnrollments(cls.id);
      const enrolledIds = extractEnrolledStudentIdsFromClassEnrollments(enrollmentRows);
      setSelectedStudentIds(enrolledIds);
      setEnrollOriginalIds(enrolledIds);

      const candidateGroups = await Promise.all(
        (programIntakeIds.length > 0 ? programIntakeIds : [null]).map((id) =>
          fetchStudentsForEnrollmentScope({
            programIntakeId: id,
            programId: null,
          })
        )
      );
      const candidateMap = new Map<string, EnrollCandidateRow>();
      for (const group of candidateGroups) {
        for (const c of group) candidateMap.set(c.id, c);
      }
      // Students enrolled from other cohorts (retakers etc.) are listed too, so they can be seen and removed.
      for (const row of enrollmentRows as Array<{
        isImplicit?: boolean;
        studentId?: string;
        student?: { id?: string; firstName?: string; lastName?: string; studentNumber?: string; email?: string; programIntakeId?: string | null };
      }>) {
        if (row.isImplicit) continue;
        const id = row.studentId ?? row.student?.id;
        if (!id || candidateMap.has(id)) continue;
        const s = row.student ?? {};
        candidateMap.set(id, {
          id,
          name: `${s.firstName || ''} ${s.lastName || ''}`.trim() || s.email || id,
          studentId: s.studentNumber ?? '',
          email: s.email ?? '',
          outsideCohort: true,
          cohortLabel: (s.programIntakeId && intakeLabelById.get(s.programIntakeId)) || 'Other cohort',
        });
      }
      // Show each enrolled student's enrollment type (Retake / Extra badge).
      for (const row of enrollmentRows as Array<{ isImplicit?: boolean; studentId?: string; student?: { id?: string }; enrollmentType?: string; attemptNumber?: number }>) {
        if (row.isImplicit) continue;
        const cand = candidateMap.get(row.studentId ?? row.student?.id ?? '');
        if (cand) {
          cand.enrollmentType = row.enrollmentType;
          cand.attemptNumber = row.attemptNumber;
        }
      }
      const candidates = [...candidateMap.values()].sort((a, b) => a.name.localeCompare(b.name));
      if (candidates.length === 0 && !primaryProgramIntakeId) {
        toast.warning('This class has no intake scope. Link it to a program intake in Timetable Builder first.');
      }
      setEnrollCandidates(candidates);
    } catch (error) {
      console.error('Error loading enrollments:', error);
      setSelectedStudentIds([]);
      setEnrollCandidates([]);
      toast.error('Failed to load enrollment data for this class.');
    } finally {
      setEnrollLoading(false);
    }
  };

  const saveEnrollmentsForClass = async () => {
    if (!enrollClass) return;
    setEnrollSaving(true);
    try {
      const currentEnrollments = await enrollmentService.getClassEnrollments(enrollClass.id);
      const currentStudentIds = extractEnrolledStudentIdsFromClassEnrollments(currentEnrollments);
      
      const toAdd = selectedStudentIds.filter((id) => !currentStudentIds.includes(id));
      const toRemove = currentStudentIds.filter((id) => !selectedStudentIds.includes(id));
      
      for (const studentId of toRemove) {
        const enrollment = (
          currentEnrollments as Array<{ id?: string; studentId?: string; student?: { id?: string } }>
        ).find((e) => (e.studentId ?? e.student?.id) === studentId);
        if (enrollment?.id) {
          await enrollmentService.deleteEnrollment(enrollment.id);
        }
      }
      
      let addErrors: string[] = [];
      if (toAdd.length > 0) {
        // Enrolling refuses students beyond the class capacity; raise it to fit the new total first.
        const projected = currentStudentIds.length - toRemove.length + toAdd.length;
        if (enrollCapacity != null && projected > enrollCapacity) {
          await academicService.updateClass(enrollClass.id, { capacity: projected } as any);
          setEnrollCapacity(projected);
        }
        const res = (await enrollmentService.bulkEnroll({
          classId: enrollClass.id,
          studentIds: toAdd,
          status: 'Active',
        })) as { errors?: string[]; data?: { errors?: string[] } } | undefined;
        addErrors = res?.errors ?? res?.data?.errors ?? [];
      }

      const refreshed = await enrollmentService.getClassEnrollments(enrollClass.id);
      const finalIds = extractEnrolledStudentIdsFromClassEnrollments(refreshed);
      if (addErrors.length > 0) {
        toast.error(`Some students could not be enrolled: ${addErrors.slice(0, 3).join('; ')}`);
      }
      window.dispatchEvent(new CustomEvent('class-updated'));

      setClasses((prev) =>
        prev.map((c) => (c.id === enrollClass.id ? { ...c, students: finalIds.length } : c))
      );
      resetEnrollModal();
      await refreshClassData();
      toast.success(
        `Enrollments updated (${finalIds.length} student${finalIds.length !== 1 ? 's' : ''} enrolled).`
      );
    } catch (error: any) {
      console.error('Error saving enrollments:', error);
      toast.error(error?.message || 'Failed to save enrollments. Please try again.');
    } finally {
      setEnrollSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-md border bg-white p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Checkbox id="classes-scope-enabled" checked={scopeEnabled} onCheckedChange={(v) => setScopeEnabled(!!v)} />
            <Label htmlFor="classes-scope-enabled" className="font-normal">
              Filter by intake scope (Program + Year + Semester + Intake)
            </Label>
          </div>
          {programIntakeId ? (
            <div className="text-xs text-muted-foreground">
              Active filter: <span className="font-mono">{programIntakeId}</span>
            </div>
          ) : (
            <div className="text-xs text-muted-foreground">No intake filter</div>
          )}
        </div>

        {scopeEnabled ? (
          <div className="mt-3">
            <ProgramIntakeScopeFilter
              scope={classIntakeScope}
              intakeField="type"
              showSchool={false}
              bordered={false}
              className="p-0"
              actionButton={{
                label: 'Apply',
                onClick: applyScopeFilter,
                loading: scopeLoading,
                disabled: !classIntakeScope.programId,
              }}
              secondaryAction={{
                label: 'Clear',
                onClick: clearScopeFilter,
                loading: scopeLoading,
                disabled: !programIntakeId,
                variant: 'ghost',
              }}
            />
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <AcademicTermFilter
          value={termFilter}
          onChange={(sel) => {
            setTermFilter(sel.value);
            setTermQueryId(sel.academicTermId);
            setTermClassStatus(sel.classStatusHint);
          }}
          triggerClassName="w-[240px]"
        />
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search classes..." className="pl-8" value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
        </div>
        <Combobox
          options={[
            { value: 'all', label: 'All lecturers' },
            ...allLecturers.map((l) => ({ value: l.id, label: l.name })),
          ]}
          value={lecturerFilter}
          onValueChange={(v) => setLecturerFilter(v || 'all')}
          placeholder="Filter by lecturer"
          searchPlaceholder="Search lecturers..."
          emptyText="No lecturer found."
          initialDisplayCount={15}
          className="w-[220px]"
          disabled={lecturersLoading}
          loading={lecturersLoading}
        />
        <Select value={assignmentFilter} onValueChange={(v: 'all' | 'assigned' | 'unassigned') => setAssignmentFilter(v)}>
          <SelectTrigger className="w-[180px]">
            <SelectValue placeholder="Assignment" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All classes</SelectItem>
            <SelectItem value="assigned">With lecturer</SelectItem>
            <SelectItem value="unassigned">Without lecturer</SelectItem>
          </SelectContent>
        </Select>
        <ResetFiltersButton onClick={resetClassListFilters} disabled={!hasClassListFiltersApplied} />
        <Button
          variant="outline"
          onClick={openTimetableBuilderForScope}
          disabled={!scopeEnabled || !classIntakeScope.programId}
        >
          <Calendar className="mr-2 h-4 w-4" /> Create in Timetable Builder
        </Button>
      </div>

      <div className="rounded-md border bg-white">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Class Name</TableHead>
              <TableHead>Course</TableHead>
              <TableHead>Lecturer</TableHead>
              <TableHead>Students</TableHead>
              <TableHead>Default Venue</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredClasses.map((cls) => (
              <TableRow key={cls.id}>
                <TableCell className="font-medium">{cls.name}</TableCell>
                <TableCell>{cls.course}</TableCell>
                <TableCell>
                  <Combobox
                    options={buildLecturerComboboxOptions(allLecturers, {
                      id: cls.lecturerId,
                      name: cls.lecturerName,
                    })}
                    value={cls.lecturerId || '__none__'}
                    onValueChange={(v) =>
                      assignLecturerToClass(cls.id, v === '__none__' ? null : v)
                    }
                    placeholder="Select lecturer"
                    searchPlaceholder="Search all lecturers..."
                    emptyText="No lecturer found."
                    initialDisplayCount={15}
                    className="w-[min(240px,100%)]"
                    disabled={lecturersLoading}
                    loading={lecturersLoading}
                    selectedLabel={
                      cls.lecturerId && cls.lecturerName !== '—'
                        ? cls.lecturerIds && cls.lecturerIds.length > 1
                          ? `${cls.lecturerName} (+${cls.lecturerIds.length - 1})`
                          : cls.lecturerName
                        : undefined
                    }
                  />
                </TableCell>
                <TableCell>{cls.students}</TableCell>
                <TableCell>{cls.room}</TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button variant="ghost" size="sm" onClick={() => openEnrollForClass(cls)}><Users className="h-4 w-4 mr-1" /> Enrollments</Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openEdit(cls)}
                      disabled={cls.isActive === false}
                      title={cls.isActive === false ? 'Inactive class is read-only' : 'Edit class'}
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    {cls.isActive !== false && (
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Deactivate class"
                        onClick={() => {
                          setDeactivatingClassRow(cls);
                          setDeactivateOpen(true);
                        }}
                      >
                        <EyeOff className="h-4 w-4 text-amber-700" />
                      </Button>
                    )}
                    <Button variant="ghost" size="sm" onClick={async () => {
                      if (confirm(`Delete class "${cls.name}" permanently?`)) {
                        try {
                          await academicService.deleteClass(cls.id);
                          await refreshClassData();
                          window.dispatchEvent(new CustomEvent('class-updated'));
                        } catch (error: any) {
                          const code = error?.response?.data?.code;
                          const errorMsg = error?.response?.data?.message || error?.message || 'Failed to delete class';
                          if (code === 'CLASS_HAS_ENROLLMENTS') {
                            setDeactivatingClassRow(cls);
                            setDeactivateOpen(true);
                            toast.error(errorMsg);
                          } else {
                            toast.error(`Failed to delete class: ${errorMsg}`);
                          }
                        }
                      }
                    }}><Trash2 className="h-4 w-4 text-red-600" /></Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {classesTotal > 0 && (
          <div className="flex items-center justify-between border-t px-4 py-2">
            <span className="text-sm text-muted-foreground">{classesTotal} total</span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" disabled={classesPage <= 1} onClick={() => loadClasses(classesPage - 1, classListParams())}>Previous</Button>
              <span className="text-sm">Page {classesPage} of {Math.max(1, Math.ceil(classesTotal / pageSize))}</span>
              <Button variant="outline" size="sm" disabled={classesPage >= Math.ceil(classesTotal / pageSize)} onClick={() => loadClasses(classesPage + 1, classListParams())}>Next</Button>
            </div>
          </div>
        )}
      </div>

      <Dialog open={deactivateOpen} onOpenChange={setDeactivateOpen}>
        <DialogContent className="w-[95vw] max-w-md">
          <DialogHeader>
            <DialogTitle>Deactivate Class</DialogTitle>
            <DialogDescription>
              Deactivate &quot;{deactivatingClassRow?.name}&quot;? It will be hidden from schedules and class lists but kept for records.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeactivateOpen(false)} disabled={deactivating}>
              Cancel
            </Button>
            <Button
              className="bg-amber-700 hover:bg-amber-800 text-white"
              disabled={deactivating}
              onClick={async () => {
                if (!deactivatingClassRow) return;
                setDeactivating(true);
                try {
                  await academicService.deactivateClass(deactivatingClassRow.id);
                  toast.success('Class deactivated');
                  setDeactivateOpen(false);
                  setDeactivatingClassRow(null);
                  await refreshClassData();
                  window.dispatchEvent(new CustomEvent('class-updated'));
                } catch (error: any) {
                  toast.error(error?.response?.data?.message || error?.message || 'Failed to deactivate');
                } finally {
                  setDeactivating(false);
                }
              }}
            >
              {deactivating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Deactivate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={addEditOpen}
        onOpenChange={(open) => {
          if (classSaving) return;
          setAddEditOpen(open);
          if (!open) setEditingClass(null);
        }}
      >
        <DialogContent className="flex w-[95vw] max-w-2xl max-h-[min(90dvh,900px)] flex-col gap-0 overflow-hidden p-0 sm:w-full">
          <DialogHeader className="shrink-0 border-b px-5 py-4 sm:px-6">
            <DialogTitle>{editingClass ? 'Edit class' : 'Add class group'}</DialogTitle>
            <DialogDescription>Set course, lecturer assignment, schedule, and venue. Use Enrollments on the table to assign students.</DialogDescription>
          </DialogHeader>
          <form onSubmit={saveClass} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
            <div className="space-y-2">
              <Label>Class name</Label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required placeholder="e.g. SWE II - Group A" />
            </div>
            <div className="space-y-2">
              <Label>Course</Label>
                <Combobox
                  options={adminCourses.map((co) => ({
                    value: co.id,
                    label: `${co.code} – ${co.name}`,
                  }))}
                  value={form.courseId || undefined}
                  onValueChange={(v) => setForm((f) => ({ ...f, courseId: v, programStreamId: '' }))}
                  placeholder="Select course"
                  searchPlaceholder="Search courses..."
                  emptyText="No course found."
                  initialDisplayCount={10}
                />
            </div>
            {classStreams.length > 0 ? (
              <div className="space-y-2">
                <Label>Specialization stream</Label>
                <Select
                  value={form.programStreamId || '__none__'}
                  onValueChange={(v) => setForm((f) => ({ ...f, programStreamId: v === '__none__' ? '' : v }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Shared (all students in cohort)" />
                  </SelectTrigger>
                <SelectContent>
                    <SelectItem value="__none__">Shared (all students in cohort)</SelectItem>
                    {classStreams.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name} ({s.code})
                      </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            ) : null}
            <div className="space-y-2">
              <Label>Lecturer *</Label>
              <Combobox
                options={
                  editingClass
                    ? buildLecturerComboboxOptions(allLecturers, {
                        id: form.lecturerId || null,
                        name: editingClass.lecturerName,
                      })
                    : allLecturers.map((l) => ({
                        value: String(l.id),
                        label: l.name,
                      }))
                }
                value={form.lecturerId || (editingClass ? '__none__' : '')}
                onValueChange={(v) =>
                  setForm((f) => {
                    const nextId = v === '__none__' ? '' : v;
                    if (!nextId) {
                      return { ...f, lecturerId: '', primaryLecturerId: '', lecturerIds: [] };
                    }
                    const set = new Set(f.lecturerIds);
                    set.add(nextId);
                    return {
                      ...f,
                      lecturerId: nextId,
                      primaryLecturerId: nextId,
                      lecturerIds: [...set],
                    };
                  })
                }
                placeholder={editingClass ? 'Select lecturer' : 'Select lecturer (required)'}
                searchPlaceholder="Search all lecturers..."
                emptyText="No lecturer found."
                initialDisplayCount={15}
                disabled={lecturersLoading}
                loading={lecturersLoading}
              />
              <div className="rounded-md border p-3 space-y-2">
                <div className="text-xs text-muted-foreground">
                  Lecturer pool — search above to add; uncheck to remove
                </div>
                {form.lecturerIds.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No lecturers in the pool yet.</p>
                ) : (
                  <div className="max-h-32 space-y-2 overflow-y-auto">
                    {allLecturers
                      .filter((l) => form.lecturerIds.includes(l.id))
                      .map((l) => (
                        <label key={l.id} className="flex items-center gap-2 text-sm">
                          <Checkbox
                            checked
                            onCheckedChange={(v) => {
                              setForm((f) => {
                                const next = new Set(f.lecturerIds);
                                if (v) next.add(l.id);
                                else next.delete(l.id);
                                const ids = [...next];
                                const primary =
                                  ids.includes(f.primaryLecturerId) ? f.primaryLecturerId : ids[0] || '';
                                return {
                                  ...f,
                                  lecturerIds: ids,
                                  primaryLecturerId: primary,
                                  lecturerId: primary,
                                };
                              });
                            }}
                          />
                          <span>{l.name}</span>
                        </label>
                      ))}
                  </div>
                )}
                <div className="space-y-1">
                  <Label>Primary lecturer</Label>
                  <Select
                    value={form.primaryLecturerId || 'none'}
                    onValueChange={(v) =>
                      setForm((f) => ({
                        ...f,
                        primaryLecturerId: v === 'none' ? '' : v,
                        lecturerId: v === 'none' ? '' : v,
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select primary lecturer" />
                    </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— None —</SelectItem>
                      {allLecturers
                        .filter((l) => form.lecturerIds.includes(l.id))
                        .map((l) => (
                          <SelectItem key={l.id} value={l.id}>
                            {l.name}
                          </SelectItem>
                  ))}
                </SelectContent>
              </Select>
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Combined cohort intakes</Label>
              <div className="max-h-32 space-y-2 overflow-y-auto rounded-md border p-3">
                {programIntakeOptions.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No program intakes available for this scope.</p>
                ) : null}
                {programIntakeOptions.map((opt) => (
                  <label key={opt.id} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={form.cohortProgramIntakeIds.includes(opt.id)}
                      onCheckedChange={(v) =>
                        setForm((f) => {
                          const next = new Set(f.cohortProgramIntakeIds);
                          if (v) next.add(opt.id);
                          else next.delete(opt.id);
                          return { ...f, cohortProgramIntakeIds: [...next] };
                        })
                      }
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
            </div>
            </div>
            <div className="space-y-2">
              <Label>Venue</Label>
              <Combobox
                options={[
                  { value: 'none', label: '— None —' },
                  ...venues.map((v) => ({
                    value: v.id,
                    label: `${v.name}${v.code ? ` (${v.code})` : ''}`,
                  })),
                ]}
                value={form.venueId || 'none'}
                onValueChange={(v) => setForm((f) => ({ ...f, venueId: v === 'none' ? '' : v }))}
                placeholder="Select venue"
                searchPlaceholder="Search venues..."
                emptyText="No venue found."
                initialDisplayCount={10}
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Day of Week</Label>
                <Select value={form.dayOfWeek} onValueChange={v => setForm(f => ({ ...f, dayOfWeek: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Sunday</SelectItem>
                    <SelectItem value="1">Monday</SelectItem>
                    <SelectItem value="2">Tuesday</SelectItem>
                    <SelectItem value="3">Wednesday</SelectItem>
                    <SelectItem value="4">Thursday</SelectItem>
                    <SelectItem value="5">Friday</SelectItem>
                    <SelectItem value="6">Saturday</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Capacity</Label>
                <Input 
                  type="number" 
                  value={form.capacity} 
                  onChange={e => setForm(f => ({ ...f, capacity: parseInt(e.target.value, 10) || 50 }))} 
                  min="1"
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label>Start Time</Label>
                <Input 
                  type="time" 
                  value={form.startTime} 
                  onChange={e => setForm(f => ({ ...f, startTime: e.target.value }))} 
                  required
                />
              </div>
              <div className="space-y-2">
                <Label>End Time</Label>
                <Input 
                  type="time" 
                  value={form.endTime} 
                  onChange={e => setForm(f => ({ ...f, endTime: e.target.value }))} 
                  required
                />
              </div>
            </div>
            </div>
            <DialogFooter className="shrink-0 gap-2 border-t bg-background px-5 py-4 sm:px-6">
              <Button
                type="button"
                variant="outline"
                disabled={classSaving}
                onClick={() => setAddEditOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" className="bg-[#015F2B] hover:bg-[#014022]" disabled={classSaving}>
                {classSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                {classSaving
                  ? editingClass
                    ? 'Saving…'
                    : 'Adding…'
                  : editingClass
                    ? 'Save'
                    : 'Add class'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={enrollOpen}
        onOpenChange={(open) => {
          if (!open && !enrollSaving) resetEnrollModal();
        }}
      >
        <DialogContent className="flex w-[95vw] max-w-4xl max-h-[min(90dvh,900px)] flex-col gap-0 overflow-hidden p-0 sm:w-full">
          <DialogHeader className="shrink-0 border-b px-5 py-4 sm:px-6">
            <DialogTitle>Manage enrollments</DialogTitle>
            <DialogDescription>
              {enrollClass
                ? `${enrollClass.name} · ${enrollClass.course}${enrollScopeLabel ? ` · ${enrollScopeLabel}` : ''}`
                : 'Select students for this class.'}
            </DialogDescription>
          </DialogHeader>
          {enrollLoading ? (
            <div className="flex flex-1 justify-center py-12">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : (
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
              <div className="inline-flex rounded-md border bg-muted/40 p-1" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={enrollView === 'cohort'}
                  onClick={() => setEnrollView('cohort')}
                  className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${
                    enrollView === 'cohort' ? 'bg-white shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Class list ({selectedStudentIds.length})
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={enrollView === 'find'}
                  onClick={() => setEnrollView('find')}
                  className={`flex items-center gap-1.5 rounded px-3 py-1.5 text-sm font-medium transition-colors ${
                    enrollView === 'find' ? 'bg-white shadow-sm text-foreground' : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Plus className="h-3.5 w-3.5" /> Add from other cohorts
                </button>
              </div>

              {enrollView === 'cohort' ? (
                <>
                  <div className="flex flex-wrap items-end gap-3 rounded-md border bg-muted/30 p-3">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        placeholder="Search name, reg. no., email..."
                        className="pl-8 h-9"
                        value={enrollSearch}
                        onChange={(e) => setEnrollSearch(e.target.value)}
                      />
                    </div>
                    <Select
                      value={enrollListFilter}
                      onValueChange={(v) => setEnrollListFilter(v as 'all' | 'enrolled' | 'not_enrolled')}
                    >
                      <SelectTrigger className="h-9 w-[160px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All students</SelectItem>
                        <SelectItem value="enrolled">Enrolled only</SelectItem>
                        <SelectItem value="not_enrolled">Not enrolled</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {selectedStudentIds.length} enrolled
                    {enrollOutsideCount > 0 ? ` (${enrollOutsideCount} from other cohorts)` : ''} ·{' '}
                    {enrollCohortIds.size} in cohort · {visibleEnrollCandidates.length} shown
                  </p>
                  <div className="max-h-[min(45dvh,380px)] overflow-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-10">
                            <Checkbox
                              checked={allVisibleEnrollSelected}
                              onCheckedChange={(c) => toggleEnrollSelectAllVisible(!!c)}
                              aria-label="Select all visible"
                            />
                          </TableHead>
                          <TableHead>Student</TableHead>
                          <TableHead>Reg. no.</TableHead>
                          <TableHead>Email</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {enrollCandidates.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                              No students in this class cohort. Use &quot;Add from other cohorts&quot; to find any
                              student, or link the class to a program intake.
                            </TableCell>
                          </TableRow>
                        ) : visibleEnrollCandidates.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                              No students match your search or filter.{' '}
                              <button
                                type="button"
                                className="text-[#015F2B] underline underline-offset-2"
                                onClick={() => {
                                  setEnrollFindSearch(enrollSearch);
                                  setEnrollView('find');
                                }}
                              >
                                Search the whole university
                              </button>
                            </TableCell>
                          </TableRow>
                        ) : (
                          visibleEnrollCandidates.map((st) => (
                            <TableRow key={st.id}>
                              <TableCell>
                                <Checkbox
                                  id={`enroll-st-${st.id}`}
                                  checked={selectedStudentIds.includes(st.id)}
                                  onCheckedChange={(c) =>
                                    setSelectedStudentIds((prev) =>
                                      c ? [...prev, st.id] : prev.filter((id) => id !== st.id)
                                    )
                                  }
                                />
                              </TableCell>
                              <TableCell className="font-medium">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span>{st.name}</span>
                                  {st.enrollmentType === 'Retake' ? (
                                    <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800 font-normal">
                                      Retake · attempt {st.attemptNumber ?? 2}
                                    </Badge>
                                  ) : st.enrollmentType === 'Extra' ? (
                                    <Badge variant="outline" className="border-slate-300 bg-slate-50 text-slate-700 font-normal">
                                      Extra
                                    </Badge>
                                  ) : st.outsideCohort ? (
                                    <Badge variant="outline" className="border-sky-300 bg-sky-50 text-sky-800 font-normal">
                                      {st.enrollmentType === 'Regular' ? 'Combined class' : 'Other cohort'}
                                    </Badge>
                                  ) : null}
                                  {enrollPendingAdds.includes(st.id) ? (
                                    <Badge variant="outline" className="border-green-300 bg-green-50 text-green-800 font-normal">
                                      To add
                                    </Badge>
                                  ) : enrollPendingRemovals.includes(st.id) ? (
                                    <Badge variant="outline" className="border-red-300 bg-red-50 text-red-700 font-normal">
                                      To remove
                                    </Badge>
                                  ) : null}
                                </div>
                                {st.outsideCohort && st.cohortLabel ? (
                                  <div className="text-xs font-normal text-muted-foreground">{st.cohortLabel}</div>
                                ) : null}
                              </TableCell>
                              <TableCell className="font-mono text-sm">{st.studentId || '—'}</TableCell>
                              <TableCell className="text-sm text-muted-foreground">{st.email || '—'}</TableCell>
                            </TableRow>
                          ))
                        )}
                      </TableBody>
                    </Table>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-sm text-muted-foreground">
                    Find any active student in the university (for example a retaker) and add them to this class.
                  </p>
                  <div className="flex flex-wrap items-end gap-3 rounded-md border bg-muted/30 p-3">
                    <div className="relative flex-1 min-w-[220px]">
                      <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input
                        autoFocus
                        placeholder="Name, reg. no. or email (min. 2 characters)"
                        className="pl-8 h-9"
                        value={enrollFindSearch}
                        onChange={(e) => setEnrollFindSearch(e.target.value)}
                      />
                    </div>
                    <Select value={enrollFindIntake} onValueChange={setEnrollFindIntake}>
                      <SelectTrigger className="h-9 w-full sm:w-[260px]">
                        <SelectValue placeholder="All cohorts" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All cohorts</SelectItem>
                        {programIntakeOptions.map((opt) => (
                          <SelectItem key={opt.id} value={opt.id}>
                            {opt.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="max-h-[min(45dvh,380px)] overflow-auto rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Student</TableHead>
                          <TableHead>Reg. no.</TableHead>
                          <TableHead>Cohort</TableHead>
                          <TableHead className="w-[130px] text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {enrollFindLoading ? (
                          <TableRow>
                            <TableCell colSpan={4} className="py-8 text-center">
                              <Loader2 className="mx-auto h-5 w-5 animate-spin text-muted-foreground" />
                            </TableCell>
                          </TableRow>
                        ) : enrollFindSearch.trim().length < 2 && enrollFindIntake === 'all' ? (
                          <TableRow>
                            <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                              Type a name or reg. no., or pick a cohort, to find students.
                            </TableCell>
                          </TableRow>
                        ) : enrollFindResults.length === 0 ? (
                          <TableRow>
                            <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                              No active students match.
                            </TableCell>
                          </TableRow>
                        ) : (
                          enrollFindResults.map((row) => {
                            const selected = selectedStudentIds.includes(row.id);
                            const wasEnrolled = enrollOriginalIds.includes(row.id);
                            const inCohort = enrollCohortIds.has(row.id);
                            const cohort =
                              (row.programIntakeId && intakeLabelById.get(row.programIntakeId)) ||
                              [row.program, row.year ? `Year ${row.year}` : '', row.semester ? `Sem ${row.semester}` : '']
                                .filter(Boolean)
                                .join(' · ') ||
                              '—';
                            return (
                              <TableRow key={row.id} className={selected ? 'bg-green-50/50' : ''}>
                                <TableCell className="font-medium">
                                  <div>{row.name}</div>
                                  {row.email ? <div className="text-xs font-normal text-muted-foreground">{row.email}</div> : null}
                                </TableCell>
                                <TableCell className="font-mono text-sm">{row.studentId || '—'}</TableCell>
                                <TableCell className="text-sm">
                                  {cohort}
                                  {inCohort ? (
                                    <Badge variant="outline" className="ml-1.5 font-normal">This class cohort</Badge>
                                  ) : null}
                                </TableCell>
                                <TableCell className="text-right">
                                  {selected ? (
                                    <div className="flex items-center justify-end gap-2">
                                      <span className="text-xs font-medium text-green-700">
                                        {wasEnrolled ? 'Enrolled' : 'Added'}
                                      </span>
                                      {!wasEnrolled ? (
                                        <Button
                                          type="button"
                                          variant="ghost"
                                          size="sm"
                                          className="h-7 px-2 text-xs"
                                          onClick={() => removeStudentFromSelection(row.id)}
                                        >
                                          Undo
                                        </Button>
                                      ) : null}
                                    </div>
                                  ) : (
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="h-7"
                                      onClick={() => addStudentFromFinder(row)}
                                    >
                                      <Plus className="mr-1 h-3.5 w-3.5" /> Add
                                    </Button>
                                  )}
                                </TableCell>
                              </TableRow>
                            );
                          })
                        )}
                      </TableBody>
                    </Table>
                  </div>
                  {enrollFindResults.length >= 30 ? (
                    <p className="text-xs text-muted-foreground">Showing the first 30 matches. Refine the search to narrow it down.</p>
                  ) : null}
                </>
              )}

              {enrollCapacityShortfall != null ? (
                <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    This class has a capacity of {enrollCapacity}. Saving will raise it to {enrollCapacityShortfall} so
                    the new students can be enrolled.
                  </span>
                </div>
              ) : null}
            </div>
          )}
          <DialogFooter className="shrink-0 flex-col gap-2 border-t bg-background px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="text-xs text-muted-foreground">
              {enrollPendingAdds.length === 0 && enrollPendingRemovals.length === 0
                ? 'No changes yet'
                : `Pending: ${enrollPendingAdds.length} to add · ${enrollPendingRemovals.length} to remove`}
            </p>
            <div className="flex gap-2">
              <Button variant="outline" onClick={resetEnrollModal} disabled={enrollSaving}>
                Cancel
              </Button>
              <Button
                onClick={() => void saveEnrollmentsForClass()}
                className="bg-[#015F2B]"
                disabled={enrollLoading || enrollSaving || !enrollClass}
              >
                {enrollSaving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Save enrollments
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// -----------------------------------------------------------------------------
// SUB-COMPONENT: Timetables Tab (from academic classes API)
// -----------------------------------------------------------------------------
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_OPTIONS = [
  { value: 'all', label: 'All days' },
  { value: '0', label: 'Sunday' },
  { value: '1', label: 'Monday' },
  { value: '2', label: 'Tuesday' },
  { value: '3', label: 'Wednesday' },
  { value: '4', label: 'Thursday' },
  { value: '5', label: 'Friday' },
  { value: '6', label: 'Saturday' },
];

function TimetablesTab({ onScheduleClass }: { onScheduleClass?: () => void }) {
  const DEFAULT_TIMETABLE_FILTERS = {
    programId: '',
    program: '',
    year: '',
    semester: '',
    intakeType: 'Day',
    day: '',
    courseCode: '',
    classStatus: 'active' as 'active' | 'inactive' | 'all',
    academicTermFilter: TERM_FILTER_ACTIVE as AcademicTermFilterValue,
    academicTermId: undefined as string | undefined,
  };
  const [classes, setClasses] = useState<TimetableClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<any>(null);
  const [importScope, setImportScope] = useState({ programId: '', year: 1, semester: 1 });
  const [allPrograms, setAllPrograms] = useState<{ id: string; name: string; code: string; duration?: number }[]>([]);
  const [activeTermLabel, setActiveTermLabel] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<TimetableClass | null>(null);
  const [editForm, setEditForm] = useState({ dayOfWeek: 1, lecturerId: '', venueId: '', capacity: 50, startTime: '', endTime: '' });
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [deactivatingClass, setDeactivatingClass] = useState<TimetableClass | null>(null);
  const [deactivating, setDeactivating] = useState(false);
  const [reactivateOpen, setReactivateOpen] = useState(false);
  const [reactivatingClass, setReactivatingClass] = useState<TimetableClass | null>(null);
  const [reactivating, setReactivating] = useState(false);
  const [venues, setVenues] = useState<{ id: string; name: string }[]>([]);
  const [lecturers, setLecturers] = useState<{ id: string; name: string }[]>([]);
  const [filters, setFilters] = useState({ ...DEFAULT_TIMETABLE_FILTERS });
  const [timetablePrograms, setTimetablePrograms] = useState<{ id: string; name: string; code: string; duration?: number }[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleExportExcel = async () => {
    const programId = filters.programId && filters.programId !== '__all__' ? filters.programId : '';
    const year = filters.year ? parseInt(filters.year, 10) : null;
    const semester = filters.semester ? parseInt(filters.semester, 10) : null;
    if (!programId || year == null || semester == null) {
      toast.error('Select Program, Year and Semester first');
      return;
    }
    try {
      const base = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
      const params = new URLSearchParams();
      params.set('programId', programId);
      params.set('year', String(year));
      params.set('semester', String(semester));
      params.set('intakeType', filters.intakeType || 'Day');
      params.set('format', 'excel');
      const url = `${base}/timetable/export?${params.toString()}`;
      const response = await authFetch(url);
      if (!response.ok) {
        const err = await response.json().catch(() => ({}));
        throw new Error(err?.message || 'Export failed');
      }
      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = `timetable_${filters.intakeType || 'Day'}_Y${year}_S${semester}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);
      toast.success('Export downloaded');
    } catch (e: any) {
      toast.error(e?.message || 'Export failed');
    }
  };

  const loadTimetable = async () => {
    setLoading(true);
    try {
      const query: any = { page, limit: 20 };
      if (filters.programId && filters.programId !== '__all__') query.programId = filters.programId;
      else if (filters.program) query.program = filters.program;
      if (filters.year) query.year = parseInt(filters.year, 10);
      if (filters.semester) query.semester = parseInt(filters.semester, 10);
      if (filters.intakeType) query.intakeType = filters.intakeType;
      if (filters.day) query.day = filters.day;
      if (filters.courseCode) query.courseCode = filters.courseCode;
      if (filters.classStatus) query.classStatus = filters.classStatus;
      if (filters.academicTermId) {
        query.academicTermId = filters.academicTermId;
      } else if (filters.classStatus === 'inactive' || filters.classStatus === 'all') {
        if (filters.academicTermFilter === TERM_FILTER_ACTIVE) {
          query.academicTermId = 'all';
        }
      }
      const result = await timetableService.getTimetable(query);
      setClasses(result.data);
      setTotal(result.total);
                            } catch (error: any) {
      toast.error(`Failed to load timetable: ${error?.message || 'Unknown error'}`);
      setClasses([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTimetable();
  }, [page, filters]);

  useEffect(() => {
    const handleCourseUpdate = () => loadTimetable();
    const handleSchoolUpdate = () => loadTimetable();
    const handleDepartmentUpdate = () => loadTimetable();
    const handleClassUpdate = () => loadTimetable();
    
    window.addEventListener('course-updated', handleCourseUpdate);
    window.addEventListener('school-updated', handleSchoolUpdate);
    window.addEventListener('department-updated', handleDepartmentUpdate);
    window.addEventListener('class-updated', handleClassUpdate);
    
    return () => {
      window.removeEventListener('course-updated', handleCourseUpdate);
      window.removeEventListener('school-updated', handleSchoolUpdate);
      window.removeEventListener('department-updated', handleDepartmentUpdate);
      window.removeEventListener('class-updated', handleClassUpdate);
    };
  }, []);

  const loadLecturers = async () => {
    try {
      const allLecturers: any[] = [];
      let lecturerPage = 1;
      while (true) {
        const result = await staffService.getLecturers({ page: lecturerPage, limit: 100 });
        const arr = Array.isArray(result) ? result : (result.data || []);
        allLecturers.push(...arr);
        const total = Array.isArray(result) ? arr.length : (result.total ?? allLecturers.length);
        if (arr.length === 0 || allLecturers.length >= total) break;
        lecturerPage += 1;
      }
      setLecturers(allLecturers.map((s: any) => ({
        id: s.id,
        name: `${s.firstName} ${s.lastName}`,
      })));
    } catch (error) {
      console.error('Error loading lecturers:', error);
      setLecturers([]);
    }
  };

  useEffect(() => {
    const loadVenueOptions = async () => {
      try {
        const allVenues: any[] = [];
        let venuePage = 1;
        while (true) {
          const res = await academicService.getVenues({ page: venuePage, limit: 100 });
          const arr = res?.data ?? [];
          allVenues.push(...arr);
          const total = res?.total ?? allVenues.length;
          if (arr.length === 0 || allVenues.length >= total) break;
          venuePage += 1;
        }
        setVenues(allVenues.map((v: any) => ({ id: v.id, name: v.name })));
      } catch {
        setVenues([]);
      }
    };
    loadVenueOptions();
    loadLecturers();
  }, []);

  useEffect(() => {
    academicService.getPrograms().then((res: any) => {
      const arr = res?.data ?? (Array.isArray(res) ? res : []);
      setTimetablePrograms(arr.map((p: any) => ({ id: p.id, name: p.name, code: p.code || '', duration: p.duration ?? 4 })));
    }).catch(() => setTimetablePrograms([]));
  }, []);

  useEffect(() => {
    academicService
      .getActiveAcademicTerm()
      .then((term) => {
        if (!term) {
          setActiveTermLabel(null);
        return;
      }
        setActiveTermLabel(term.name);
        if (term.semester === 1 || term.semester === 2) {
          setImportScope((s) => ({ ...s, semester: term.semester }));
        }
      })
      .catch(() => setActiveTermLabel(null));
  }, []);

  useEffect(() => {
    if (importOpen) {
      academicService.getPrograms().then((res: any) => {
        const arr = res?.data ?? (Array.isArray(res) ? res : []);
        setAllPrograms(arr.map((p: any) => ({ id: p.id, name: p.name, code: p.code || '', duration: p.duration ?? 4 })));
      }).catch(() => setAllPrograms([]));
    }
  }, [importOpen]);

  const handleImport = async (file: File) => {
    if (!importScope.programId) {
      toast.error('Select a program, year and semester first');
        return;
      }
    setImporting(true);
    setImportResult(null);
    try {
      const result = await timetableService.importTimetable(file, false, {
        programId: importScope.programId,
        year: importScope.year,
        semester: importScope.semester,
      });
      setImportResult(result);
      setFilters(f => ({ ...f, programId: importScope.programId, year: String(importScope.year), semester: String(importScope.semester), program: '' }));
      toast.success(`Import completed! ${result.summary.classesCreated} classes created, ${result.summary.classesUpdated} updated.`);
      loadLecturers();
      window.dispatchEvent(new CustomEvent('timetable-import-complete', { detail: result }));
    } catch (error: any) {
      toast.error(`Import failed: ${error?.message || 'Unknown error'}`);
    } finally {
      setImporting(false);
    }
  };

  const handleEdit = (cls: TimetableClass) => {
    setEditingClass(cls);
    setEditForm({
      dayOfWeek: cls.dayOfWeek ?? 1,
      lecturerId: cls.lecturerId || '',
      venueId: cls.venueId || '',
      capacity: cls.capacity,
      startTime: cls.startTime || '',
      endTime: cls.endTime || '',
    });
    setEditOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editingClass) return;
    try {
      await timetableService.updateClass(editingClass.id, {
        dayOfWeek: editForm.dayOfWeek,
        lecturerId: editForm.lecturerId || null,
        venueId: editForm.venueId || null,
        capacity: parseInt(String(editForm.capacity)),
        startTime: editForm.startTime,
        endTime: editForm.endTime,
      });
      toast.success('Class updated successfully');
      setEditOpen(false);
      await loadTimetable();
      await loadLecturers();
    } catch (error: any) {
      toast.error(`Failed to update: ${error?.message || 'Unknown error'}`);
    }
  };

  const openDeactivateModal = (cls: TimetableClass) => {
    setDeactivatingClass(cls);
    setDeactivateOpen(true);
  };

  const handleConfirmDeactivate = async () => {
    if (!deactivatingClass) return;
    setDeactivating(true);
    try {
      await timetableService.deactivateClass(deactivatingClass.id);
      toast.success('Class deactivated');
      setDeactivateOpen(false);
      setDeactivatingClass(null);
      await loadTimetable();
      window.dispatchEvent(new CustomEvent('class-updated'));
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || 'Failed to deactivate class');
    } finally {
      setDeactivating(false);
    }
  };

  const openReactivateModal = (cls: TimetableClass) => {
    setReactivatingClass(cls);
    setReactivateOpen(true);
  };

  const handleConfirmReactivate = async () => {
    if (!reactivatingClass) return;
    setReactivating(true);
    try {
      await timetableService.activateClass(reactivatingClass.id);
      toast.success('Class reactivated');
      setReactivateOpen(false);
      setReactivatingClass(null);
      await loadTimetable();
      window.dispatchEvent(new CustomEvent('class-updated'));
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || 'Failed to reactivate class');
    } finally {
      setReactivating(false);
    }
  };

  const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  const resetTimetableFilters = () => {
    setFilters({ ...DEFAULT_TIMETABLE_FILTERS });
    setPage(1);
  };

  const hasTimetableFiltersApplied =
    (filters.programId !== '' && filters.programId !== '__all__') ||
    filters.program !== '' ||
    filters.year !== '' ||
    filters.semester !== '' ||
    filters.intakeType !== DEFAULT_TIMETABLE_FILTERS.intakeType ||
    filters.day !== '' ||
    filters.courseCode.trim() !== '' ||
    filters.classStatus !== DEFAULT_TIMETABLE_FILTERS.classStatus ||
    filters.academicTermFilter !== DEFAULT_TIMETABLE_FILTERS.academicTermFilter;

  return (
    <div className="space-y-4">
      <div className="flex justify-between gap-4 flex-wrap">
        <div className="flex gap-2 flex-wrap">
          <div className="w-[200px]">
            <Combobox
              options={[
                { value: 'all', label: 'All programs' },
                ...timetablePrograms.map((p) => ({
                  value: p.id,
                  label: `${p.name} (${p.code})`,
                })),
              ]}
              value={filters.programId === '__all__' || !filters.programId ? 'all' : filters.programId}
              onValueChange={(v) =>
                setFilters({
                  ...filters,
                  programId: !v || v === 'all' ? '__all__' : v,
                  program: '',
                })
              }
              placeholder="Program"
              searchPlaceholder="Search programs..."
              emptyText="No program found."
              initialDisplayCount={50}
            />
          </div>
          <Select value={filters.year || "all"} onValueChange={(v) => setFilters({ ...filters, year: v === "all" ? "" : v })}>
            <SelectTrigger className="w-[100px]">
              <SelectValue placeholder="Year" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="1">Year 1</SelectItem>
              <SelectItem value="2">Year 2</SelectItem>
              <SelectItem value="3">Year 3</SelectItem>
              <SelectItem value="4">Year 4</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filters.semester || "all"} onValueChange={(v) => setFilters({ ...filters, semester: v === "all" ? "" : v })}>
            <SelectTrigger className="w-[120px]">
              <SelectValue placeholder="Semester" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All</SelectItem>
              <SelectItem value="1">Semester 1</SelectItem>
              <SelectItem value="2">Semester 2</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filters.intakeType || "Day"} onValueChange={(v) => setFilters({ ...filters, intakeType: v })}>
            <SelectTrigger className="w-[130px]">
              <SelectValue placeholder="Intake" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Day">Day</SelectItem>
              <SelectItem value="Evening">Evening</SelectItem>
              <SelectItem value="Weekend">Weekend</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filters.day || "all"} onValueChange={(v) => setFilters({ ...filters, day: v === "all" ? "" : v })}>
            <SelectTrigger className="w-[150px]">
              <SelectValue placeholder="Day" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Days</SelectItem>
              {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d) => (
                <SelectItem key={d} value={d.toLowerCase()}>{d}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select
            value={filters.classStatus}
            onValueChange={(v) => setFilters({ ...filters, classStatus: v as 'active' | 'inactive' | 'all' })}
          >
            <SelectTrigger className="w-[140px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Active classes</SelectItem>
              <SelectItem value="inactive">Inactive classes</SelectItem>
              <SelectItem value="all">All classes</SelectItem>
            </SelectContent>
          </Select>
          <AcademicTermFilter
            value={filters.academicTermFilter}
            showLabel={false}
            triggerClassName="w-[220px]"
            onChange={(sel) =>
              setFilters({
                ...filters,
                academicTermFilter: sel.value,
                academicTermId: sel.academicTermId,
                classStatus:
                  sel.classStatusHint === 'all' && filters.classStatus === 'active'
                    ? 'all'
                    : filters.classStatus,
              })
            }
          />
              <Input
            placeholder="Course code or name"
            value={filters.courseCode}
            onChange={(e) => setFilters({ ...filters, courseCode: e.target.value })}
            className="w-[200px]"
              />
          <ResetFiltersButton onClick={resetTimetableFilters} disabled={!hasTimetableFiltersApplied} />
            </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleExportExcel}>
            <FileSpreadsheet className="mr-2 h-4 w-4" /> Export (Excel)
          </Button>
          <Button className="bg-[#015F2B]" onClick={onScheduleClass}>
            <Plus className="mr-2 h-4 w-4" /> Schedule Class
          </Button>
          </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>University Timetable</CardTitle>
          <CardDescription>
            View and manage class schedules
            {filters.academicTermFilter === TERM_FILTER_ACTIVE && activeTermLabel
              ? ` for Active term “${activeTermLabel}”`
              : filters.academicTermFilter === TERM_FILTER_ALL
                ? ' across all terms'
                : ' for the selected term'}
            . Showing {filters.classStatus === 'inactive' ? 'inactive' : filters.classStatus === 'all' ? 'all' : 'active'} classes ({total}).
            Use Status “Inactive classes” to find deactivated rows and reactivate them. Inactive schedules are read-only until reactivated.
          </CardDescription>
        </CardHeader>
        <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                <TableHead>Program</TableHead>
                <TableHead>Year</TableHead>
                <TableHead>Semester</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Code</TableHead>
                <TableHead>Class</TableHead>
                <TableHead>Day</TableHead>
                <TableHead>Time</TableHead>
                <TableHead>Venue</TableHead>
                <TableHead>Lecturer</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                <TableRow><TableCell colSpan={11} className="text-center py-6 text-muted-foreground">Loading...</TableCell></TableRow>
              ) : classes.length === 0 ? (
                <TableRow><TableCell colSpan={11} className="text-center py-6 text-muted-foreground">
                  {!((filters.programId && filters.programId !== '__all__') || filters.year || filters.semester) ? 'Select program, year and semester to view timetable.' : 'No classes found for this scope.'}
                </TableCell></TableRow>
              ) : (
                classes.map((cls) => (
                  <TableRow key={cls.id} className={cls.isActive === false ? 'opacity-70 bg-muted/30' : undefined}>
                    <TableCell>{(cls.course as any)?.program?.name ?? cls.course?.department?.name ?? '—'}</TableCell>
                    <TableCell>{cls.course?.level ?? '—'}</TableCell>
                    <TableCell>{cls.course?.semester ?? '—'}</TableCell>
                    <TableCell className="font-medium">{cls.course?.name?.trim() || '—'}</TableCell>
                    <TableCell className="text-muted-foreground">{cls.course?.code || '—'}</TableCell>
                      <TableCell>
                      <span className="inline-flex items-center gap-2">
                        {cls.name}
                        {cls.isActive === false && (
                          <Badge variant="secondary" className="text-xs font-normal">Inactive</Badge>
                        )}
                      </span>
                      </TableCell>
                    <TableCell>{cls.dayOfWeek !== null ? DAY_NAMES[cls.dayOfWeek] : '—'}</TableCell>
                    <TableCell>{cls.startTime && cls.endTime ? `${cls.startTime} - ${cls.endTime}` : '—'}</TableCell>
                    <TableCell>{cls.venue?.name || '—'}</TableCell>
                    <TableCell className={cls.lecturer ? '' : 'text-amber-600 font-medium'}>{cls.lecturer?.name || 'Not assigned'}</TableCell>
                      <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEdit(cls)}
                          disabled={cls.isActive === false}
                          title={cls.isActive === false ? 'Inactive timetable is read-only' : 'Edit schedule'}
                        >
                          <Edit className="h-4 w-4" />
                            </Button>
                        {cls.isActive === false ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openReactivateModal(cls)}
                            className="text-[#015F2B] border-[#015F2B]/30 hover:bg-[#015F2B]/5"
                            title="Reactivate class"
                          >
                            <RotateCcw className="h-4 w-4 mr-1" />
                            Reactivate
                          </Button>
                        ) : (
                          <Button variant="ghost" size="sm" onClick={() => openDeactivateModal(cls)} title="Deactivate class">
                            <EyeOff className="h-4 w-4 text-amber-700" />
                          </Button>
                        )}
                      </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          {total > 20 && (
            <div className="flex justify-between items-center mt-4">
              <Button variant="outline" disabled={page === 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
              <span className="text-sm text-muted-foreground">Page {page} of {Math.max(1, Math.ceil(total / 20))}</span>
              <Button variant="outline" disabled={page >= Math.ceil(total / 20)} onClick={() => setPage(p => p + 1)}>Next</Button>
          </div>
          )}
        </CardContent>
      </Card>

      {false && (
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="w-[95vw] sm:w-full max-w-2xl max-h-[90vh] overflow-y-auto p-0 gap-0">
          <div className="p-5 sm:p-6 border-b bg-muted/30">
          <DialogHeader>
              <DialogTitle className="text-lg font-semibold">Import Timetable</DialogTitle>
              <DialogDescription className="text-sm mt-1">
                Set the program and semester, then upload a CSV or Excel file. Columns: Course Code, Course Name, Class Name, Lecturer Name, Day, Start Time, End Time, Venue, Capacity.
            </DialogDescription>
          </DialogHeader>
          </div>
          <div className="p-5 sm:p-6 space-y-5">
            <div className="rounded-lg border bg-card p-4 space-y-4">
              <p className="text-sm font-medium text-foreground">Timetable scope</p>
              <div className="space-y-4">
            <div>
                  <Label className="text-muted-foreground">Program</Label>
                  <Select
                    value={importScope.programId}
                    onValueChange={(v) => setImportScope(s => ({ ...s, programId: v }))}
                  >
                    <SelectTrigger className="mt-1.5"><SelectValue placeholder="Select program" /></SelectTrigger>
                    <SelectContent>
                      {allPrograms.map((p) => (
                        <SelectItem key={p.id} value={p.id}>{p.name} ({p.code})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
            </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label className="text-muted-foreground">Year</Label>
                    <Select
                      value={String(importScope.year)}
                      onValueChange={(v) => setImportScope(s => ({ ...s, year: parseInt(v, 10) }))}
                    >
                      <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {Array.from({ length: Math.max(1, allPrograms.find(p => p.id === importScope.programId)?.duration ?? 5) }, (_, i) => i + 1).map((y) => (
                          <SelectItem key={y} value={String(y)}>Year {y}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
            </div>
                  <div>
                    <Label className="text-muted-foreground">Semester</Label>
                    <Select
                      value={String(importScope.semester)}
                      onValueChange={(v) => setImportScope(s => ({ ...s, semester: parseInt(v, 10) }))}
                    >
                      <SelectTrigger className="mt-1.5"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">Semester 1</SelectItem>
                        <SelectItem value="2">Semester 2</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </div>
            <div className="rounded-lg border bg-card p-4 space-y-4">
              <p className="text-sm font-medium text-foreground">File</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => timetableService.downloadTemplate('csv').catch((e: any) => toast.error(e.message))}
                  className="shrink-0"
                >
                  <Download className="h-4 w-4 mr-1.5" /> Download CSV template
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => timetableService.downloadTemplate('excel').catch((e: any) => toast.error(e.message))}
                  className="shrink-0"
                >
                  <Download className="h-4 w-4 mr-1.5" /> Download Excel template
                </Button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const isExcel = /\.(xlsx|xls)$/i.test(file.name);
                    const isCsv = /\.csv$/i.test(file.name);
                    if (!isExcel && !isCsv) {
                      toast.error('Please select a CSV or Excel file (.csv, .xlsx, .xls)');
                      return;
                    }
                    handleImport(file);
                  }
                }}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={importing || !importScope.programId}
                className="w-full flex flex-col items-center justify-center gap-2 min-h-[100px] rounded-lg border-2 border-dashed border-muted-foreground/25 bg-muted/30 hover:bg-muted/50 hover:border-[#015F2B]/50 transition-colors disabled:opacity-50 disabled:pointer-events-none text-muted-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-[#015F2B] focus-visible:ring-offset-2"
              >
                {importing ? (
                  <>
                    <Loader2 className="h-8 w-8 animate-spin text-[#015F2B]" />
                    <span className="text-sm font-medium">Importing...</span>
                  </>
                ) : (
                  <>
                    <Upload className="h-8 w-8 text-muted-foreground" />
                    <span className="text-sm font-medium">Choose CSV or Excel file</span>
                    <span className="text-xs">.csv, .xlsx, .xls</span>
                  </>
                )}
              </button>
              </div>
            {importResult && (
              <div className="rounded-lg border bg-muted/20 p-4 space-y-3">
                <p className="text-sm font-medium text-foreground">Import summary</p>
                <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-sm">
                  <dt className="text-muted-foreground">Rows</dt>
                  <dd className="font-medium">{importResult.summary.totalRows}</dd>
                  <dt className="text-muted-foreground">Courses</dt>
                  <dd className="font-medium">{importResult.summary.coursesCreated || 0} created, {importResult.summary.coursesMatched || 0} matched</dd>
                  <dt className="text-muted-foreground">Lecturers</dt>
                  <dd className="font-medium">{importResult.summary.lecturersMatched || 0} matched, {importResult.summary.lecturersUnmatched || 0} not in staff list</dd>
                  <dt className="text-muted-foreground">Classes</dt>
                  <dd className="font-medium">{importResult.summary.classesCreated || 0} created, {importResult.summary.classesUpdated || 0} updated</dd>
                </dl>
                {(importResult.errors?.length > 0 || importResult.warnings?.length > 0) && (
                  <div className="flex flex-wrap gap-3 pt-2 border-t text-sm">
                    {importResult.errors?.length > 0 && (
                      <span className="text-destructive font-medium">{importResult.errors.length} error(s)</span>
                    )}
                    {importResult.warnings?.length > 0 && (
                      <span className="text-amber-600 dark:text-amber-500 font-medium">{importResult.warnings.length} warning(s)</span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="p-5 sm:p-6 pt-0 flex justify-end">
            <Button variant="outline" onClick={() => setImportOpen(false)}>Close</Button>
          </div>
        </DialogContent>
      </Dialog>
      )}

      <Dialog open={deactivateOpen} onOpenChange={setDeactivateOpen}>
        <DialogContent className="w-[95vw] max-w-md">
          <DialogHeader>
            <DialogTitle>Deactivate Class</DialogTitle>
            <DialogDescription>
              Deactivate &quot;{deactivatingClass?.name}&quot;? It will be hidden from schedules and class lists but kept for records.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeactivateOpen(false)} disabled={deactivating}>
              Cancel
            </Button>
            <Button
              className="bg-amber-700 hover:bg-amber-800 text-white"
              onClick={handleConfirmDeactivate}
              disabled={deactivating}
            >
              {deactivating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Deactivate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={reactivateOpen} onOpenChange={setReactivateOpen}>
        <DialogContent className="w-[95vw] max-w-md">
          <DialogHeader>
            <DialogTitle>Reactivate Class</DialogTitle>
            <DialogDescription>
              Reactivate &quot;{reactivatingClass?.name}&quot;? It will appear again in schedules and class lists.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReactivateOpen(false)} disabled={reactivating}>
              Cancel
            </Button>
            <Button
              className="bg-[#015F2B] hover:bg-[#014a22] text-white"
              onClick={handleConfirmReactivate}
              disabled={reactivating}
            >
              {reactivating ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Reactivate
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="w-[96vw] max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Class</DialogTitle>
            <DialogDescription>Update class details</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
                  <div>
              <Label>Day</Label>
              <Select value={String(editForm.dayOfWeek)} onValueChange={(v) => setEditForm({ ...editForm, dayOfWeek: parseInt(v, 10) })}>
                <SelectTrigger><SelectValue placeholder="Day" /></SelectTrigger>
                <SelectContent>
                  {DAY_OPTIONS.filter(o => o.value !== 'all').map((o) => (
                    <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Lecturer</Label>
              <Combobox
                options={[
                  { value: 'none', label: 'None' },
                  ...lecturers.map((l) => ({
                    value: l.id,
                    label: l.name,
                  })),
                ]}
                value={editForm.lecturerId || 'none'}
                onValueChange={(v) => setEditForm({ ...editForm, lecturerId: v === 'none' ? '' : v })}
                placeholder="Select lecturer"
                searchPlaceholder="Search lecturers..."
                emptyText="No lecturer found."
                initialDisplayCount={10}
                    />
                  </div>
                  <div>
              <Label>Venue</Label>
              <Combobox
                options={[
                  { value: 'none', label: 'None' },
                  ...venues.map((v) => ({
                    value: v.id,
                    label: v.name,
                  })),
                ]}
                value={editForm.venueId || 'none'}
                onValueChange={(v) => setEditForm({ ...editForm, venueId: v === 'none' ? '' : v })}
                placeholder="Select venue"
                searchPlaceholder="Search venues..."
                emptyText="No venue found."
                initialDisplayCount={10}
                    />
                  </div>
            <div>
              <Label>Start Time (HH:MM)</Label>
              <Input value={editForm.startTime} onChange={(e) => setEditForm({ ...editForm, startTime: e.target.value })} placeholder="08:00" />
                </div>
            <div>
              <Label>End Time (HH:MM)</Label>
              <Input value={editForm.endTime} onChange={(e) => setEditForm({ ...editForm, endTime: e.target.value })} placeholder="10:00" />
            </div>
            <div>
              <Label>Capacity</Label>
              <Input type="number" value={editForm.capacity} onChange={(e) => setEditForm({ ...editForm, capacity: parseInt(e.target.value) || 50 })} />
            </div>
          </div>
            <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveEdit}>Save</Button>
            </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// -----------------------------------------------------------------------------
// SUB-COMPONENT: Strategic Goals Tab (backoffice config for Management Overview)
// -----------------------------------------------------------------------------
function StrategicGoalsTab() {
  const [goals, setGoals] = useState<{ name: string; progress: number }[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    adminService.getStrategicGoals().then(setGoals).catch(() => setGoals([])).finally(() => setLoading(false));
  }, []);

  const updateGoal = (index: number, field: 'name' | 'progress', value: string | number) => {
    setGoals((prev) => {
      const next = [...prev];
      if (!next[index]) return next;
      if (field === 'name') next[index] = { ...next[index], name: String(value) };
      else next[index] = { ...next[index], progress: Math.min(100, Math.max(0, Number(value) || 0)) };
      return next;
    });
  };

  const addGoal = () => {
    setGoals((prev) => [...prev, { name: '', progress: 0 }]);
  };

  const removeGoal = (index: number) => {
    setGoals((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    const valid = goals.filter((g) => g.name.trim());
    if (!valid.length) {
      toast.error('Add at least one goal with a name');
        return;
      }
    setSaving(true);
    try {
      await adminService.updateStrategicGoals(valid.map((g) => ({ name: g.name.trim(), progress: g.progress })));
      setGoals(valid);
      toast.success('Strategic goals saved. They will appear on Management Overview.');
    } catch {
      toast.error('Failed to save strategic goals');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="py-12 flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Strategic Goals</CardTitle>
          <CardDescription>
            Configure goals shown on the Management Overview dashboard. Progress is 0–100%.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {goals.map((goal, idx) => (
            <div key={idx} className="flex gap-4 items-center flex-wrap">
          <Input
                placeholder="Goal name"
                value={goal.name}
                onChange={(e) => updateGoal(idx, 'name', e.target.value)}
                className="max-w-[280px]"
              />
                    <Input
                type="number"
                min={0}
                max={100}
                placeholder="Progress %"
                value={goal.progress}
                onChange={(e) => updateGoal(idx, 'progress', e.target.value)}
                className="w-24"
              />
              <Button variant="ghost" size="sm" onClick={() => removeGoal(idx)} className="text-red-600">
                <Trash2 className="h-4 w-4" />
              </Button>
                  </div>
          ))}
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={addGoal}>
              <Plus className="h-4 w-4 mr-2" /> Add goal
              </Button>
            <Button className="bg-[#015F2B] hover:bg-[#014022]" disabled={saving} onClick={handleSave}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Save goals
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}


// -----------------------------------------------------------------------------
// SUB-COMPONENT: Academic Calendar Tab
// -----------------------------------------------------------------------------
function AcademicCalendarTab() {
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [readiness, setReadiness] = useState<{
    hasActiveTerm: boolean;
    activeTerm: { id: string; name: string } | null;
    unscopedActiveClassCount: number;
    activeClassCount: number;
    activeStudentCount: number;
  } | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<any | null>(null);
  const [form, setForm] = useState({ name: '', type: 'Academic', startDate: '', endDate: '', status: 'Scheduled', description: '' });

  useEffect(() => {
    loadEvents();
    academicService
      .getRolloverReadiness()
      .then(setReadiness)
      .catch(() => setReadiness(null));
  }, []);

  const loadEvents = async () => {
    setLoading(true);
    try {
      const list = await academicService.getCalendarEvents();
      setEvents(Array.isArray(list) ? list : []);
    } catch (error) {
      console.error('Error loading calendar events:', error);
      setEvents([]);
    } finally {
      setLoading(false);
    }
  };

  const openAdd = () => {
    setEditingEvent(null);
    setForm({ name: '', type: 'Academic', startDate: '', endDate: '', status: 'Scheduled', description: '' });
    setAddOpen(true);
  };

  const openEdit = (event: any) => {
    setEditingEvent(event);
    setForm({
      name: event.name || '',
      type: event.type || 'Academic',
      startDate: event.startDate ? event.startDate.split('T')[0] : '',
      endDate: event.endDate ? event.endDate.split('T')[0] : '',
      status: event.status || 'Scheduled',
      description: event.description || '',
    });
    setEditOpen(true);
  };

  const saveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingEvent) {
        await academicService.updateCalendarEvent(editingEvent.id, form);
      } else {
        await academicService.createCalendarEvent({
          ...form,
          startDate: new Date(form.startDate).toISOString(),
          endDate: new Date(form.endDate).toISOString(),
        });
      }
      await loadEvents();
      setAddOpen(false);
      setEditOpen(false);
    } catch (error) {
      console.error('Error saving calendar event:', error);
      toast.error('Failed to save event');
    }
  };

  const deleteEvent = async (id: string) => {
    if (!confirm('Delete this calendar event?')) return;
    try {
      await academicService.deleteCalendarEvent(id);
      await loadEvents();
    } catch (error) {
      console.error('Error deleting calendar event:', error);
      toast.error('Failed to delete event');
    }
  };

  return (
    <div className="space-y-4">
      {!readiness?.hasActiveTerm ? (
        <Alert variant="destructive" className="border-amber-300 bg-amber-50 text-amber-950 [&>svg]:text-amber-700">
          <AlertCircle />
          <AlertTitle>No Active academic term</AlertTitle>
          <AlertDescription className="text-amber-900">
            Timetable Builder, promote, and register are blocked until a term is active. Open the{' '}
            <button
              type="button"
              className="font-medium underline underline-offset-2"
              onClick={() => {
                const el = document.querySelector('[data-value="terms"]') as HTMLElement | null;
                el?.click();
              }}
            >
              Terms
            </button>{' '}
            tab to create or activate one.
          </AlertDescription>
        </Alert>
      ) : null}
      {readiness && readiness.unscopedActiveClassCount > 0 ? (
        <Alert className="border-amber-300 bg-amber-50/80 text-amber-950">
          <AlertCircle className="text-amber-700" />
          <AlertTitle>Unscoped active classes</AlertTitle>
          <AlertDescription>
            {readiness.unscopedActiveClassCount} active class(es) are not tied to a term. Attach them
            from the{' '}
            <button
              type="button"
              className="font-medium underline underline-offset-2"
              onClick={() => {
                const el = document.querySelector('[data-value="terms"]') as HTMLElement | null;
                el?.click();
              }}
            >
              Terms
            </button>{' '}
            tab (Attach legacy) before closing the semester.
          </AlertDescription>
        </Alert>
      ) : null}

      <Tabs defaultValue="terms" className="w-full">
        <TabsList className="bg-gray-100 h-auto w-full max-w-full flex flex-wrap items-center justify-start gap-1 p-1 [&_[data-slot=tabs-trigger]]:h-8 [&_[data-slot=tabs-trigger]]:shrink-0 [&_[data-slot=tabs-trigger]]:flex-none">
          <TabsTrigger value="terms" data-value="terms">Terms</TabsTrigger>
          <TabsTrigger value="rollover">Semester rollover</TabsTrigger>
          <TabsTrigger value="events">Events</TabsTrigger>
        </TabsList>

        <TabsContent value="terms" className="mt-4">
          <AcademicTermsPanel />
        </TabsContent>

        <TabsContent value="rollover" className="mt-4 space-y-4">
          <AcademicRolloverWizard
            onCompleted={() => {
              window.dispatchEvent(new Event('academic-terms-updated'));
              academicService.getRolloverReadiness().then(setReadiness).catch(() => setReadiness(null));
            }}
          />
          <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
            <CollapsibleTrigger asChild>
              <Button variant="outline" className="w-full justify-between">
                <span>
                  Manual / repair steps (<span className="text-red-600 font-semibold">advanced</span>)
                </span>
                <ChevronDown className={`h-4 w-4 transition-transform ${advancedOpen ? 'rotate-180' : ''}`} />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-4 space-y-4">
              <p className="text-sm text-muted-foreground">
                Use the wizard above for normal semester transitions. These panels are for repair,
                partial runs, or cohort standing fixes (selected students or entire cohort) only.
              </p>
              <AcademicRolloverPanel sections={['offerings', 'promote', 'repair', 'register']} />
            </CollapsibleContent>
          </Collapsible>
        </TabsContent>

        <TabsContent value="events" className="mt-4 space-y-4">
      <div className="flex justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input placeholder="Search events…" className="pl-8" />
        </div>
            <Button className="bg-[#015F2B]" onClick={openAdd}>
              <Plus className="mr-2 h-4 w-4" /> Add Event
            </Button>
      </div>
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Event / Period Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Start Date</TableHead>
              <TableHead>End Date</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-4 text-muted-foreground">
                      Loading...
                    </TableCell>
                  </TableRow>
            ) : events.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-10 text-muted-foreground">
                      No calendar events. Click "Add Event" to create one.
                    </TableCell>
                  </TableRow>
            ) : (
              events.map((event) => (
                <TableRow key={event.id}>
                  <TableCell className="font-medium">{event.name}</TableCell>
                  <TableCell>{event.type}</TableCell>
                      <TableCell>
                        {event.startDate ? new Date(event.startDate).toLocaleDateString() : '—'}
                      </TableCell>
                      <TableCell>
                        {event.endDate ? new Date(event.endDate).toLocaleDateString() : '—'}
                      </TableCell>
                      <TableCell>
                        <Badge>{event.status || 'Scheduled'}</Badge>
                      </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                          <Button variant="ghost" size="sm" onClick={() => openEdit(event)}>
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => deleteEvent(event.id)}>
                            <Trash2 className="h-4 w-4 text-red-600" />
                          </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
        </TabsContent>
      </Tabs>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="w-[96vw] max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add Calendar Event</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveEvent} className="space-y-4">
            <div>
              <Label>Event Name</Label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required />
            </div>
            <div>
              <Label>Type</Label>
              <Select value={form.type} onValueChange={v => setForm(f => ({ ...f, type: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Academic">Academic</SelectItem>
                  <SelectItem value="Holiday">Holiday</SelectItem>
                  <SelectItem value="Exam">Exam</SelectItem>
                  <SelectItem value="Meeting">Meeting</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Start Date</Label>
                <Input type="date" value={form.startDate} onChange={e => setForm(f => ({ ...f, startDate: e.target.value }))} required />
              </div>
              <div>
                <Label>End Date</Label>
                <Input type="date" value={form.endDate} onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))} required />
              </div>
            </div>
            <div>
              <Label>Status</Label>
              <Select value={form.status} onValueChange={v => setForm(f => ({ ...f, status: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Scheduled">Scheduled</SelectItem>
                  <SelectItem value="Active">Active</SelectItem>
                  <SelectItem value="Completed">Completed</SelectItem>
                  <SelectItem value="Cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-[#015F2B]">Save</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="w-[96vw] max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Calendar Event</DialogTitle>
          </DialogHeader>
          <form onSubmit={saveEvent} className="space-y-4">
            <div>
              <Label>Event Name</Label>
              <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} required />
            </div>
            <div>
              <Label>Type</Label>
              <Select value={form.type} onValueChange={v => setForm(f => ({ ...f, type: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Academic">Academic</SelectItem>
                  <SelectItem value="Holiday">Holiday</SelectItem>
                  <SelectItem value="Exam">Exam</SelectItem>
                  <SelectItem value="Meeting">Meeting</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Start Date</Label>
                <Input type="date" value={form.startDate} onChange={e => setForm(f => ({ ...f, startDate: e.target.value }))} required />
              </div>
              <div>
                <Label>End Date</Label>
                <Input type="date" value={form.endDate} onChange={e => setForm(f => ({ ...f, endDate: e.target.value }))} required />
              </div>
            </div>
            <div>
              <Label>Status</Label>
              <Select value={form.status} onValueChange={v => setForm(f => ({ ...f, status: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Scheduled">Scheduled</SelectItem>
                  <SelectItem value="Active">Active</SelectItem>
                  <SelectItem value="Completed">Completed</SelectItem>
                  <SelectItem value="Cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
              <Button type="submit" className="bg-[#015F2B]">Update</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// -----------------------------------------------------------------------------
// MAIN COMPONENT: Admin View
// -----------------------------------------------------------------------------
const LIST_PAGE_SIZE = 20;

export default function AdminView({
  defaultTab = 'students',
}: {
  defaultTab?: string;
}) {
  const navigate = useNavigate();
  const [currentTab, setCurrentTab] = useState(defaultTab);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [studentsPage, setStudentsPage] = useState(1);
  const [studentsTotal, setStudentsTotal] = useState(0);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [staffPage, setStaffPage] = useState(1);
  const [staffTotal, setStaffTotal] = useState(0);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [schools, setSchools] = useState<SchoolRow[]>([]);
  const [venues, setVenues] = useState<VenueRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadStudents = async (
    page: number,
    params?: {
      search?: string;
      programId?: string;
      year?: number;
      semester?: number;
      intakeType?: 'Day' | 'Evening' | 'Weekend';
      status?: string;
      heldBack?: boolean;
    }
  ) => {
    try {
      const res = await studentService.getStudents({ page, limit: LIST_PAGE_SIZE, ...params });
      const data = res.data || res;
      setStudents(Array.isArray(data) ? data.map((s: any) => ({
        id: s.id,
        name: `${s.firstName} ${s.lastName}`,
        email: s.email,
        studentId: s.studentNumber,
        dept: s.program || '',
        year: s.year ?? 1,
        status: s.status || 'Active',
        holdbackReason: s.holdbackReason ?? null,
        programId: s.programId,
        departmentId: s.departmentId,
        semester: s.semester,
        // Needed by Edit Student: without it the form opened with "None" and saving cleared the stream.
        programStreamId: s.programStreamId ?? null,
      })) : []);
      setStudentsTotal(res.total ?? 0);
      setStudentsPage(res.page ?? page);
    } catch (e) {
      setStudents([]);
      setStudentsTotal(0);
    }
  };

  const loadStaff = useCallback(
    async (page: number, options?: StaffListQuery) => {
      try {
        const res = await staffService.getStaff({
          page,
          limit: LIST_PAGE_SIZE,
          ...(options?.role ? { role: options.role } : {}),
          ...(options?.category ? { category: options.category } : {}),
          ...(options?.excludeCategory ? { excludeCategory: options.excludeCategory } : {}),
          ...(options?.search ? { search: options.search } : {}),
        });
        const data = res.data || res;
        setStaff(Array.isArray(data) ? data.map((s: any) => ({
        id: s.id,
        name: `${s.firstName} ${s.lastName}`,
        email: s.email,
        role: s.role,
          dept: s.placementLabel || s.departmentName || s.orgUnitName || '',
        departmentId: s.departmentId,
        status: s.status || 'Active',
          assignedClassCount: typeof s.assignedClassCount === 'number' ? s.assignedClassCount : 0,
          staffNumber: s.staffNumber,
          phone: s.phone ?? null,
          category: s.staffCategory ?? null,
          rankLabel: s.academicRankLabel ?? null,
          placement: s.placementLabel || s.departmentName || s.orgUnitName || null,
          supervisorName: s.supervisorName ?? null,
          employmentType: s.employmentType ?? null,
          userId: s.userId ?? null,
        })) : []);
        setStaffTotal(res.total ?? 0);
        setStaffPage(res.page ?? page);
      } catch (e) {
        setStaff([]);
        setStaffTotal(0);
      }
    },
    []
  );

  const [classesPage, setClassesPage] = useState(1);
  const [classesTotal, setClassesTotal] = useState(0);
  const [classesProgramIntakeId, setClassesProgramIntakeId] = useState<string | null>(null);
  const classesProgramIntakeIdRef = useRef<string | null>(null);
  classesProgramIntakeIdRef.current = classesProgramIntakeId;

  const loadClasses = useCallback(
    async (
      pageNum: number,
      params?: {
        programIntakeId?: string | null;
        search?: string;
        academicTermId?: string;
        classStatus?: 'active' | 'inactive' | 'all';
      }
    ) => {
      try {
        const intakeFromParams = params && 'programIntakeId' in params ? params.programIntakeId : undefined;
        const programIntakeId =
          intakeFromParams !== undefined
            ? (intakeFromParams ?? undefined)
            : (classesProgramIntakeIdRef.current ?? undefined);
        const search = params?.search;
        const res = await academicService.getClasses({
          page: pageNum,
          limit: LIST_PAGE_SIZE,
          ...(programIntakeId ? { programIntakeId } : {}),
          ...(search && search.trim() ? { search: search.trim() } : {}),
          ...(params?.academicTermId ? { academicTermId: params.academicTermId } : {}),
          ...(params?.classStatus ? { classStatus: params.classStatus } : {}),
        });
        const arr = res.data ?? [];
        setClasses(
          arr.map((c: any) => ({
        id: c.id,
        name: c.name,
        course: c.course?.name || '',
        courseId: c.courseId,
            lecturerId: c.primaryLecturerId ?? c.lecturerId ?? c.lecturerPool?.find((x: any) => x.isPrimary)?.lecturerId ?? null,
            lecturerIds: Array.isArray(c.lecturerIds)
              ? c.lecturerIds
              : Array.isArray(c.lecturerPool)
                ? c.lecturerPool.map((x: any) => x.lecturerId).filter(Boolean)
                : c.lecturerId
                  ? [c.lecturerId]
                  : [],
            primaryLecturerId:
              c.primaryLecturerId ?? c.lecturerId ?? c.lecturerPool?.find((x: any) => x.isPrimary)?.lecturerId ?? null,
            cohortProgramIntakeIds: Array.isArray(c.cohortProgramIntakeIds)
              ? c.cohortProgramIntakeIds
              : c.programIntakeId
                ? [c.programIntakeId]
                : [],
            lecturerName: c.lecturer
              ? `${c.lecturer.firstName} ${c.lecturer.lastName}`
              : c.lecturerPool?.find((x: any) => x.isPrimary)?.lecturer?.firstName
                ? `${c.lecturerPool.find((x: any) => x.isPrimary).lecturer.firstName} ${c.lecturerPool.find((x: any) => x.isPrimary).lecturer.lastName}`
                : '—',
        students: c.enrolledCount || 0,
        room: c.venue?.name || '',
            isActive: c.isActive !== false,
          }))
        );
        setClassesTotal(res.total ?? 0);
        setClassesPage(res.page ?? pageNum);
        if (intakeFromParams !== undefined) {
          setClassesProgramIntakeId(intakeFromParams ?? null);
        }
      } catch (e) {
        setClasses([]);
        setClassesTotal(0);
      }
    },
    []
  );

  const [venuesPage, setVenuesPage] = useState(1);
  const [venuesTotal, setVenuesTotal] = useState(0);
  const loadVenues = async (pageNum: number) => {
    try {
      const res = await academicService.getVenues({ page: pageNum, limit: LIST_PAGE_SIZE });
      const arr = res.data ?? [];
      setVenues(arr.map((v: any) => ({
        id: v.id,
        name: v.name,
        code: v.code || '',
        type: v.type,
        capacity: v.capacity,
        building: v.building || '',
        floor: v.floor,
        facilities: v.facilities,
      })));
      setVenuesTotal(res.total ?? 0);
      setVenuesPage(res.page ?? pageNum);
    } catch (e) {
      setVenues([]);
      setVenuesTotal(0);
    }
  };

  useEffect(() => {
    setCurrentTab(defaultTab);
  }, [defaultTab]);

  useEffect(() => {
    loadData();
    const handleImportComplete = () => {
      loadData();
    };
    window.addEventListener('timetable-import-complete', handleImportComplete);
    return () => window.removeEventListener('timetable-import-complete', handleImportComplete);
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [coursesRes, schoolsRes] = await Promise.all([
        academicService.getCourses({ page: 1, limit: LIST_PAGE_SIZE }),
        academicService.getSchools(),
      ]);

      const coursesArr = (coursesRes as any)?.data ?? [];
      const schoolsData = Array.isArray(schoolsRes) ? schoolsRes : (schoolsRes as any)?.data ?? [];

      await loadClasses(1, { programIntakeId: null });
      await loadVenues(1);

      setCourses(coursesArr.map((c: any) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        dept: c.departmentId || '',
        credits: c.credits,
      })));

      setSchools(schoolsData.map((s: any) => ({
        id: s.id,
        name: s.name,
        dean: s.dean || null,
        depts: 0,
        students: 0,
        staff: 0,
      })));

      await loadStudents(1);
    } catch (error) {
      console.error('Error loading admin data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-500 pb-20">
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">Admin Backoffice</h1>
          <p className="text-gray-500">Manage master data and system configuration.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="gap-2" onClick={() => navigate('/admin-audit-log')}>
             <Shield size={16} /> Audit Log
          </Button>
        </div>
      </div>

      <Tabs value={currentTab} className="space-y-6">
        <TabsContent value="students" className="mt-0">
          <StudentsTab students={students} setStudents={setStudents} classes={classes} setClasses={setClasses} studentsPage={studentsPage} studentsTotal={studentsTotal} pageSize={LIST_PAGE_SIZE} loadStudents={loadStudents} />
        </TabsContent>
        
        <TabsContent value="lecturers" className="mt-0">
          <LecturersTab staff={staff} classes={classes} setClasses={setClasses} staffPage={staffPage} staffTotal={staffTotal} pageSize={LIST_PAGE_SIZE} loadStaff={loadStaff} loadClasses={loadClasses} />
        </TabsContent>

        <TabsContent value="courses" className="mt-0">
          <CoursesTab />
        </TabsContent>

        <TabsContent value="classes" className="mt-0">
          <ClassesTab
            classes={classes}
            setClasses={setClasses}
            students={students}
            staff={staff}
            classesPage={classesPage}
            classesTotal={classesTotal}
            pageSize={LIST_PAGE_SIZE}
            loadClasses={loadClasses}
            programIntakeId={classesProgramIntakeId}
            setProgramIntakeId={setClassesProgramIntakeId}
          />
        </TabsContent>

        <TabsContent value="timetables" className="mt-0">
          <TimetablesTab onScheduleClass={() => navigate('/admin-classes')} />
        </TabsContent>

        <TabsContent value="schools" className="mt-0">
          <SchoolsTab />
        </TabsContent>
        
        <TabsContent value="venues" className="mt-0">
          <VenuesTab venues={venues} setVenues={setVenues} venuesPage={venuesPage} venuesTotal={venuesTotal} pageSize={LIST_PAGE_SIZE} loadVenues={loadVenues} />
        </TabsContent>

        <TabsContent value="calendar" className="mt-0">
          <AcademicCalendarTab />
        </TabsContent>


        <TabsContent value="strategic-goals" className="mt-0">
          <StrategicGoalsTab />
        </TabsContent>

        <TabsContent value="settings" className="mt-0">
          <SettingsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
