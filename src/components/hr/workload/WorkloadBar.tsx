import type { ExpectedLoad, LoadStatus } from '@/services/hr-workload.service';
import { formatHours } from '@/services/hr-workload.service';

const FILL: Record<LoadStatus, string> = {
  Over: 'bg-red-500',
  Under: 'bg-amber-500',
  NoClasses: 'bg-slate-300',
  Normal: 'bg-green-600',
  PartTime: 'bg-blue-500',
};

/** Hours a week drawn against the normal range (the shaded band), so over and under load show at a glance. */
export function WorkloadBar({ hours, expected, status }: { hours: number; expected: ExpectedLoad; status: LoadStatus }) {
  const min = expected.min ?? 0;
  const max = expected.max ?? 0;
  const scale = Math.max(max * 1.3, hours * 1.05, 4);
  const pct = (v: number) => `${Math.min(100, (v / scale) * 100)}%`;
  const label = expected.partTime
    ? `${formatHours(hours)} hours a week, part-time`
    : `${formatHours(hours)} hours a week; normal ${formatHours(min)} to ${formatHours(max)}`;
  return (
    <div className="relative h-2.5 w-full min-w-[96px] overflow-hidden rounded-full bg-gray-100" role="img" aria-label={label} title={label}>
      {!expected.partTime && max > 0 && (
        <div className="absolute inset-y-0 bg-green-100" style={{ left: pct(min), width: `calc(${pct(max)} - ${pct(min)})` }} />
      )}
      <div className={`absolute inset-y-0 left-0 rounded-full ${FILL[status]}`} style={{ width: pct(hours) }} />
    </div>
  );
}
