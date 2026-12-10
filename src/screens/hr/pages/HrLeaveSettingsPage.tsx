import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { ArrowLeft, Download, Loader2, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import { HrPageShell } from '@/components/hr/HrPageShell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { getApiErrorMessage } from '@/lib/api';
import { STAFF_CATEGORIES, hrLeaveService, type OpeningBalanceResult, type LeaveSettings, type LeaveType, type LeaveTypeInput, type PublicHoliday } from '@/services/hr-leave.service';
import { hrAcademicService, type AcademicHrSettings, type AcademicTermRow } from '@/services/hr-academic.service';
import { usePermissions } from '@/contexts/AuthContext';
import { formatDay, StaffPicker } from '@/components/hr/leave/LeaveShared';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 0, label: 'Sun' },
];

const EMPTY_TYPE: LeaveTypeInput = {
  code: '',
  name: '',
  description: null,
  daysPerYear: 0,
  daysByCategory: null,
  dayCount: 'WorkingDays',
  isPaid: true,
  documentAfterDays: null,
  eligibleGender: null,
  eligibleCategories: null,
  minServiceMonths: 0,
  allowHalfDay: false,
  needsSupervisor: true,
  needsHr: true,
  maxCarryOverDays: 0,
  carryOverExpiryMonths: null,
  noticeDays: 0,
  maxBackdateDays: 0,
  isActive: true,
  sortOrder: 50,
};

// ---------------------------------------------------------------------------------------------

function YearAndWeek() {
  const [settings, setSettings] = useState<LeaveSettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    hrLeaveService
      .settings()
      .then(setSettings)
      .catch((e) => toast.error(getApiErrorMessage(e, 'Could not load settings')));
  }, []);

  if (!settings) return <p className="text-sm text-gray-500">Loading…</p>;

  const toggleDay = (day: number, on: boolean) =>
    setSettings({ ...settings, workWeek: on ? [...settings.workWeek, day].sort() : settings.workWeek.filter((d) => d !== day) });

  async function save() {
    if (!settings) return;
    setSaving(true);
    try {
      setSettings(await hrLeaveService.updateSettings(settings));
      toast.success('Saved.');
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not save'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Leave year and working days</CardTitle>
        <CardDescription>Balances reset at the start of the leave year. Only working days are counted for most leave.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-end gap-6">
        <div className="space-y-1.5">
          <Label>Leave year starts in</Label>
          <Select value={String(settings.yearStartMonth)} onValueChange={(v) => setSettings({ ...settings, yearStartMonth: Number(v) })}>
            <SelectTrigger className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MONTHS.map((m, i) => (
                <SelectItem key={m} value={String(i + 1)}>
                  {m}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Working days</Label>
          <div className="flex flex-wrap gap-3">
            {WEEKDAYS.map((d) => (
              <label key={d.value} className="flex items-center gap-1.5 text-sm">
                <Checkbox checked={settings.workWeek.includes(d.value)} onCheckedChange={(on) => toggleDay(d.value, on === true)} />
                {d.label}
              </label>
            ))}
          </div>
        </div>
        <Button onClick={save} disabled={saving || settings.workWeek.length === 0}>
          Save
        </Button>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------

function NumberField({ label, value, onChange, hint, allowEmpty }: { label: string; value: number | null; onChange: (v: number | null) => void; hint?: string; allowEmpty?: boolean }) {
  return (
    <div className="space-y-1">
      <Label className="text-sm">{label}</Label>
      <Input
        type="number"
        min={0}
        step="0.5"
        value={value ?? ''}
        placeholder={allowEmpty ? 'None' : undefined}
        onChange={(e) => onChange(e.target.value === '' ? (allowEmpty ? null : 0) : Number(e.target.value))}
      />
      {hint && <p className="text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

function ToggleField({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 rounded-md border px-3 py-2 text-sm">
      <span>{label}</span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

function TypeDialog({ type, onClose, onSaved }: { type: LeaveType | 'new' | null; onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState<LeaveTypeInput>(EMPTY_TYPE);
  const [saving, setSaving] = useState(false);
  const [applyToYear, setApplyToYear] = useState(false);
  const [existing, setExisting] = useState<{ periodLabel: string; count: number } | null>(null);
  useEffect(() => {
    setApplyToYear(false);
    setExisting(null);
    if (type === 'new') setForm(EMPTY_TYPE);
    else if (type) {
      const { id: _id, eligibleCategories, ...rest } = type;
      void _id;
      setForm({ ...rest, eligibleCategories: eligibleCategories ? eligibleCategories.split(',').map((c) => c.trim()).filter(Boolean) : null });
      hrLeaveService
        .typeBalanceCount(type.id)
        .then(setExisting)
        .catch(() => setExisting(null));
    }
  }, [type]);
  if (!type) return null;
  const isNew = type === 'new';
  const set = <K extends keyof LeaveTypeInput>(key: K, value: LeaveTypeInput[K]) => setForm((f) => ({ ...f, [key]: value }));
  // Offer to update this year's balances only when the yearly days changed and someone has one.
  const daysChanged =
    !isNew &&
    (form.daysPerYear !== type.daysPerYear || JSON.stringify(form.daysByCategory ?? null) !== JSON.stringify(type.daysByCategory ?? null));
  const canApply = daysChanged && form.daysPerYear != null && (existing?.count ?? 0) > 0;

  async function save() {
    setSaving(true);
    try {
      if (isNew) {
        await hrLeaveService.createType(form);
        toast.success('Leave type saved.');
      } else {
        const { code: _code, ...changes } = form;
        void _code;
        const result = await hrLeaveService.updateType((type as LeaveType).id, { ...changes, applyToCurrentYear: canApply && applyToYear });
        const update = result.balancesUpdate;
        if (!update) toast.success('Leave type saved.');
        else {
          toast.success(`Leave type saved. ${update.updated} ${update.updated === 1 ? 'balance' : 'balances'} for ${update.periodLabel} updated.`);
          if (update.overdrawn > 0) {
            toast.warning(`${update.overdrawn} staff have now used more than the new allowance. Check them on the Staff leave page.`);
          }
        }
      }
      onSaved();
      onClose();
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not save'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{isNew ? 'New leave type' : form.name}</DialogTitle>
          <DialogDescription>Changes apply to new requests.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-sm">Name</Label>
            <Input value={form.name} onChange={(e) => set('name', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-sm">Short code</Label>
            <Input value={form.code} disabled={!isNew} onChange={(e) => set('code', e.target.value.toUpperCase())} placeholder="e.g. STUDY" />
          </div>
          <NumberField label="Days per year" value={form.daysPerYear} allowEmpty hint="Leave empty for no fixed limit." onChange={(v) => set('daysPerYear', v)} />
          <div className="space-y-1">
            <Label className="text-sm">Count</Label>
            <Select value={form.dayCount} onValueChange={(v) => set('dayCount', v as LeaveTypeInput['dayCount'])}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="WorkingDays">Working days only</SelectItem>
                <SelectItem value="CalendarDays">Every calendar day</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-sm">Who can take it</Label>
            <Select value={form.eligibleGender ?? 'all'} onValueChange={(v) => set('eligibleGender', v === 'all' ? null : (v as 'Female' | 'Male'))}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All staff</SelectItem>
                <SelectItem value="Female">Female staff</SelectItem>
                <SelectItem value="Male">Male staff</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <Label className="text-sm">Staff categories</Label>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {STAFF_CATEGORIES.map((c) => (
                <label key={c} className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={form.eligibleCategories?.includes(c) ?? false}
                    onCheckedChange={(on) => {
                      const next = on === true ? [...new Set([...(form.eligibleCategories ?? []), c])] : (form.eligibleCategories ?? []).filter((x) => x !== c);
                      set('eligibleCategories', next.length ? next : null);
                    }}
                  />
                  {c}
                </label>
              ))}
            </div>
            <p className="text-xs text-gray-500">Tick none for all staff. Sabbatical, for example, is for academic staff only.</p>
          </div>
          <NumberField label="Months of service needed" value={form.minServiceMonths} onChange={(v) => set('minServiceMonths', Math.round(v ?? 0))} />
          <NumberField label="Notice needed (days)" value={form.noticeDays} onChange={(v) => set('noticeDays', Math.round(v ?? 0))} />
          <NumberField label="Can be entered after it started (days)" value={form.maxBackdateDays} onChange={(v) => set('maxBackdateDays', Math.round(v ?? 0))} />
          <NumberField
            label="Document needed after (days)"
            value={form.documentAfterDays}
            allowEmpty
            hint="0 = always; empty = never."
            onChange={(v) => set('documentAfterDays', v == null ? null : Math.round(v))}
          />
          <NumberField label="Days that can carry over" value={form.maxCarryOverDays} onChange={(v) => set('maxCarryOverDays', v ?? 0)} />
          <NumberField
            label="Carried days expire after (months)"
            value={form.carryOverExpiryMonths}
            allowEmpty
            hint="Empty = they do not expire."
            onChange={(v) => set('carryOverExpiryMonths', v == null ? null : Math.round(v))}
          />
          <NumberField label="Order in lists" value={form.sortOrder} onChange={(v) => set('sortOrder', Math.round(v ?? 0))} />
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <ToggleField label="Paid" checked={form.isPaid} onChange={(v) => set('isPaid', v)} />
          <ToggleField label="Half days allowed" checked={form.allowHalfDay} onChange={(v) => set('allowHalfDay', v)} />
          <ToggleField label="Supervisor approves" checked={form.needsSupervisor} onChange={(v) => set('needsSupervisor', v)} />
          <ToggleField label="HR approves" checked={form.needsHr} onChange={(v) => set('needsHr', v)} />
          <ToggleField label="Available to staff" checked={form.isActive} onChange={(v) => set('isActive', v)} />
        </div>
        {canApply && existing && (
          <label className="flex items-start gap-2.5 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm">
            <Checkbox className="mt-0.5" checked={applyToYear} onCheckedChange={(on) => setApplyToYear(on === true)} />
            <span>
              <span className="font-medium text-gray-900">Apply the new days to everyone's {existing.periodLabel} balance</span>
              <span className="block text-gray-600">
                {existing.count} staff already have a {existing.periodLabel} balance with the old days. Leave this off to keep their days
                and use the new number from next leave year. Days carried over, adjustments and leave already taken are kept.
              </span>
            </span>
          </label>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || form.name.trim().length < 2 || (isNew && form.code.trim().length < 2)}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function LeaveTypes() {
  const [types, setTypes] = useState<LeaveType[] | null>(null);
  const [editing, setEditing] = useState<LeaveType | 'new' | null>(null);
  const load = useCallback(() => {
    hrLeaveService
      .types(true)
      .then(setTypes)
      .catch((e) => toast.error(getApiErrorMessage(e, 'Could not load leave types')));
  }, []);
  useEffect(load, [load]);

  const rule = (t: LeaveType) =>
    [
      t.needsSupervisor && t.needsHr ? 'Supervisor, then HR' : t.needsSupervisor ? 'Supervisor' : t.needsHr ? 'HR' : 'No approval',
      t.noticeDays ? `${t.noticeDays} days' notice` : null,
      t.documentAfterDays === 0 ? 'document needed' : t.documentAfterDays ? `document after ${t.documentAfterDays} days` : null,
      t.maxCarryOverDays ? `carry over ${t.maxCarryOverDays}` : null,
    ]
      .filter(Boolean)
      .join(' · ');

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div>
          <CardTitle className="text-base">Leave types</CardTitle>
          <CardDescription>Entitlements and rules. Defaults follow common practice and the Employment Act; change them to KCU policy.</CardDescription>
        </div>
        <Button size="sm" variant="outline" onClick={() => setEditing('new')}>
          <Plus className="mr-1 h-4 w-4" /> Add
        </Button>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Leave</TableHead>
                <TableHead>Days a year</TableHead>
                <TableHead>Rules</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {types == null ? (
                <TableRow>
                  <TableCell colSpan={4} className="py-6 text-center text-gray-500">
                    Loading…
                  </TableCell>
                </TableRow>
              ) : (
                types.map((t) => (
                  <TableRow key={t.id} className={t.isActive ? '' : 'opacity-60'}>
                    <TableCell>
                      <p className="font-medium">
                        {t.name} {!t.isActive && <Badge variant="outline">Off</Badge>} {!t.isPaid && <Badge variant="outline">Unpaid</Badge>}
                      </p>
                      {(t.eligibleGender || t.eligibleCategories) && (
                        <p className="text-xs text-gray-500">{[t.eligibleGender, t.eligibleCategories?.split(',').join(' or ')].filter(Boolean).join(', ')} staff</p>
                      )}
                    </TableCell>
                    <TableCell>{t.daysPerYear ?? 'No limit'}{t.dayCount === 'CalendarDays' && t.daysPerYear != null ? ' (calendar)' : ''}</TableCell>
                    <TableCell className="text-sm text-gray-600">{rule(t)}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" onClick={() => setEditing(t)} aria-label={`Edit ${t.name}`}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
      <TypeDialog type={editing} onClose={() => setEditing(null)} onSaved={load} />
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------

function Holidays() {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [holidays, setHolidays] = useState<PublicHoliday[] | null>(null);
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const load = useCallback(() => {
    hrLeaveService
      .holidays(year)
      .then(setHolidays)
      .catch(() => setHolidays([]));
  }, [year]);
  useEffect(load, [load]);

  async function add() {
    try {
      await hrLeaveService.addHoliday({ date, name: name.trim() });
      toast.success(`${name.trim()} added`);
      const addedYear = Number(date.slice(0, 4));
      setDate('');
      setName('');
      // Show the year the holiday was added to, so it doesn't seem to vanish.
      if (addedYear !== year) setYear(addedYear);
      else load();
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not add'));
    }
  }

  async function remove(h: PublicHoliday) {
    if (!window.confirm(`Remove ${h.name}?`)) return;
    try {
      await hrLeaveService.deleteHoliday(h.id);
      load();
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not remove'));
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div>
          <CardTitle className="text-base">Public holidays</CardTitle>
          <CardDescription>Not counted as leave days. Add Eid dates when they are announced.</CardDescription>
        </div>
        <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
          <SelectTrigger className="w-28">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {[...new Set([thisYear - 1, thisYear, thisYear + 1, year])].sort().map((y) => (
              <SelectItem key={y} value={String(y)}>
                {y}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent className="space-y-3">
        {holidays == null ? (
          <p className="text-sm text-gray-500">Loading…</p>
        ) : holidays.length === 0 ? (
          <p className="text-sm text-gray-500">No holidays entered for {year}.</p>
        ) : (
          <ul className="divide-y rounded border text-sm">
            {holidays.map((h) => (
              <li key={h.id} className="flex items-center justify-between px-3 py-1.5">
                <span>
                  <span className="inline-block w-32 text-gray-500">{formatDay(h.date)}</span> {h.name}
                </span>
                <Button variant="ghost" size="sm" onClick={() => void remove(h)} aria-label={`Remove ${h.name}`}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap items-end gap-2">
          <Input type="date" className="w-44" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Holiday date" />
          <Input className="min-w-48 flex-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="Name, e.g. Eid al-Fitr" />
          <Button onClick={add} disabled={!date || name.trim().length < 2}>
            Add
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------

/** Days already taken this leave year, uploaded once when KCU starts using the system. */
function OpeningBalances() {
  const [types, setTypes] = useState<LeaveType[]>([]);
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [rows, setRows] = useState<Array<{ staffNumber: string; daysTaken: number }> | null>(null);
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<OpeningBalanceResult | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    hrLeaveService
      .types()
      .then((t) => {
        const limited = t.filter((x) => x.daysPerYear != null);
        setTypes(limited);
        setLeaveTypeId(limited.find((x) => x.code === 'ANNUAL')?.id ?? limited[0]?.id ?? '');
      })
      .catch(() => setTypes([]));
  }, []);

  const typeName = types.find((t) => t.id === leaveTypeId)?.name ?? 'Leave';

  async function downloadTemplate() {
    try {
      const staff = await hrLeaveService.openingBalanceTemplate();
      const sheet = XLSX.utils.aoa_to_sheet([
        ['Staff number', 'Name', 'Category', 'Days already taken'],
        ...staff.map((s) => [s.staffNumber, s.name, s.staffCategory ?? '', '']),
      ]);
      sheet['!cols'] = [{ wch: 16 }, { wch: 30 }, { wch: 16 }, { wch: 20 }];
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, sheet, 'Opening balances');
      const out = XLSX.write(book, { bookType: 'xlsx', type: 'array' });
      saveAs(new Blob([out], { type: 'application/octet-stream' }), `Opening_balances_${typeName.replace(/\W+/g, '_')}.xlsx`);
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not build the template'));
    }
  }

  async function readFile(file: File | undefined) {
    setPreview(null);
    setRows(null);
    if (!file) return;
    setFileName(file.name);
    try {
      const book = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      const data = XLSX.utils.sheet_to_json<unknown[]>(book.Sheets[book.SheetNames[0]], { header: 1, blankrows: false });
      const parsed = data
        .slice(1)
        .map((r) => ({ staffNumber: String(r[0] ?? '').trim(), raw: r[3] }))
        .filter((r) => r.staffNumber && r.raw !== undefined && r.raw !== null && String(r.raw).trim() !== '')
        .map((r) => {
          const n = Number(String(r.raw).trim());
          // Anything that is not a number is sent as -1 so the check reports it.
          return { staffNumber: r.staffNumber, daysTaken: Number.isFinite(n) ? n : -1 };
        });
      if (!parsed.length) {
        toast.error('No rows with "Days already taken" filled in were found. Use the downloaded list and fill column D.');
        return;
      }
      setRows(parsed);
      setBusy(true);
      setPreview(await hrLeaveService.importOpeningBalances({ leaveTypeId, dryRun: true, rows: parsed }));
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not read the file'));
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!rows || !preview) return;
    const good = new Set(preview.results.filter((r) => r.status === 'ok').map((r) => r.staffNumber.toLowerCase()));
    const toSave = rows.filter((r) => good.has(r.staffNumber.toLowerCase()));
    setBusy(true);
    try {
      const saved = await hrLeaveService.importOpeningBalances({ leaveTypeId, dryRun: false, rows: toSave });
      toast.success(`Opening balances saved for ${saved.ok} staff.`);
      setPreview(saved);
      setRows(null);
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not save'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Opening balances</CardTitle>
        <CardDescription>
          When KCU starts using the system: download the staff list, fill in the days each person has already taken this leave year, and upload it.
          You see a check before anything is saved. Uploading a corrected file replaces the earlier figures.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] space-y-1">
            <Label className="text-sm">Leave type</Label>
            <Select
              value={leaveTypeId}
              onValueChange={(v) => {
                setLeaveTypeId(v);
                setPreview(null);
                setRows(null);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {types.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button variant="outline" onClick={() => void downloadTemplate()}>
            <Download className="mr-2 h-4 w-4" /> 1. Download staff list
          </Button>
          <Button variant="outline" asChild disabled={!leaveTypeId || busy}>
            <label className="cursor-pointer">
              <Upload className="mr-2 h-4 w-4" /> 2. Upload filled file
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  void readFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </Button>
          {busy && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
        </div>
        {preview && (
          <div className="space-y-2">
            <p className="text-sm">
              {preview.dryRun ? `Check of ${fileName} for ${preview.leaveTypeName} (${preview.periodYear}): ` : `Saved for ${preview.leaveTypeName} (${preview.periodYear}): `}
              <span className="font-medium text-green-700">{preview.ok} ready</span>
              {preview.errors > 0 && <span className="font-medium text-red-700"> · {preview.errors} with problems (not saved)</span>}
            </p>
            <div className="max-h-72 overflow-auto rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Row</TableHead>
                    <TableHead>Staff</TableHead>
                    <TableHead className="text-right">Days taken</TableHead>
                    <TableHead className="text-right">Left after</TableHead>
                    <TableHead>Result</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...preview.results]
                    .sort((a, b) => (a.status === b.status ? a.row - b.row : a.status === 'error' ? -1 : 1))
                    .map((r) => (
                      <TableRow key={`${r.row}-${r.staffNumber}`}>
                        <TableCell>{r.row}</TableCell>
                        <TableCell>
                          {r.name ?? '—'}
                          <span className="block text-xs text-muted-foreground">{r.staffNumber}</span>
                        </TableCell>
                        <TableCell className="text-right">{r.daysTaken < 0 ? '?' : r.daysTaken}</TableCell>
                        <TableCell className="text-right">{r.availableAfter ?? '—'}</TableCell>
                        <TableCell className={r.status === 'error' ? 'text-red-700' : 'text-green-700'}>{r.message}</TableCell>
                      </TableRow>
                    ))}
                </TableBody>
              </Table>
            </div>
            {preview.dryRun && preview.ok > 0 && (
              <Button onClick={() => void save()} disabled={busy}>
                {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save {preview.ok} opening balance{preview.ok === 1 ? '' : 's'}
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------

function AdjustBalance() {
  const [staffId, setStaffId] = useState<string | undefined>();
  const [types, setTypes] = useState<LeaveType[]>([]);
  const [leaveTypeId, setLeaveTypeId] = useState('');
  const [days, setDays] = useState('');
  const [reason, setReason] = useState('');
  const [result, setResult] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    hrLeaveService
      .types()
      .then((t) => {
        const limited = t.filter((x) => x.daysPerYear != null);
        setTypes(limited);
        setLeaveTypeId(limited.find((x) => x.code === 'ANNUAL')?.id ?? limited[0]?.id ?? '');
      })
      .catch(() => setTypes([]));
  }, []);

  const value = Number(days);
  const valid = Boolean(staffId && leaveTypeId && days !== '' && value !== 0 && Number.isInteger(value * 2) && reason.trim().length >= 3);

  async function save() {
    if (!staffId) return;
    setSaving(true);
    try {
      const r = (await hrLeaveService.adjustBalance({ staffId, leaveTypeId, days: value, reason: reason.trim() })) as { available: number };
      setResult(`Saved. They now have ${r.available} days available.`);
      setDays('');
      setReason('');
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not adjust'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Adjust a balance</CardTitle>
        <CardDescription>Add days (for example time off in lieu) or take days away. The reason is kept in the history.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1 sm:col-span-2">
          <Label className="text-sm">Staff member</Label>
          <StaffPicker value={staffId} onChange={(id) => { setStaffId(id); setResult(null); }} />
        </div>
        <div className="space-y-1">
          <Label className="text-sm">Leave type</Label>
          <Select value={leaveTypeId} onValueChange={setLeaveTypeId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {types.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-sm">Days (use − to remove)</Label>
          <Input type="number" step="0.5" value={days} onChange={(e) => setDays(e.target.value)} placeholder="e.g. 2 or -1.5" />
        </div>
        <div className="space-y-1 sm:col-span-2">
          <Label className="text-sm">Reason</Label>
          <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Worked on graduation day" />
        </div>
        <div className="flex items-center gap-3 sm:col-span-2">
          <Button onClick={save} disabled={!valid || saving}>
            Save adjustment
          </Button>
          {result && <span className="text-sm text-green-700">{result}</span>}
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------------------------------------------------------------------------------------
// Academic calendar
// ---------------------------------------------------------------------------------------------

/** Leave and resignations for academic staff follow the semester: exams, teaching weeks, recess. */
function AcademicCalendar({ canEdit }: { canEdit: boolean }) {
  const [settings, setSettings] = useState<AcademicHrSettings | null>(null);
  const [types, setTypes] = useState<LeaveType[]>([]);
  const [terms, setTerms] = useState<AcademicTermRow[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    Promise.all([hrAcademicService.settings(), hrLeaveService.types(true), hrAcademicService.terms()])
      .then(([s, t, terms]) => {
        setSettings(s);
        setTypes(t);
        setTerms(terms);
      })
      .catch((e) => setError(getApiErrorMessage(e, 'Could not load the academic calendar rules')));
  }, []);
  useEffect(load, [load]);

  if (error) {
    return (
      <Card>
        <CardContent className="flex items-center justify-between gap-2 py-4 text-sm text-red-600">
          {error}
          <Button size="sm" variant="outline" onClick={load}>
            Try again
          </Button>
        </CardContent>
      </Card>
    );
  }
  if (!settings) {
    return (
      <Card>
        <CardContent className="py-6 text-center text-sm text-gray-500">Loading academic calendar rules…</CardContent>
      </Card>
    );
  }

  const leave = settings.leave;
  const setLeave = (patch: Partial<typeof leave>) => setSettings({ ...settings, leave: { ...leave, ...patch } });
  const toggle = (list: string[], value: string, on: boolean) => (on ? [...new Set([...list, value])] : list.filter((v) => v !== value));

  const save = async () => {
    setSaving(true);
    try {
      setSettings(await hrAcademicService.updateSettings({ leave: settings.leave, exit: settings.exit }));
      toast.success('Academic calendar rules saved');
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not save'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Academic calendar</CardTitle>
        <CardDescription>
          Lecturers usually take annual leave in the recess and leave KCU at the end of a semester. These rules apply to the staff categories you choose.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-sm">During exams</Label>
            <Select value={leave.examPeriod} disabled={!canEdit} onValueChange={(v) => setLeave({ examPeriod: v as typeof leave.examPeriod })}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="block">Block the leave (HR can still record it)</SelectItem>
                <SelectItem value="warn">Warn only</SelectItem>
                <SelectItem value="allow">No check</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-sm">During teaching weeks</Label>
            <Select value={leave.teachingWeeks} disabled={!canEdit} onValueChange={(v) => setLeave({ teachingWeeks: v as typeof leave.teachingWeeks })}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="warn">Warn and point to the recess</SelectItem>
                <SelectItem value="allow">No check</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <NumberField
            label="Exam weeks when no dates are set (days)"
            value={leave.defaultExamDays}
            hint="Counted back from the semester end."
            onChange={(v) => setLeave({ defaultExamDays: Math.min(60, Math.max(1, Math.round(v ?? 14))) })}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <p className="text-sm font-medium">Staff it applies to</p>
            {STAFF_CATEGORIES.map((c) => (
              <label key={c} className="flex items-center gap-2 text-sm">
                <Checkbox
                  disabled={!canEdit}
                  checked={leave.categories.includes(c)}
                  onCheckedChange={(on) => {
                    const categories = toggle(leave.categories, c, on === true);
                    setSettings({ ...settings, leave: { ...leave, categories }, exit: { ...settings.exit, categories } });
                  }}
                />
                {c}
              </label>
            ))}
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Leave types checked</p>
            {types
              .filter((t) => t.isActive)
              .map((t) => (
                <label key={t.id} className="flex items-center gap-2 text-sm">
                  <Checkbox disabled={!canEdit} checked={leave.typeCodes.includes(t.code)} onCheckedChange={(on) => setLeave({ typeCodes: toggle(leave.typeCodes, t.code, on === true) })} />
                  {t.name}
                </label>
              ))}
          </div>
        </div>
        <ToggleField
          label="Suggest the end of the semester as the last day when lecturers resign"
          checked={settings.exit.semesterEnd}
          onChange={(v) => canEdit && setSettings({ ...settings, exit: { ...settings.exit, semesterEnd: v } })}
        />
        {canEdit && (
          <Button onClick={() => void save()} disabled={saving || leave.categories.length === 0}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save rules
          </Button>
        )}

        <div className="space-y-2 border-t pt-4">
          <p className="text-sm font-medium">Exam weeks</p>
          <p className="text-xs text-gray-500">Set them from the examination timetable. Until then the last {leave.defaultExamDays} days of each semester are treated as exams.</p>
          {terms === null ? null : terms.length === 0 ? (
            <p className="rounded-md border border-dashed p-3 text-center text-sm text-gray-500">No current or upcoming semesters. Academic Affairs adds them.</p>
          ) : (
            terms.map((t) => <ExamWeekRow key={t.id} term={t} canEdit={canEdit} onSaved={(row) => setTerms((list) => (list ?? []).map((x) => (x.id === row.id ? row : x)))} />)
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function ExamWeekRow({ term, canEdit, onSaved }: { term: AcademicTermRow; canEdit: boolean; onSaved: (row: AcademicTermRow) => void }) {
  const [from, setFrom] = useState(term.examDatesSet ? term.examFrom : '');
  const [to, setTo] = useState(term.examDatesSet ? term.examTo : '');
  const [saving, setSaving] = useState(false);
  const changed = from !== (term.examDatesSet ? term.examFrom : '') || to !== (term.examDatesSet ? term.examTo : '');
  const save = async () => {
    setSaving(true);
    try {
      onSaved(await hrAcademicService.setExamDates(term.id, { examStartDate: from || null, examEndDate: to || null }));
      toast.success(`Exam weeks saved for ${term.name}`);
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not save'));
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="flex flex-col gap-2 rounded-md border p-3 text-sm sm:flex-row sm:items-end">
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {term.name} {term.status === 'Active' && <Badge variant="secondary">Current</Badge>}
        </p>
        <p className="text-xs text-gray-500">
          {formatDay(term.startDate)} – {formatDay(term.endDate)}
          {!term.examDatesSet && ` · exams assumed ${formatDay(term.examFrom)} – ${formatDay(term.examTo)}`}
        </p>
      </div>
      {canEdit ? (
        <>
          <div className="space-y-1">
            <Label className="text-xs" htmlFor={`ex-from-${term.id}`}>Exams from</Label>
            <Input id={`ex-from-${term.id}`} type="date" min={term.startDate} max={term.endDate} value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs" htmlFor={`ex-to-${term.id}`}>to</Label>
            <Input id={`ex-to-${term.id}`} type="date" min={from || term.startDate} value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <Button size="sm" variant="outline" onClick={() => void save()} disabled={saving || !changed || Boolean(from) !== Boolean(to)}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </>
      ) : (
        term.examDatesSet && <p className="text-sm">{formatDay(term.examFrom)} – {formatDay(term.examTo)}</p>
      )}
    </div>
  );
}

export default function HrLeaveSettingsPage() {
  const { can } = usePermissions();
  const canEditCalendar = can('hr.leave_manage') || can('hr.write') || can('staff.write');
  return (
    <HrPageShell
      title="Leave settings"
      description="Leave types, the leave year, public holidays and balance adjustments"
      actions={
        <Button variant="outline" asChild>
          <Link to="/hr/leave">
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to leave
          </Link>
        </Button>
      }
    >
      <YearAndWeek />
      <LeaveTypes />
      <AcademicCalendar canEdit={canEditCalendar} />
      <Holidays />
      <OpeningBalances />
      <AdjustBalance />
    </HrPageShell>
  );
}
