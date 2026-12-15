import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { AlertTriangle, FileSpreadsheet, FileText, Loader2, Paperclip, RefreshCw, Search, Settings2 } from 'lucide-react';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { getApiErrorMessage } from '@/lib/api';
import { UNIVERSITY_NAME } from '@/lib/institution';
import {
  hrAppointmentsService,
  type AppointmentRules,
  type AppointmentSummary,
  type RegisterAppointment,
  type RegisterFilter,
} from '@/services/hr-appointments.service';
import { EndAppointmentDialog, RenewAppointmentDialog, SetTermDialog, formatDay, type TermTarget } from './AppointmentTermDialogs';

const FILTERS: Array<{ value: RegisterFilter; label: string; count?: (s: AppointmentSummary) => number }> = [
  { value: 'attention', label: 'Needs attention', count: (s) => s.needsAttention },
  { value: 'current', label: 'All current', count: (s) => s.active },
  { value: 'EndingSoon', label: 'Ending soon', count: (s) => s.endingSoon },
  { value: 'TermEnded', label: 'Term ended', count: (s) => s.termEnded },
  { value: 'ActingTooLong', label: 'Long acting', count: (s) => s.actingTooLong },
  { value: 'NoEndDate', label: 'No end date' },
  { value: 'Ended', label: 'Past appointments' },
];

function statusBadge(a: RegisterAppointment) {
  const cls =
    !a.isActive
      ? 'bg-gray-100 text-gray-700'
      : a.status === 'TermEnded'
        ? 'bg-red-100 text-red-800'
        : a.status === 'EndingSoon'
          ? 'bg-amber-100 text-amber-800'
          : a.status === 'NoEndDate'
            ? 'bg-slate-100 text-slate-700'
            : a.status === 'Planned'
              ? 'bg-blue-100 text-blue-800'
              : 'bg-green-100 text-green-800';
  return (
    <Badge variant="secondary" className={cls}>
      {a.statusLabel}
      {a.isActive && a.status === 'EndingSoon' && a.daysLeft != null ? ` · ${a.daysLeft} day${a.daysLeft === 1 ? '' : 's'}` : ''}
    </Badge>
  );
}

const money = (n: number | null) => (n == null ? '' : `UGX ${n.toLocaleString('en-GB')}`);

function exportRegister(items: RegisterAppointment[], filterLabel: string) {
  const rows: (string | number)[][] = [
    [UNIVERSITY_NAME],
    ['Administrative appointments'],
    [`${filterLabel} · exported ${new Date().toLocaleDateString('en-GB')}`],
    [],
    ['Name', 'Staff no.', 'Role', 'Unit', 'Head', 'Acting', 'Term no.', 'Start', 'End', 'Status', 'Appointed by', 'Allowance', 'Amount (UGX)', 'Letter on file'],
    ...items.map((a) => [
      a.staffName,
      a.staffNumber ?? '',
      a.title,
      a.unitName,
      a.isHead ? 'Yes' : 'No',
      a.isActing ? 'Yes' : 'No',
      a.termNumber,
      a.startDate ?? '',
      a.endDate ?? '',
      a.statusLabel,
      a.appointedBy ?? '',
      a.allowanceLabel ?? '',
      a.allowanceAmount ?? '',
      a.hasLetter ? 'Yes' : 'No',
    ]),
  ];
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  sheet['!cols'] = [24, 12, 24, 28, 6, 7, 8, 11, 11, 22, 20, 24, 14, 12].map((wch) => ({ wch }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Appointments');
  const out = XLSX.write(book, { bookType: 'xlsx', type: 'array' });
  saveAs(new Blob([out], { type: 'application/octet-stream' }), `Administrative_appointments_${new Date().toISOString().slice(0, 10)}.xlsx`);
}

/** HR's register of administrative appointments: who holds which role, until when, and what needs a decision. */
export function AppointmentsRegister({ canEdit, onChanged }: { canEdit: boolean; onChanged?: () => void }) {
  const [filter, setFilter] = useState<RegisterFilter>('attention');
  const [headsOnly, setHeadsOnly] = useState(false);
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [items, setItems] = useState<RegisterAppointment[]>([]);
  const [rules, setRules] = useState<AppointmentRules | null>(null);
  const [summary, setSummary] = useState<AppointmentSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [renewing, setRenewing] = useState<TermTarget | null>(null);
  const [ending, setEnding] = useState<TermTarget | null>(null);
  const [settingTerm, setSettingTerm] = useState<TermTarget | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [uploadFor, setUploadFor] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const firstLoad = useRef(true);

  useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, s] = await Promise.all([
        hrAppointmentsService.list({ status: filter, headsOnly: headsOnly || undefined, q: query || undefined }),
        hrAppointmentsService.summary(),
      ]);
      // Nothing needs attention on first open: show everything current instead of an empty list.
      if (firstLoad.current && filter === 'attention' && s.needsAttention === 0) {
        firstLoad.current = false;
        setFilter('current');
        return;
      }
      firstLoad.current = false;
      setItems(list.items);
      setRules(list.rules);
      setSummary(s);
      setError('');
    } catch (e) {
      setError(getApiErrorMessage(e, 'Could not load the appointments'));
    } finally {
      setLoading(false);
    }
  }, [filter, headsOnly, query]);

  useEffect(() => {
    void load();
  }, [load]);

  const changed = () => {
    void load();
    onChanged?.();
  };

  const toTarget = (a: RegisterAppointment): TermTarget => ({ ...a });

  const openLetter = async (id: string) => {
    try {
      await hrAppointmentsService.openLetter(id);
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not open the letter'));
    }
  };

  const uploadLetter = async (file: File | undefined) => {
    const id = uploadFor;
    setUploadFor(null);
    if (fileInput.current) fileInput.current.value = '';
    if (!id || !file) return;
    try {
      await hrAppointmentsService.attachLetter(id, file);
      toast.success('Appointment letter attached.');
      void load();
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not attach the letter'));
    }
  };

  const filterLabel = FILTERS.find((f) => f.value === filter)?.label ?? 'Appointments';

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">Appointments &amp; terms</CardTitle>
            <p className="text-sm text-muted-foreground">
              Heads, deans, directors and coordinators: their terms, renewals and appointment letters.
              {rules ? ` Default term ${rules.defaultTermYears} years; reminders ${rules.firstReminderDays} and ${rules.finalReminderDays} days before the end.` : ''}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => exportRegister(items, filterLabel)} disabled={!items.length}>
              <FileSpreadsheet className="mr-2 h-4 w-4" /> Export Excel
            </Button>
            {canEdit && (
              <Button variant="outline" size="sm" onClick={() => setRulesOpen(true)}>
                <Settings2 className="mr-2 h-4 w-4" /> Term rules
              </Button>
            )}
          </div>
        </div>
        {summary && summary.needsAttention > 0 && (
          <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              {summary.needsAttention} appointment{summary.needsAttention === 1 ? ' needs' : 's need'} a decision
              {summary.termEnded ? ` · ${summary.termEnded} term${summary.termEnded === 1 ? '' : 's'} already ended` : ''}
              {summary.endingSoon ? ` · ${summary.endingSoon} ending soon` : ''}
              {summary.actingTooLong ? ` · ${summary.actingTooLong} acting for over ${rules?.actingMaxMonths ?? 12} months` : ''}
              {summary.headsWithoutEndDate ? ` · ${summary.headsWithoutEndDate} head${summary.headsWithoutEndDate === 1 ? '' : 's'} with no end date` : ''}
            </span>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <Button key={f.value} size="sm" variant={filter === f.value ? 'default' : 'outline'} onClick={() => setFilter(f.value)}>
              {f.label}
              {f.count && summary ? ` (${f.count(summary)})` : ''}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input className="pl-8" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, staff no., role or unit" />
          </div>
          <div className="flex items-center gap-2">
            <Switch id="heads-only" checked={headsOnly} onCheckedChange={setHeadsOnly} />
            <Label htmlFor="heads-only">Heads only</Label>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading && !items.length ? (
          <p className="flex items-center gap-2 py-8 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading appointments…
          </p>
        ) : error ? (
          <div className="py-8 text-center">
            <p className="text-sm text-gray-700">{error}</p>
            <Button variant="outline" className="mt-3" onClick={() => void load()}>
              <RefreshCw className="mr-2 h-4 w-4" /> Try again
            </Button>
          </div>
        ) : !items.length ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {filter === 'attention' ? 'Nothing needs a decision right now.' : 'No appointments match.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Person</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Term</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden md:table-cell">Allowance</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>
                      <div className="font-medium">{a.staffName}</div>
                      <div className="text-xs text-muted-foreground">{a.staffNumber}</div>
                    </TableCell>
                    <TableCell>
                      <div>
                        {a.isActing && <Badge variant="outline" className="mr-1">Acting</Badge>}
                        {a.title}
                      </div>
                      <div className="text-xs text-muted-foreground">{a.unitName}</div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-sm">
                      {formatDay(a.startDate)} – {a.endDate ? formatDay(a.endDate) : 'no end date'}
                      <div className="text-xs text-muted-foreground">
                        Term {a.termNumber}
                        {a.appointedBy ? ` · by ${a.appointedBy}` : ''}
                      </div>
                    </TableCell>
                    <TableCell>
                      {statusBadge(a)}
                      {a.actingTooLong && (
                        <div className="mt-1 text-xs text-amber-700">Acting over {rules?.actingMaxMonths ?? 12} months</div>
                      )}
                    </TableCell>
                    <TableCell className="hidden text-sm md:table-cell">
                      {a.allowanceLabel || a.allowanceAmount != null ? (
                        <>
                          <div>{a.allowanceLabel ?? 'Allowance'}</div>
                          <div className="text-xs text-muted-foreground">{money(a.allowanceAmount)}</div>
                        </>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap justify-end gap-1">
                        {a.hasLetter && (
                          <Button size="sm" variant="ghost" onClick={() => void openLetter(a.id)} title="Open appointment letter">
                            <FileText className="h-4 w-4" />
                          </Button>
                        )}
                        {canEdit && a.isActive && (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              title={a.hasLetter ? 'Replace appointment letter' : 'Attach appointment letter'}
                              onClick={() => {
                                setUploadFor(a.id);
                                fileInput.current?.click();
                              }}
                            >
                              <Paperclip className="h-4 w-4" />
                            </Button>
                            {a.endDate ? (
                              <Button size="sm" variant="outline" onClick={() => setRenewing(toTarget(a))}>
                                Renew
                              </Button>
                            ) : (
                              <Button size="sm" variant="outline" onClick={() => setSettingTerm(toTarget(a))}>
                                Set term
                              </Button>
                            )}
                            <Button size="sm" variant="ghost" className="text-red-600" onClick={() => setEnding(toTarget(a))}>
                              End
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
        <input
          ref={fileInput}
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          className="hidden"
          onChange={(e) => void uploadLetter(e.target.files?.[0])}
        />
      </CardContent>

      <RenewAppointmentDialog target={renewing} rules={rules} onOpenChange={(o) => !o && setRenewing(null)} onDone={changed} />
      <SetTermDialog target={settingTerm} rules={rules} onOpenChange={(o) => !o && setSettingTerm(null)} onDone={changed} />
      <EndAppointmentDialog target={ending} onOpenChange={(o) => !o && setEnding(null)} onDone={changed} />
      <TermRulesDialog open={rulesOpen} rules={rules} onOpenChange={setRulesOpen} onSaved={(r) => { setRules(r); void load(); }} />
    </Card>
  );
}

function TermRulesDialog({
  open,
  rules,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  rules: AppointmentRules | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (rules: AppointmentRules) => void;
}) {
  const [form, setForm] = useState<Record<keyof AppointmentRules, string>>({
    defaultTermYears: '3',
    firstReminderDays: '60',
    finalReminderDays: '14',
    actingMaxMonths: '12',
    maxConsecutiveTerms: '2',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open && rules) {
      setForm(Object.fromEntries(Object.entries(rules).map(([k, v]) => [k, String(v)])) as Record<keyof AppointmentRules, string>);
      setError('');
    }
  }, [open, rules]);

  const field = (key: keyof AppointmentRules, label: string, hint: string) => (
    <div className="space-y-1">
      <Label>{label}</Label>
      <Input inputMode="numeric" value={form[key]} onChange={(e) => setForm((p) => ({ ...p, [key]: e.target.value.replace(/\D/g, '') }))} />
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );

  const save = async () => {
    const values = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, Number(v)])) as AppointmentRules;
    if (values.finalReminderDays >= values.firstReminderDays) return setError('The final reminder must be fewer days before the end than the first one.');
    setSaving(true);
    try {
      const saved = await hrAppointmentsService.saveRules(values);
      toast.success('Term rules saved.');
      onSaved(saved);
      onOpenChange(false);
    } catch (e) {
      setError(getApiErrorMessage(e, 'Could not save the rules'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Term rules</DialogTitle>
          <DialogDescription>Defaults used for administrative appointments. Change them to match KCU's policy.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 sm:grid-cols-2">
          {field('defaultTermYears', 'Term length (years)', 'Pre-filled on new appointments and renewals.')}
          {field('maxConsecutiveTerms', 'Consecutive terms allowed', '0 = no limit. Going beyond needs a reason.')}
          {field('firstReminderDays', 'First reminder (days before end)', 'HR and the holder are told.')}
          {field('finalReminderDays', 'Final reminder (days before end)', 'Must be fewer days than the first.')}
          {field('actingMaxMonths', 'Flag acting roles after (months)', 'HR is asked to confirm a substantive appointment.')}
        </div>
        {error && <p className="text-sm font-medium text-destructive">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
