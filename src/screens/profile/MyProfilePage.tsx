import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { HrPageShell } from '@/components/hr/HrPageShell';
import { StaffFileView } from '@/components/hr/staff/StaffFileView';
import { MyExitSection } from '@/components/hr/exit/MyExitSection';
import { MyTeachingLoadCard } from '@/components/hr/workload/MyTeachingLoadCard';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { getApiErrorCode, getApiErrorMessage } from '@/lib/api';
import { hrStaffFileService, type StaffFile } from '@/services/hr-staff-file.service';

/** A staff member's own employee file: they keep contacts up to date and ask HR to fix the rest. */
export default function MyProfilePage() {
  const [searchParams] = useSearchParams();
  const [file, setFile] = useState<StaffFile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; code?: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setFile(await hrStaffFileService.myFile());
      setError(null);
    } catch (e) {
      setError({ message: getApiErrorMessage(e, 'Could not load your profile'), code: getApiErrorCode(e) });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <HrPageShell
      title="My profile"
      description={file ? `${file.staff.firstName} ${file.staff.lastName} · ${file.staff.staffNumber} · ${file.staff.jobTitle}` : 'Your employee file'}
    >
      {loading && !file ? (
        <p className="flex items-center gap-2 text-gray-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading your profile…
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
      ) : file ? (
        <MyExitSection>
          <MyTeachingLoadCard />
          <Card>
            <CardContent className="pt-6">
              <StaffFileView file={file} onChanged={() => void load()} initialTab={searchParams.get('tab') ?? undefined} />
            </CardContent>
          </Card>
        </MyExitSection>
      ) : null}
    </HrPageShell>
  );
}
