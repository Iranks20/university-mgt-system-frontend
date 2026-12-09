import { useEffect, useState } from 'react';
import { CheckCircle2, ExternalLink, FileText, MoreHorizontal, Pencil, Plus, RotateCcw, Trash2, Undo2, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { getApiErrorMessage } from '@/lib/api';
import { formatDay, todayKey } from '@/components/hr/leave/LeaveShared';
import {
  DEVELOPMENT_KIND_OPTIONS,
  DEVELOPMENT_STATUS_LABEL,
  DEVELOPMENT_STATUS_STYLE,
  GRANT_STATUSES,
  PUBLICATION_STATUSES,
  RESEARCH_KIND_LABEL,
  RESEARCH_KIND_OPTIONS,
  SPONSOR_OPTIONS,
  hrStaffDevelopmentService,
  type DevelopmentAgreement,
  type DevelopmentKind,
  type DevelopmentSponsor,
  type ResearchItem,
  type ResearchKind,
  type ResearchProfile,
} from '@/services/hr-staff-development.service';
import { ConfirmDialog, Field, FormDialog, blank } from './StaffFileDialogs';

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-md border border-dashed p-4 text-center text-sm text-gray-500">{children}</p>;
}

type Confirm = { title: string; message: string; run: () => Promise<unknown>; done: string } | null;

// ---------------------------------------------------------------------------------------------
// Research and publications
// ---------------------------------------------------------------------------------------------

export function ResearchSection({
  staffId,
  profile,
  self,
  hr,
  onChanged,
}: {
  staffId: string;
  profile: ResearchProfile;
  self: boolean;
  hr: boolean;
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState<ResearchItem | null | 'new'>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const canAdd = hr || self;
  const { counts, items } = profile;

  const verify = async (item: ResearchItem) => {
    try {
      await hrStaffDevelopmentService.verifyResearch(item.id);
      toast.success('Marked as verified');
      onChanged();
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Could not verify'));
    }
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Publications" value={counts.publications} />
        <Stat label="Peer-reviewed" value={counts.peerReviewed} />
        <Stat label="Last 5 years" value={counts.lastFiveYears} />
        <Stat label="Grants" value={counts.grants} />
      </div>
      {hr && counts.unverified > 0 && (
        <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-900">
          {counts.unverified} item{counts.unverified === 1 ? '' : 's'} added by the staff member {counts.unverified === 1 ? 'needs' : 'need'} checking.
        </p>
      )}
      {canAdd && (
        <Button size="sm" onClick={() => setEditing('new')}>
          <Plus className="mr-2 h-4 w-4" /> Add publication or grant
        </Button>
      )}
      {items.length === 0 ? (
        <Empty>{self ? 'Add your publications and research grants. HR checks them before they count in reports.' : 'No research recorded.'}</Empty>
      ) : (
        items.map((r) => {
          const canChange = hr || self;
          const canDelete = hr || (self && !r.verified);
          return (
            <div key={r.id} className="flex items-start justify-between gap-2 rounded-md border p-3 text-sm">
              <div className="min-w-0">
                <p className="font-medium">{r.title}</p>
                <p className="text-gray-600">
                  {[RESEARCH_KIND_LABEL[r.kind], r.outlet, r.year, r.kind === 'Grant' ? r.role : null].filter(Boolean).join(' · ')}
                </p>
                {r.authors && <p className="text-xs text-gray-500">{r.authors}</p>}
                <div className="mt-1 flex flex-wrap items-center gap-1">
                  <Badge variant="secondary">{r.status}</Badge>
                  {r.peerReviewed && r.kind !== 'Grant' && <Badge variant="secondary">Peer-reviewed</Badge>}
                  {r.verified ? (
                    <Badge className="border-0 bg-green-100 text-green-800">Verified</Badge>
                  ) : (
                    <Badge className="border-0 bg-amber-100 text-amber-800">Waiting for HR</Badge>
                  )}
                  {r.link && (
                    <a href={r.link} target="_blank" rel="noopener noreferrer" className="inline-flex items-center text-xs text-[#015F2B] underline">
                      Open <ExternalLink className="ml-0.5 h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
              {canChange && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" className="h-8 w-8 shrink-0 p-0" aria-label="Research actions">
                      <MoreHorizontal className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {hr && !r.verified && (
                      <DropdownMenuItem onClick={() => void verify(r)}>
                        <CheckCircle2 className="mr-2 h-4 w-4" /> Mark verified
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onClick={() => setEditing(r)}>
                      <Pencil className="mr-2 h-4 w-4" /> Edit
                    </DropdownMenuItem>
                    {canDelete && (
                      <DropdownMenuItem
                        className="text-red-600"
                        onClick={() => setConfirm({ title: 'Remove item', message: `Remove "${r.title}"?`, run: () => hrStaffDevelopmentService.removeResearch(r.id), done: 'Removed' })}
                      >
                        <Trash2 className="mr-2 h-4 w-4" /> Remove
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          );
        })
      )}
      {self && <p className="text-xs text-gray-500">Changing a verified item sends it back to HR to check.</p>}

      <ResearchDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        item={editing === 'new' ? null : editing}
        onSave={async (input) => {
          if (editing && editing !== 'new') await hrStaffDevelopmentService.updateResearch(editing.id, input);
          else if (self) await hrStaffDevelopmentService.addMyResearch(input);
          else await hrStaffDevelopmentService.addResearch(staffId, input);
          toast.success(self && !hr ? 'Saved. HR will check it.' : 'Saved');
          onChanged();
        }}
      />
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm?.title ?? ''}
        message={confirm?.message ?? ''}
        confirmLabel="Remove"
        onConfirm={async () => {
          if (!confirm) return;
          await confirm.run();
          toast.success(confirm.done);
          onChanged();
        }}
      />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border p-2 text-center">
      <p className="text-lg font-semibold">{value}</p>
      <p className="text-xs text-gray-500">{label}</p>
    </div>
  );
}

function ResearchDialog({
  open,
  onOpenChange,
  item,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  item: ResearchItem | null;
  onSave: (input: Parameters<typeof hrStaffDevelopmentService.addResearch>[1]) => Promise<void>;
}) {
  const thisYear = new Date().getFullYear();
  const [form, setForm] = useState({ kind: 'JournalArticle' as ResearchKind, title: '', outlet: '', year: String(thisYear), authors: '', link: '', status: 'Published', role: '', peerReviewed: true });
  useEffect(() => {
    if (!open) return;
    setForm({
      kind: item?.kind ?? 'JournalArticle',
      title: item?.title ?? '',
      outlet: item?.outlet ?? '',
      year: String(item?.year ?? thisYear),
      authors: item?.authors ?? '',
      link: item?.link ?? '',
      status: item?.status ?? 'Published',
      role: item?.role ?? '',
      peerReviewed: item?.peerReviewed ?? true,
    });
  }, [open, item, thisYear]);

  const grant = form.kind === 'Grant';
  const statuses: readonly string[] = grant ? GRANT_STATUSES : PUBLICATION_STATUSES;
  const setKind = (kind: ResearchKind) => {
    const nextStatuses: readonly string[] = kind === 'Grant' ? GRANT_STATUSES : PUBLICATION_STATUSES;
    setForm({ ...form, kind, status: nextStatuses.includes(form.status) ? form.status : nextStatuses[0] });
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={item ? 'Edit research item' : 'Add publication or grant'}
      onSubmit={() =>
        onSave({
          kind: form.kind,
          title: form.title.trim(),
          outlet: blank(form.outlet),
          year: Number(form.year),
          authors: blank(form.authors),
          link: blank(form.link),
          status: form.status,
          role: grant ? blank(form.role) : null,
          peerReviewed: grant ? false : form.peerReviewed,
        })
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="rs-kind" label="Type">
          <Select value={form.kind} onValueChange={(v) => setKind(v as ResearchKind)}>
            <SelectTrigger id="rs-kind" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RESEARCH_KIND_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="rs-year" label="Year">
          <Input id="rs-year" type="number" required min={1950} max={thisYear + 1} value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} />
        </Field>
      </div>
      <Field id="rs-title" label={grant ? 'Project title' : 'Title'}>
        <Input id="rs-title" required minLength={3} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="rs-outlet" label={grant ? 'Funder' : form.kind === 'ConferencePaper' ? 'Conference' : 'Journal or publisher'}>
          <Input id="rs-outlet" value={form.outlet} onChange={(e) => setForm({ ...form, outlet: e.target.value })} />
        </Field>
        <Field id="rs-status" label="Status">
          <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
            <SelectTrigger id="rs-status" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {statuses.map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {grant && (
          <Field id="rs-role" label="Role">
            <Input id="rs-role" placeholder="Principal investigator" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} />
          </Field>
        )}
      </div>
      <Field id="rs-authors" label={grant ? 'Team (optional)' : 'Authors (optional)'}>
        <Input id="rs-authors" value={form.authors} onChange={(e) => setForm({ ...form, authors: e.target.value })} />
      </Field>
      <Field id="rs-link" label="Link or DOI address (optional)" hint="Full address, starting with https://">
        <Input id="rs-link" type="url" value={form.link} onChange={(e) => setForm({ ...form, link: e.target.value })} />
      </Field>
      {!grant && (
        <div className="flex items-center gap-2">
          <Checkbox id="rs-peer" checked={form.peerReviewed} onCheckedChange={(v) => setForm({ ...form, peerReviewed: v === true })} />
          <Label htmlFor="rs-peer">Peer-reviewed</Label>
        </div>
      )}
    </FormDialog>
  );
}

// ---------------------------------------------------------------------------------------------
// Study leave, sabbatical and training
// ---------------------------------------------------------------------------------------------

export function DevelopmentSection({
  staffId,
  items,
  hr,
  self,
  onChanged,
}: {
  staffId: string;
  items: DevelopmentAgreement[];
  hr: boolean;
  self: boolean;
  onChanged: () => void;
}) {
  const [editing, setEditing] = useState<DevelopmentAgreement | null | 'new'>(null);
  const [closing, setClosing] = useState<{ agreement: DevelopmentAgreement; outcome: 'Returned' | 'Withdrawn' | 'Defaulted' } | null>(null);

  const open = async (id: string) => {
    try {
      await hrStaffDevelopmentService.openAgreementDocument(id);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Could not open the agreement'));
    }
  };

  return (
    <div className="space-y-3">
      {hr && (
        <Button size="sm" onClick={() => setEditing('new')}>
          <Plus className="mr-2 h-4 w-4" /> Record study leave or training
        </Button>
      )}
      {items.length === 0 ? (
        <Empty>{self ? 'No study leave or sponsored training on record. HR records these when they are agreed.' : 'No study leave, sabbatical or sponsored training recorded.'}</Empty>
      ) : (
        items.map((a) => {
          const openStatus = a.status === 'Active' || a.status === 'Returned';
          return (
            <div key={a.id} className="rounded-md border p-3 text-sm">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium">
                    {a.kindLabel} · {a.programme}
                  </p>
                  <p className="text-gray-600">
                    {[a.institution, SPONSOR_OPTIONS.find((s) => s.value === a.sponsor)?.label, a.support].filter(Boolean).join(' · ')}
                  </p>
                  <p className="text-gray-600">
                    {formatDay(a.startDate)} – {formatDay(a.returnedOn ?? a.expectedEndDate)}
                    {a.returnedOn ? ' (returned)' : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Badge className={`${DEVELOPMENT_STATUS_STYLE[a.status]} border-0`}>{a.overdue ? 'Overdue back' : DEVELOPMENT_STATUS_LABEL[a.status]}</Badge>
                  {hr && openStatus && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="sm" className="h-8 w-8 p-0" aria-label="Agreement actions">
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {a.status === 'Active' && (
                          <DropdownMenuItem onClick={() => setClosing({ agreement: a, outcome: 'Returned' })}>
                            <Undo2 className="mr-2 h-4 w-4" /> Record return
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onClick={() => setEditing(a)}>
                          <Pencil className="mr-2 h-4 w-4" /> Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setClosing({ agreement: a, outcome: 'Withdrawn' })}>
                          <RotateCcw className="mr-2 h-4 w-4" /> Withdraw
                        </DropdownMenuItem>
                        <DropdownMenuItem className="text-red-600" onClick={() => setClosing({ agreement: a, outcome: 'Defaulted' })}>
                          <XCircle className="mr-2 h-4 w-4" /> Mark as defaulted
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              </div>
              {a.status === 'Active' && a.daysToReturn !== null && a.daysToReturn >= 0 && <p className="mt-1 text-xs text-gray-500">Due back in {a.daysToReturn} days</p>}
              {a.bondMonths > 0 && (
                <p className={`mt-1 text-xs ${a.owing ? 'text-amber-800' : 'text-gray-500'}`}>
                  Service bond: {a.bondMonths} months
                  {a.bondUntil ? `, until ${formatDay(a.bondUntil)}` : ''}
                  {a.owing && a.status === 'Returned' ? ` (${a.bondMonthsLeft} months left)` : ''}
                </p>
              )}
              {a.notes && <p className="mt-1 whitespace-pre-line text-xs text-gray-500">{a.notes}</p>}
              {a.hasDocument && (
                <Button variant="link" className="mt-1 h-auto p-0 text-sm" onClick={() => void open(a.id)}>
                  <FileText className="mr-1 h-4 w-4" /> View signed agreement
                </Button>
              )}
            </div>
          );
        })
      )}

      <AgreementDialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} staffId={staffId} agreement={editing === 'new' ? null : editing} onSaved={onChanged} />
      <CloseAgreementDialog open={closing !== null} onOpenChange={(o) => !o && setClosing(null)} target={closing} onSaved={onChanged} />
    </div>
  );
}

function AgreementDialog({
  open,
  onOpenChange,
  staffId,
  agreement,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staffId: string;
  agreement: DevelopmentAgreement | null;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    kind: 'StudyLeave' as DevelopmentKind,
    programme: '',
    institution: '',
    sponsor: 'KCU' as DevelopmentSponsor,
    support: '',
    startDate: todayKey(),
    expectedEndDate: '',
    bondMonths: '0',
    notes: '',
  });
  const [file, setFile] = useState<File | null>(null);
  useEffect(() => {
    if (!open) return;
    setFile(null);
    setForm({
      kind: agreement?.kind ?? 'StudyLeave',
      programme: agreement?.programme ?? '',
      institution: agreement?.institution ?? '',
      sponsor: agreement?.sponsor ?? 'KCU',
      support: agreement?.support ?? '',
      startDate: agreement?.startDate ?? todayKey(),
      expectedEndDate: agreement?.expectedEndDate ?? '',
      bondMonths: String(agreement?.bondMonths ?? 0),
      notes: agreement?.notes ?? '',
    });
  }, [open, agreement]);

  const save = async () => {
    const input = {
      kind: form.kind,
      programme: form.programme.trim(),
      institution: blank(form.institution),
      sponsor: form.sponsor,
      support: blank(form.support),
      startDate: form.startDate,
      expectedEndDate: form.expectedEndDate,
      bondMonths: Number(form.bondMonths) || 0,
      notes: blank(form.notes),
    };
    if (agreement) {
      const { kind: _kind, ...rest } = input;
      void _kind;
      await hrStaffDevelopmentService.updateAgreement(agreement.id, rest);
      if (file) await hrStaffDevelopmentService.attachAgreement(agreement.id, file);
    } else {
      await hrStaffDevelopmentService.createAgreement(staffId, input, file);
    }
    toast.success(agreement ? 'Agreement updated' : 'Agreement recorded');
    onSaved();
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={agreement ? 'Edit agreement' : 'Record study leave or training'}
      description={agreement ? undefined : 'Record what KCU agreed to support and any service bond. Approve the time away itself through Leave.'}
      onSubmit={save}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="ag-kind" label="Type">
          <Select value={form.kind} onValueChange={(v) => setForm({ ...form, kind: v as DevelopmentKind })} disabled={Boolean(agreement)}>
            <SelectTrigger id="ag-kind" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DEVELOPMENT_KIND_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="ag-sponsor" label="Paid by">
          <Select value={form.sponsor} onValueChange={(v) => setForm({ ...form, sponsor: v as DevelopmentSponsor })}>
            <SelectTrigger id="ag-sponsor" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SPONSOR_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <Field id="ag-programme" label="Programme or course">
        <Input id="ag-programme" required minLength={3} placeholder="PhD in Public Health" value={form.programme} onChange={(e) => setForm({ ...form, programme: e.target.value })} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="ag-inst" label="Institution (optional)">
          <Input id="ag-inst" value={form.institution} onChange={(e) => setForm({ ...form, institution: e.target.value })} />
        </Field>
        <Field id="ag-support" label="What KCU covers (optional)">
          <Input id="ag-support" placeholder="Tuition and stipend" value={form.support} onChange={(e) => setForm({ ...form, support: e.target.value })} />
        </Field>
        <Field id="ag-start" label="Start date">
          <Input id="ag-start" type="date" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
        </Field>
        <Field id="ag-end" label="Expected end date">
          <Input id="ag-end" type="date" required min={form.startDate || undefined} value={form.expectedEndDate} onChange={(e) => setForm({ ...form, expectedEndDate: e.target.value })} />
        </Field>
        <Field id="ag-bond" label="Service bond (months)" hint="Months they must work at KCU after returning. 0 for none.">
          <Input id="ag-bond" type="number" min={0} max={120} value={form.bondMonths} onChange={(e) => setForm({ ...form, bondMonths: e.target.value })} />
        </Field>
      </div>
      <Field id="ag-doc" label={agreement?.hasDocument ? 'Replace signed agreement (optional)' : 'Signed agreement (optional)'} hint="PDF, JPG or PNG, up to 10 MB.">
        <Input id="ag-doc" type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </Field>
      <Field id="ag-notes" label="Notes for HR (optional)">
        <Textarea id="ag-notes" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      </Field>
    </FormDialog>
  );
}

function CloseAgreementDialog({
  open,
  onOpenChange,
  target,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  target: { agreement: DevelopmentAgreement; outcome: 'Returned' | 'Withdrawn' | 'Defaulted' } | null;
  onSaved: () => void;
}) {
  const [returnedOn, setReturnedOn] = useState(todayKey());
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!open) return;
    setReturnedOn(todayKey());
    setNote('');
  }, [open]);
  if (!target) return null;
  const { agreement, outcome } = target;
  const titles = { Returned: 'Record return', Withdrawn: 'Withdraw agreement', Defaulted: 'Mark as defaulted' } as const;
  const descriptions = {
    Returned: agreement.bondMonths > 0 ? `The ${agreement.bondMonths}-month service bond starts from the return date.` : 'The agreement is completed on return.',
    Withdrawn: 'Use this when the study or training did not go ahead or was stopped by agreement.',
    Defaulted: 'Use this when the staff member did not return or left before serving the bond. Finance follows up any refund.',
  } as const;
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={titles[outcome]}
      description={descriptions[outcome]}
      submitLabel={outcome === 'Returned' ? 'Save' : titles[outcome].split(' ')[0]}
      destructive={outcome === 'Defaulted'}
      onSubmit={async () => {
        await hrStaffDevelopmentService.closeAgreement(agreement.id, outcome === 'Returned' ? { outcome, returnedOn } : { outcome, note: note.trim() });
        toast.success('Saved');
        onSaved();
      }}
    >
      {outcome === 'Returned' ? (
        <Field id="ag-returned" label="Back at work on">
          <Input id="ag-returned" type="date" required min={agreement.startDate} max={todayKey()} value={returnedOn} onChange={(e) => setReturnedOn(e.target.value)} />
        </Field>
      ) : (
        <Field id="ag-note" label="Reason">
          <Textarea id="ag-note" required minLength={3} rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      )}
    </FormDialog>
  );
}
