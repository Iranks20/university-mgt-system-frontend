import { describe, it, expect, vi, beforeEach } from 'vitest';
import api from '@/lib/api';
import { expectedLabel, formatHours, hrWorkloadService, slotLabel, type ExpectedLoad } from '@/services/hr-workload.service';

vi.mock('@/lib/api');

const expected = (over: Partial<ExpectedLoad> = {}): ExpectedLoad => ({
  min: 12,
  max: 14,
  rankKey: 'Lecturer',
  reduction: 0,
  reducedFor: null,
  partTime: false,
  noTeachingExpected: false,
  ...over,
});

describe('hrWorkloadService', () => {
  beforeEach(() => vi.clearAllMocks());

  it('calls the workload endpoints', async () => {
    vi.mocked(api.get).mockResolvedValue({});
    vi.mocked(api.put).mockResolvedValue({});
    vi.mocked(api.post).mockResolvedValue({});

    await hrWorkloadService.list({ academicTermId: 't1', status: 'attention' });
    expect(api.get).toHaveBeenCalledWith('/hr/workload', { academicTermId: 't1', status: 'attention' });

    await hrWorkloadService.mine('t1');
    expect(api.get).toHaveBeenCalledWith('/hr/workload/me', { academicTermId: 't1' });

    await hrWorkloadService.forStaff('s1');
    expect(api.get).toHaveBeenCalledWith('/hr/workload/staff/s1', { academicTermId: undefined });

    await hrWorkloadService.rules();
    expect(api.get).toHaveBeenCalledWith('/hr/workload/settings');

    const rules = { norms: {} as never, deanReduction: 6, headOfDepartmentReduction: 3, otherHeadReduction: 0 };
    await hrWorkloadService.saveRules(rules);
    expect(api.put).toHaveBeenCalledWith('/hr/workload/settings', rules);

    await hrWorkloadService.preview({ staffId: 's1', addClassIds: ['c1'], removeClassIds: [] });
    expect(api.post).toHaveBeenCalledWith('/hr/workload/preview', { staffId: 's1', addClassIds: ['c1'], removeClassIds: [] });
  });

  it('formats hours and the expected load in plain words', () => {
    expect(formatHours(12)).toBe('12');
    expect(formatHours(12.25)).toBe('12.3');
    expect(formatHours(null)).toBe('—');
    expect(expectedLabel(expected())).toBe('12–14 h');
    expect(expectedLabel(expected({ min: 6, max: 6 }))).toBe('6 h');
    expect(expectedLabel(expected({ partTime: true }))).toBe('No set load');
    expect(expectedLabel(expected({ noTeachingExpected: true }))).toBe('None expected');
  });

  it('labels the weekly slot', () => {
    expect(slotLabel({ dayOfWeek: 2, startTime: '08:00:00', endTime: '10:00' })).toBe('Tue 08:00–10:00');
    expect(slotLabel({ dayOfWeek: null, startTime: null, endTime: null })).toBe('No weekly slot');
  });
});
