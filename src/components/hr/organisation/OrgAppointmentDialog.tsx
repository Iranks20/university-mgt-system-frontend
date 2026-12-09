import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { LabelWithInfo } from '@/components/ui/label-with-info';
import { Checkbox } from '@/components/ui/checkbox';
import { Combobox } from '@/components/ui/combobox';
import { Textarea } from '@/components/ui/textarea';
import type { OrgAppointment, OrgUnitNode } from '@/services/organization.service';
import { hrAppointmentsService, termEndFor, todayKey } from '@/services/hr-appointments.service';

export type StaffPickerOption = { value: string; label: string };

export type AppointmentFormValues = {
  staffId: string;
  title: string;
  isHead: boolean;
  isActing: boolean;
  startDate: string;
  endDate: string;
  appointedBy: string;
  allowanceLabel: string;
  allowanceAmount: string;
  notes: string;
};

const EMPTY_EXTRA = { endDate: '', appointedBy: '', allowanceLabel: '', allowanceAmount: '', notes: '' };

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  unit: OrgUnitNode | null;
  editing: OrgAppointment | null;
  asHead: boolean;
  staffOptions: StaffPickerOption[];
  onSubmit: (values: AppointmentFormValues) => Promise<void>;
};

export function OrgAppointmentDialog({ open, onOpenChange, unit, editing, asHead, staffOptions, onSubmit }: Props) {
  const [form, setForm] = useState<AppointmentFormValues>({
    staffId: '',
    title: '',
    isHead: false,
    isActing: false,
    startDate: '',
    ...EMPTY_EXTRA,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [more, setMore] = useState(false);
  const [termYears, setTermYears] = useState(3);
  // The end date follows the start date until HR changes it.
  const [endTouched, setEndTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    hrAppointmentsService
      .rules()
      .then((r) => {
        if (cancelled) return;
        setTermYears(r.defaultTermYears);
        if (!editing) setForm((p) => (p.startDate && !p.endDate ? { ...p, endDate: termEndFor(p.startDate, r.defaultTermYears) } : p));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, editing]);

  useEffect(() => {
    if (!open) return;
    const start = todayKey();
    setForm(
      editing
        ? {
            staffId: editing.staffId,
            title: editing.title,
            isHead: editing.isHead,
            isActing: editing.isActing,
            startDate: editing.startDate ?? '',
            endDate: editing.endDate ?? '',
            appointedBy: editing.appointedBy ?? '',
            allowanceLabel: editing.allowanceLabel ?? '',
            allowanceAmount: editing.allowanceAmount != null ? String(editing.allowanceAmount) : '',
            notes: editing.notes ?? '',
          }
        : {
            staffId: '',
            title: asHead ? (unit?.headTitle ?? `Head, ${unit?.name ?? ''}`) : '',
            isHead: asHead,
            isActing: false,
            startDate: start,
            ...EMPTY_EXTRA,
            endDate: asHead ? termEndFor(start, termYears) : '',
          }
    );
    setMore(Boolean(editing && (editing.allowanceLabel || editing.allowanceAmount != null || editing.notes)));
    setEndTouched(Boolean(editing));
    setError('');
    // termYears is applied by the rules effect once loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing, asHead, unit]);

  const setStart = (startDate: string) =>
    setForm((p) => ({ ...p, startDate, endDate: !endTouched && startDate && (p.isHead || p.endDate) ? termEndFor(startDate, termYears) : p.endDate }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.staffId || form.title.trim().length < 2) {
      setError('Choose a staff member and give the appointment a title.');
      return;
    }
    if (form.startDate && form.endDate && form.endDate < form.startDate) {
      setError('The term must end after it starts.');
      return;
    }
    if (form.allowanceAmount && (Number.isNaN(Number(form.allowanceAmount)) || Number(form.allowanceAmount) < 0)) {
      setError('Enter the allowance as a number, e.g. 500000.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSubmit({ ...form, title: form.title.trim() });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the appointment.');
    } finally {
      setSaving(false);
    }
  };

  const currentHead = unit?.heads.find((h) => h.id !== editing?.id);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {editing ? 'Edit appointment' : form.isHead ? `Assign head of ${unit?.name}` : `Add appointment in ${unit?.name}`}
          </DialogTitle>
          <DialogDescription>
            Appointments record leadership and posts on top of the person's home department or office.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label>Staff member *</Label>
            <Combobox
              options={staffOptions}
              value={form.staffId}
              onValueChange={(v) => setForm((p) => ({ ...p, staffId: v }))}
              placeholder="Search staff"
              searchPlaceholder="Type a name or staff number..."
              emptyText="No staff found."
              initialDisplayCount={50}
              disabled={Boolean(editing)}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Appointment title *</Label>
            <Input
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g. Dean, Deputy Dean, Accountant"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Start date</Label>
              <Input type="date" value={form.startDate} onChange={(e) => setStart(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <LabelWithInfo info={`Pre-filled with a ${termYears}-year term. HR and the holder are reminded before it ends.`}>Term ends</LabelWithInfo>
              <Input
                type="date"
                value={form.endDate}
                min={form.startDate || undefined}
                onChange={(e) => {
                  setEndTouched(true);
                  setForm((p) => ({ ...p, endDate: e.target.value }));
                }}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Appointed by</Label>
            <Input
              value={form.appointedBy}
              onChange={(e) => setForm((p) => ({ ...p, appointedBy: e.target.value }))}
              placeholder="e.g. Vice-Chancellor, University Council"
            />
          </div>
          <div className="flex flex-wrap gap-6">
            <div className="flex items-center gap-2">
              <Checkbox
                id="appointment-head"
                checked={form.isHead}
                onCheckedChange={(v) => setForm((p) => ({ ...p, isHead: v === true }))}
              />
              <LabelWithInfo
                htmlFor="appointment-head"
                info="The head is the person everyone in this unit reports to. A unit has one head; assigning a new one ends the previous head's appointment."
              >
                Heads this unit
              </LabelWithInfo>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="appointment-acting"
                checked={form.isActing}
                onCheckedChange={(v) => setForm((p) => ({ ...p, isActing: v === true }))}
              />
              <Label htmlFor="appointment-acting">Acting</Label>
            </div>
          </div>
          <button
            type="button"
            className="flex items-center gap-1 text-sm font-medium text-primary"
            onClick={() => setMore((v) => !v)}
          >
            {more ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />} More options
          </button>
          {more && (
            <div className="space-y-3 rounded-md border p-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Allowance</Label>
                  <Input
                    value={form.allowanceLabel}
                    onChange={(e) => setForm((p) => ({ ...p, allowanceLabel: e.target.value }))}
                    placeholder="e.g. HoD responsibility allowance"
                  />
                </div>
                <div className="space-y-1.5">
                  <LabelWithInfo info="Recorded for reference. It is not sent to payroll.">Amount per month (UGX)</LabelWithInfo>
                  <Input
                    inputMode="numeric"
                    value={form.allowanceAmount}
                    onChange={(e) => setForm((p) => ({ ...p, allowanceAmount: e.target.value.replace(/[^0-9.]/g, '') }))}
                    placeholder="e.g. 500000"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Notes</Label>
                <Textarea rows={2} value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} />
              </div>
            </div>
          )}
          {form.isHead && currentHead && (
            <p className="text-sm text-amber-700">
              {currentHead.staffName} currently heads this unit. Saving ends that appointment today.
            </p>
          )}
          {error && <p className="text-sm font-medium text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
