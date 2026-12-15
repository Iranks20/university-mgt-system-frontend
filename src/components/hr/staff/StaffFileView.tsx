import { useEffect, useState, type ReactNode } from 'react';
import { AlertTriangle, FileText, MoreHorizontal, Pencil, Plus, RefreshCw, Trash2, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Link } from 'react-router';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getApiErrorMessage } from '@/lib/api';
import { formatDay } from '@/components/hr/leave/LeaveShared';
import { hrLeaveService, type LeaveBalanceCard } from '@/services/hr-leave.service';
import { hrStaffFileService, type StaffContact, type StaffContract, type StaffFile, type StaffQualification } from '@/services/hr-staff-file.service';
import { hrAppointmentsService } from '@/services/hr-appointments.service';
import {
  ConfirmDialog,
  ContactDialog,
  ContractDialog,
  ContractStatusBadge,
  CorrectionDialog,
  EndContractDialog,
  MyDetailsDialog,
  PersonalDetailsDialog,
  QualificationDialog,
  RenewContractDialog,
  contractPeriod,
} from './StaffFileDialogs';
import { StaffExitBanner } from '@/components/hr/exit/StaffExitBanner';
import { DevelopmentSection, ResearchSection } from './StaffDevelopmentSections';

type Props = {
  file: StaffFile;
  /** Reload the file after a change. */
  onChanged: () => void;
  /** Show the Leave tab (HR views). */
  showLeave?: boolean;
  initialTab?: string;
};

type Confirm = { title: string; message: string; run: () => Promise<unknown>; done: string } | null;

function Detail({ label, value, wide }: { label: string; value: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? 'col-span-2' : undefined}>
      <dt className="text-gray-500">{label}</dt>
      <dd className="break-words">{value || <span className="text-gray-400">Not recorded</span>}</dd>
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed p-4 text-center text-sm text-gray-500">{children}</p>;
}

export function StaffFileView({ file, onChanged, showLeave, initialTab = 'overview' }: Props) {
  const hr = file.canEdit;
  const self = file.access === 'self';
  const supervisor = file.access === 'supervisor';
  const canEditContacts = hr || self;

  const [tab, setTab] = useState(initialTab);
  const [personalOpen, setPersonalOpen] = useState(false);
  const [myDetailsOpen, setMyDetailsOpen] = useState(false);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [contact, setContact] = useState<StaffContact | null | 'new'>(null);
  const [qualification, setQualification] = useState<{ item: StaffQualification | null; kind: 'Education' | 'Registration' } | null>(null);
  const [contract, setContract] = useState<StaffContract | null | 'new'>(null);
  const [renewing, setRenewing] = useState<StaffContract | null>(null);
  const [ending, setEnding] = useState<StaffContract | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);

  useEffect(() => setTab(initialTab), [file.staff.id, initialTab]);

  const openDocument = async (id: string) => {
    try {
      await hrStaffFileService.openContractDocument(id);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Could not open the contract'));
    }
  };

  const openLetter = async (id: string) => {
    try {
      await hrAppointmentsService.openLetter(id);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Could not open the letter'));
    }
  };

  const pendingCorrections = file.changeRequests.filter((r) => r.status === 'Pending');
  const education = file.qualifications.filter((q) => q.kind === 'Education');
  const registrations = file.qualifications.filter((q) => q.kind === 'Registration');
  const current = file.currentContract;
  const latestEnd = file.contracts[0];

  return (
    <>
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList className="flex h-auto w-full flex-wrap justify-start">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          {!supervisor && <TabsTrigger value="personal">Personal</TabsTrigger>}
          {!supervisor && <TabsTrigger value="contacts">Contacts</TabsTrigger>}
          <TabsTrigger value="qualifications">Qualifications</TabsTrigger>
          <TabsTrigger value="contracts">Contracts</TabsTrigger>
          <TabsTrigger value="research">Research</TabsTrigger>
          {!supervisor && <TabsTrigger value="development">Study &amp; training</TabsTrigger>}
          {showLeave && <TabsTrigger value="leave">Leave</TabsTrigger>}
        </TabsList>

        {/* Overview ------------------------------------------------------------------------- */}
        <TabsContent value="overview" className="space-y-4 pt-2">
          {(hr || file.access === 'hrRead') && (
            <StaffExitBanner
              staffId={file.staff.id}
              staffName={`${file.staff.firstName} ${file.staff.lastName}`}
              staffStatus={file.staff.status}
              canEdit={hr}
              onChanged={onChanged}
            />
          )}
          {file.missing.length > 0 && (
            <div className="flex gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <p className="font-medium">{self ? 'Your file is missing:' : 'Missing from this file:'}</p>
                <p>{file.missing.join(', ')}</p>
                {self && <p className="mt-1 text-xs">Add your contacts and details below; ask HR for the rest.</p>}
              </div>
            </div>
          )}
          <div className="rounded-md border p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-sm font-medium">Current contract</p>
              {current ? <ContractStatusBadge status={current.status} daysLeft={current.daysLeft} /> : null}
            </div>
            {current ? (
              <p className="text-sm text-gray-700">
                {current.typeLabel} · {current.jobTitle}
                {current.grade ? ` · ${current.grade}` : ''}
                {current.academicTermName ? ` · ${current.academicTermName}` : ''}
                <br />
                <span className="text-gray-500">{contractPeriod(current)}</span>
              </p>
            ) : (
              <p className="text-sm text-gray-500">
                No current contract.
                {latestEnd ? ` The last one ended on ${formatDay(latestEnd.endedOn ?? latestEnd.endDate ?? latestEnd.startDate)}.` : ''}
                {hr && (
                  <Button variant="link" className="h-auto px-1 py-0" onClick={() => setContract('new')}>
                    Add contract
                  </Button>
                )}
              </p>
            )}
          </div>
          {Boolean(file.appointments?.length) && (
            <div className="rounded-md border p-3">
              <p className="mb-2 text-sm font-medium">{self ? 'Your roles' : 'Roles'}</p>
              <ul className="space-y-1.5 text-sm">
                {file.appointments!.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {a.isActing ? 'Acting ' : ''}
                      {a.title}, {a.unitName}
                      <span className="block text-xs text-gray-500">
                        {a.endDate ? `Term ${a.termNumber} ends ${formatDay(a.endDate)}` : 'No end date set'}
                        {a.appointedBy ? ` · appointed by ${a.appointedBy}` : ''}
                        {a.allowanceLabel ? ` · ${a.allowanceLabel}` : ''}
                      </span>
                    </span>
                    <span className="flex items-center gap-1">
                      {(a.status === 'EndingSoon' || a.status === 'TermEnded') && (
                        <Badge variant="secondary" className={a.status === 'TermEnded' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}>
                          {a.status === 'TermEnded' ? 'Term ended' : `Ends in ${a.daysLeft} days`}
                        </Badge>
                      )}
                      {a.hasLetter && (
                        <Button variant="link" className="h-auto px-1 py-0 text-xs" onClick={() => void openLetter(a.id)}>
                          Letter
                        </Button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
              {hr && (
                <Link to="/hr/organisation?tab=appointments" className="mt-2 inline-block text-xs text-primary underline">
                  Manage appointments
                </Link>
              )}
            </div>
          )}
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <Detail label="Category" value={[file.staff.staffCategory, file.staff.academicRank].filter(Boolean).join(' · ')} />
            <Detail label="Department / Office" value={file.staff.placement} />
            <Detail label="Supervisor" value={file.staff.supervisorName} />
            <Detail label="Work email" value={file.staff.email} />
            <Detail label="Phone" value={file.staff.phone} />
            <Detail label="Employment" value={file.staff.employmentType} />
            <Detail label="Hire date" value={file.staff.hireDate ? formatDay(file.staff.hireDate) : null} />
            <Detail label="Status" value={<Badge variant="secondary">{file.staff.status === 'Terminated' ? 'Left KCU' : file.staff.status || 'Active'}</Badge>} />
            <Detail label="PhD holder" value={file.staff.hasPhd ? 'Yes' : 'No'} />
            <Detail
              label="Highest qualification"
              value={file.highestQualification ? [file.highestQualification.level, file.highestQualification.field].filter(Boolean).join(' · ') : null}
            />
            {(file.research.counts.total > 0 || file.staff.staffCategory === 'Academic') && (
              <Detail
                label="Research"
                value={`${file.research.counts.publications} publication${file.research.counts.publications === 1 ? '' : 's'} · ${file.research.counts.grants} grant${file.research.counts.grants === 1 ? '' : 's'}`}
              />
            )}
          </dl>
          {file.development.some((d) => d.status === 'Active' && d.kind !== 'ShortCourse') && (
            <p className="rounded-md bg-blue-50 p-2 text-sm text-blue-900">
              On {file.development.find((d) => d.status === 'Active' && d.kind !== 'ShortCourse')!.kindLabel.toLowerCase()} until{' '}
              {formatDay(file.development.find((d) => d.status === 'Active' && d.kind !== 'ShortCourse')!.expectedEndDate)}.
            </p>
          )}
        </TabsContent>

        {/* Personal ------------------------------------------------------------------------- */}
        {!supervisor && (
          <TabsContent value="personal" className="space-y-4 pt-2">
            <div className="flex flex-wrap gap-2">
              {hr && (
                <Button size="sm" onClick={() => setPersonalOpen(true)}>
                  <Pencil className="mr-2 h-4 w-4" /> Edit details
                </Button>
              )}
              {self && (
                <>
                  <Button size="sm" onClick={() => setMyDetailsOpen(true)}>
                    <Pencil className="mr-2 h-4 w-4" /> Edit contact details
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setCorrectionOpen(true)}>
                    Ask HR to correct
                  </Button>
                </>
              )}
            </div>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <Detail label="Date of birth" value={file.personal?.dateOfBirth ? formatDay(file.personal.dateOfBirth) : null} />
              <Detail label="Gender" value={file.staff.gender} />
              <Detail label="Nationality" value={file.personal?.nationality} />
              <Detail label="Marital status" value={file.personal?.maritalStatus} />
              <Detail label="National ID (NIN)" value={file.personal?.nationalId} />
              <Detail label="NSSF number" value={file.personal?.nssfNumber} />
              <Detail label="TIN" value={file.personal?.tinNumber} />
              <Detail label="Personal email" value={file.personal?.personalEmail} />
              <Detail label="Home address" value={file.personal?.homeAddress} wide />
            </dl>
            {file.changeRequests.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium">{self ? 'My correction requests' : 'Correction requests'}</p>
                {file.changeRequests.map((r) => (
                  <div key={r.id} className="flex items-start justify-between gap-2 rounded-md border p-2 text-sm">
                    <div>
                      <p>
                        {r.fieldLabel}: <span className="text-gray-500 line-through">{r.currentValue || 'blank'}</span> → <span className="font-medium">{r.requestedValue}</span>
                      </p>
                      <p className="text-xs text-gray-500">
                        {r.status === 'Pending' ? 'Waiting for HR' : r.status}
                        {r.declineReason ? ` · ${r.declineReason}` : ''}
                      </p>
                    </div>
                    {self && r.status === 'Pending' && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setConfirm({ title: 'Withdraw request', message: `Withdraw your request to correct your ${r.fieldLabel.toLowerCase()}?`, run: () => hrStaffFileService.withdrawCorrection(r.id), done: 'Request withdrawn' })
                        }
                      >
                        Withdraw
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
            {!self && pendingCorrections.length > 0 && hr && (
              <p className="text-xs text-gray-500">
                Approve or decline them from the <Link className="underline" to="/hr/employees?corrections=1">Employees page</Link>.
              </p>
            )}
          </TabsContent>
        )}

        {/* Contacts ------------------------------------------------------------------------- */}
        {!supervisor && (
          <TabsContent value="contacts" className="space-y-3 pt-2">
            {canEditContacts && (
              <Button size="sm" onClick={() => setContact('new')} disabled={file.contacts.length >= 10}>
                <Plus className="mr-2 h-4 w-4" /> Add contact
              </Button>
            )}
            {file.contacts.length === 0 ? (
              <Empty>No emergency contacts yet.</Empty>
            ) : (
              file.contacts.map((c) => (
                <div key={c.id} className="flex items-start justify-between gap-2 rounded-md border p-3 text-sm">
                  <div>
                    <p className="font-medium">
                      {c.name} {c.isNextOfKin && <Badge className="ml-1 border-0 bg-green-100 text-green-800">Next of kin</Badge>}
                    </p>
                    <p className="text-gray-600">
                      {c.relationship} · {c.phone}
                      {c.altPhone ? ` · ${c.altPhone}` : ''}
                    </p>
                    {c.address && <p className="text-gray-500">{c.address}</p>}
                  </div>
                  {canEditContacts && (
                    <RowMenu
                      onEdit={() => setContact(c)}
                      onDelete={() => setConfirm({ title: 'Remove contact', message: `Remove ${c.name} from the contacts?`, run: () => hrStaffFileService.removeContact(c.id), done: 'Contact removed' })}
                    />
                  )}
                </div>
              ))
            )}
          </TabsContent>
        )}

        {/* Qualifications ------------------------------------------------------------------- */}
        <TabsContent value="qualifications" className="space-y-4 pt-2">
          <QualificationList
            title="Education"
            items={education}
            emptyText="No qualifications recorded."
            canEdit={hr}
            onAdd={() => setQualification({ item: null, kind: 'Education' })}
            onEdit={(q) => setQualification({ item: q, kind: 'Education' })}
            onDelete={(q) => setConfirm({ title: 'Remove qualification', message: `Remove ${q.level}${q.field ? ` in ${q.field}` : ''}?`, run: () => hrStaffFileService.removeQualification(q.id), done: 'Qualification removed' })}
          />
          <QualificationList
            title="Professional registrations"
            items={registrations}
            emptyText="No registrations recorded. Add them for staff who need a practising licence."
            canEdit={hr}
            onAdd={() => setQualification({ item: null, kind: 'Registration' })}
            onEdit={(q) => setQualification({ item: q, kind: 'Registration' })}
            onDelete={(q) => setConfirm({ title: 'Remove registration', message: `Remove the ${q.level} registration?`, run: () => hrStaffFileService.removeQualification(q.id), done: 'Registration removed' })}
          />
          {self && <p className="text-xs text-gray-500">Send new certificates to HR to have them added.</p>}
        </TabsContent>

        {/* Contracts ------------------------------------------------------------------------ */}
        <TabsContent value="contracts" className="space-y-3 pt-2">
          {hr && (
            <Button size="sm" onClick={() => setContract('new')}>
              <Plus className="mr-2 h-4 w-4" /> Add contract
            </Button>
          )}
          {file.contracts.length === 0 ? (
            <Empty>No contracts recorded.</Empty>
          ) : (
            file.contracts.map((c) => {
              const canRenew = Boolean(c.endDate) && !c.endedOn && !c.renewedById;
              const canEnd = c.status !== 'Ended' && !c.renewedById;
              return (
                <div key={c.id} className="rounded-md border p-3 text-sm">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium">
                        {c.typeLabel} · {c.jobTitle}
                        {c.grade ? ` · ${c.grade}` : ''}
                      </p>
                      <p className="text-gray-600">
                        {contractPeriod(c)}
                        {c.academicTermName ? ` · ${c.academicTermName}` : ''}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <ContractStatusBadge status={c.status} daysLeft={c.daysLeft} />
                      {hr && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm" className="h-8 w-8 p-0" aria-label="Contract actions">
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            {canRenew && (
                              <DropdownMenuItem onClick={() => setRenewing(c)}>
                                <RefreshCw className="mr-2 h-4 w-4" /> Renew
                              </DropdownMenuItem>
                            )}
                            <DropdownMenuItem onClick={() => setContract(c)}>
                              <Pencil className="mr-2 h-4 w-4" /> Edit
                            </DropdownMenuItem>
                            {canEnd && (
                              <DropdownMenuItem onClick={() => setEnding(c)}>
                                <XCircle className="mr-2 h-4 w-4" /> End early
                              </DropdownMenuItem>
                            )}
                            {!c.renewedById && (
                              <DropdownMenuItem
                                className="text-red-600"
                                onClick={() => setConfirm({ title: 'Delete contract', message: 'Delete this contract record? Use it only for one entered by mistake; use End early when someone leaves.', run: () => hrStaffFileService.removeContract(c.id), done: 'Contract deleted' })}
                              >
                                <Trash2 className="mr-2 h-4 w-4" /> Delete
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                    </div>
                  </div>
                  {c.endedOn && c.endReason && <p className="mt-1 text-gray-500">Ended early: {c.endReason}</p>}
                  {c.renewedById && <p className="mt-1 text-xs text-gray-500">Renewed</p>}
                  {c.notes && <p className="mt-1 text-xs text-gray-500">{c.notes}</p>}
                  {c.hasDocument && (
                    <Button variant="link" className="mt-1 h-auto p-0 text-sm" onClick={() => void openDocument(c.id)}>
                      <FileText className="mr-1 h-4 w-4" /> View signed contract
                    </Button>
                  )}
                </div>
              );
            })
          )}
        </TabsContent>

        <TabsContent value="research" className="pt-2">
          <ResearchSection staffId={file.staff.id} profile={file.research} self={self} hr={hr} onChanged={onChanged} />
        </TabsContent>
        {!supervisor && (
          <TabsContent value="development" className="pt-2">
            <DevelopmentSection staffId={file.staff.id} items={file.development} hr={hr} self={self} onChanged={onChanged} />
          </TabsContent>
        )}

        {showLeave && (
          <TabsContent value="leave" className="pt-2">
            <LeaveBalances staffId={file.staff.id} active={tab === 'leave'} />
          </TabsContent>
        )}
      </Tabs>

      {/* Dialogs */}
      <PersonalDetailsDialog open={personalOpen} onOpenChange={setPersonalOpen} file={file} onSaved={onChanged} />
      <MyDetailsDialog open={myDetailsOpen} onOpenChange={setMyDetailsOpen} file={file} onSaved={onChanged} />
      <CorrectionDialog open={correctionOpen} onOpenChange={setCorrectionOpen} file={file} onSaved={onChanged} />
      <ContactDialog
        open={contact !== null}
        onOpenChange={(o) => !o && setContact(null)}
        contact={contact === 'new' ? null : contact}
        isFirst={file.contacts.length === 0}
        onSave={async (input) => {
          if (contact && contact !== 'new') await hrStaffFileService.updateContact(contact.id, input);
          else if (self) await hrStaffFileService.addMyContact(input);
          else await hrStaffFileService.addContact(file.staff.id, input);
          toast.success('Contact saved');
          onChanged();
        }}
      />
      <QualificationDialog
        open={qualification !== null}
        onOpenChange={(o) => !o && setQualification(null)}
        staffId={file.staff.id}
        qualification={qualification?.item ?? null}
        kind={qualification?.kind ?? 'Education'}
        onSaved={onChanged}
      />
      <ContractDialog
        open={contract !== null}
        onOpenChange={(o) => !o && setContract(null)}
        staffId={file.staff.id}
        contract={contract === 'new' ? null : contract}
        defaults={{ jobTitle: file.staff.jobTitle, startDate: file.contracts.length === 0 ? file.staff.hireDate ?? undefined : undefined }}
        onSaved={onChanged}
      />
      <RenewContractDialog open={renewing !== null} onOpenChange={(o) => !o && setRenewing(null)} contract={renewing} onSaved={onChanged} />
      <EndContractDialog open={ending !== null} onOpenChange={(o) => !o && setEnding(null)} contract={ending} onSaved={onChanged} />
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm?.title ?? ''}
        message={confirm?.message ?? ''}
        confirmLabel={confirm?.title.split(' ')[0] ?? 'Delete'}
        onConfirm={async () => {
          if (!confirm) return;
          await confirm.run();
          toast.success(confirm.done);
          onChanged();
        }}
      />
    </>
  );
}

function RowMenu({ onEdit, onDelete }: { onEdit: () => void; onDelete: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="sm" className="h-8 w-8 shrink-0 p-0" aria-label="Actions">
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={onEdit}>
          <Pencil className="mr-2 h-4 w-4" /> Edit
        </DropdownMenuItem>
        <DropdownMenuItem className="text-red-600" onClick={onDelete}>
          <Trash2 className="mr-2 h-4 w-4" /> Remove
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function QualificationList({
  title,
  items,
  emptyText,
  canEdit,
  onAdd,
  onEdit,
  onDelete,
}: {
  title: string;
  items: StaffQualification[];
  emptyText: string;
  canEdit: boolean;
  onAdd: () => void;
  onEdit: (q: StaffQualification) => void;
  onDelete: (q: StaffQualification) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">{title}</p>
        {canEdit && (
          <Button size="sm" variant="outline" onClick={onAdd}>
            <Plus className="mr-1 h-4 w-4" /> Add
          </Button>
        )}
      </div>
      {items.length === 0 ? (
        <Empty>{emptyText}</Empty>
      ) : (
        items.map((q) => (
          <div key={q.id} className="flex items-start justify-between gap-2 rounded-md border p-3 text-sm">
            <div>
              {q.kind === 'Education' ? (
                <>
                  <p className="font-medium">
                    {q.level}
                    {q.field ? ` · ${q.field}` : ''}
                  </p>
                  <p className="text-gray-600">{[q.institution, q.year].filter(Boolean).join(', ') || '—'}</p>
                </>
              ) : (
                <>
                  <p className="font-medium">{q.level}</p>
                  <p className="text-gray-600">
                    {q.reference ? `No. ${q.reference}` : ''}
                    {q.expiresOn ? `${q.reference ? ' · ' : ''}Valid until ${formatDay(q.expiresOn)}` : ''}
                  </p>
                  {q.expired && <Badge className="mt-1 border-0 bg-red-100 text-red-800">Expired</Badge>}
                </>
              )}
            </div>
            {canEdit && <RowMenu onEdit={() => onEdit(q)} onDelete={() => onDelete(q)} />}
          </div>
        ))
      )}
    </div>
  );
}

function LeaveBalances({ staffId, active }: { staffId: string; active: boolean }) {
  const [data, setData] = useState<{ periodLabel: string; balances: LeaveBalanceCard[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    setError(null);
    hrLeaveService
      .staffBalances(staffId)
      .then((res) => !cancelled && setData(res))
      .catch((err) => !cancelled && setError(getApiErrorMessage(err, 'Could not load leave balances')));
    return () => {
      cancelled = true;
    };
  }, [staffId, active]);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!data) return <p className="text-sm text-gray-500">Loading leave balances…</p>;
  return (
    <div className="space-y-2">
      <p className="text-sm text-gray-500">{data.periodLabel}</p>
      {data.balances.map((b) => (
        <div key={b.leaveTypeId} className="flex items-center justify-between rounded-md border p-2 text-sm">
          <span>{b.name}</span>
          <span className="font-medium">{b.unlimited ? `${b.used ?? 0} used` : `${b.available ?? 0} of ${(b.entitled ?? 0) + (b.carriedOver ?? 0) + (b.adjusted ?? 0)} left`}</span>
        </div>
      ))}
      <Link to="/hr/leave" className="text-sm text-[#015F2B] underline">
        Go to Leave for requests and adjustments
      </Link>
    </div>
  );
}
