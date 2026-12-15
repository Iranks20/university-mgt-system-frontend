import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { CheckCircle2, Circle, FileText, MinusCircle, Paperclip, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { getApiErrorMessage } from '@/lib/api';
import { formatDay } from '@/components/hr/leave/LeaveShared';
import { ConfirmDialog } from '@/components/hr/staff/StaffFileDialogs';
import { HISTORY_LABEL, REHIRE_OPTIONS, hrStaffExitService, type Certificate, type StaffExit } from '@/services/hr-staff-exit.service';
import { AcceptResignationDialog, EditExitDialog, ExitStatusBadge, InterviewDialog, NotApplicableDialog, ReasonDialog } from './ExitDialogs';

const at = (iso: string) => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function Row({ label, value }: { label: string; value: string | null | undefined }) {
  if (!value) return null;
  return (
    <div className="flex justify-between gap-4 py-1 text-sm">
      <span className="text-gray-500">{label}</span>
      <span className="text-right text-gray-900">{value}</span>
    </div>
  );
}

/** What to do next, in one line, for whoever is looking. */
function nextStep(exit: StaffExit): string | null {
  const open = exit.progress.total - exit.progress.done;
  if (exit.access === 'self') {
    if (exit.status === 'Submitted') return 'HR has your resignation and will confirm your last day.';
    if (exit.interviewOpen) return 'Please take the short exit interview.';
    if (exit.status === 'Planned') return `Your last working day is ${formatDay(exit.lastDay)}. Return KCU property and hand over your work before then.`;
    return null;
  }
  if (exit.access === 'supervisor') return open ? 'Tick your items when they are done.' : null;
  if (exit.status === 'Submitted') return 'Accept the resignation to confirm the last day and start the clearance list.';
  if (exit.status === 'Planned' && open) return `${open} clearance item${open === 1 ? '' : 's'} still open.`;
  return null;
}

function Checklist({ exit, onChanged }: { exit: StaffExit; onChanged: (e: StaffExit) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [notNeeded, setNotNeeded] = useState<{ id: string; title: string } | null>(null);
  const hr = exit.access === 'hr';
  if (exit.tasks.length === 0) return null;

  const toggle = async (taskId: string, done: boolean) => {
    setBusy(taskId);
    try {
      onChanged(await hrStaffExitService.updateTask(taskId, { done }));
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not update the item'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section className="space-y-2">
      <h3 className="text-sm font-semibold text-gray-900">
        Clearance <span className="font-normal text-gray-500">({exit.progress.done} of {exit.progress.total} done)</span>
      </h3>
      <ul className="divide-y rounded-md border">
        {exit.tasks.map((t) => (
          <li key={t.id} className="flex items-start gap-3 p-2.5">
            {t.canTick && !t.notApplicable ? (
              <Checkbox
                className="mt-0.5"
                checked={t.done}
                disabled={busy === t.id}
                aria-label={t.title}
                onCheckedChange={(v) => void toggle(t.id, v === true)}
              />
            ) : t.done ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 text-green-600" />
            ) : t.notApplicable ? (
              <MinusCircle className="mt-0.5 h-4 w-4 text-gray-400" />
            ) : (
              <Circle className="mt-0.5 h-4 w-4 text-gray-300" />
            )}
            <div className="min-w-0 flex-1">
              <p className={`text-sm ${t.notApplicable ? 'text-gray-400 line-through' : 'text-gray-900'}`}>{t.title}</p>
              <p className="text-xs text-gray-500">
                {t.ownerLabel}
                {t.done && t.doneByName ? ` · done by ${t.doneByName}${t.doneAt ? `, ${formatDay(t.doneAt.slice(0, 10))}` : ''}` : ''}
                {t.notApplicable ? ` · not needed${t.note ? `: ${t.note}` : ''}` : ''}
              </p>
            </div>
            {hr && !t.done && (
              <button
                type="button"
                className="text-xs text-gray-500 hover:text-gray-800 hover:underline"
                onClick={() => (t.notApplicable ? void toggle(t.id, false) : setNotNeeded({ id: t.id, title: t.title }))}
              >
                {t.notApplicable ? 'Needed after all' : 'Not needed'}
              </button>
            )}
          </li>
        ))}
      </ul>
      <NotApplicableDialog
        open={Boolean(notNeeded)}
        onOpenChange={(o) => !o && setNotNeeded(null)}
        taskId={notNeeded?.id ?? null}
        title={notNeeded?.title ?? ''}
        onSaved={onChanged}
      />
    </section>
  );
}

function CertificateDialog({ certificate, onOpenChange }: { certificate: Certificate | null; onOpenChange: (open: boolean) => void }) {
  const printRef = useRef<HTMLDivElement>(null);
  const print = () => {
    const html = printRef.current?.innerHTML;
    if (!html) return;
    const win = window.open('', '_blank', 'width=800,height=900');
    if (!win) {
      toast.error('Allow pop-ups to print the certificate.');
      return;
    }
    win.document.write(
      `<!doctype html><html><head><title>Certificate of service</title><style>body{font-family:Georgia,serif;padding:48px;color:#111;line-height:1.6}h1{font-size:22px;color:#015F2B}p{margin:12px 0}.muted{color:#555;font-size:13px}</style></head><body>${html}</body></html>`
    );
    win.document.close();
    win.focus();
    win.print();
  };
  return (
    <Dialog open={Boolean(certificate)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Certificate of service</DialogTitle>
          <DialogDescription>Check the details, then print it on KCU letterhead and sign.</DialogDescription>
        </DialogHeader>
        {certificate && (
          <div ref={printRef} className="space-y-3 rounded-md border p-4 text-sm">
            <h1 className="text-lg font-semibold text-[#015F2B]">Certificate of service</h1>
            <p className="muted text-xs text-gray-500">Issued on {formatDay(certificate.issuedOn)}</p>
            <p>
              This is to certify that <strong>{certificate.name}</strong> (staff number {certificate.staffNumber}) was employed by King Ceasor
              University {certificate.startDate ? `from ${formatDay(certificate.startDate)} ` : ''}to {formatDay(certificate.endDate)}
              {certificate.jobTitles.length ? `, serving as ${certificate.jobTitles.join(', then ')}` : ''}.
            </p>
            <p>We wish them well in their future endeavours.</p>
            <p className="pt-6">
              ______________________________
              <br />
              Human Resource Office
            </p>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button onClick={print}>Print</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type Action = 'accept' | 'edit' | 'cancel' | 'reinstate' | 'withdraw' | 'interview' | null;

/** One exit: status, dates, clearance list, documents and history. Actions depend on who is looking. */
export function ExitDetail({ exit, onChanged }: { exit: StaffExit; onChanged: (exit: StaffExit | null) => void }) {
  const [action, setAction] = useState<Action>(null);
  const [certificate, setCertificate] = useState<Certificate | null>(null);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const hr = exit.access === 'hr';
  const hrView = hr || exit.access === 'hrRead';
  const self = exit.access === 'self';
  const step = nextStep(exit);
  const rehire = REHIRE_OPTIONS.find((o) => o.value === exit.rehire)?.label;

  const refresh = async () => onChanged(await hrStaffExitService.get(exit.id));

  const issueCertificate = async () => {
    try {
      setCertificate(await hrStaffExitService.certificate(exit.id));
      await refresh();
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not prepare the certificate'));
    }
  };

  const upload = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      onChanged(await hrStaffExitService.addDocument(exit.id, file));
      toast.success('Document added');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not add the document'));
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const openDoc = (id: string) => hrStaffExitService.openDocument(id).catch((err) => toast.error(getApiErrorMessage(err, 'Could not open the document')));

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <ExitStatusBadge status={exit.status} daysLeft={exit.daysLeft} />
          <span className="text-sm text-gray-600">{exit.typeLabel}</span>
        </div>
        {step && <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-900">{step}</p>}
      </div>

      <div className="flex flex-wrap gap-2">
        {hr && exit.status === 'Submitted' && <Button onClick={() => setAction('accept')}>Accept resignation</Button>}
        {self && exit.status === 'Submitted' && (
          <Button variant="outline" onClick={() => setAction('withdraw')}>
            Withdraw resignation
          </Button>
        )}
        {self && exit.interviewOpen && <Button onClick={() => setAction('interview')}>Take exit interview</Button>}
        {hr && (exit.status === 'Planned' || exit.status === 'Completed') && (
          <Button variant="outline" onClick={() => void issueCertificate()}>
            {exit.certificateIssuedAt ? 'Print certificate again' : 'Certificate of service'}
          </Button>
        )}
        {hr && (exit.status === 'Submitted' || exit.status === 'Planned') && (
          <>
            <Button variant="outline" onClick={() => setAction('edit')}>
              Change details
            </Button>
            <Button variant="ghost" className="text-red-700 hover:text-red-800" onClick={() => setAction('cancel')}>
              Cancel exit
            </Button>
          </>
        )}
        {hr && exit.status === 'Completed' && (
          <Button variant="ghost" onClick={() => setAction('reinstate')}>
            Reinstate
          </Button>
        )}
      </div>

      <section className="rounded-md border p-3">
        <Row label="Notice given" value={exit.noticeDate ? formatDay(exit.noticeDate) : null} />
        <Row label="Last working day" value={formatDay(exit.lastDay)} />
        <Row label="Reason" value={exit.reason} />
        {hrView && <Row label="Would rehire" value={rehire ?? (exit.status === 'Submitted' ? null : 'Not decided')} />}
        {hrView && <Row label="Note" value={exit.note} />}
        <Row label="Closed because" value={exit.closedReason} />
        {hrView && <Row label="Certificate issued" value={exit.certificateIssuedAt ? at(exit.certificateIssuedAt) : null} />}
        {!hrView && exit.interviewSubmitted && <Row label="Exit interview" value="Sent. Thank you." />}
      </section>

      <Checklist exit={exit} onChanged={onChanged} />

      {hrView && exit.interview && (
        <section className="space-y-1">
          <h3 className="text-sm font-semibold text-gray-900">Exit interview</h3>
          <div className="rounded-md border p-3">
            <Row label="Main reason" value={exit.interview.mainReason} />
            <Row label="Satisfaction" value={`${exit.interview.satisfaction} of 5`} />
            <Row label="Would recommend KCU" value={exit.interview.wouldRecommend} />
            {exit.interview.whatWorkedWell && <p className="pt-2 text-sm"><span className="text-gray-500">Worked well: </span>{exit.interview.whatWorkedWell}</p>}
            {exit.interview.whatToImprove && <p className="pt-1 text-sm"><span className="text-gray-500">To improve: </span>{exit.interview.whatToImprove}</p>}
          </div>
        </section>
      )}
      {hrView && !exit.interview && exit.status !== 'Submitted' && (
        <p className="text-xs text-gray-500">The exit interview has not been taken yet. The person leaving takes it in My Profile.</p>
      )}

      {exit.access !== 'supervisor' && (exit.documents.length > 0 || hr) && (
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-gray-900">Documents</h3>
            {hr && (
              <>
                <input ref={fileInput} type="file" accept=".pdf,.jpg,.jpeg,.png" className="hidden" onChange={(e) => void upload(e.target.files?.[0])} />
                <Button size="sm" variant="outline" disabled={uploading} onClick={() => fileInput.current?.click()}>
                  <Paperclip className="mr-1 h-3.5 w-3.5" />
                  {uploading ? 'Adding…' : 'Add document'}
                </Button>
              </>
            )}
          </div>
          {exit.documents.length === 0 ? (
            <p className="text-xs text-gray-500">No documents yet. Add the resignation letter, clearance form or other papers.</p>
          ) : (
            <ul className="divide-y rounded-md border">
              {exit.documents.map((d) => (
                <li key={d.id} className="flex items-center gap-2 p-2 text-sm">
                  <FileText className="h-4 w-4 text-gray-400" />
                  <button type="button" className="min-w-0 flex-1 truncate text-left text-[#015F2B] hover:underline" onClick={() => void openDoc(d.id)}>
                    {d.name}
                  </button>
                  <span className="text-xs text-gray-500">{formatDay(d.createdAt.slice(0, 10))}</span>
                  {hr && (
                    <button type="button" aria-label={`Remove ${d.name}`} className="text-gray-400 hover:text-red-600" onClick={() => setRemoving({ id: d.id, name: d.name })}>
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {hrView && exit.history.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-gray-900">History</h3>
          <ol className="space-y-1.5 border-l pl-3">
            {exit.history.map((h, i) => (
              <li key={`${h.at}-${i}`} className="text-xs text-gray-600">
                <span className="font-medium text-gray-800">{HISTORY_LABEL[h.action] ?? h.action}</span>
                {h.comment ? `: ${h.comment}` : ''}
                <span className="block text-gray-400">
                  {h.byName ?? 'System'} · {at(h.at)}
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <AcceptResignationDialog open={action === 'accept'} onOpenChange={(o) => !o && setAction(null)} exit={exit} onSaved={onChanged} />
      <EditExitDialog open={action === 'edit'} onOpenChange={(o) => !o && setAction(null)} exit={exit} onSaved={onChanged} />
      <ReasonDialog
        open={action === 'cancel'}
        onOpenChange={(o) => !o && setAction(null)}
        title={`Cancel exit: ${exit.staff.name}`}
        description="Use this when they are staying after all. They keep working as before."
        submitLabel="Cancel exit"
        destructive
        onConfirm={async (reason) => {
          onChanged(await hrStaffExitService.cancel(exit.id, reason));
          toast.success('Exit cancelled');
        }}
      />
      <ReasonDialog
        open={action === 'reinstate'}
        onOpenChange={(o) => !o && setAction(null)}
        title={`Reinstate ${exit.staff.name}`}
        description="Use this only when the exit was recorded by mistake. Their status goes back to Active and sign-in is switched on. A contract ended by the exit is not reopened; add a new one if needed."
        submitLabel="Reinstate"
        onConfirm={async (reason) => {
          onChanged(await hrStaffExitService.reinstate(exit.id, reason));
          toast.success('Reinstated');
        }}
      />
      <ConfirmDialog
        open={action === 'withdraw'}
        onOpenChange={(o) => !o && setAction(null)}
        title="Withdraw your resignation?"
        message="HR and your supervisor will be told you are staying."
        confirmLabel="Withdraw"
        onConfirm={async () => {
          await hrStaffExitService.withdraw(exit.id);
          toast.success('Resignation withdrawn');
          onChanged(null);
        }}
      />
      <InterviewDialog open={action === 'interview'} onOpenChange={(o) => !o && setAction(null)} exitId={exit.id} onSaved={() => void refresh()} />
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(o) => !o && setRemoving(null)}
        title="Remove document?"
        message={removing ? `${removing.name} will be deleted.` : ''}
        confirmLabel="Remove"
        onConfirm={async () => {
          if (!removing) return;
          await hrStaffExitService.removeDocument(removing.id);
          await refresh();
        }}
      />
      <CertificateDialog certificate={certificate} onOpenChange={(o) => !o && setCertificate(null)} />
    </div>
  );
}

/** One exit in a side panel, loaded by id. */
export function ExitSheet({ exitId, onOpenChange, onChanged }: { exitId: string | null; onOpenChange: (open: boolean) => void; onChanged?: () => void }) {
  const [exit, setExit] = useState<StaffExit | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!exitId) return;
    try {
      setError(null);
      setExit(await hrStaffExitService.get(exitId));
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not load this exit'));
    }
  }, [exitId]);

  useEffect(() => {
    if (exitId) void load();
    else {
      setExit(null);
      setError(null);
    }
  }, [exitId, load]);

  const showing = exit && exit.id === exitId ? exit : null;

  return (
    <Sheet open={Boolean(exitId)} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{showing ? showing.staff.name : 'Exit'}</SheetTitle>
          <SheetDescription>{showing ? [showing.staff.staffNumber, showing.staff.jobTitle].filter(Boolean).join(' · ') : ''}</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          {error ? (
            <p className="text-sm text-red-600">{error}</p>
          ) : !showing ? (
            <p className="text-sm text-gray-500">Loading…</p>
          ) : (
            <ExitDetail
              exit={showing}
              onChanged={(next) => {
                if (next) setExit(next);
                else void load();
                onChanged?.();
              }}
            />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
