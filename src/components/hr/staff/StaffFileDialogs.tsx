import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { getApiErrorMessage } from '@/lib/api';
import { addDays, formatDay, todayKey } from '@/components/hr/leave/LeaveShared';
import {
  CONTRACT_STATUS_LABEL,
  CONTRACT_STATUS_STYLE,
  CONTRACT_TYPE_OPTIONS,
  CORRECTABLE_FIELDS,
  MARITAL_STATUSES,
  QUALIFICATION_LEVELS,
  hrStaffFileService,
  type ContactInput,
  type ContractInput,
  type ContractStatus,
  type ContractType,
  type PersonalDetails,
  type QualificationInput,
  type RenewalContext,
  type StaffContact,
  type StaffContract,
  type StaffFile,
  type StaffQualification,
} from '@/services/hr-staff-file.service';
import { hrAcademicService, type AcademicTermRow } from '@/services/hr-academic.service';

// ---------------------------------------------------------------------------------------------
// Small shared pieces
// ---------------------------------------------------------------------------------------------

export function ContractStatusBadge({ status, daysLeft }: { status: ContractStatus; daysLeft?: number | null }) {
  const label = status === 'EndingSoon' && daysLeft != null ? `Ends in ${daysLeft} day${daysLeft === 1 ? '' : 's'}` : CONTRACT_STATUS_LABEL[status];
  return <Badge className={`${CONTRACT_STATUS_STYLE[status]} border-0 font-medium`}>{label}</Badge>;
}

export function contractPeriod(c: Pick<StaffContract, 'startDate' | 'endDate' | 'endedOn'>): string {
  const end = c.endedOn ?? c.endDate;
  return end ? `${formatDay(c.startDate)} – ${formatDay(end)}` : `From ${formatDay(c.startDate)} (no end date)`;
}

export function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-gray-500">{hint}</p> : null}
    </div>
  );
}

export const blank = (v: string) => (v.trim() === '' ? null : v.trim());

/** Wraps a form in a dialog with Cancel / Save and shows API errors as toasts. */
export function FormDialog({
  open,
  onOpenChange,
  title,
  description,
  submitLabel = 'Save',
  destructive,
  onSubmit,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  submitLabel?: string;
  destructive?: boolean;
  onSubmit: () => Promise<void>;
  children: ReactNode;
}) {
  const [saving, setSaving] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSubmit();
      onOpenChange(false);
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Could not save'));
    } finally {
      setSaving(false);
    }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            {description ? <DialogDescription>{description}</DialogDescription> : null}
          </DialogHeader>
          {children}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant={destructive ? 'destructive' : 'default'} disabled={saving}>
              {saving ? 'Saving…' : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------------------------
// Personal details (HR) and own contact details (staff)
// ---------------------------------------------------------------------------------------------

export function PersonalDetailsDialog({
  open,
  onOpenChange,
  file,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  file: StaffFile;
  onSaved: (file: StaffFile) => void;
}) {
  const [form, setForm] = useState<Record<keyof PersonalDetails | 'phone', string>>(() => initialPersonal(file));
  useEffect(() => {
    if (open) setForm(initialPersonal(file));
  }, [open, file]);
  const set = (key: keyof typeof form) => (value: string) => setForm((f) => ({ ...f, [key]: value }));
  const ugandan = /^ugand/i.test(form.nationality.trim());

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Personal details"
      description={`${file.staff.firstName} ${file.staff.lastName}`}
      onSubmit={async () => {
        const saved = await hrStaffFileService.updatePersonal(file.staff.id, {
          dateOfBirth: blank(form.dateOfBirth),
          nationality: blank(form.nationality),
          nationalId: blank(form.nationalId),
          nssfNumber: blank(form.nssfNumber),
          tinNumber: blank(form.tinNumber),
          maritalStatus: blank(form.maritalStatus),
          homeAddress: blank(form.homeAddress),
          personalEmail: blank(form.personalEmail),
          phone: blank(form.phone),
        });
        toast.success('Personal details saved');
        onSaved(saved);
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="pd-dob" label="Date of birth">
          <Input id="pd-dob" type="date" max={todayKey()} value={form.dateOfBirth} onChange={(e) => set('dateOfBirth')(e.target.value)} />
        </Field>
        <Field id="pd-nat" label="Nationality">
          <Input id="pd-nat" placeholder="Ugandan" value={form.nationality} onChange={(e) => set('nationality')(e.target.value)} />
        </Field>
        <Field id="pd-nin" label={ugandan ? 'National ID (NIN)' : 'National ID or passport number'} hint={ugandan ? '14 characters, starting CM or CF' : undefined}>
          <Input id="pd-nin" value={form.nationalId} onChange={(e) => set('nationalId')(e.target.value.toUpperCase())} />
        </Field>
        <Field id="pd-nssf" label="NSSF number">
          <Input id="pd-nssf" value={form.nssfNumber} onChange={(e) => set('nssfNumber')(e.target.value.toUpperCase())} />
        </Field>
        <Field id="pd-tin" label="TIN" hint="10 digits from URA">
          <Input id="pd-tin" inputMode="numeric" value={form.tinNumber} onChange={(e) => set('tinNumber')(e.target.value)} />
        </Field>
        <Field id="pd-marital" label="Marital status">
          <Select value={form.maritalStatus || 'none'} onValueChange={(v) => set('maritalStatus')(v === 'none' ? '' : v)}>
            <SelectTrigger id="pd-marital" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Not recorded</SelectItem>
              {MARITAL_STATUSES.map((m) => (
                <SelectItem key={m} value={m}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="pd-phone" label="Phone">
          <Input id="pd-phone" type="tel" value={form.phone} onChange={(e) => set('phone')(e.target.value)} />
        </Field>
        <Field id="pd-email" label="Personal email">
          <Input id="pd-email" type="email" value={form.personalEmail} onChange={(e) => set('personalEmail')(e.target.value)} />
        </Field>
      </div>
      <Field id="pd-address" label="Home address">
        <Textarea id="pd-address" rows={2} value={form.homeAddress} onChange={(e) => set('homeAddress')(e.target.value)} />
      </Field>
    </FormDialog>
  );
}

function initialPersonal(file: StaffFile) {
  const p = file.personal;
  return {
    dateOfBirth: p?.dateOfBirth ?? '',
    nationality: p?.nationality ?? '',
    nationalId: p?.nationalId ?? '',
    nssfNumber: p?.nssfNumber ?? '',
    tinNumber: p?.tinNumber ?? '',
    maritalStatus: p?.maritalStatus ?? '',
    homeAddress: p?.homeAddress ?? '',
    personalEmail: p?.personalEmail ?? '',
    phone: file.staff.phone ?? '',
  };
}

export function MyDetailsDialog({
  open,
  onOpenChange,
  file,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  file: StaffFile;
  onSaved: (file: StaffFile) => void;
}) {
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  useEffect(() => {
    if (!open) return;
    setPhone(file.staff.phone ?? '');
    setEmail(file.personal?.personalEmail ?? '');
    setAddress(file.personal?.homeAddress ?? '');
  }, [open, file]);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="My contact details"
      description="Keep these up to date so HR can reach you."
      onSubmit={async () => {
        const saved = await hrStaffFileService.updateMyDetails({ phone: blank(phone), personalEmail: blank(email), homeAddress: blank(address) });
        toast.success('Your details were saved');
        onSaved(saved);
      }}
    >
      <Field id="md-phone" label="Phone">
        <Input id="md-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </Field>
      <Field id="md-email" label="Personal email" hint="Your work email stays the same.">
        <Input id="md-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field id="md-address" label="Home address">
        <Textarea id="md-address" rows={2} value={address} onChange={(e) => setAddress(e.target.value)} />
      </Field>
    </FormDialog>
  );
}

// ---------------------------------------------------------------------------------------------
// Emergency contacts
// ---------------------------------------------------------------------------------------------

export function ContactDialog({
  open,
  onOpenChange,
  contact,
  isFirst,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contact: StaffContact | null;
  isFirst: boolean;
  onSave: (input: ContactInput) => Promise<void>;
}) {
  const [form, setForm] = useState({ name: '', relationship: '', phone: '', altPhone: '', address: '', isNextOfKin: false });
  useEffect(() => {
    if (!open) return;
    setForm({
      name: contact?.name ?? '',
      relationship: contact?.relationship ?? '',
      phone: contact?.phone ?? '',
      altPhone: contact?.altPhone ?? '',
      address: contact?.address ?? '',
      isNextOfKin: contact?.isNextOfKin ?? isFirst,
    });
  }, [open, contact, isFirst]);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={contact ? 'Edit contact' : 'Add emergency contact'}
      onSubmit={() =>
        onSave({
          name: form.name.trim(),
          relationship: form.relationship.trim(),
          phone: form.phone.trim(),
          altPhone: blank(form.altPhone),
          address: blank(form.address),
          isNextOfKin: form.isNextOfKin,
        })
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="ct-name" label="Full name">
          <Input id="ct-name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </Field>
        <Field id="ct-rel" label="Relationship">
          <Input id="ct-rel" required placeholder="Spouse, parent, sibling…" value={form.relationship} onChange={(e) => setForm({ ...form, relationship: e.target.value })} />
        </Field>
        <Field id="ct-phone" label="Phone">
          <Input id="ct-phone" required type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
        </Field>
        <Field id="ct-alt" label="Other phone (optional)">
          <Input id="ct-alt" type="tel" value={form.altPhone} onChange={(e) => setForm({ ...form, altPhone: e.target.value })} />
        </Field>
      </div>
      <Field id="ct-address" label="Address (optional)">
        <Input id="ct-address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={form.isNextOfKin} onCheckedChange={(v) => setForm({ ...form, isNextOfKin: v === true })} />
        Next of kin
      </label>
    </FormDialog>
  );
}

// ---------------------------------------------------------------------------------------------
// Qualifications and professional registrations
// ---------------------------------------------------------------------------------------------

export function QualificationDialog({
  open,
  onOpenChange,
  staffId,
  qualification,
  kind,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staffId: string;
  qualification: StaffQualification | null;
  kind: 'Education' | 'Registration';
  onSaved: () => void;
}) {
  const [form, setForm] = useState({ level: '', field: '', institution: '', year: '', reference: '', expiresOn: '' });
  const registration = (qualification?.kind ?? kind) === 'Registration';
  useEffect(() => {
    if (!open) return;
    setForm({
      level: qualification?.level ?? (registration ? '' : "Bachelor's"),
      field: qualification?.field ?? '',
      institution: qualification?.institution ?? '',
      year: qualification?.year ? String(qualification.year) : '',
      reference: qualification?.reference ?? '',
      expiresOn: qualification?.expiresOn ?? '',
    });
  }, [open, qualification, registration]);

  const save = async () => {
    const input: QualificationInput = {
      kind: registration ? 'Registration' : 'Education',
      level: form.level.trim(),
      field: blank(form.field),
      institution: blank(form.institution),
      year: form.year ? Number(form.year) : null,
      reference: blank(form.reference),
      expiresOn: blank(form.expiresOn),
    };
    if (qualification) await hrStaffFileService.updateQualification(qualification.id, input);
    else await hrStaffFileService.addQualification(staffId, input);
    toast.success(registration ? 'Registration saved' : 'Qualification saved');
    onSaved();
  };

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={registration ? 'Professional registration' : 'Qualification'} onSubmit={save}>
      {registration ? (
        <>
          <Field id="q-body" label="Registering body" hint="For example Uganda Medical and Dental Practitioners Council">
            <Input id="q-body" required value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="q-ref" label="Registration or licence number">
              <Input id="q-ref" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
            </Field>
            <Field id="q-exp" label="Valid until" hint="HR sees it flagged once it expires">
              <Input id="q-exp" type="date" value={form.expiresOn} onChange={(e) => setForm({ ...form, expiresOn: e.target.value })} />
            </Field>
          </div>
        </>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="q-level" label="Level">
              <Select value={form.level} onValueChange={(v) => setForm({ ...form, level: v })}>
                <SelectTrigger id="q-level" className="w-full">
                  <SelectValue placeholder="Choose" />
                </SelectTrigger>
                <SelectContent>
                  {QUALIFICATION_LEVELS.map((l) => (
                    <SelectItem key={l} value={l}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field id="q-year" label="Year completed">
              <Input id="q-year" type="number" min={1950} max={2100} value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} />
            </Field>
          </div>
          <Field id="q-field" label="Course or field">
            <Input id="q-field" placeholder="Bachelor of Nursing Science" value={form.field} onChange={(e) => setForm({ ...form, field: e.target.value })} />
          </Field>
          <Field id="q-inst" label="Institution">
            <Input id="q-inst" value={form.institution} onChange={(e) => setForm({ ...form, institution: e.target.value })} />
          </Field>
        </>
      )}
    </FormDialog>
  );
}

// ---------------------------------------------------------------------------------------------
// Contracts
// ---------------------------------------------------------------------------------------------

const needsEnd = (type: ContractType) => CONTRACT_TYPE_OPTIONS.find((o) => o.value === type)?.needsEnd ?? false;
/** Part-time and visiting lecturers are engaged per semester. */
const semesterType = (type: ContractType) => type === 'PartTime' || type === 'Visiting';
const NO_TERM = 'none';

/** Semesters and HR's salary scale list, loaded when a contract dialog opens. */
function useContractOptions(open: boolean) {
  const [terms, setTerms] = useState<AcademicTermRow[]>([]);
  const [scales, setScales] = useState<string[]>([]);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    Promise.all([hrAcademicService.terms().catch(() => []), hrAcademicService.settings().catch(() => null)]).then(([t, settings]) => {
      if (cancelled) return;
      setTerms(t);
      setScales(settings?.salaryScales ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);
  return { terms, scales };
}

function GradeField({ id, value, scales, onChange }: { id: string; value: string; scales: string[]; onChange: (v: string) => void }) {
  if (scales.length === 0) {
    return (
      <Field id={id} label="Grade or scale (optional)">
        <Input id={id} placeholder="U5" value={value} onChange={(e) => onChange(e.target.value)} />
      </Field>
    );
  }
  // Keep an old value that is no longer on the list visible so it is not lost by accident.
  const options = value && !scales.includes(value) ? [value, ...scales] : scales;
  return (
    <Field id={id} label="Salary scale (optional)">
      <Select value={value || NO_TERM} onValueChange={(v) => onChange(v === NO_TERM ? '' : v)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_TERM}>Not set</SelectItem>
          {options.map((s) => (
            <SelectItem key={s} value={s}>
              {s}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function SemesterField({ id, value, terms, onChange }: { id: string; value: string; terms: AcademicTermRow[]; onChange: (term: AcademicTermRow | null) => void }) {
  return (
    <Field id={id} label="Semester" hint="Dates follow the semester. Leave as not tied for an engagement that spans semesters.">
      <Select value={value || NO_TERM} onValueChange={(v) => onChange(terms.find((t) => t.id === v) ?? null)}>
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NO_TERM}>Not tied to a semester</SelectItem>
          {terms.map((t) => (
            <SelectItem key={t.id} value={t.id}>
              {t.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function ContractDialog({
  open,
  onOpenChange,
  staffId,
  contract,
  defaults,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  staffId: string;
  contract: StaffContract | null;
  defaults?: { jobTitle?: string; startDate?: string };
  onSaved: () => void;
}) {
  const [form, setForm] = useState({ type: 'FixedTerm' as ContractType, startDate: '', endDate: '', jobTitle: '', grade: '', notes: '', academicTermId: '' });
  const [file, setFile] = useState<File | null>(null);
  const { terms, scales } = useContractOptions(open);
  useEffect(() => {
    if (!open) return;
    setFile(null);
    setForm({
      academicTermId: contract?.academicTermId ?? '',
      type: contract?.type ?? 'FixedTerm',
      startDate: contract?.startDate ?? defaults?.startDate ?? todayKey(),
      endDate: contract?.endDate ?? '',
      jobTitle: contract?.jobTitle ?? defaults?.jobTitle ?? '',
      grade: contract?.grade ?? '',
      notes: contract?.notes ?? '',
    });
  }, [open, contract, defaults?.jobTitle, defaults?.startDate]);

  const endRequired = needsEnd(form.type);
  const permanent = form.type === 'Permanent';

  const bySemester = semesterType(form.type);
  const save = async () => {
    const input: ContractInput = {
      type: form.type,
      startDate: form.startDate,
      endDate: permanent ? null : blank(form.endDate),
      jobTitle: form.jobTitle.trim(),
      grade: blank(form.grade),
      notes: blank(form.notes),
      academicTermId: bySemester ? blank(form.academicTermId) : null,
    };
    if (contract) await hrStaffFileService.updateContract(contract.id, input, file);
    else await hrStaffFileService.createContract(staffId, input, file);
    toast.success(contract ? 'Contract updated' : 'Contract added');
    onSaved();
  };

  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={contract ? 'Edit contract' : 'Add contract'} onSubmit={save}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="c-type" label="Contract type">
          <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v as ContractType })}>
            <SelectTrigger id="c-type" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CONTRACT_TYPE_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="c-title" label="Job title">
          <Input id="c-title" required value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} />
        </Field>
        {bySemester && terms.length > 0 && (
          <div className="sm:col-span-2">
            <SemesterField
              id="c-term"
              value={form.academicTermId}
              terms={terms}
              onChange={(t) => setForm({ ...form, academicTermId: t?.id ?? '', ...(t ? { startDate: t.startDate, endDate: t.endDate } : {}) })}
            />
          </div>
        )}
        <Field id="c-start" label="Start date">
          <Input id="c-start" type="date" required value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
        </Field>
        {!permanent && (
          <Field id="c-end" label={endRequired ? 'End date' : 'End date (optional)'}>
            <Input
              id="c-end"
              type="date"
              required={endRequired}
              min={form.startDate || undefined}
              value={form.endDate}
              onChange={(e) => setForm({ ...form, endDate: e.target.value })}
            />
          </Field>
        )}
        <GradeField id="c-grade" value={form.grade} scales={scales} onChange={(grade) => setForm({ ...form, grade })} />
      </div>
      {form.type === 'Probation' && (
        <p className="rounded-md bg-gray-50 p-2 text-xs text-gray-600">Probation is usually up to 6 months and can be extended once. Renew it to extend.</p>
      )}
      <Field id="c-doc" label={contract?.hasDocument ? 'Replace signed contract (optional)' : 'Signed contract (optional)'} hint="PDF, JPG or PNG, up to 10 MB.">
        <Input id="c-doc" type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </Field>
      <Field id="c-notes" label="Notes for HR (optional)">
        <Textarea id="c-notes" rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
      </Field>
    </FormDialog>
  );
}

export function RenewContractDialog({
  open,
  onOpenChange,
  contract,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contract: StaffContract | null;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({ type: 'FixedTerm' as ContractType, endDate: '', jobTitle: '', grade: '', academicTermId: '' });
  const [context, setContext] = useState<RenewalContext | null>(null);
  const { terms, scales } = useContractOptions(open);
  const startsOn = contract?.endDate ? addDays(contract.endDate, 1) : '';
  useEffect(() => {
    if (!open || !contract) return;
    // Suggest the same length as the contract being renewed.
    const lengthDays = contract.endDate ? Math.round((Date.parse(contract.endDate) - Date.parse(contract.startDate)) / 86_400_000) : 364;
    setForm({ type: contract.type, endDate: startsOn ? addDays(startsOn, lengthDays) : '', jobTitle: contract.jobTitle, grade: contract.grade ?? '', academicTermId: '' });
    setContext(null);
    let cancelled = false;
    hrStaffFileService
      .renewalContext(contract.id)
      .then((c) => !cancelled && setContext(c))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, contract, startsOn]);

  // For a semester engagement, suggest the next semester after this contract.
  const nextTerms = terms.filter((t) => !startsOn || t.endDate >= startsOn);
  const permanent = form.type === 'Permanent';
  const bySemester = semesterType(form.type);
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Renew contract"
      description={startsOn ? `The new contract starts on ${formatDay(startsOn)}, the day after this one ends.` : undefined}
      submitLabel="Renew"
      onSubmit={async () => {
        if (!contract) return;
        await hrStaffFileService.renewContract(contract.id, {
          type: form.type,
          endDate: permanent ? null : blank(form.endDate),
          jobTitle: form.jobTitle.trim(),
          grade: blank(form.grade),
          academicTermId: bySemester ? blank(form.academicTermId) : null,
        });
        toast.success('Contract renewed');
        onSaved();
      }}
    >
      <RenewalFacts context={context} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="r-type" label="New contract type">
          <Select value={form.type} onValueChange={(v) => setForm({ ...form, type: v as ContractType })}>
            <SelectTrigger id="r-type" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CONTRACT_TYPE_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {bySemester && nextTerms.length > 0 && (
          <div className="sm:col-span-2">
            <SemesterField
              id="r-term"
              value={form.academicTermId}
              terms={nextTerms}
              onChange={(t) => setForm({ ...form, academicTermId: t?.id ?? '', ...(t ? { endDate: t.endDate } : {}) })}
            />
          </div>
        )}
        {!permanent && (
          <Field id="r-end" label={needsEnd(form.type) ? 'New end date' : 'New end date (optional)'}>
            <Input id="r-end" type="date" required={needsEnd(form.type)} min={startsOn || undefined} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
          </Field>
        )}
        <Field id="r-title" label="Job title">
          <Input id="r-title" required value={form.jobTitle} onChange={(e) => setForm({ ...form, jobTitle: e.target.value })} />
        </Field>
        <GradeField id="r-grade" value={form.grade} scales={scales} onChange={(grade) => setForm({ ...form, grade })} />
      </div>
      <p className="text-xs text-gray-500">You can attach the signed renewal afterwards with Edit.</p>
    </FormDialog>
  );
}

/** The facts HR weighs before renewing: appraisal, teaching delivered, qualifications, research, bonds. */
function RenewalFacts({ context }: { context: RenewalContext | null }) {
  if (!context) return <p className="text-xs text-gray-500">Loading appraisal and teaching record…</p>;
  const academic = context.staffCategory === 'Academic';
  return (
    <div className="space-y-1 rounded-md bg-gray-50 p-3 text-sm">
      <p className="font-medium">Before you renew</p>
      <p>
        Last appraisal:{' '}
        {context.appraisal
          ? `${context.appraisal.score != null ? `${Math.round(context.appraisal.score * 10) / 10} overall` : 'no score'} (${context.appraisal.cycle}${context.appraisal.completedOn ? `, ${formatDay(context.appraisal.completedOn)}` : ''})`
          : 'none completed'}
      </p>
      {(academic || context.lectures.total > 0) && (
        <p>
          Lectures in the past year: {context.lectures.delivered} delivered, {context.lectures.missed} missed
          {context.lectures.late ? `, ${context.lectures.late} late` : ''}
        </p>
      )}
      {academic && (
        <p>
          {[context.academicRank, context.highestQualification?.level].filter(Boolean).join(' · ') || 'Rank and qualification not recorded'} · {context.research.publications} publication
          {context.research.publications === 1 ? '' : 's'} ({context.research.lastFiveYears} in 5 years), {context.research.grants} grant{context.research.grants === 1 ? '' : 's'}
        </p>
      )}
      {context.bonds.map((b) => (
        <p key={b.id} className="text-amber-800">
          Owes service until {formatDay(b.bondUntil)} for {b.kindLabel.toLowerCase()} ({b.programme}).
        </p>
      ))}
    </div>
  );
}

export function EndContractDialog({
  open,
  onOpenChange,
  contract,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contract: StaffContract | null;
  onSaved: () => void;
}) {
  const [endedOn, setEndedOn] = useState(todayKey());
  const [reason, setReason] = useState('');
  useEffect(() => {
    if (open) {
      setEndedOn(todayKey());
      setReason('');
    }
  }, [open]);

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="End contract early"
      description="Use this when someone resigns, is dismissed or leaves before the end date."
      submitLabel="End contract"
      destructive
      onSubmit={async () => {
        if (!contract) return;
        await hrStaffFileService.endContract(contract.id, { endedOn, reason: reason.trim() });
        toast.success('Contract ended');
        onSaved();
      }}
    >
      <Field id="e-date" label="Last day">
        <Input id="e-date" type="date" required min={contract?.startDate} max={contract?.endDate ?? undefined} value={endedOn} onChange={(e) => setEndedOn(e.target.value)} />
      </Field>
      <Field id="e-reason" label="Reason">
        <Textarea id="e-reason" required minLength={3} rows={2} placeholder="Resigned, dismissed, mutual agreement…" value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </FormDialog>
  );
}

// ---------------------------------------------------------------------------------------------
// Correction requests
// ---------------------------------------------------------------------------------------------

export function CorrectionDialog({
  open,
  onOpenChange,
  file,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  file: StaffFile;
  onSaved: () => void;
}) {
  const [field, setField] = useState('dateOfBirth');
  const [value, setValue] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => {
    if (open) {
      setField('dateOfBirth');
      setValue('');
      setNote('');
    }
  }, [open]);

  const current = currentValue(file, field);
  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Ask HR to correct my details"
      description="HR checks the change against your documents and lets you know."
      submitLabel="Send to HR"
      onSubmit={async () => {
        await hrStaffFileService.requestCorrection({ field, requestedValue: value.trim(), note: blank(note) });
        toast.success('Sent to HR');
        onSaved();
      }}
    >
      <Field id="cr-field" label="What needs correcting">
        <Select
          value={field}
          onValueChange={(v) => {
            setField(v);
            setValue('');
          }}
        >
          <SelectTrigger id="cr-field" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Object.entries(CORRECTABLE_FIELDS).map(([key, label]) => (
              <SelectItem key={key} value={key}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <p className="text-sm text-gray-600">
        Now recorded: <span className="font-medium">{current || 'Not recorded'}</span>
      </p>
      <Field id="cr-value" label="Correct value">
        {field === 'dateOfBirth' ? (
          <Input id="cr-value" type="date" required max={todayKey()} value={value} onChange={(e) => setValue(e.target.value)} />
        ) : field === 'gender' || field === 'maritalStatus' ? (
          <Select value={value} onValueChange={setValue}>
            <SelectTrigger id="cr-value" className="w-full">
              <SelectValue placeholder="Choose" />
            </SelectTrigger>
            <SelectContent>
              {(field === 'gender' ? ['Male', 'Female'] : [...MARITAL_STATUSES]).map((o) => (
                <SelectItem key={o} value={o}>
                  {o}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : (
          <Input id="cr-value" required value={value} onChange={(e) => setValue(e.target.value)} />
        )}
      </Field>
      <Field id="cr-note" label="Note for HR (optional)" hint="For example: as on my national ID.">
        <Textarea id="cr-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </FormDialog>
  );
}

function currentValue(file: StaffFile, field: string): string | null {
  if (field in file.staff) return (file.staff as Record<string, unknown>)[field] as string | null;
  if (file.personal && field in file.personal) return file.personal[field as keyof PersonalDetails];
  return null;
}

export function DeclineCorrectionDialog({
  open,
  onOpenChange,
  onDecline,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDecline: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  useEffect(() => {
    if (open) setReason('');
  }, [open]);
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title="Decline correction" submitLabel="Decline" destructive onSubmit={() => onDecline(reason.trim())}>
      <Field id="dc-reason" label="Reason (the staff member sees this)">
        <Textarea id="dc-reason" required minLength={3} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </FormDialog>
  );
}

/** A simple yes/no dialog used for deletes (instead of the browser's confirm box). */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  message,
  confirmLabel = 'Delete',
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => Promise<void>;
}) {
  return (
    <FormDialog open={open} onOpenChange={onOpenChange} title={title} description={message} submitLabel={confirmLabel} destructive onSubmit={onConfirm}>
      <span className="sr-only">{message}</span>
    </FormDialog>
  );
}
