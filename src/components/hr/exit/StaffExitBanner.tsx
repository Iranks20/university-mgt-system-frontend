import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { UserMinus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatDay } from '@/components/hr/leave/LeaveShared';
import { hrStaffExitService, type StaffExit } from '@/services/hr-staff-exit.service';
import { ExitStatusBadge, RecordExitDialog } from './ExitDialogs';

/**
 * In the employee file (HR views): the exit in progress or the date they left, with a link to it,
 * or a "Record leaving" button when nothing is in progress.
 */
export function StaffExitBanner({
  staffId,
  staffName,
  staffStatus,
  canEdit,
  onChanged,
}: {
  staffId: string;
  staffName: string;
  staffStatus: string | null;
  canEdit: boolean;
  onChanged: () => void;
}) {
  const [exit, setExit] = useState<StaffExit | null | undefined>(undefined);
  const [recording, setRecording] = useState(false);

  const load = useCallback(() => {
    hrStaffExitService
      .current(staffId)
      .then(setExit)
      .catch(() => setExit(null));
  }, [staffId]);
  useEffect(load, [load]);

  if (exit === undefined) return null;
  const left = staffStatus === 'Terminated';

  if (exit) {
    const text =
      exit.status === 'Submitted'
        ? `Resigned; proposed last day ${formatDay(exit.lastDay)}.`
        : exit.status === 'Planned'
          ? `${exit.typeLabel}: last working day ${formatDay(exit.lastDay)}. Clearance ${exit.progress.done} of ${exit.progress.total} done.`
          : `${exit.typeLabel}: left on ${formatDay(exit.lastDay)}.`;
    return (
      <div className="flex flex-col gap-2 rounded-md border border-blue-200 bg-blue-50 p-3 text-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2">
          <UserMinus className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
          <div>
            <ExitStatusBadge status={exit.status} daysLeft={exit.daysLeft} />
            <p className="mt-1 text-blue-900">{text}</p>
          </div>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link to={`/hr/exits?exit=${exit.id}`}>{exit.status === 'Submitted' && canEdit ? 'Review resignation' : 'Open exit'}</Link>
        </Button>
      </div>
    );
  }

  if (!canEdit || left) return null;
  return (
    <>
      <div className="flex justify-end">
        <Button size="sm" variant="ghost" className="text-gray-600" onClick={() => setRecording(true)}>
          <UserMinus className="mr-1 h-4 w-4" /> Record leaving
        </Button>
      </div>
      <RecordExitDialog
        open={recording}
        onOpenChange={setRecording}
        staffId={staffId}
        staffName={staffName}
        onSaved={() => {
          load();
          onChanged();
        }}
      />
    </>
  );
}
