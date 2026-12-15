import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { HrPageShell } from '@/components/hr/HrPageShell';
import { ExitDetail } from '@/components/hr/exit/ExitDetail';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getApiErrorMessage } from '@/lib/api';
import { formatDay } from '@/components/hr/leave/LeaveShared';
import { hrStaffExitService, type StaffExit } from '@/services/hr-staff-exit.service';

/** A supervisor's handover items for people in their team who are leaving (linked from the notification). */
export default function ExitTasksPage() {
  const [exits, setExits] = useState<StaffExit[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setExits(await hrStaffExitService.myTasks());
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not load your items'));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <HrPageShell title="Handover for people leaving" description="Tick each item when it is done. HR sees your progress.">
      {error ? (
        <Card>
          <CardContent className="flex items-center justify-between gap-2 py-6 text-sm text-red-700">
            {error}
            <Button size="sm" variant="outline" onClick={() => void load()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : exits === null ? (
        <p className="flex items-center gap-2 text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading…
        </p>
      ) : exits.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center text-sm text-gray-500">Nothing waiting for you. Everyone leaving from your team is handed over.</CardContent>
        </Card>
      ) : (
        exits.map((exit) => (
          <Card key={exit.id}>
            <CardHeader className="pb-2">
              <CardTitle className="text-base">{exit.staff.name}</CardTitle>
              <CardDescription>
                {exit.staff.jobTitle} · last working day {formatDay(exit.lastDay)}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ExitDetail exit={exit} onChanged={(next) => (next ? setExits((list) => list?.map((e) => (e.id === next.id ? next : e)) ?? null) : void load())} />
            </CardContent>
          </Card>
        ))
      )}
    </HrPageShell>
  );
}
