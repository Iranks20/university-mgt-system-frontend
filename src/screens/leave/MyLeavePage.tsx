import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { Bell, CalendarPlus, Loader2 } from 'lucide-react';
import { HrPageShell } from '@/components/hr/HrPageShell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { getApiErrorCode, getApiErrorMessage } from '@/lib/api';
import { hrLeaveService, type LeaveBalanceCard, type LeaveRequestInput, type MyLeave } from '@/services/hr-leave.service';
import { daysLabel, formatDay, formatRange, LeaveApplyDialog, LeaveRequestSheet, LeaveStatusBadge } from '@/components/hr/leave/LeaveShared';

function BalanceCard({ card }: { card: LeaveBalanceCard }) {
  // Compact on phones (two per row) so requests are not pushed far down the page.
  const shell = 'rounded-lg border bg-white p-3 shadow-sm sm:p-5';
  if (card.unlimited) {
    return (
      <div className={shell}>
        <p className="text-sm font-medium text-gray-600">{card.name}</p>
        <p className="mt-2 text-sm text-gray-500">No fixed limit{card.isPaid ? '' : ' · unpaid'}</p>
        {card.used ? <p className="text-xs text-gray-500">{daysLabel(card.used)} taken this year</p> : null}
      </div>
    );
  }
  const total = (card.entitled ?? 0) + (card.carriedOver ?? 0) + (card.adjusted ?? 0);
  return (
    <div className={shell}>
      <p className="text-sm font-medium text-gray-600">{card.name}</p>
      <p className="mt-2 text-2xl font-bold text-gray-900">
        {card.available}
        <span className="text-sm font-normal text-gray-500"> of {total} days left</span>
      </p>
      {(card.pending ?? 0) > 0 && <p className="text-xs text-amber-700">{daysLabel(card.pending)} waiting for approval</p>}
      {(card.carriedOver ?? 0) > 0 && card.carryOverExpiresOn && (
        <p className={`text-xs ${card.carryOverExpired ? 'text-gray-400 line-through' : 'text-gray-500'}`}>
          {daysLabel(card.carriedOver)} carried over, use by {formatDay(card.carryOverExpiresOn)}
        </p>
      )}
    </div>
  );
}

export default function MyLeavePage() {
  const [data, setData] = useState<MyLeave | null>(null);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [applyOpen, setApplyOpen] = useState(false);
  const [applyFrom, setApplyFrom] = useState<Partial<LeaveRequestInput> | null>(null);
  const openApply = (initial: Partial<LeaveRequestInput> | null = null) => {
    setApplyFrom(initial);
    setApplyOpen(true);
  };
  const [waiting, setWaiting] = useState(0);
  const [params, setParams] = useSearchParams();
  const openId = params.get('request');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await hrLeaveService.myLeave());
      setError(null);
    } catch (e) {
      setError({ message: getApiErrorMessage(e, 'Could not load your leave'), code: getApiErrorCode(e) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    hrLeaveService
      .approvals()
      .then((r) => setWaiting(r.count))
      .catch(() => setWaiting(0));
  }, [load]);

  const setOpenId = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set('request', id);
    else next.delete('request');
    setParams(next, { replace: true });
  };

  async function cancel(id: string, approved: boolean) {
    const question = approved ? 'Cancel this approved leave? The days go back to your balance.' : 'Withdraw this request?';
    if (!window.confirm(question)) return;
    try {
      await hrLeaveService.cancel(id);
      toast.success(approved ? 'Leave cancelled.' : 'Request withdrawn.');
      setOpenId(null);
      await load();
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not cancel'));
    }
  }

  return (
    <HrPageShell
      title="My leave"
      description={data ? `Leave year ${data.periodLabel}` : 'Your balances and requests'}
      actions={
        data ? (
          <Button onClick={() => openApply()} className="bg-[#015F2B] hover:bg-[#014a22]">
            <CalendarPlus className="mr-2 h-4 w-4" /> Apply for leave
          </Button>
        ) : null
      }
    >
      {waiting > 0 && (
        <Link
          to="/leave-approvals"
          className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900 hover:bg-amber-100"
        >
          <span className="flex items-center gap-2 font-medium">
            <Bell className="h-4 w-4" /> {waiting} leave request{waiting === 1 ? '' : 's'} waiting for you
          </span>
          <span className="text-sm underline">Review</span>
        </Link>
      )}

      {loading && !data ? (
        <p className="flex items-center gap-2 text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading your leave…
        </p>
      ) : error ? (
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-gray-700">{error.message}</p>
            {error.code !== 'NO_STAFF_RECORD' && (
              <Button variant="outline" className="mt-4" onClick={() => void load()}>
                Try again
              </Button>
            )}
          </CardContent>
        </Card>
      ) : data ? (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {data.balances.map((card) => (
              <BalanceCard key={card.leaveTypeId} card={card} />
            ))}
          </div>

          {data.delegations.received.length > 0 && (
            <p className="text-sm text-gray-600">
              You approve leave for{' '}
              {data.delegations.received.map((d) => `${d.fromName}'s team until ${formatDay(d.endDate)}`).join('; ')}.
            </p>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-base">My requests</CardTitle>
            </CardHeader>
            <CardContent>
              {data.requests.length === 0 ? (
                <div className="py-8 text-center text-gray-500">
                  <p>You have no leave requests yet.</p>
                  <Button variant="link" onClick={() => openApply()}>
                    Apply for leave
                  </Button>
                </div>
              ) : (
                <>
                {/* Phones: one stacked row per request so status and actions stay on screen. */}
                <ul className="divide-y sm:hidden">
                  {data.requests.map((r) => (
                    <li key={r.id} className="flex items-start justify-between gap-3 py-3">
                      <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpenId(r.id)}>
                        <p className="font-medium text-gray-900">{r.leaveType.name}</p>
                        <p className="text-sm text-gray-600">
                          {formatRange(r.startDate, r.endDate, r.halfDay)} · {daysLabel(r.days)}
                        </p>
                        <div className="mt-1">
                          <LeaveStatusBadge status={r.status} label={r.statusLabel} />
                        </div>
                      </button>
                      {r.canCancel && (
                        <Button variant="outline" size="sm" onClick={() => void cancel(r.id, r.status === 'Approved')}>
                          {r.status === 'Approved' ? 'Cancel' : 'Withdraw'}
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
                <div className="hidden overflow-x-auto sm:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Leave</TableHead>
                        <TableHead>Dates</TableHead>
                        <TableHead>Days</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data.requests.map((r) => (
                        <TableRow key={r.id} className="cursor-pointer" onClick={() => setOpenId(r.id)}>
                          <TableCell className="font-medium">{r.leaveType.name}</TableCell>
                          <TableCell className="whitespace-nowrap">{formatRange(r.startDate, r.endDate, r.halfDay)}</TableCell>
                          <TableCell>{r.days}</TableCell>
                          <TableCell>
                            <LeaveStatusBadge status={r.status} label={r.statusLabel} />
                          </TableCell>
                          <TableCell className="text-right">
                            {r.canCancel && (
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void cancel(r.id, r.status === 'Approved');
                                }}
                              >
                                {r.status === 'Approved' ? 'Cancel' : 'Withdraw'}
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                </>
              )}
            </CardContent>
          </Card>

          <LeaveApplyDialog open={applyOpen} onOpenChange={setApplyOpen} balances={data.balances} initial={applyFrom} onSaved={() => void load()} />
        </>
      ) : null}

      <LeaveRequestSheet
        requestId={openId}
        onOpenChange={(open) => !open && setOpenId(null)}
        actions={(r) => {
          const row = data?.requests.find((x) => x.id === r.id);
          if (r.status === 'Rejected') {
            return (
              <Button
                variant="outline"
                onClick={() => {
                  setOpenId(null);
                  openApply({ leaveTypeId: r.leaveType.id, startDate: r.startDate, endDate: r.endDate, halfDay: r.halfDay, reason: r.reason ?? undefined, actingStaffId: r.actingStaffId ?? undefined });
                }}
              >
                Change and apply again
              </Button>
            );
          }
          return row?.canCancel ? (
            <Button variant="outline" onClick={() => void cancel(r.id, r.status === 'Approved')}>
              {r.status === 'Approved' ? 'Cancel leave' : 'Withdraw request'}
            </Button>
          ) : null;
        }}
      />
    </HrPageShell>
  );
}
