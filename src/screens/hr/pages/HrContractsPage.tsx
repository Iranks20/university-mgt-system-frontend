import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';
import { AlertTriangle, CheckCircle2, Download, FileX, MoreHorizontal, RefreshCw, Search, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { HrPageShell } from '@/components/hr/HrPageShell';
import { StaffProfileSheet } from '@/components/hr/staff/StaffProfileSheet';
import { ContractStatusBadge, EndContractDialog, RenewContractDialog, contractPeriod } from '@/components/hr/staff/StaffFileDialogs';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { usePermissions } from '@/contexts/AuthContext';
import { useDebounced } from '@/hooks/useDebounced';
import { getApiErrorMessage } from '@/lib/api';
import { formatDay } from '@/components/hr/leave/LeaveShared';
import { hrReportsService } from '@/services/hr-reports.service';
import { hrAcademicService } from '@/services/hr-academic.service';
import {
  CONTRACT_TYPE_OPTIONS,
  hrStaffFileService,
  type ContractListItem,
  type ContractListStatus,
  type ContractSummary,
  type ContractType,
  type StaffContract,
} from '@/services/hr-staff-file.service';

const STATUS_OPTIONS: Array<{ value: ContractListStatus; label: string }> = [
  { value: 'all', label: 'All contracts' },
  { value: 'Active', label: 'Current' },
  { value: 'EndingSoon', label: 'Ending soon' },
  { value: 'Planned', label: 'Starting later' },
  { value: 'Ended', label: 'Ended' },
  { value: 'None', label: 'Staff without a current contract' },
];

const PAGE_SIZE = 50;

export default function HrContractsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { can } = usePermissions();
  const canEdit = can('staff.write', 'hr.write');

  const [status, setStatus] = useState<ContractListStatus>(() => {
    const fromUrl = searchParams.get('status');
    return STATUS_OPTIONS.some((o) => o.value === fromUrl) ? (fromUrl as ContractListStatus) : 'EndingSoon';
  });
  const [type, setType] = useState<ContractType | 'all'>('all');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounced(search.trim());
  const [page, setPage] = useState(1);

  const [summary, setSummary] = useState<ContractSummary | null>(null);
  const [items, setItems] = useState<ContractListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const [viewing, setViewing] = useState<{ staffId: string; tab: string } | null>(() => {
    const staff = searchParams.get('staff');
    return staff ? { staffId: staff, tab: 'contracts' } : null;
  });
  const [renewing, setRenewing] = useState<StaffContract | null>(null);
  const [ending, setEnding] = useState<StaffContract | null>(null);

  const load = useCallback(
    async (pageNum = 1) => {
      setLoading(true);
      setError(null);
      try {
        const [list, totals] = await Promise.all([
          hrStaffFileService.listContracts({
            status,
            page: pageNum,
            limit: PAGE_SIZE,
            ...(type !== 'all' && status !== 'None' ? { type } : {}),
            ...(debouncedSearch ? { search: debouncedSearch } : {}),
          }),
          hrStaffFileService.contractSummary(),
        ]);
        setItems(list.items);
        setTotal(list.total);
        setSummary(totals);
        setPage(pageNum);
      } catch (err) {
        setError(getApiErrorMessage(err, 'Could not load contracts'));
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

  const openFile = (staffId: string | null, tab = 'contracts') => {
    setViewing(staffId ? { staffId, tab } : null);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (staffId) next.set('staff', staffId);
      else next.delete('staff');
      return next;
    });
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      const result = await hrReportsService.downloadExport({
        type: 'contracts',
        withinDays: status === 'EndingSoon' ? summary?.endingSoonDays ?? 90 : undefined,
      });
      toast.success(`Downloaded ${result.filename}`);
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Export failed'));
    } finally {
      setExporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const days = summary?.endingSoonDays ?? 90;
  const cards = [
    {
      key: 'EndingSoon' as const,
      label: `Ending in the next ${days} days`,
      value: summary?.endingSoon,
      note: summary ? `${summary.endingSoonNotRenewed} not renewed yet` : '',
      icon: AlertTriangle,
      color: 'text-amber-600',
    },
    { key: 'Active' as const, label: 'Current contracts', value: summary?.active, note: '', icon: CheckCircle2, color: 'text-green-600' },
    { key: 'None' as const, label: 'Staff without a current contract', value: summary?.withoutContract, note: '', icon: FileX, color: 'text-red-600' },
  ];

  const actions = (item: ContractListItem) => {
    const c = item.contract;
    const canRenew = c && canEdit && Boolean(c.endDate) && !c.endedOn && !c.renewedById;
    const canEnd = c && canEdit && c.status !== 'Ended' && !c.renewedById;
    if (!c) {
      return (
        <Button size="sm" variant="outline" onClick={() => openFile(item.staff.id)}>
          {canEdit ? 'Add contract' : 'Open file'}
        </Button>
      );
    }
    return (
      <div className="flex items-center justify-end gap-1">
        {canRenew && c.status === 'EndingSoon' && (
          <Button size="sm" variant="outline" onClick={() => setRenewing(c)}>
            <RefreshCw className="mr-1 h-4 w-4" /> Renew
          </Button>
        )}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="h-8 w-8 p-0" aria-label={`Actions for ${item.staff.name}`}>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => openFile(item.staff.id)}>Open employee file</DropdownMenuItem>
            {canRenew && c.status !== 'EndingSoon' && (
              <DropdownMenuItem onClick={() => setRenewing(c)}>
                <RefreshCw className="mr-2 h-4 w-4" /> Renew
              </DropdownMenuItem>
            )}
            {canEnd && (
              <DropdownMenuItem onClick={() => setEnding(c)}>
                <XCircle className="mr-2 h-4 w-4" /> End early
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  };

  return (
    <HrPageShell
      title="Contracts"
      description="Who is on which contract, what ends soon and who has none. Renew or end a contract here."
      actions={
        <Button variant="outline" onClick={() => void exportCsv()} disabled={exporting}>
          <Download className="mr-2 h-4 w-4" /> {exporting ? 'Exporting…' : status === 'EndingSoon' ? 'Export ending soon' : 'Export all'}
        </Button>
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
            <Select value={status} onValueChange={(v) => setStatus(v as ContractListStatus)}>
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
            <Select value={type} onValueChange={(v) => setType(v as ContractType | 'all')} disabled={status === 'None'}>
              <SelectTrigger className="w-full" aria-label="Contract type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                {CONTRACT_TYPE_OPTIONS.map((o) => (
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
            <div className="p-6 text-sm text-gray-500">Loading contracts…</div>
          ) : items.length === 0 ? (
            <div className="p-6 text-sm text-gray-500">
              {status === 'EndingSoon'
                ? `No contracts end in the next ${days} days.`
                : status === 'None'
                  ? 'Everyone active has a current contract.'
                  : 'No contracts match these filters.'}
            </div>
          ) : (
            <>
              <ul className="divide-y sm:hidden">
                {items.map((item) => (
                  <li key={item.contract?.id ?? item.staff.id} className="space-y-1 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <button type="button" className="min-w-0 text-left" onClick={() => openFile(item.staff.id)}>
                        <p className="font-medium text-[#015F2B]">{item.staff.name}</p>
                        <p className="text-xs text-gray-500">
                          {item.staff.staffNumber} · {item.contract?.jobTitle ?? item.staff.jobTitle}
                        </p>
                      </button>
                      {item.contract ? <ContractStatusBadge status={item.contract.status} daysLeft={item.contract.daysLeft} /> : null}
                    </div>
                    <p className="text-sm text-gray-600">
                      {item.contract
                        ? `${item.contract.typeLabel} · ${contractPeriod(item.contract)}`
                        : `No current contract${item.staff.hireDate ? ` · hired ${formatDay(item.staff.hireDate)}` : ''}`}
                    </p>
                    <div className="flex justify-end">{actions(item)}</div>
                  </li>
                ))}
              </ul>
              <div className="hidden sm:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Contract</TableHead>
                      <TableHead>Period</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => (
                      <TableRow key={item.contract?.id ?? item.staff.id}>
                        <TableCell>
                          <button type="button" className="text-left font-medium hover:text-[#015F2B] hover:underline" onClick={() => openFile(item.staff.id)}>
                            {item.staff.name}
                          </button>
                          <div className="font-mono text-xs text-gray-500">{item.staff.staffNumber}</div>
                        </TableCell>
                        <TableCell>
                          {item.contract ? (
                            <>
                              <div>{item.contract.typeLabel}</div>
                              <div className="text-xs text-gray-500">
                                {item.contract.jobTitle}
                                {item.contract.grade ? ` · ${item.contract.grade}` : ''}
                              </div>
                            </>
                          ) : (
                            <span className="text-gray-500">{item.staff.jobTitle}</span>
                          )}
                        </TableCell>
                        <TableCell className="text-sm">
                          {item.contract ? contractPeriod(item.contract) : item.staff.hireDate ? `Hired ${formatDay(item.staff.hireDate)}` : '—'}
                          {item.contract?.renewedById && <div className="text-xs text-green-700">Renewed</div>}
                          {item.contract?.endedOn && item.contract.endReason && <div className="text-xs text-gray-500">Ended early: {item.contract.endReason}</div>}
                        </TableCell>
                        <TableCell>
                          {item.contract ? (
                            <ContractStatusBadge status={item.contract.status} daysLeft={item.contract.daysLeft} />
                          ) : (
                            <span className="text-sm text-red-700">No contract</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">{actions(item)}</TableCell>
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

      <div className="grid gap-4 lg:grid-cols-2">
        <ReminderSettings canEdit={canEdit} />
        <SalaryScaleSettings canEdit={canEdit} />
      </div>

      <StaffProfileSheet staffId={viewing?.staffId ?? null} initialTab={viewing?.tab} onOpenChange={(open) => !open && openFile(null)} onChanged={() => void load(page)} />
      <RenewContractDialog open={renewing !== null} onOpenChange={(o) => !o && setRenewing(null)} contract={renewing} onSaved={() => void load(page)} />
      <EndContractDialog open={ending !== null} onOpenChange={(o) => !o && setEnding(null)} contract={ending} onSaved={() => void load(page)} />
    </HrPageShell>
  );
}

/** When HR and the supervisor get a reminder before a contract ends. */
function ReminderSettings({ canEdit }: { canEdit: boolean }) {
  const [days, setDays] = useState<number[] | null>(null);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    hrStaffFileService
      .reminderDays()
      .then((res) => {
        setDays(res.days);
        setText(res.days.join(', '));
      })
      .catch(() => setDays([]));
  }, []);

  const parsed = text
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number);
  const valid = parsed.length >= 1 && parsed.length <= 5 && parsed.every((n) => Number.isInteger(n) && n >= 1 && n <= 365);

  const save = async () => {
    setSaving(true);
    try {
      const res = await hrStaffFileService.setReminderDays(parsed);
      setDays(res.days);
      setText(res.days.join(', '));
      toast.success('Reminder days saved');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not save'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Contract end reminders</CardTitle>
        <CardDescription>
          HR and the employee's supervisor get a notification this many days before a fixed-term, probation or visiting contract ends, unless it has been renewed.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {days === null ? (
          <p className="text-sm text-gray-500">Loading…</p>
        ) : canEdit ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="reminder-days">Days before the end date</Label>
              <Input id="reminder-days" className="sm:w-48" value={text} onChange={(e) => setText(e.target.value)} placeholder="90, 30" />
            </div>
            <Button onClick={() => void save()} disabled={!valid || saving || parsed.join(',') === days.join(',')}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
            {!valid && <p className="text-xs text-red-600">Enter 1 to 5 numbers between 1 and 365, separated by commas.</p>}
          </div>
        ) : (
          <p className="text-sm">{days.length ? `${days.join(' and ')} days before` : 'Off'}</p>
        )}
      </CardContent>
    </Card>
  );
}

/** The salary scales offered on contracts. Empty means grades are typed freely. */
function SalaryScaleSettings({ canEdit }: { canEdit: boolean }) {
  const [scales, setScales] = useState<string[] | null>(null);
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    hrAcademicService
      .settings()
      .then((res) => {
        setScales(res.salaryScales);
        setText(res.salaryScales.join(', '));
      })
      .catch(() => setScales([]));
  }, []);

  const parsed = [...new Set(text.split(',').map((s) => s.trim()).filter(Boolean))];
  const valid = parsed.length <= 100 && parsed.every((s) => s.length <= 60);

  const save = async () => {
    setSaving(true);
    try {
      const res = await hrAcademicService.updateSettings({ salaryScales: parsed });
      setScales(res.salaryScales);
      setText(res.salaryScales.join(', '));
      toast.success('Salary scales saved');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'Could not save'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">Salary scales</CardTitle>
        <CardDescription>Contracts pick a scale from this list, so reports group staff correctly. Leave it empty to type grades freely.</CardDescription>
      </CardHeader>
      <CardContent>
        {scales === null ? (
          <p className="text-sm text-gray-500">Loading…</p>
        ) : canEdit ? (
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="salary-scales">Scales, separated by commas</Label>
              <Input id="salary-scales" value={text} onChange={(e) => setText(e.target.value)} placeholder="U1, U2, U3, U4, U5" />
            </div>
            <Button onClick={() => void save()} disabled={!valid || saving || parsed.join(',') === scales.join(',')}>
              {saving ? 'Saving…' : 'Save'}
            </Button>
          </div>
        ) : (
          <p className="text-sm">{scales.length ? scales.join(', ') : 'Not set; grades are typed freely.'}</p>
        )}
      </CardContent>
    </Card>
  );
}
