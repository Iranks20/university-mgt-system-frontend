import { useEffect, useState } from 'react';
import { AlertTriangle, Info } from 'lucide-react';
import { hrWorkloadService, type WorkloadPreview } from '@/services/hr-workload.service';

/**
 * Shown while assigning classes: the lecturer's teaching load after the ticked changes, before
 * anything is saved ("After saving: 16.5 of 12–14 hours a week, over load"). It warns, it never
 * blocks. Nothing is shown when there is no change or the load cannot be worked out.
 */
export function WorkloadImpactNote({ staffId, addClassIds, removeClassIds }: { staffId: string | null; addClassIds: string[]; removeClassIds: string[] }) {
  const [preview, setPreview] = useState<WorkloadPreview | null>(null);
  const addKey = addClassIds.join(',');
  const removeKey = removeClassIds.join(',');

  useEffect(() => {
    const add = addKey ? addKey.split(',') : [];
    const remove = removeKey ? removeKey.split(',') : [];
    if (!staffId || add.length + remove.length === 0) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      hrWorkloadService
        .preview({ staffId, addClassIds: add, removeClassIds: remove })
        .then((res) => !cancelled && setPreview(res))
        .catch(() => !cancelled && setPreview(null));
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [staffId, addKey, removeKey]);

  if (!preview?.after) return null;
  const over = preview.after.status === 'Over';
  const before = preview.before ? `now ${preview.before.hours} h` : '';
  return (
    <div
      role="status"
      className={`flex items-start gap-2 rounded-md border p-3 text-sm ${over ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-slate-200 bg-slate-50 text-slate-800'}`}
    >
      {over ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> : <Info className="mt-0.5 h-4 w-4 shrink-0" />}
      <span>
        Teaching load after saving ({preview.term.name}): <strong>{preview.after.summary}</strong>
        {` · ${preview.after.statusLabel}`}
        {before ? ` (${before})` : ''}.
        {over ? ' You can still save; agree the extra hours with the Head of Department.' : ''}
        {preview.note ? ` ${preview.note}` : ''}
      </span>
    </div>
  );
}
