import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { CalendarPlus, Download, Loader2, Search, Settings2 } from 'lucide-react';
import { HrPageShell } from '@/components/hr/HrPageShell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { TablePagination } from '@/components/ui/table-pagination';
import { usePermissions } from '@/contexts/AuthContext';
import { useDebounced } from '@/hooks/useDebounced';
import { usePaging } from '@/hooks/usePaging';
import { getApiErrorMessage } from '@/lib/api';
import { hrReportsService } from '@/services/hr-reports.service';
import { hrLeaveService, type LeaveBalanceCard, type LeaveRequestRow, type LeaveStatus, type Paged } from '@/services/hr-leave.service';
import { addDays, formatDay, formatRange, LeaveApplyDialog, LeaveRequestSheet, LeaveStatusBadge, StaffPicker, todayKey } from '@/components/hr/leave/LeaveShared';

const STATUS_FILTERS: Array<{ value: LeaveStatus | 'pending' | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Waiting for approval' },
  { value: 'Approved', label: 'Approved' },
  { value: 'Rejected', label: 'Rejected' },
  { value: 'Withdrawn', label: 'Withdrawn' },
  { value: 'Cancelled', label: 'Cancelled' },
];

function RecordLeave({ onSaved }: { onSaved: () => void }) {
  const [pickOpen, setPickOpen] = useState(false);
  const [person, setPerson] = useState<{ id: string; name: string } | null>(null);
  const [balances, setBalances] = useState<LeaveBalanceCard[] | null>(null);
  const [loading, setLoading] = useState(false);

  async function choose(id: string | undefined, name?: string) {
    if (!id || !name) return;
    setLoading(true);
    try {
      const result = await hrLeaveService.staffBalances(id);
      setPerson({ id, name });
      setBalances(result.balances);
      setPickOpen(false);
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not load balances'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Button onClick={() => setPickOpen(true)} className="bg-[#015F2B] hover:bg-[#014a22]">
        <CalendarPlus className="mr-2 h-4 w-4" /> Record leave
      </Button>
      <Dialog open={pickOpen} onOpenChange={setPickOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record leave</DialogTitle>
            <DialogDescription>Who is the leave for?</DialogDescription>
          </DialogHeader>
          <StaffPicker onChange={(id, p) => void choose(id, p?.name)} />
          {loading && (
            <p className="flex items-center gap-2 text-sm text-gray-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading balances…
            </p>
          )}
        </DialogContent>
      </Dialog>
      {person && balances && (
        <LeaveApplyDialog
          open={Boolean(person)}
          onOpenChange={(open) => {
            if (!open) {
              setPerson(null);
              setBalances(null);
            }
          }}
          balances={balances}
          forStaff={person}
          onSaved={onSaved}
        />
      )}
    </>
  );
}

function EarlyReturnDialog({ request, onClose, onSaved }: { request: LeaveRequestRow | null; onClose: () => void; onSaved: () => void }) {
  const [date, setDate] = useState(todayKey());
  const [saving, setSaving] = useState(false);
  useEffect(() => setDate(todayKey()), [request]);
  if (!request) return null;

  async function save() {
    if (!request) return;
    setSaving(true);
    try {
      const r = await hrLeaveService.earlyReturn(request.id, date);
      toast.success(`Recorded. ${request.staffName} used ${r.days} day${r.days === 1 ? '' : 's'}.`);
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
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{request.staffName} came back early</DialogTitle>
          <DialogDescription>
            Leave was {formatRange(request.startDate, request.endDate)}. Unused days go back to the balance.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="back-on">First day back at work</Label>
          <Input id="back-on" type="date" value={date} min={addDays(request.startDate, 1)} max={request.endDate} onChange={(e) => setDate(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || date <= request.startDate || date > request.endDate}>
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default function HrLeavePage() {
  const { can } = usePermissions();
  const canApprove = can('hr.leave_approve');
  const canManage = can('hr.leave_manage');
  const [status, setStatus] = useState<LeaveStatus | 'pending' | 'all'>('pending');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const debouncedSearch = useDebounced(search.trim());
  const paging = usePaging(`${status}|${debouncedSearch}|${from}|${to}`);
  const [page, setPage] = useState<Paged<LeaveRequestRow> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [away, setAway] = useState<LeaveRequestRow[] | null>(null);
  const [returning, setReturning] = useState<LeaveRequestRow | null>(null);
  const [exporting, setExporting] = useState(false);
  const [params, setParams] = useSearchParams();
  const openId = params.get('request');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await hrLeaveService.listRequests({
        ...(status !== 'all' ? { status } : {}),
        ...(debouncedSearch ? { search: debouncedSearch } : {}),
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        page: paging.page,
        limit: paging.pageSize,
      });
      setPage(result);
      setError(null);
    } catch (e) {
      setError(getApiErrorMessage(e, 'Could not load leave requests'));
    } finally {
      setLoading(false);
    }
  }, [status, debouncedSearch, from, to, paging.page, paging.pageSize]);

  const loadAway = useCallback(() => {
    hrLeaveService
      .awayToday()
      .then((r) => setAway(r.staff))
      .catch(() => setAway([]));
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useEffect(loadAway, [loadAway]);

  const refresh = () => {
    void load();
    loadAway();
  };

  const setOpenId = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set('request', id);
    else next.delete('request');
    setParams(next, { replace: true });
  };

  async function exportCsv() {
    setExporting(true);
    try {
      await hrReportsService.downloadExport({ type: 'leave', from: from || undefined, to: to || undefined });
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Export failed'));
    } finally {
      setExporting(false);
    }
  }

  const today = todayKey();
  const canEndEarly = (r: LeaveRequestRow) => canApprove && r.status === 'Approved' && r.startDate < today && r.endDate >= today;

  return (
    <HrPageShell
      title="Leave"
      description="All leave requests, who is away, and leave recorded by HR"
      actions={
        <>
          {canManage && (
            <Button variant="outline" asChild>
              <Link to="/hr/leave-settings">
                <Settings2 className="mr-2 h-4 w-4" /> Leave settings
              </Link>
            </Button>
          )}
          <Button variant="outline" onClick={exportCsv} disabled={exporting}>
            <Download className="mr-2 h-4 w-4" /> Export
          </Button>
          {canApprove && <RecordLeave onSaved={refresh} />}
        </>
      }
    >
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Away today {away ? `(${away.length})` : ''}</CardTitle>
        </CardHeader>
        <CardContent>
          {away == null ? (
            <p className="text-sm text-gray-500">Loading…</p>
          ) : away.length === 0 ? (
            <p className="text-sm text-gray-500">Nobody is on leave today.</p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {away.map((r) => (
                <li key={r.id}>
                  <button type="button" onClick={() => setOpenId(r.id)} className="rounded-full border px-3 py-1 text-sm hover:bg-gray-50">
                    {r.staffName} · {r.leaveType.name} · back {formatDay(addDays(r.endDate, 1))}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {STATUS_FILTERS.map((f) => (
              <Button key={f.value} size="sm" variant={status === f.value ? 'default' : 'outline'} onClick={() => setStatus(f.value)}>
                {f.label}
              </Button>
            ))}
          </div>
          <div className="grid gap-2 sm:grid-cols-[2fr_1fr_1fr]">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
              <Input className="pl-9" placeholder="Search name or staff number" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Input type="date" aria-label="From" value={from} onChange={(e) => setFrom(e.target.value)} />
            <Input type="date" aria-label="To" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {error ? (
            <div className="py-8 text-center">
              <p className="text-gray-700">{error}</p>
              <Button variant="outline" className="mt-4" onClick={() => void load()}>
                Try again
              </Button>
            </div>
          ) : (
            <>
            {/* Phones: stacked rows so status and actions stay on screen. */}
            <ul className="divide-y border-t sm:hidden">
              {loading && !page ? (
                <li className="py-8 text-center text-gray-500">Loading…</li>
              ) : page && page.data.length === 0 ? (
                <li className="py-8 text-center text-gray-500">No leave requests match.</li>
              ) : (
                page?.data.map((r) => (
                  <li key={r.id} className="flex items-start justify-between gap-3 px-4 py-3">
                    <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpenId(r.id)}>
                      <p className="font-medium text-gray-900">{r.staffName}</p>
                      <p className="text-sm text-gray-600">
                        {r.leaveType.name} · {formatRange(r.startDate, r.endDate, r.halfDay)} · {r.days} day{r.days === 1 ? '' : 's'}
                      </p>
                      <div className="mt-1">
                        <LeaveStatusBadge status={r.status} label={r.statusLabel} />
                      </div>
                    </button>
                    {canEndEarly(r) && (
                      <Button variant="outline" size="sm" onClick={() => setReturning(r)}>
                        Came back early
                      </Button>
                    )}
                  </li>
                ))
              )}
            </ul>
            <div className="hidden overflow-x-auto sm:block">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Employee</TableHead>
                    <TableHead>Leave</TableHead>
                    <TableHead>Dates</TableHead>
                    <TableHead>Days</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading && !page ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-gray-500">
                        Loading…
                      </TableCell>
                    </TableRow>
                  ) : page && page.data.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="py-8 text-center text-gray-500">
                        No leave requests match.
                      </TableCell>
                    </TableRow>
                  ) : (
                    page?.data.map((r) => (
                      <TableRow key={r.id} className="cursor-pointer" onClick={() => setOpenId(r.id)}>
                        <TableCell>
                          <p className="font-medium">{r.staffName}</p>
                          <p className="text-xs text-gray-500">{[r.staffNumber, r.unitName].filter(Boolean).join(' · ')}</p>
                        </TableCell>
                        <TableCell>{r.leaveType.name}</TableCell>
                        <TableCell className="whitespace-nowrap">{formatRange(r.startDate, r.endDate, r.halfDay)}</TableCell>
                        <TableCell>{r.days}</TableCell>
                        <TableCell>
                          <LeaveStatusBadge status={r.status} label={r.statusLabel} />
                        </TableCell>
                        <TableCell className="text-right">
                          {canEndEarly(r) && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation();
                                setReturning(r);
                              }}
                            >
                              Came back early
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
            </>
          )}
          {page && (
            <TablePagination
              page={paging.page}
              pageSize={paging.pageSize}
              total={page.total}
              onPageChange={paging.setPage}
              onPageSizeChange={paging.setPageSize}
              disabled={loading}
            />
          )}
        </CardContent>
      </Card>

      <EarlyReturnDialog request={returning} onClose={() => setReturning(null)} onSaved={refresh} />
      <LeaveRequestSheet
        requestId={openId}
        onOpenChange={(open) => !open && setOpenId(null)}
        actions={(r) =>
          canEndEarly(r) ? (
            <Button
              variant="outline"
              onClick={() => {
                setOpenId(null);
                setReturning(r);
              }}
            >
              Came back early
            </Button>
          ) : null
        }
      />
    </HrPageShell>
  );
}
