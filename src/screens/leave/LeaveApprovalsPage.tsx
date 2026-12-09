import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { AlertTriangle, Check, CheckCircle2, Loader2, Paperclip, Trash2, UserCog, X } from 'lucide-react';
import { HrPageShell } from '@/components/hr/HrPageShell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { getApiErrorMessage } from '@/lib/api';
import { hrLeaveService, type ApprovalCard, type LeaveDelegation } from '@/services/hr-leave.service';
import { addDays, daysLabel, formatDay, formatRange, LeaveRequestSheet, StaffPicker, todayKey } from '@/components/hr/leave/LeaveShared';

function ApprovalItem({ item, onDone, onOpen }: { item: ApprovalCard; onDone: () => void; onOpen: () => void }) {
  const [busy, setBusy] = useState<'approve' | 'reject' | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState('');

  async function approve() {
    setBusy('approve');
    try {
      const r = await hrLeaveService.approve(item.id);
      toast.success(r.status === 'Approved' ? `${item.staffName}'s leave is approved.` : `Approved and sent to HR.`);
      onDone();
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not approve'));
    } finally {
      setBusy(null);
    }
  }

  async function reject() {
    setBusy('reject');
    try {
      await hrLeaveService.reject(item.id, reason.trim());
      toast.success(`Request returned to ${item.staffName}.`);
      setRejectOpen(false);
      onDone();
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not reject'));
    } finally {
      setBusy(null);
    }
  }

  const short = item.availableAfter != null && item.availableAfter < 0;

  return (
    <Card>
      <CardContent className="space-y-3 pt-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <button type="button" className="text-left" onClick={onOpen}>
            <p className="font-semibold text-gray-900 hover:underline">{item.staffName}</p>
            <p className="text-sm text-gray-500">{[item.unitName, item.step === 'hr' ? 'HR approval' : 'Supervisor approval'].filter(Boolean).join(' · ')}</p>
          </button>
          <div className="sm:text-right">
            <p className="font-medium">{item.leaveType.name}</p>
            <p className="text-sm text-gray-600">
              {formatRange(item.startDate, item.endDate, item.halfDay)} · {daysLabel(item.days)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-gray-600">
          {item.availableBefore != null && (
            <span className={short ? 'font-medium text-red-700' : ''}>
              Balance {item.availableBefore} → {item.availableAfter} days
            </span>
          )}
          {item.actingStaffName && <span>Covered by {item.actingStaffName}</span>}
          {item.hasAttachment && (
            <button
              type="button"
              className="inline-flex items-center gap-1 text-green-700 hover:underline"
              onClick={() => hrLeaveService.openAttachment(item.id).catch((e) => toast.error(getApiErrorMessage(e, 'Could not open the document')))}
            >
              <Paperclip className="size-3.5" /> View document
            </button>
          )}
        </div>
        {item.reason && <p className="rounded bg-gray-50 p-2 text-sm text-gray-700">“{item.reason}”</p>}
        {(item.teamAway.length > 0 || item.classSessions > 0) && (
          <div className="space-y-1 text-sm text-amber-800">
            {item.teamAway.length > 0 && (
              <p className="flex gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                Also away: {item.teamAway.map((t) => `${t.name} (${formatRange(t.startDate, t.endDate)})`).join(', ')}
              </p>
            )}
            {item.classSessions > 0 && (
              <p className="flex gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {item.classSessions} class session{item.classSessions === 1 ? '' : 's'} need a substitute.
              </p>
            )}
          </div>
        )}

        <div className="flex gap-2">
          <Button onClick={approve} disabled={busy !== null} className="bg-[#015F2B] hover:bg-[#014a22]">
            {busy === 'approve' ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
            Approve
          </Button>
          <Button variant="outline" onClick={() => setRejectOpen(true)} disabled={busy !== null}>
            <X className="mr-2 h-4 w-4" /> Reject
          </Button>
        </div>
      </CardContent>

      <Dialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject {item.staffName}'s request</DialogTitle>
            <DialogDescription>Say why, so they know what to change. They can apply again.</DialogDescription>
          </DialogHeader>
          <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="For example: exams week, please move by one week" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectOpen(false)}>
              Back
            </Button>
            <Button variant="destructive" onClick={reject} disabled={reason.trim().length < 3 || busy !== null}>
              {busy === 'reject' && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Reject request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function DelegationCard() {
  const [given, setGiven] = useState<LeaveDelegation[]>([]);
  const [toStaffId, setToStaffId] = useState<string | undefined>();
  const [startDate, setStartDate] = useState(todayKey());
  const [endDate, setEndDate] = useState(addDays(todayKey(), 7));
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    hrLeaveService
      .delegations()
      .then((d) => setGiven(d.given))
      .catch(() => setGiven([]));
  }, []);
  useEffect(load, [load]);

  async function save() {
    if (!toStaffId) return;
    setSaving(true);
    try {
      await hrLeaveService.createDelegation({ toStaffId, startDate, endDate });
      toast.success('Done. They will see your team’s requests during those dates.');
      setToStaffId(undefined);
      load();
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not save'));
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: string) {
    try {
      await hrLeaveService.deleteDelegation(id);
      load();
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not remove'));
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <UserCog className="h-4 w-4" /> Away? Let someone approve for you
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {given.length > 0 && (
          <ul className="space-y-1 text-sm">
            {given.map((d) => (
              <li key={d.id} className="flex items-center justify-between rounded border px-3 py-2">
                <span>
                  {d.toName} · {formatDay(d.startDate)} – {formatDay(d.endDate)}
                </span>
                <Button variant="ghost" size="sm" onClick={() => void remove(d.id)} aria-label="Remove">
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="grid gap-3 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
          <div className="space-y-1.5">
            <Label>Person</Label>
            <StaffPicker value={toStaffId} onChange={(id) => setToStaffId(id)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="del-from">From</Label>
            <Input id="del-from" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="del-to">To</Label>
            <Input id="del-to" type="date" value={endDate} min={startDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
          <Button onClick={save} disabled={!toStaffId || endDate < startDate || saving}>
            Save
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function LeaveApprovalsPage() {
  const [items, setItems] = useState<ApprovalCard[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [params, setParams] = useSearchParams();
  const openId = params.get('request');

  const load = useCallback(async () => {
    try {
      setItems((await hrLeaveService.approvals()).items);
      setError(null);
    } catch (e) {
      setError(getApiErrorMessage(e, 'Could not load requests'));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const setOpenId = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set('request', id);
    else next.delete('request');
    setParams(next, { replace: true });
  };

  const count = items?.length ?? 0;

  return (
    <HrPageShell
      title="Leave approvals"
      description={items == null ? 'Requests waiting for you' : count === 0 ? 'Nothing waiting for you' : `${count} request${count === 1 ? '' : 's'} waiting for you`}
    >
      {error ? (
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-gray-700">{error}</p>
            <Button variant="outline" className="mt-4" onClick={() => void load()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : items == null ? (
        <p className="flex items-center gap-2 text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </p>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center py-10 text-gray-500">
            <CheckCircle2 className="mb-2 h-8 w-8 text-green-600" />
            You are all caught up.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {items.map((item) => (
            <ApprovalItem key={item.id} item={item} onDone={() => void load()} onOpen={() => setOpenId(item.id)} />
          ))}
        </div>
      )}

      <DelegationCard />
      <LeaveRequestSheet requestId={openId} onOpenChange={(open) => !open && setOpenId(null)} />
    </HrPageShell>
  );
}
