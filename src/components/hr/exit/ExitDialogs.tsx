import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { getApiErrorMessage } from '@/lib/api';
import { addDays, formatDay, todayKey } from '@/components/hr/leave/LeaveShared';
import { Field, FormDialog, blank } from '@/components/hr/staff/StaffFileDialogs';
import {
  EXIT_STATUS_LABEL,
  EXIT_STATUS_STYLE,
  EXIT_TYPE_OPTIONS,
  INTERVIEW_REASONS,
  REHIRE_OPTIONS,
  hrStaffExitService,
  type ExitImpact,
  type ResignHint,
  type ExitInterview,
  type ExitRehire,
  type ExitStatus,
  type ExitType,
  type StaffExit,
} from '@/services/hr-staff-exit.service';

// ---------------------------------------------------------------------------------------------
// Small shared pieces
// ---------------------------------------------------------------------------------------------

export function ExitStatusBadge({ status, daysLeft }: { status: ExitStatus; daysLeft?: number | null }) {
  const label =
    status === 'Planned' && daysLeft != null
      ? daysLeft <= 0
        ? 'Last day today'
        : `Leaving in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`
      : EXIT_STATUS_LABEL[status];
  return <Badge className={`${EXIT_STATUS_STYLE[status]} border-0 font-medium`}>{label}</Badge>;
}

const NONE = 'none';

function RehireSelect({ id, value, onChange }: { id: string; value: ExitRehire | ''; onChange: (v: ExitRehire | '') => void }) {
  return (
    <Select value={value || NONE} onValueChange={(v) => onChange(v === NONE ? '' : (v as ExitRehire))}>
      <SelectTrigger id={id} className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>Not decided</SelectItem>
        {REHIRE_OPTIONS.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** What leaving affects: notice, leave, people and posts. Shown before HR saves. */
export function ExitImpactPanel({ impact, loading, onUseDate }: { impact: ExitImpact | null; loading?: boolean; onUseDate?: (date: string) => void }) {
  if (loading && !impact) return <p className="text-xs text-gray-500">Checking notice, leave and handover…</p>;
  if (!impact) return null;
  const { notice } = impact;
  const lines: Array<{ warn: boolean; text: string }> = [];
  lines.push({ warn: false, text: `Service: ${impact.service.label}${impact.service.hireDate ? ` (joined ${formatDay(impact.service.hireDate)})` : ''}.` });
  if (notice.applies) {
    lines.push({
      warn: notice.short,
      text: notice.short
        ? `Short notice: ${notice.givenDays} day${notice.givenDays === 1 ? '' : 's'} given, ${notice.requiredDays} expected${notice.onProbation ? ' on probation' : ''}. HR can waive it or agree pay in lieu.`
        : `Notice: ${notice.givenDays} days given (${notice.requiredDays} expected).`,
    });
  }
  if (impact.unusedAnnualLeave != null && impact.unusedAnnualLeave > 0) {
    lines.push({ warn: true, text: `${impact.unusedAnnualLeave} day${impact.unusedAnnualLeave === 1 ? '' : 's'} of annual leave not taken${impact.leavePeriodLabel ? ` (${impact.leavePeriodLabel})` : ''}: settle before the last day or pay out.` });
  }
  if (impact.leaveAfterLastDay > 0) lines.push({ warn: true, text: `${impact.leaveAfterLastDay} leave request(s) fall after the last day; they will be cancelled automatically.` });
  else if (impact.pendingLeaveRequests > 0) lines.push({ warn: false, text: `${impact.pendingLeaveRequests} leave request(s) still waiting for approval.` });
  if (impact.directReports.length) {
    const names = impact.directReports.slice(0, 4).map((r) => r.name).join(', ');
    lines.push({ warn: true, text: `Supervises ${impact.directReports.length}: ${names}${impact.directReports.length > 4 ? '…' : ''}. Give them a new supervisor.` });
  }
  if (impact.posts.length) lines.push({ warn: true, text: `Holds: ${impact.posts.join('; ')}. Plan who takes over.` });
  if (impact.contractEnds) lines.push({ warn: false, text: `Current contract ends ${formatDay(impact.contractEnds)}; it will be closed on the last day.` });
  const teaching = impact.teaching;
  if (teaching) {
    if (teaching.classes.length) {
      const names = teaching.classes.slice(0, 3).map((c) => c.courseCode ?? c.className).join(', ');
      lines.push({ warn: false, text: `Teaches ${teaching.classes.length} class${teaching.classes.length === 1 ? '' : 'es'} this semester: ${names}${teaching.classes.length > 3 ? '…' : ''}.` });
    }
    if (teaching.lecturesAfterLastDay > 0) {
      const open = teaching.lecturesAfterLastDay - teaching.lecturesCovered;
      lines.push({
        warn: open > 0,
        text: `${teaching.lecturesAfterLastDay} timetabled lecture${teaching.lecturesAfterLastDay === 1 ? '' : 's'} after the last day${open > 0 ? `; ${open} still need a substitute. Tell the head of department.` : ', all covered.'}`,
      });
    }
  }
  for (const b of impact.developmentBonds) {
    lines.push({ warn: true, text: `Owes service until ${formatDay(b.bondUntil)} (${b.monthsLeft} months) for ${b.kindLabel.toLowerCase()}: ${b.programme}. Check the agreement for any refund before accepting.` });
  }
  const suggested = teaching?.suggestedLastDay;

  return (
    <div className="space-y-1.5 rounded-md border bg-gray-50 p-3 text-xs">
      <p className="font-medium text-gray-700">Before you save</p>
      <ul className="space-y-1">
        {lines.map((l) => (
          <li key={l.text} className={`flex gap-1.5 ${l.warn ? 'text-amber-800' : 'text-gray-600'}`}>
            {l.warn ? <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> : <span className="w-3.5 shrink-0">•</span>}
            <span>{l.text}</span>
          </li>
        ))}
      </ul>
      {suggested && (
        <p className="flex flex-wrap items-center gap-1 text-gray-700">
          Lecturers usually leave at the end of a semester: {suggested.termName} ends {formatDay(suggested.date)}.
          {onUseDate && (
            <button type="button" className="text-[#015F2B] underline" onClick={() => onUseDate(suggested.date)}>
              Use this date
            </button>
          )}
        </p>
      )}
    </div>
  );
}

function useImpact(staffId: string | null, open: boolean, type: ExitType, noticeDate: string, lastDay: string) {
  const [impact, setImpact] = useState<ExitImpact | null>(null);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!open || !staffId || !noticeDate || !lastDay || lastDay < noticeDate) {
      setImpact(null);
      return;
    }
    let live = true;
    setLoading(true);
    const timer = setTimeout(() => {
      hrStaffExitService
        .impact(staffId, { type, noticeDate, lastDay })
        .then((r) => live && setImpact(r))
        .catch(() => live && setImpact(null))
        .finally(() => live && setLoading(false));
    }, 300);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [staffId, open, type, noticeDate, lastDay]);
  return { impact, loading };
}

// ---------------------------------------------------------------------------------------------
// HR: record someone leaving
// ---------------------------------------------------------------------------------------------

export function RecordExitDialog({
  open,
  onOpenChange,
  staffId,
  staffName,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staffId: string;
  staffName: string;
  onSaved: (exit: StaffExit) => void;
}) {
  const [form, setForm] = useState({ type: 'Resignation' as ExitType, noticeDate: '', lastDay: '', reason: '', rehire: '' as ExitRehire | '', note: '' });
  const [file, setFile] = useState<File | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const today = todayKey();
    setForm({ type: 'Resignation', noticeDate: today, lastDay: addDays(today, 30), reason: '', rehire: '', note: '' });
    setFile(null);
    setMoreOpen(false);
  }, [open]);
  const { impact, loading } = useImpact(staffId, open, form.type, form.noticeDate, form.lastDay);

  const save = async () => {
    const exit = await hrStaffExitService.record(
      staffId,
      { type: form.type, noticeDate: form.noticeDate, lastDay: form.lastDay, reason: blank(form.reason), rehire: form.rehire || null, note: blank(form.note) },
      file
    );
    toast.success(exit.status === 'Completed' ? `${staffName} is recorded as having left` : `${staffName}'s leaving is recorded`);
    onSaved(exit);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Record leaving: ${staffName}`}
      description="Sign-in is switched off and the contract closed the day after the last working day."
      submitLabel="Record leaving"
      onSubmit={save}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="x-type" label="Why are they leaving?">
          <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v as ExitType })}>
            <SelectTrigger id="x-type" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EXIT_TYPE_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="x-rehire" label="Would KCU rehire?">
          <RehireSelect id="x-rehire" value={form.rehire} onChange={(v) => setForm({ ...form, rehire: v })} />
        </Field>
        <Field id="x-notice" label="Notice given on">
          <Input id="x-notice" type="date" required value={form.noticeDate} onChange={(e) => setForm({ ...form, noticeDate: e.target.value })} />
        </Field>
        <Field id="x-last" label="Last working day">
          <Input id="x-last" type="date" required min={form.noticeDate || undefined} value={form.lastDay} onChange={(e) => setForm({ ...form, lastDay: e.target.value })} />
        </Field>
      </div>
      <Field id="x-reason" label="Reason (optional)">
        <Input id="x-reason" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
      </Field>
      <ExitImpactPanel impact={impact} loading={loading} onUseDate={(lastDay) => setForm({ ...form, lastDay })} />
      {moreOpen ? (
        <>
          <Field id="x-doc" label="Letter or document (optional)" hint="PDF, JPG or PNG, up to 10 MB.">
            <Input id="x-doc" type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </Field>
          <Field id="x-note" label="Note for HR (optional)">
            <Textarea id="x-note" rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
          </Field>
        </>
      ) : (
        <button type="button" className="text-sm text-[#015F2B] hover:underline" onClick={() => setMoreOpen(true)}>
          More options (letter, note)
        </button>
      )}
    </FormDialog>
  );
}

// ---------------------------------------------------------------------------------------------
// HR: accept a resignation, change dates, cancel, reinstate
// ---------------------------------------------------------------------------------------------

export function AcceptResignationDialog({
  open,
  onOpenChange,
  exit,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  exit: StaffExit | null;
  onSaved: (exit: StaffExit) => void;
}) {
  const [form, setForm] = useState({ lastDay: '', rehire: '' as ExitRehire | '', note: '' });
  useEffect(() => {
    if (open && exit) setForm({ lastDay: exit.lastDay, rehire: exit.rehire ?? '', note: exit.note ?? '' });
  }, [open, exit]);
  const { impact, loading } = useImpact(exit?.staff.id ?? null, open, 'Resignation', exit?.noticeDate ?? '', form.lastDay);
  if (!exit) return null;

  const save = async () => {
    const saved = await hrStaffExitService.accept(exit.id, { lastDay: form.lastDay, rehire: form.rehire || null, note: blank(form.note) });
    toast.success('Resignation accepted. The clearance list has started.');
    onSaved(saved);
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Accept resignation: ${exit.staff.name}`}
      description={`Resigned on ${exit.noticeDate ? formatDay(exit.noticeDate) : '—'}${exit.reason ? `: "${exit.reason}"` : ''}.`}
      submitLabel="Accept"
      onSubmit={save}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="a-last" label="Last working day" hint="Change it if you agreed a different date.">
          <Input id="a-last" type="date" required min={exit.noticeDate ?? undefined} value={form.lastDay} onChange={(e) => setForm({ ...form, lastDay: e.target.value })} />
        </Field>
        <Field id="a-rehire" label="Would KCU rehire?">
          <RehireSelect id="a-rehire" value={form.rehire} onChange={(v) => setForm({ ...form, rehire: v })} />
        </Field>
      </div>
      <ExitImpactPanel impact={impact} loading={loading} onUseDate={(lastDay) => setForm({ ...form, lastDay })} />
      <Field id="a-note" label="Note for HR (optional)">
        <Textarea id="a-note" rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
      </Field>
    </FormDialog>
  );
}

export function EditExitDialog({
  open,
  onOpenChange,
  exit,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  exit: StaffExit | null;
  onSaved: (exit: StaffExit) => void;
}) {
  const [form, setForm] = useState({ type: 'Resignation' as ExitType, noticeDate: '', lastDay: '', reason: '', rehire: '' as ExitRehire | '', note: '' });
  useEffect(() => {
    if (open && exit)
      setForm({ type: exit.type, noticeDate: exit.noticeDate ?? '', lastDay: exit.lastDay, reason: exit.reason ?? '', rehire: exit.rehire ?? '', note: exit.note ?? '' });
  }, [open, exit]);
  if (!exit) return null;

  const save = async () => {
    const saved = await hrStaffExitService.update(exit.id, {
      type: form.type,
      noticeDate: form.noticeDate,
      lastDay: form.lastDay,
      reason: blank(form.reason),
      rehire: form.rehire || null,
      note: blank(form.note),
    });
    toast.success('Exit updated');
    onSaved(saved);
  };

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={`Change exit: ${exit.staff.name}`} onSubmit={save}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="e-type" label="Why are they leaving?">
          <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v as ExitType })}>
            <SelectTrigger id="e-type" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {EXIT_TYPE_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="e-rehire" label="Would KCU rehire?">
          <RehireSelect id="e-rehire" value={form.rehire} onChange={(v) => setForm({ ...form, rehire: v })} />
        </Field>
        <Field id="e-notice" label="Notice given on">
          <Input id="e-notice" type="date" required value={form.noticeDate} onChange={(e) => setForm({ ...form, noticeDate: e.target.value })} />
        </Field>
        <Field id="e-last" label="Last working day">
          <Input id="e-last" type="date" required min={form.noticeDate || undefined} value={form.lastDay} onChange={(e) => setForm({ ...form, lastDay: e.target.value })} />
        </Field>
      </div>
      <Field id="e-reason" label="Reason (optional)">
        <Input id="e-reason" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
      </Field>
      <Field id="e-note" label="Note for HR (optional)">
        <Textarea id="e-note" rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
      </Field>
    </FormDialog>
  );
}

/** Asks for a short reason, then runs the action (cancel, reinstate, withdraw). */
export function ReasonDialog({
  open,
  onOpenChange,
  title,
  description,
  label = 'Reason',
  submitLabel,
  destructive,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  label?: string;
  submitLabel: string;
  destructive?: boolean;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  useEffect(() => {
    if (open) setReason('');
  }, [open]);
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={title} description={description} submitLabel={submitLabel} destructive={destructive} onSubmit={() => onConfirm(reason.trim())}>
      <Field id="r-reason" label={label}>
        <Textarea id="r-reason" rows={2} required minLength={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </FormDialog>
  );
}

// ---------------------------------------------------------------------------------------------
// Staff: resign and exit interview
// ---------------------------------------------------------------------------------------------

export function ResignDialog({
  open,
  onOpenChange,
  onSaved,
  hint,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  /** Academic staff: the end of the semester, after exams. */
  hint?: ResignHint | null;
}) {
  const [form, setForm] = useState({ lastDay: '', reason: '' });
  const [file, setFile] = useState<File | null>(null);
  useEffect(() => {
    if (!open) return;
    const month = addDays(todayKey(), 30);
    // Lecturers: default to the semester end when it is at least a month away.
    setForm({ lastDay: hint && hint.suggestedLastDay >= month ? hint.suggestedLastDay : month, reason: '' });
    setFile(null);
  }, [open, hint]);

  const save = async () => {
    await hrStaffExitService.resign({ lastDay: form.lastDay, reason: blank(form.reason) }, file);
    toast.success('Resignation sent to HR');
    onSaved();
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Resign"
      description="HR and your supervisor are told. You can withdraw it until HR accepts it."
      submitLabel="Send resignation"
      destructive
      onSubmit={save}
    >
      <Field id="s-last" label="Proposed last working day" hint="Your contract sets the notice you must give; HR will confirm the date.">
        <Input id="s-last" type="date" required min={todayKey()} value={form.lastDay} onChange={(e) => setForm({ ...form, lastDay: e.target.value })} />
      </Field>
      {hint && (
        <p className="rounded-md bg-blue-50 p-2 text-xs text-blue-900">
          {hint.classCount > 0 ? `You teach ${hint.classCount} class${hint.classCount === 1 ? '' : 'es'} this semester. ` : ''}
          Lecturers normally leave after exams so students are not left without a lecturer: {hint.termName} ends {formatDay(hint.suggestedLastDay)}.
          {form.lastDay !== hint.suggestedLastDay && (
            <button type="button" className="ml-1 underline" onClick={() => setForm({ ...form, lastDay: hint.suggestedLastDay })}>
              Use this date
            </button>
          )}
        </p>
      )}
      <Field id="s-reason" label="Reason (optional)">
        <Textarea id="s-reason" rows={2} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
      </Field>
      <Field id="s-doc" label="Resignation letter (optional)" hint="PDF, JPG or PNG, up to 10 MB.">
        <Input id="s-doc" type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </Field>
    </FormDialog>
  );
}

export function InterviewDialog({
  open,
  onOpenChange,
  exitId,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  exitId: string;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<{ mainReason: string; satisfaction: number; wouldRecommend: string; whatWorkedWell: string; whatToImprove: string }>({
    mainReason: '',
    satisfaction: 0,
    wouldRecommend: '',
    whatWorkedWell: '',
    whatToImprove: '',
  });
  useEffect(() => {
    if (open) setForm({ mainReason: '', satisfaction: 0, wouldRecommend: '', whatWorkedWell: '', whatToImprove: '' });
  }, [open]);

  const save = async () => {
    if (!form.mainReason || !form.satisfaction || !form.wouldRecommend) throw new Error('Answer the first three questions.');
    await hrStaffExitService.sendInterview(exitId, {
      mainReason: form.mainReason as ExitInterview['mainReason'],
      satisfaction: form.satisfaction,
      wouldRecommend: form.wouldRecommend as ExitInterview['wouldRecommend'],
      whatWorkedWell: blank(form.whatWorkedWell),
      whatToImprove: blank(form.whatToImprove),
    });
    toast.success('Thank you. Your answers went to HR.');
    onSaved();
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Exit interview"
      description="Five short questions. Only HR sees your answers; your supervisor does not."
      submitLabel="Send answers"
      onSubmit={save}
    >
      <Field id="i-reason" label="Main reason for leaving">
        <Select value={form.mainReason} onValueChange={(v) => setForm({ ...form, mainReason: v })}>
          <SelectTrigger id="i-reason" className="w-full">
            <SelectValue placeholder="Choose one" />
          </SelectTrigger>
          <SelectContent>
            {INTERVIEW_REASONS.map((r) => (
              <SelectItem key={r} value={r}>
                {r}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <div className="space-y-1.5">
        <Label>How satisfied were you working at KCU?</Label>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Satisfaction from 1 to 5">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={form.satisfaction === n}
              onClick={() => setForm({ ...form, satisfaction: n })}
              className={`h-9 w-9 rounded-md border text-sm ${form.satisfaction === n ? 'border-[#015F2B] bg-[#015F2B] text-white' : 'bg-white hover:bg-gray-50'}`}
            >
              {n}
            </button>
          ))}
          <span className="self-center text-xs text-gray-500">1 = not at all, 5 = very</span>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Would you recommend KCU as a place to work?</Label>
        <div className="flex gap-2" role="radiogroup" aria-label="Would you recommend KCU">
          {['Yes', 'Not sure', 'No'].map((v) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={form.wouldRecommend === v}
              onClick={() => setForm({ ...form, wouldRecommend: v })}
              className={`rounded-md border px-3 py-1.5 text-sm ${form.wouldRecommend === v ? 'border-[#015F2B] bg-[#015F2B] text-white' : 'bg-white hover:bg-gray-50'}`}
            >
              {v}
            </button>
          ))}
        </div>
      </div>
      <Field id="i-well" label="What worked well? (optional)">
        <Textarea id="i-well" rows={2} value={form.whatWorkedWell} onChange={(e) => setForm({ ...form, whatWorkedWell: e.target.value })} />
      </Field>
      <Field id="i-improve" label="What should KCU improve? (optional)">
        <Textarea id="i-improve" rows={2} value={form.whatToImprove} onChange={(e) => setForm({ ...form, whatToImprove: e.target.value })} />
      </Field>
    </FormDialog>
  );
}

/** Marks a clearance item as not needed, with the reason. */
export function NotApplicableDialog({
  open,
  onOpenChange,
  taskId,
  title,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  taskId: string | null;
  title: string;
  onSaved: (exit: StaffExit) => void;
}) {
  return (
    <ReasonDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Not needed: ${title}`}
      label="Why is it not needed?"
      submitLabel="Mark as not needed"
      onConfirm={async (note) => {
        if (!taskId) return;
        try {
          onSaved(await hrStaffExitService.updateTask(taskId, { done: false, notApplicable: true, note }));
        } catch (err) {
          throw new Error(getApiErrorMessage(err, 'Could not update the item'));
        }
      }}
    />
  );
}
