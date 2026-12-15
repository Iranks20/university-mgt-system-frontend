import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { getApiErrorCode, getApiErrorMessage } from '@/lib/api';
import { organizationService } from '@/services/organization.service';
import {
  addDays,
  END_REASON_OPTIONS,
  hrAppointmentsService,
  termEndFor,
  todayKey,
  type AppointmentRules,
  type EndInput,
} from '@/services/hr-appointments.service';

/** What the dialogs need to know about an appointment (works for register rows and org-chart rows). */
export type TermTarget = {
  id: string;
  staffName: string;
  title: string;
  unitName?: string;
  startDate: string | null;
  endDate: string | null;
  termNumber?: number;
  canRenew?: boolean;
  appointedBy?: string | null;
  allowanceLabel?: string | null;
  allowanceAmount?: number | null;
};

export function formatDay(key: string | null | undefined): string {
  if (!key) return '—';
  return new Date(`${key}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function roleLine(t: TermTarget) {
  return `${t.staffName} · ${t.title}${t.unitName ? `, ${t.unitName}` : ''}`;
}

export function RenewAppointmentDialog({
  target,
  rules,
  onOpenChange,
  onDone,
}: {
  target: TermTarget | null;
  rules: AppointmentRules | null;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  const years = rules?.defaultTermYears ?? 3;
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [appointedBy, setAppointedBy] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [needReason, setNeedReason] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!target) return;
    const s = target.endDate ? addDays(target.endDate, 1) : todayKey();
    setStart(s);
    setEnd(termEndFor(s, years));
    setAppointedBy(target.appointedBy ?? '');
    setAmount(target.allowanceAmount != null ? String(target.allowanceAmount) : '');
    setReason('');
    setNeedReason(target.canRenew === false);
    setError('');
  }, [target, years]);

  const submit = async () => {
    if (!target) return;
    if (end <= start) return setError('The new term must end after it starts.');
    if (needReason && reason.trim().length < 5) return setError('Say why the term limit is being exceeded.');
    setSaving(true);
    setError('');
    try {
      await hrAppointmentsService.renew(target.id, {
        startDate: start,
        endDate: end,
        appointedBy: appointedBy.trim() || null,
        allowanceAmount: amount ? Number(amount) : null,
        ...(needReason ? { overrideReason: reason.trim() } : {}),
      });
      toast.success(`${target.staffName}'s appointment renewed to ${formatDay(end)}.`);
      onOpenChange(false);
      onDone();
    } catch (e) {
      if (getApiErrorCode(e) === 'APPOINTMENT_TERM_LIMIT') setNeedReason(true);
      setError(getApiErrorMessage(e, 'Could not renew the appointment'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(target)} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Renew appointment</DialogTitle>
          <DialogDescription>
            {target ? roleLine(target) : ''}
            {target?.termNumber ? ` · now in term ${target.termNumber}` : ''}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>New term starts</Label>
              <Input
                type="date"
                value={start}
                onChange={(e) => {
                  setStart(e.target.value);
                  if (e.target.value) setEnd(termEndFor(e.target.value, years));
                }}
              />
            </div>
            <div className="space-y-1.5">
              <Label>New term ends</Label>
              <Input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Appointed by</Label>
              <Input value={appointedBy} onChange={(e) => setAppointedBy(e.target.value)} placeholder="e.g. Vice-Chancellor" />
            </div>
            <div className="space-y-1.5">
              <Label>Allowance per month (UGX)</Label>
              <Input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="Same as now" />
            </div>
          </div>
          {needReason && (
            <div className="space-y-1.5 rounded-md border border-amber-200 bg-amber-50 p-3">
              <p className="text-sm text-amber-900">
                This would go beyond the limit of {rules?.maxConsecutiveTerms ?? 2} consecutive terms. Give the reason (for example, the Council's decision).
              </p>
              <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
            </div>
          )}
          <p className="text-xs text-muted-foreground">The current term is kept in the history; the holder is notified.</p>
          {error && <p className="text-sm font-medium text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Renew
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function EndAppointmentDialog({
  target,
  onOpenChange,
  onDone,
}: {
  target: TermTarget | null;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  const [endDate, setEndDate] = useState('');
  const [reason, setReason] = useState<EndInput['reason']>('SteppedDown');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!target) return;
    const today = todayKey();
    const termOver = Boolean(target.endDate && target.endDate <= today);
    setEndDate(termOver ? target.endDate! : today);
    setReason(termOver ? 'TermEnded' : 'SteppedDown');
    setNote('');
    setError('');
  }, [target]);

  const submit = async () => {
    if (!target) return;
    if (target.startDate && endDate < target.startDate) return setError('The end date cannot be before the appointment started.');
    setSaving(true);
    setError('');
    try {
      await hrAppointmentsService.end(target.id, { endDate, reason, note: note.trim() || undefined });
      toast.success(`${target.staffName}'s appointment ended.`);
      onOpenChange(false);
      onDone();
    } catch (e) {
      setError(getApiErrorMessage(e, 'Could not end the appointment'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(target)} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>End appointment</DialogTitle>
          <DialogDescription>{target ? roleLine(target) : ''}</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Last day in the role</Label>
              <Input type="date" value={endDate} min={target?.startDate ?? undefined} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Reason</Label>
              <Select value={reason} onValueChange={(v) => setReason(v as EndInput['reason'])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {END_REASON_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Note (optional)</Label>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <p className="text-xs text-muted-foreground">
            The person keeps their job; only this role ends. Approvals that went to them as head move to the next head you appoint.
          </p>
          {error && <p className="text-sm font-medium text-destructive">{error}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button variant="destructive" onClick={() => void submit()} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            End appointment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** For appointments recorded without an end date: set when the current term ends. */
export function SetTermDialog({
  target,
  rules,
  onOpenChange,
  onDone,
}: {
  target: TermTarget | null;
  rules: AppointmentRules | null;
  onOpenChange: (open: boolean) => void;
  onDone: () => void;
}) {
  const years = rules?.defaultTermYears ?? 3;
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!target) return;
    const s = target.startDate ?? todayKey();
    setStart(s);
    setEnd(termEndFor(s, years));
    setError('');
  }, [target, years]);

  const submit = async () => {
    if (!target) return;
    if (end <= start) return setError('The term must end after it starts.');
    setSaving(true);
    setError('');
    try {
      await organizationService.updateAppointment(target.id, { startDate: start, endDate: end });
      toast.success(`Term set to end ${formatDay(end)}.`);
      onOpenChange(false);
      onDone();
    } catch (e) {
      setError(getApiErrorMessage(e, 'Could not save the term'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={Boolean(target)} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Set term</DialogTitle>
          <DialogDescription>{target ? roleLine(target) : ''}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Term started</Label>
            <Input
              type="date"
              value={start}
              onChange={(e) => {
                setStart(e.target.value);
                if (e.target.value) setEnd(termEndFor(e.target.value, years));
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Term ends</Label>
            <Input type="date" value={end} min={start} onChange={(e) => setEnd(e.target.value)} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">HR and the holder will be reminded before this date.</p>
        {error && <p className="text-sm font-medium text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
