import { Link } from 'react-router';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, CalendarDays, ChevronDown, Loader2, Paperclip, XCircle } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Combobox } from '@/components/ui/combobox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { useDebounced } from '@/hooks/useDebounced';
import { getApiErrorMessage } from '@/lib/api';
import {
  hrLeaveService,
  LEAVE_EVENT_LABEL,
  LEAVE_STATUS_STYLE,
  type Colleague,
  type LeaveBalanceCard,
  type LeavePreview,
  type LeaveRequestDetail,
  type LeaveRequestInput,
  type LeaveStatus,
} from '@/services/hr-leave.service';

// ---------------------------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------------------------

/** Today as YYYY-MM-DD in the browser's time zone. */
export function todayKey(): string {
  return new Date().toLocaleDateString('en-CA');
}

export function addDays(key: string, days: number): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function formatDay(key: string): string {
  return new Date(`${key}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

export function formatRange(start: string, end: string, halfDay = false): string {
  if (halfDay) return `${formatDay(start)} (half day)`;
  if (start === end) return formatDay(start);
  return `${formatDay(start)} – ${formatDay(end)}`;
}

export function daysLabel(days: number | null | undefined): string {
  if (days == null) return '—';
  return `${days} day${days === 1 ? '' : 's'}`;
}

export function LeaveStatusBadge({ status, label }: { status: LeaveStatus; label: string }) {
  return <Badge className={`${LEAVE_STATUS_STYLE[status]} border-0 font-medium`}>{label}</Badge>;
}

// ---------------------------------------------------------------------------------------------
// Staff picker (acting person, delegate, staff member for HR)
// ---------------------------------------------------------------------------------------------

export function StaffPicker({
  value,
  onChange,
  placeholder = 'Search by name or staff number',
  selectedLabel,
}: {
  value?: string;
  onChange: (id: string | undefined, person?: Colleague) => void;
  placeholder?: string;
  selectedLabel?: string;
}) {
  const [search, setSearch] = useState('');
  const debounced = useDebounced(search.trim(), 300);
  const [people, setPeople] = useState<Colleague[]>([]);
  const [loading, setLoading] = useState(false);
  const [chosen, setChosen] = useState<Colleague | undefined>();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    hrLeaveService
      .colleagues(debounced || undefined)
      .then((rows) => !cancelled && setPeople(rows))
      .catch(() => !cancelled && setPeople([]))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [debounced]);

  const options = people.map((p) => ({
    value: p.id,
    label: p.name,
    description: [p.staffNumber, p.unitName].filter(Boolean).join(' · '),
  }));

  return (
    <Combobox
      options={options}
      value={value}
      onValueChange={(id) => {
        const person = people.find((p) => p.id === id);
        setChosen(person);
        onChange(id || undefined, person);
      }}
      placeholder={placeholder}
      searchPlaceholder="Type a name or staff number"
      emptyText={loading ? 'Searching…' : 'Nobody found'}
      onSearchChange={setSearch}
      manualFiltering
      loading={loading}
      selectedLabel={chosen?.name ?? selectedLabel}
      className="w-full"
    />
  );
}

// ---------------------------------------------------------------------------------------------
// Apply (or record) dialog
// ---------------------------------------------------------------------------------------------

type ApplyDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Balance cards of the person taking leave; the type list comes from them. */
  balances: LeaveBalanceCard[];
  /** HR recording leave on someone's behalf. */
  forStaff?: { id: string; name: string };
  onSaved: (request: LeaveRequestDetail) => void;
  /** Start from an earlier request (apply again after a rejection). */
  initial?: Partial<LeaveRequestInput> | null;
};

function availableText(card: LeaveBalanceCard): string {
  if (card.unlimited) return 'no fixed limit';
  return `${daysLabel(card.available)} left`;
}

export function LeaveApplyDialog({ open, onOpenChange, balances, forStaff, onSaved, initial }: ApplyDialogProps) {
  const defaultType = balances.find((b) => b.code === 'ANNUAL') ?? balances[0];
  const [leaveTypeId, setLeaveTypeId] = useState<string>(defaultType?.leaveTypeId ?? '');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [halfDay, setHalfDay] = useState(false);
  const [reason, setReason] = useState('');
  const [actingStaffId, setActingStaffId] = useState<string | undefined>();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<LeavePreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLeaveTypeId(initial?.leaveTypeId ?? defaultType?.leaveTypeId ?? '');
    setStartDate(initial?.startDate ?? '');
    setEndDate(initial?.endDate ?? '');
    setHalfDay(Boolean(initial?.halfDay));
    setReason(initial?.reason ?? '');
    setActingStaffId(initial?.actingStaffId);
    setFile(null);
    setPreview(null);
    setPreviewError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const type = balances.find((b) => b.leaveTypeId === leaveTypeId);
  const canHalfDay = Boolean(type?.allowHalfDay) && startDate !== '' && startDate === endDate;
  useEffect(() => {
    if (!canHalfDay && halfDay) setHalfDay(false);
  }, [canHalfDay, halfDay]);

  const input: LeaveRequestInput | null = useMemo(() => {
    if (!leaveTypeId || !startDate || !endDate) return null;
    return { leaveTypeId, startDate, endDate, halfDay, reason: reason.trim() || undefined, actingStaffId };
  }, [leaveTypeId, startDate, endDate, halfDay, reason, actingStaffId]);
  const checkKey = useDebounced(input ? JSON.stringify({ ...input, reason: undefined }) : '', 350);

  useEffect(() => {
    if (!open || !checkKey) {
      setPreview(null);
      return;
    }
    const body = JSON.parse(checkKey) as LeaveRequestInput;
    let cancelled = false;
    setChecking(true);
    const call = forStaff ? hrLeaveService.previewForStaff({ ...body, staffId: forStaff.id }) : hrLeaveService.preview(body);
    call
      .then((p) => {
        if (cancelled) return;
        setPreview(p);
        setPreviewError(null);
      })
      .catch((e) => !cancelled && setPreviewError(getApiErrorMessage(e, 'Could not check these dates')))
      .finally(() => !cancelled && setChecking(false));
    return () => {
      cancelled = true;
    };
  }, [checkKey, open, forStaff]);

  const needsDocument = Boolean(preview?.documentRequired);
  const blocking = preview?.errors.filter((e) => !(file && /supporting document/i.test(e))) ?? [];
  const ready = Boolean(input && preview && !checking && blocking.length === 0 && !previewError && (!needsDocument || file || forStaff));

  const route = preview
    ? forStaff
      ? 'Saved as approved straight away.'
      : preview.leaveType.needsSupervisor
        ? `Goes to your supervisor${preview.leaveType.needsHr ? ', then HR' : ''}.`
        : preview.leaveType.needsHr
          ? 'Goes to HR for approval.'
          : 'Approved straight away.'
    : null;

  async function save() {
    if (!input) return;
    setSaving(true);
    try {
      const saved = forStaff ? await hrLeaveService.record({ ...input, staffId: forStaff.id }, file) : await hrLeaveService.submit(input, file);
      toast.success(forStaff ? `Leave recorded for ${forStaff.name}.` : saved.status === 'Approved' ? 'Leave approved.' : 'Request sent for approval.');
      onSaved(saved);
      onOpenChange(false);
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not save the request'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{forStaff ? `Record leave for ${forStaff.name}` : 'Apply for leave'}</DialogTitle>
          <DialogDescription>
            {forStaff ? 'For leave reported by phone or taken already. Notice rules do not apply.' : 'Weekends and public holidays are not counted.'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Type of leave</Label>
            <Select value={leaveTypeId} onValueChange={setLeaveTypeId}>
              <SelectTrigger>
                <SelectValue placeholder="Choose" />
              </SelectTrigger>
              <SelectContent>
                {balances.map((b) => (
                  <SelectItem key={b.leaveTypeId} value={b.leaveTypeId}>
                    {b.name} <span className="text-gray-500">· {availableText(b)}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="leave-from">From</Label>
              <Input
                id="leave-from"
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (!endDate || endDate < e.target.value) setEndDate(e.target.value);
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="leave-to">To (last day away)</Label>
              <Input id="leave-to" type="date" value={endDate} min={startDate || undefined} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>

          {canHalfDay && (
            <label className="flex items-center justify-between rounded-md border px-3 py-2 text-sm">
              <span>Half day only</span>
              <Switch checked={halfDay} onCheckedChange={setHalfDay} />
            </label>
          )}

          {(needsDocument || (type?.documentAfterDays === 0 && !forStaff)) && (
            <div className="space-y-1.5">
              <Label htmlFor="leave-doc">
                Supporting document {forStaff ? '(optional now)' : ''}
              </Label>
              <Input id="leave-doc" type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              {!forStaff && !file && (
                <p className="text-xs font-medium text-amber-700">
                  {type?.documentAfterDays
                    ? `Needed for ${type.name.toLowerCase()} longer than ${daysLabel(type.documentAfterDays)}. Attach it to send the request.`
                    : `Needed for ${type?.name.toLowerCase() ?? 'this leave'}. Attach it to send the request.`}
                </p>
              )}
              <p className="text-xs text-gray-500">For example a medical certificate. PDF, JPG or PNG, up to 5 MB.</p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="leave-reason">Note (optional)</Label>
            <Textarea id="leave-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Anything your approver should know" />
          </div>

          <Collapsible>
            <CollapsibleTrigger className="flex items-center gap-1 text-sm text-[#015F2B] hover:underline">
              <ChevronDown className="h-4 w-4" /> More options
            </CollapsibleTrigger>
            <CollapsibleContent className="space-y-1.5 pt-2">
              <Label>Who covers your work (optional)</Label>
              <StaffPicker value={actingStaffId} onChange={(id) => setActingStaffId(id)} />
              {!needsDocument && type?.documentAfterDays !== 0 && (
                <div className="space-y-1.5 pt-2">
                  <Label htmlFor="leave-doc-extra">Attach a document (optional)</Label>
                  <Input id="leave-doc-extra" type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                </div>
              )}
            </CollapsibleContent>
          </Collapsible>

          {/* What will happen: shown before submitting, not as an error after. */}
          <div className="rounded-md bg-gray-50 p-3 text-sm" aria-live="polite">
            {!input ? (
              <p className="text-gray-500">Choose the dates to see how many days this uses.</p>
            ) : checking && !preview ? (
              <p className="flex items-center gap-2 text-gray-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Checking…
              </p>
            ) : previewError ? (
              <p className="text-red-700">{previewError}</p>
            ) : preview ? (
              <div className="space-y-2">
                <p className="font-medium text-gray-900">
                  <CalendarDays className="mr-1 inline h-4 w-4" />
                  {daysLabel(preview.days)}
                  {preview.available != null && (
                    <span className="font-normal text-gray-600">
                      {' '}
                      · {daysLabel(preview.availableAfter)} left after this ({preview.periodLabel})
                    </span>
                  )}
                </p>
                {route && <p className="text-gray-600">{route}</p>}
                {blocking.map((e) => (
                  <p key={e} className="flex gap-2 text-red-700">
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> {e}
                  </p>
                ))}
                {preview.warnings.map((w) => (
                  <p key={w} className="flex gap-2 text-amber-700">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {w}
                  </p>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={!ready || saving} className="bg-[#015F2B] hover:bg-[#014a22]">
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {forStaff ? 'Record leave' : 'Send request'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------------------------
// Request detail
// ---------------------------------------------------------------------------------------------

export function LeaveRequestSheet({
  requestId,
  onOpenChange,
  actions,
}: {
  requestId: string | null;
  onOpenChange: (open: boolean) => void;
  /** Buttons for what the viewer may do with the request. */
  actions?: (request: LeaveRequestDetail) => React.ReactNode;
}) {
  const [request, setRequest] = useState<LeaveRequestDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!requestId) {
      setRequest(null);
      setError(null);
      return;
    }
    let cancelled = false;
    setRequest(null);
    hrLeaveService
      .getRequest(requestId)
      .then((r) => !cancelled && setRequest(r))
      .catch((e) => !cancelled && setError(getApiErrorMessage(e, 'Could not load the request')));
    return () => {
      cancelled = true;
    };
  }, [requestId]);

  return (
    <Sheet open={Boolean(requestId)} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{request ? `${request.leaveType.name} · ${request.staffName}` : 'Leave request'}</SheetTitle>
          <SheetDescription>{request ? formatRange(request.startDate, request.endDate, request.halfDay) : ''}</SheetDescription>
        </SheetHeader>
        <div className="space-y-4 px-4 pb-6 text-sm">
          {error && <p className="text-red-700">{error}</p>}
          {!request && !error && (
            <p className="flex items-center gap-2 text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading…
            </p>
          )}
          {request && (
            <>
              <div className="flex items-center gap-2">
                <LeaveStatusBadge status={request.status} label={request.statusLabel} />
                <span className="text-gray-600">{daysLabel(request.days)}</span>
              </div>
              <dl className="grid grid-cols-3 gap-x-2 gap-y-2">
                {request.unitName && (
                  <>
                    <dt className="text-gray-500">Works in</dt>
                    <dd className="col-span-2">{request.unitName}</dd>
                  </>
                )}
                {request.supervisorName && (
                  <>
                    <dt className="text-gray-500">Supervisor</dt>
                    <dd className="col-span-2">{request.supervisorName}</dd>
                  </>
                )}
                {request.actingStaffName && (
                  <>
                    <dt className="text-gray-500">Covering</dt>
                    <dd className="col-span-2">{request.actingStaffName}</dd>
                  </>
                )}
                {request.reason && (
                  <>
                    <dt className="text-gray-500">Note</dt>
                    <dd className="col-span-2 whitespace-pre-wrap">{request.reason}</dd>
                  </>
                )}
                {request.returnedEarlyOn && (
                  <>
                    <dt className="text-gray-500">Back on</dt>
                    <dd className="col-span-2">{formatDay(request.returnedEarlyOn)}</dd>
                  </>
                )}
              </dl>
              {request.teaching && (
                <div className={`rounded-md border p-3 ${request.teaching.covered >= request.teaching.timetabled && request.teaching.timetabled > 0 ? 'border-green-200 bg-green-50' : 'border-amber-200 bg-amber-50'}`}>
                  <p className="font-medium text-gray-900">Classes during this leave</p>
                  <p className="text-gray-700">
                    {request.teaching.sessions} class session{request.teaching.sessions === 1 ? '' : 's'} ({request.teaching.classes.map((c) => c.name).join(', ')}).
                  </p>
                  <p className="text-gray-700">
                    {request.teaching.timetabled === 0
                      ? 'None are on the timetable yet.'
                      : `${request.teaching.covered} of ${request.teaching.timetabled} timetabled lecture${request.teaching.timetabled === 1 ? '' : 's'} have a substitute or a new date.`}
                  </p>
                  {request.teaching.covered < request.teaching.timetabled && (
                    <Link to="/cancellations" className="text-sm text-[#015F2B] underline">
                      Arrange a substitute or reschedule
                    </Link>
                  )}
                </div>
              )}
              {request.hasAttachment && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => hrLeaveService.openAttachment(request.id).catch((e) => toast.error(e.message))}
                >
                  <Paperclip className="mr-2 h-4 w-4" /> {request.attachmentName ?? 'Open document'}
                </Button>
              )}
              <div>
                <h3 className="mb-2 font-medium text-gray-900">History</h3>
                <ol className="space-y-2 border-l pl-4">
                  {request.history.map((h, i) => (
                    <li key={i}>
                      <p className="font-medium">{LEAVE_EVENT_LABEL[h.action] ?? h.action}</p>
                      <p className="text-xs text-gray-500">
                        {h.byName ?? 'System'} · {new Date(h.at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}
                      </p>
                      {h.comment && <p className="text-gray-700">“{h.comment}”</p>}
                    </li>
                  ))}
                </ol>
              </div>
              {actions && <div className="flex flex-wrap gap-2 pt-2">{actions(request)}</div>}
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
