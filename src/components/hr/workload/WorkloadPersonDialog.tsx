import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getApiErrorMessage } from '@/lib/api';
import { hrWorkloadService, STATUS_STYLE, formatHours, type WorkloadPerson } from '@/services/hr-workload.service';
import { WorkloadBar } from './WorkloadBar';
import { WorkloadClassList } from './WorkloadClassList';

/** One lecturer's load for the semester, with the classes behind the hours. */
export function WorkloadPersonDialog({
  person,
  academicTermId,
  onClose,
}: {
  person: WorkloadPerson | null;
  academicTermId?: string;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<WorkloadPerson | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!person) return;
    let cancelled = false;
    setDetail(null);
    setError('');
    hrWorkloadService
      .forStaff(person.staffId, academicTermId)
      .then((res) => !cancelled && setDetail(res.person))
      .catch((e) => !cancelled && setError(getApiErrorMessage(e, 'Could not load the classes')));
    return () => {
      cancelled = true;
    };
  }, [person, academicTermId]);

  const shown = detail ?? person;
  return (
    <Dialog open={Boolean(person)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        {shown && (
          <>
            <DialogHeader>
              <DialogTitle>{shown.name}</DialogTitle>
              <DialogDescription>
                {shown.rank}
                {shown.departmentName ? ` · ${shown.departmentName}` : ''}
                {shown.posts.length ? ` · ${shown.posts.join(', ')}` : ''}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2 rounded-md border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">{shown.summary}</span>
                <Badge variant="secondary" className={STATUS_STYLE[shown.status]}>
                  {shown.statusLabel}
                </Badge>
              </div>
              <WorkloadBar hours={shown.allocatedHours} expected={shown.expected} status={shown.status} />
              {shown.expected.reduction > 0 && (
                <p className="text-xs text-muted-foreground">
                  Normal load lowered by {formatHours(shown.expected.reduction)} hours a week for {shown.expected.reducedFor}.
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                Taught so far this semester: {formatHours(shown.deliveredHours)} hours in {shown.deliveredSessions} session
                {shown.deliveredSessions === 1 ? '' : 's'}
                {shown.deliveredPerWeek != null ? ` (about ${formatHours(shown.deliveredPerWeek)} a week)` : ''}.
              </p>
            </div>
            {error ? (
              <p className="py-4 text-center text-sm text-gray-700">{error}</p>
            ) : !detail ? (
              <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading classes…
              </p>
            ) : (
              <WorkloadClassList classes={detail.classes ?? []} />
            )}
            <p className="text-xs text-muted-foreground">
              Classes are moved in Administration › Lecturers › Assign courses, which shows the new hours before saving.
            </p>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
