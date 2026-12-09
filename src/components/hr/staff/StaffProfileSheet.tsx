import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { getApiErrorMessage } from '@/lib/api';
import { hrStaffFileService, type StaffFile } from '@/services/hr-staff-file.service';
import { StaffFileView } from './StaffFileView';

type Props = {
  staffId: string | null;
  onOpenChange: (open: boolean) => void;
  /** Called after any change so the list behind the panel can refresh. */
  onChanged?: () => void;
  initialTab?: string;
};

/** The employee file in a side panel: HR edits in place; supervisors see the work details only. */
export function StaffProfileSheet({ staffId, onOpenChange, onChanged, initialTab }: Props) {
  const [file, setFile] = useState<StaffFile | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!staffId) return;
    try {
      setError(null);
      setFile(await hrStaffFileService.getFile(staffId));
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not load this employee file'));
    }
  }, [staffId]);

  useEffect(() => {
    if (staffId) void load();
    else {
      setFile(null);
      setError(null);
    }
  }, [staffId, load]);

  const changed = async () => {
    await load().catch((err) => toast.error(getApiErrorMessage(err, 'Could not refresh')));
    onChanged?.();
  };

  const showing = file && file.staff.id === staffId ? file : null;

  return (
    <Sheet open={Boolean(staffId)} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{showing ? `${showing.staff.firstName} ${showing.staff.lastName}` : 'Employee file'}</SheetTitle>
          <SheetDescription>{showing ? [showing.staff.staffNumber, showing.staff.jobTitle].filter(Boolean).join(' · ') : ''}</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          {error ? (
            <p className="text-sm text-red-600">{error}</p>
          ) : !showing ? (
            <p className="text-sm text-gray-500">Loading…</p>
          ) : (
            <StaffFileView file={showing} onChanged={() => void changed()} showLeave={showing.access === 'hr' || showing.access === 'hrRead'} initialTab={initialTab} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
