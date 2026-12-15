import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { formatHours, slotLabel, type WorkloadClassLine } from '@/services/hr-workload.service';

/** The classes behind someone's hours: weekly hours, how they were counted, and what has been taught. */
export function WorkloadClassList({ classes }: { classes: WorkloadClassLine[] }) {
  if (!classes.length) {
    return <p className="py-4 text-center text-sm text-muted-foreground">No classes assigned this semester.</p>;
  }
  return (
    <>
      <div className="hidden overflow-x-auto sm:block">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Class</TableHead>
              <TableHead>Weekly slot</TableHead>
              <TableHead className="text-right">Hours a week</TableHead>
              <TableHead className="text-right">Taught so far</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {classes.map((c) => (
              <TableRow key={c.classId}>
                <TableCell>
                  <div className="font-medium">{c.courseCode ? `${c.courseCode} · ` : ''}{c.courseName ?? c.className}</div>
                  <div className="text-xs text-muted-foreground">{c.className}</div>
                </TableCell>
                <TableCell className="whitespace-nowrap text-sm">{slotLabel(c)}</TableCell>
                <TableCell className="text-right">
                  <div className="font-medium">{formatHours(c.hours)}</div>
                  <HoursNote line={c} />
                </TableCell>
                <TableCell className="text-right text-sm">
                  {formatHours(c.deliveredHours)} h
                  <div className="text-xs text-muted-foreground">
                    {c.deliveredSessions} session{c.deliveredSessions === 1 ? '' : 's'}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="space-y-2 sm:hidden">
        {classes.map((c) => (
          <li key={c.classId} className="rounded-md border p-3 text-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-medium">{c.courseCode ? `${c.courseCode} · ` : ''}{c.courseName ?? c.className}</div>
                <div className="text-xs text-muted-foreground">{slotLabel(c)}</div>
              </div>
              <div className="shrink-0 text-right">
                <div className="font-medium">{formatHours(c.hours)} h a week</div>
                <HoursNote line={c} />
              </div>
            </div>
            <div className="mt-1 text-xs text-muted-foreground">
              Taught so far: {formatHours(c.deliveredHours)} h in {c.deliveredSessions} session{c.deliveredSessions === 1 ? '' : 's'}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function HoursNote({ line }: { line: WorkloadClassLine }) {
  return (
    <div className="flex flex-wrap justify-end gap-1 pt-0.5">
      {line.lecturerCount > 1 && (
        <Badge variant="outline" className="text-[11px] font-normal" title={`${formatHours(line.classHours)} hours a week shared equally between ${line.lecturerCount} lecturers`}>
          Shared by {line.lecturerCount}
        </Badge>
      )}
      {line.hoursSource === 'creditUnits' && (
        <Badge variant="outline" className="text-[11px] font-normal" title="This class has no weekly slot yet, so its credit units are used (1 credit unit = 1 hour a week)">
          From credit units
        </Badge>
      )}
    </div>
  );
}
