import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { CalendarClock, ClipboardList, Download, Inbox, Plus, Search, Trash2, UserMinus } from 'lucide-react';
import { toast } from 'sonner';
import { HrPageShell } from '@/components/hr/HrPageShell';
import { StaffSearchPicker } from '@/components/hr/appraisal/StaffSearchPicker';
import { ExitSheet } from '@/components/hr/exit/ExitDetail';
import { ExitStatusBadge, RecordExitDialog } from '@/components/hr/exit/ExitDialogs';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { usePermissions } from '@/contexts/AuthContext';
import { useDebounced } from '@/hooks/useDebounced';
import { getApiErrorMessage } from '@/lib/api';
import { formatDay } from '@/components/hr/leave/LeaveShared';
import { hrReportsService } from '@/services/hr-reports.service';
import {
  EXIT_TYPE_OPTIONS,
  hrStaffExitService,
  type ClearanceItem,
  type ExitListStatus,
  type ExitSettings,
  type ExitSummary,
  type ExitTaskOwner,
  type ExitType,
  type StaffExit,
} from '@/services/hr-staff-exit.service';

const STATUS_OPTIONS: Array<{ value: ExitListStatus; label: string }> = [
  { value: 'open', label: 'In progress' },
  { value: 'Submitted', label: 'Resignations waiting for HR' },
  { value: 'Planned', label: 'Leaving' },
  { value: 'Completed', label: 'Left' },
  { value: 'all', label: 'All exits' },
  { value: 'Cancelled', label: 'Cancelled' },
  { value: 'Withdrawn', label: 'Withdrawn' },
  { value: 'Reinstated', label: 'Reinstated' },
];

const PAGE_SIZE = 50;

export default function HrExitsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { can } = usePermissions();
  const canEdit = can('staff.write', 'hr.write');

  const [status, setStatus] = useState<ExitListStatus>(() => {
    const fromUrl = searchParams.get('status');
    return STATUS_OPTIONS.some((o) => o.value === fromUrl) ? (fromUrl as ExitListStatus) : 'open';
  });
  const [type, setType] = useState<ExitType | 'all'>('all');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search.trim());
  const [page, setPage] = useState(1);

  const [summary, setSummary] = useState<ExitSummary | null>(null);
  const [items, setItems] = useState<StaffExit[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [viewing, setViewing] = useState<string | null>(() => searchParams.get('exit'));
  const [picking, setPicking] = useState(false);
  const [recording, setRecording] = useState<{ id: string; name: string } | null>(null);

  const load = useCallback(
    async (pageNum = 1) => {
      setLoading(true);
      setError(null);
      try {
        const [list, totals] = await Promise.all([
          hrStaffExitService.list({
            status,
            page: pageNum,
            limit: PAGE_SIZE,
            ...(type !== 'all' ? { type } : {}),
            ...(debouncedSearch ? { search: debouncedSearch } : {}),
          }),
          hrStaffExitService.summary(),
        ]);
        setItems(list.items);
        setTotal(list.total);
        setSummary(totals);
        setPage(pageNum);
      } catch (err) {
        setError(getApiErrorMessage(err, 'Could not load exits'));
      } finally {
        setLoading(false);
      }
    },
    [status, type, debouncedSearch]
  );

  useEffect(() => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set('status', status);
      return next;
    });
    void load(1);
  }, [load, status, setSearchParams]);

  const openExit = (id: string | null) => {
    setViewing(id);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (id) next.set('exit', id);
      else next.delete('exit');
      return next;
    });
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const result = await hrReportsService.downloadExport({ type: 'exits' });
      toast.success(`Downloaded ${result.filename}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Export failed'));
    } finally {
      setExporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const cards = [
    { key: 'Submitted' as const, label: 'Resignations waiting for you', value: summary?.awaitingHr, icon: Inbox, color: 'text-amber-600' },
    { key: 'Planned' as const, label: 'Leaving in the next 30 days', value: summary?.leavingSoon, note: summary ? `${summary.unfinishedClearance} with clearance still open` : '', icon: CalendarClock, color: 'text-blue-600' },
    { key: 'Completed' as const, label: `Left in ${summary?.year ?? 'this year'}`, value: summary?.leftThisYear, icon: UserMinus, color: 'text-gray-600' },
  ];

  const progress = (e: StaffExit) =>
    e.progress.total === 0 ? '—' : e.progress.done === e.progress.total ? 'All done' : `${e.progress.done} of ${e.progress.total} done`;

  return (
    <HrPageShell
      title="Exits"
      description="Resignations to accept, who is leaving and their clearance, and who has left."
      actions={
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void exportCsv()} disabled={exporting}>
            <Download className="mr-2 h-4 w-4" /> {exporting ? 'Exporting…' : 'Export'}
          </Button>
          {canEdit && (
            <Button onClick={() => setPicking(true)}>
              <Plus className="mr-2 h-4 w-4" /> Record leaving
            </Button>
          )}
        </div>
      }
    >
      <div className="grid gap-4 sm:grid-cols-3">
        {cards.map((card) => (
          <button key={card.key} type="button" className="text-left" onClick={() => setStatus(card.key)}>
            <Card className={status === card.key ? 'border-[#015F2B] ring-1 ring-[#015F2B]' : 'hover:border-gray-300'}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-gray-600">{card.label}</CardTitle>
                <card.icon className={`h-5 w-5 ${card.color}`} />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{card.value ?? '—'}</div>
                {card.note && <p className="text-xs text-gray-500">{card.note}</p>}
              </CardContent>
            </Card>
          </button>
        ))}
      </div>

      <Card>
        <CardHeader className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input className="pl-9" placeholder="Search by name or staff number…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Select value={status} onValueChange={(v) => setStatus(v as ExitListStatus)}>
              <SelectTrigger className="w-full" aria-label="Status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUS_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={type} onValueChange={(v) => setType(v as ExitType | 'all')}>
              <SelectTrigger className="w-full" aria-label="Exit type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All reasons</SelectItem>
                {EXIT_TYPE_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {error ? (
            <div className="flex items-center justify-between gap-2 p-6 text-sm text-red-700">
              {error}
              <Button size="sm" variant="outline" onClick={() => void load(page)}>
                Try again
              </Button>
            </div>
          ) : loading ? (
            <div className="p-6 text-sm text-gray-500">Loading exits…</div>
          ) : items.length === 0 ? (
            <div className="p-6 text-sm text-gray-500">
              {status === 'open' ? 'Nobody is leaving at the moment.' : status === 'Submitted' ? 'No resignations are waiting for you.' : 'No exits match these filters.'}
            </div>
          ) : (
            <>
              <ul className="divide-y sm:hidden">
                {items.map((e) => (
                  <li key={e.id}>
                    <button type="button" className="w-full space-y-1 p-4 text-left" onClick={() => openExit(e.id)}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-medium text-[#015F2B]">{e.staff.name}</p>
                          <p className="text-xs text-gray-500">
                            {e.staff.staffNumber} · {e.staff.jobTitle}
                          </p>
                        </div>
                        <ExitStatusBadge status={e.status} daysLeft={e.daysLeft} />
                      </div>
                      <p className="text-sm text-gray-600">
                        {e.typeLabel} · last day {formatDay(e.lastDay)} · clearance {progress(e).toLowerCase()}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="hidden sm:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Reason</TableHead>
                      <TableHead>Last working day</TableHead>
                      <TableHead>Clearance</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((e) => (
                      <TableRow key={e.id}>
                        <TableCell>
                          <button type="button" className="text-left font-medium hover:text-[#015F2B] hover:underline" onClick={() => openExit(e.id)}>
                            {e.staff.name}
                          </button>
                          <div className="font-mono text-xs text-gray-500">{e.staff.staffNumber}</div>
                        </TableCell>
                        <TableCell>
                          <div>{e.typeLabel}</div>
                          {e.reason && <div className="max-w-[16rem] truncate text-xs text-gray-500">{e.reason}</div>}
                        </TableCell>
                        <TableCell className="text-sm">{formatDay(e.lastDay)}</TableCell>
                        <TableCell className="text-sm">{progress(e)}</TableCell>
                        <TableCell>
                          <ExitStatusBadge status={e.status} daysLeft={e.daysLeft} />
                        </TableCell>
                        <TableCell className="text-right">
                          <Button size="sm" variant={e.status === 'Submitted' && canEdit ? 'default' : 'outline'} onClick={() => openExit(e.id)}>
                            {e.status === 'Submitted' && canEdit ? 'Review' : 'Open'}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {total > PAGE_SIZE && (
                <div className="flex items-center justify-between border-t px-4 py-2">
                  <span className="text-sm text-muted-foreground">{total} total</span>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => void load(page - 1)}>
                      Previous
                    </Button>
                    <span className="text-sm">
                      Page {page} of {totalPages}
                    </span>
                    <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => void load(page + 1)}>
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <ExitSettingsCard canEdit={canEdit} />

      <ExitSheet exitId={viewing} onOpenChange={(open) => !open && openExit(null)} onChanged={() => void load(page)} />
      <Dialog open={picking} onOpenChange={setPicking}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Record leaving</DialogTitle>
            <DialogDescription>Who is leaving? Staff who resign themselves appear here on their own.</DialogDescription>
          </DialogHeader>
          <StaffSearchPicker
            status={null}
            onPick={(s) => {
              setPicking(false);
              setRecording({ id: s.id, name: `${s.firstName} ${s.lastName}` });
            }}
          />
        </DialogContent>
      </Dialog>
      {recording && (
        <RecordExitDialog
          open
          onOpenChange={(o) => !o && setRecording(null)}
          staffId={recording.id}
          staffName={recording.name}
          onSaved={(exit) => {
            void load(1);
            openExit(exit.id);
          }}
        />
      )}
    </HrPageShell>
  );
}

const OWNER_OPTIONS: Array<{ value: ExitTaskOwner; label: string }> = [
  { value: 'Supervisor', label: 'Supervisor' },
  { value: 'Office', label: 'An office' },
  { value: 'HR', label: 'HR' },
];

/** The clearance list and notice periods, editable by HR. */
function ExitSettingsCard({ canEdit }: { canEdit: boolean }) {
  const [settings, setSettings] = useState<ExitSettings | null>(null);
  const [items, setItems] = useState<ClearanceItem[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    hrStaffExitService
      .settings()
      .then((s) => {
        setSettings(s);
        setItems(s.clearanceItems);
      })
      .catch(() => setSettings(null));
  }, []);

  const update = (index: number, patch: Partial<ClearanceItem>) => setItems((list) => list.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  const valid = items.length > 0 && items.every((i) => i.title.trim().length >= 3 && (i.owner !== 'Office' || (i.officeName ?? '').trim().length > 0));
  const changed = settings ? JSON.stringify(items) !== JSON.stringify(settings.clearanceItems) : false;

  const save = async () => {
    setSaving(true);
    try {
      const saved = await hrStaffExitService.saveSettings({
        clearanceItems: items.map((i) => ({ ...i, title: i.title.trim(), officeName: i.owner === 'Office' ? (i.officeName ?? '').trim() : null })),
      });
      setSettings(saved);
      setItems(saved.clearanceItems);
      toast.success('Clearance list saved. It applies to exits recorded from now on.');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not save'));
    } finally {
      setSaving(false);
    }
  };

  if (!settings) return null;
  const bands = [...settings.notice.bands].sort((a, b) => a.fromMonths - b.fromMonths);
  const years = (m: number) => (m % 12 === 0 ? `${m / 12} year${m === 12 ? '' : 's'}` : `${m} months`);

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <ClipboardList className="h-4 w-4" /> Clearance list and notice
        </CardTitle>
        <CardDescription>The items every leaver must clear, and who signs each off. Marks are asked only of academic staff.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <ul className="space-y-2">
          {items.map((item, index) => (
            <li key={index} className="grid gap-2 rounded-md border p-2 sm:grid-cols-[2fr_1fr_1fr_auto_auto] sm:items-center">
              <Input aria-label="Item" value={item.title} disabled={!canEdit} onChange={(e) => update(index, { title: e.target.value })} />
              <Select value={item.owner} disabled={!canEdit} onValueChange={(v) => update(index, { owner: v as ExitTaskOwner })}>
                <SelectTrigger className="w-full" aria-label="Signed off by">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {OWNER_OPTIONS.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {item.owner === 'Office' ? (
                <Input aria-label="Office" placeholder="Office, e.g. Finance" value={item.officeName ?? ''} disabled={!canEdit} onChange={(e) => update(index, { officeName: e.target.value })} />
              ) : (
                <span className="hidden sm:block" />
              )}
              <Label className="flex items-center gap-1.5 text-xs font-normal text-gray-600">
                <Checkbox checked={Boolean(item.academicOnly)} disabled={!canEdit} onCheckedChange={(v) => update(index, { academicOnly: v === true })} />
                Academic only
              </Label>
              {canEdit ? (
                <Button variant="ghost" size="sm" className="h-8 w-8 p-0" aria-label={`Remove ${item.title}`} onClick={() => setItems((list) => list.filter((_, i) => i !== index))}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              ) : (
                <span />
              )}
            </li>
          ))}
        </ul>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setItems((list) => [...list, { title: '', owner: 'Office', officeName: '' }])}>
              <Plus className="mr-1 h-4 w-4" /> Add item
            </Button>
            <Button size="sm" disabled={!valid || !changed || saving} onClick={() => void save()}>
              {saving ? 'Saving…' : 'Save list'}
            </Button>
            {changed && (
              <Button variant="ghost" size="sm" onClick={() => setItems(settings.clearanceItems)}>
                Undo changes
              </Button>
            )}
          </div>
        )}
        <div className="rounded-md bg-gray-50 p-3 text-xs text-gray-600">
          <p className="font-medium text-gray-700">Notice expected when someone resigns or is let go</p>
          <p>
            On probation: {settings.notice.probationDays} days.{' '}
            {bands.map((b, i) => `${i === 0 ? 'From' : 'from'} ${years(b.fromMonths)} of service: ${b.days} days`).join('; ')}. Under{' '}
            {bands[0] ? years(bands[0].fromMonths) : '6 months'}: no minimum.
          </p>
          <p className="pt-1">These follow the Uganda Employment Act, 2006 (section 58). Contracts may give more; HR can waive short notice.</p>
        </div>
      </CardContent>
    </Card>
  );
}
