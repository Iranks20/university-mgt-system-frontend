import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { hrStaffExitService, type ResignHint, type StaffExit } from '@/services/hr-staff-exit.service';
import { ExitDetail } from './ExitDetail';
import { ResignDialog } from './ExitDialogs';

/**
 * My Profile: while leaving, the exit (status, clearance, interview) above the file; otherwise a
 * quiet "Resign" link below it, since it is rarely needed.
 */
export function MyExitSection({ children }: { children: ReactNode }) {
  const [exit, setExit] = useState<StaffExit | null | undefined>(undefined);
  const [resigning, setResigning] = useState(false);
  const [hint, setHint] = useState<ResignHint | null>(null);

  const load = useCallback(() => {
    hrStaffExitService
      .myExit()
      .then((r) => {
        setExit(r.exit);
        setHint(r.resignHint ?? null);
      })
      .catch(() => setExit(null));
  }, []);
  useEffect(load, [load]);

  return (
    <>
      {exit && (
        <Card id="leaving" className="border-blue-200">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Leaving KCU</CardTitle>
          </CardHeader>
          <CardContent>
            <ExitDetail exit={exit} onChanged={(next) => (next ? setExit(next) : load())} />
          </CardContent>
        </Card>
      )}
      {children}
      {exit === null && (
        <div className="flex justify-end">
          <button type="button" className="text-sm text-gray-500 hover:text-gray-800 hover:underline" onClick={() => setResigning(true)}>
            Resign from KCU
          </button>
          <ResignDialog open={resigning} onOpenChange={setResigning} onSaved={load} hint={hint} />
        </div>
      )}
    </>
  );
}
