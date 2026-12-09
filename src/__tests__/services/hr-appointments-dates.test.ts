import { describe, expect, it } from 'vitest';
import { addDays, termEndFor } from '@/services/hr-appointments.service';

describe('appointment term dates', () => {
  it('ends a term the day before its anniversary', () => {
    expect(termEndFor('2027-01-01', 3)).toBe('2029-12-31');
    expect(termEndFor('2027-07-15', 1)).toBe('2028-07-14');
  });

  it('handles a leap-day start like the server', () => {
    expect(termEndFor('2028-02-29', 1)).toBe('2029-02-27');
  });

  it('adds days across month and year ends', () => {
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
  });
});
