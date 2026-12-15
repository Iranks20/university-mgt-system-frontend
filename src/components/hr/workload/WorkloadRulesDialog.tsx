import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { getApiErrorMessage } from '@/lib/api';
import { hrWorkloadService, RANK_KEYS, RANK_LABELS, type RankKey, type WorkloadRules } from '@/services/hr-workload.service';

type Draft = {
  norms: Record<RankKey, { min: string; max: string }>;
  deanReduction: string;
  headOfDepartmentReduction: string;
  otherHeadReduction: string;
};

const toDraft = (r: WorkloadRules): Draft => ({
  norms: Object.fromEntries(RANK_KEYS.map((k) => [k, { min: String(r.norms[k].min), max: String(r.norms[k].max) }])) as Draft['norms'],
  deanReduction: String(r.deanReduction),
  headOfDepartmentReduction: String(r.headOfDepartmentReduction),
  otherHeadReduction: String(r.otherHeadReduction),
});

function hoursError(value: string): string | null {
  if (value.trim() === '') return 'Enter hours';
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 'Enter 0 or more';
  if (n > 40) return 'At most 40';
  if (!Number.isInteger(n * 2)) return 'Whole or half hours';
  return null;
}

/** Check the draft before it is sent, so HR sees problems next to the field. */
export function draftErrors(draft: Draft): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const k of RANK_KEYS) {
    const min = hoursError(draft.norms[k].min);
    const max = hoursError(draft.norms[k].max);
    if (min) errors[`${k}.min`] = min;
    if (max) errors[`${k}.max`] = max;
    if (!min && !max && Number(draft.norms[k].min) > Number(draft.norms[k].max)) errors[`${k}.max`] = 'Must not be below the lowest';
  }
  for (const key of ['deanReduction', 'headOfDepartmentReduction', 'otherHeadReduction'] as const) {
    const e = hoursError(draft[key]);
    if (e) errors[key] = e;
  }
  return errors;
}

/** HR settings: the normal teaching load for each rank, and how much lower it is for people holding posts. */
export function WorkloadRulesDialog({
  open,
  rules,
  onClose,
  onSaved,
}: {
  open: boolean;
  rules: WorkloadRules | null;
  onClose: () => void;
  onSaved: (rules: WorkloadRules) => void;
}) {
  const [draft, setDraft] = useState<Draft | null>(rules ? toDraft(rules) : null);
  const [saving, setSaving] = useState(false);
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (open && rules) {
      setDraft(toDraft(rules));
      setTried(false);
    }
  }, [open, rules]);

  const errors = draft ? draftErrors(draft) : {};
  const show = (key: string) => (tried ? errors[key] : undefined);

  const save = async () => {
    if (!draft) return;
    setTried(true);
    if (Object.keys(errors).length) return;
    setSaving(true);
    try {
      const saved = await hrWorkloadService.saveRules({
        norms: Object.fromEntries(RANK_KEYS.map((k) => [k, { min: Number(draft.norms[k].min), max: Number(draft.norms[k].max) }])) as WorkloadRules['norms'],
        deanReduction: Number(draft.deanReduction),
        headOfDepartmentReduction: Number(draft.headOfDepartmentReduction),
        otherHeadReduction: Number(draft.otherHeadReduction),
      });
      toast.success('Workload rules saved. Loads now use the new values.');
      onSaved(saved);
    } catch (e) {
      toast.error(getApiErrorMessage(e, 'Could not save the workload rules'));
    } finally {
      setSaving(false);
    }
  };

  const setNorm = (k: RankKey, side: 'min' | 'max', value: string) =>
    setDraft((d) => (d ? { ...d, norms: { ...d.norms, [k]: { ...d.norms[k], [side]: value } } } : d));

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Workload rules</DialogTitle>
          <DialogDescription>
            Normal teaching load in contact hours a week (1 credit unit = 1 hour a week). Below the lowest is under load; above the highest is over load.
          </DialogDescription>
        </DialogHeader>
        {!draft ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </p>
        ) : (
          <div className="space-y-5">
            <div>
              <div className="mb-2 grid grid-cols-[1fr_5rem_5rem] gap-2 text-xs font-medium text-muted-foreground">
                <span>Rank</span>
                <span>Lowest</span>
                <span>Highest</span>
              </div>
              <div className="space-y-2">
                {RANK_KEYS.map((k) => (
                  <div key={k} className="grid grid-cols-[1fr_5rem_5rem] items-start gap-2">
                    <Label htmlFor={`norm-${k}-min`} className="pt-2 text-sm">
                      {RANK_LABELS[k]}
                    </Label>
                    <HoursInput id={`norm-${k}-min`} value={draft.norms[k].min} error={show(`${k}.min`)} onChange={(v) => setNorm(k, 'min', v)} label={`${RANK_LABELS[k]} lowest`} />
                    <HoursInput id={`norm-${k}-max`} value={draft.norms[k].max} error={show(`${k}.max`)} onChange={(v) => setNorm(k, 'max', v)} label={`${RANK_LABELS[k]} highest`} />
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">Lower load for people holding posts (hours a week less)</p>
              {(
                [
                  ['deanReduction', 'Dean of a school'],
                  ['headOfDepartmentReduction', 'Head of Department'],
                  ['otherHeadReduction', 'Head of another unit (director, coordinator)'],
                ] as const
              ).map(([key, label]) => (
                <div key={key} className="grid grid-cols-[1fr_5rem] items-start gap-2">
                  <Label htmlFor={`red-${key}`} className="pt-2 text-sm">
                    {label}
                  </Label>
                  <HoursInput id={`red-${key}`} value={draft[key]} error={show(key)} onChange={(v) => setDraft((d) => (d ? { ...d, [key]: v } : d))} label={label} />
                </div>
              ))}
              <p className="text-xs text-muted-foreground">
                Only the largest reduction counts when someone holds more than one post. The Vice-Chancellor and Deputy Vice-Chancellor are not expected to teach. Part-time lecturers have no set load.
              </p>
            </div>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={saving || !draft}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save rules
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function HoursInput({ id, value, error, onChange, label }: { id: string; value: string; error?: string; onChange: (v: string) => void; label: string }) {
  return (
    <div>
      <Input
        id={id}
        type="number"
        inputMode="decimal"
        min={0}
        max={40}
        step={0.5}
        value={value}
        aria-label={label}
        aria-invalid={Boolean(error)}
        onChange={(e) => onChange(e.target.value)}
        className={error ? 'border-red-500' : undefined}
      />
      {error && <p className="mt-1 text-[11px] leading-tight text-red-600">{error}</p>}
    </div>
  );
}
