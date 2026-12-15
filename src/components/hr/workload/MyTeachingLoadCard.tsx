import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatHours, hrWorkloadService, STATUS_STYLE, type PersonWorkload } from '@/services/hr-workload.service';
import { WorkloadBar } from './WorkloadBar';
import { WorkloadClassList } from './WorkloadClassList';

/**
 * "Teaching load: 11 of 12–14 hours a week, Normal" on My Profile. Shown only to people who teach
 * or are academic staff; for everyone else (and if it cannot load) nothing is shown.
 */
export function MyTeachingLoadCard() {
  const [data, setData] = useState<PersonWorkload | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    hrWorkloadService
      .mine()
      .then((res) => !cancelled && setData(res))
      .catch(() => !cancelled && setData(null));
    return () => {
      cancelled = true;
    };
  }, []);

  const person = data?.person;
  if (!data?.teaches || !person) return null;

  return (
    <Card className="mb-4">
      <CardContent className="space-y-2 pt-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm text-muted-foreground">Teaching load · {data.term.name}</p>
            <p className="font-medium">{person.summary}</p>
          </div>
          <Badge variant="secondary" className={STATUS_STYLE[person.status]}>
            {person.statusLabel}
          </Badge>
        </div>
        <WorkloadBar hours={person.allocatedHours} expected={person.expected} status={person.status} />
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            Taught so far: {formatHours(person.deliveredHours)} hours in {person.deliveredSessions} session{person.deliveredSessions === 1 ? '' : 's'}
            {person.expected.reduction > 0 ? ` · lower load for ${person.expected.reducedFor}` : ''}
          </span>
          {person.classCount > 0 && (
            <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
              {expanded ? <ChevronUp className="mr-1 h-4 w-4" /> : <ChevronDown className="mr-1 h-4 w-4" />}
              {expanded ? 'Hide classes' : `Show ${person.classCount} class${person.classCount === 1 ? '' : 'es'}`}
            </Button>
          )}
        </div>
        {expanded && <WorkloadClassList classes={person.classes ?? []} />}
        {person.status === 'Over' || person.status === 'Under' ? (
          <p className="text-xs text-muted-foreground">If this looks wrong, speak to your Head of Department, who can move classes.</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
