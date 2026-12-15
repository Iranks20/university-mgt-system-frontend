import api from '@/lib/api';
import { authFetch } from '@/lib/session';

export type HrReportExportType =
  | 'headcount'
  | 'attendance'
  | 'attendance-monthly'
  | 'appraisal'
  | 'onboarding'
  | 'leave'
  | 'contracts'
  | 'exits'
  | 'workload';

function getApiBase(): string {
  return (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
}

function parseFilename(contentDisposition: string | null, fallback: string): string {
  if (!contentDisposition) return fallback;
  const match = /filename="?([^"]+)"?/i.exec(contentDisposition);
  return match?.[1] || fallback;
}

export const hrReportsService = {
  downloadExport: async (params: {
    type: HrReportExportType;
    date?: string;
    month?: string;
    cycleId?: string;
    from?: string;
    to?: string;
    /** Contracts export: only contracts ending within this many days. */
    withinDays?: number;
  }): Promise<{ filename: string }> => {
    const query = new URLSearchParams({ type: params.type });
    if (params.date) query.set('date', params.date);
    if (params.month) query.set('month', params.month);
    if (params.cycleId) query.set('cycleId', params.cycleId);
    if (params.from) query.set('from', params.from);
    if (params.to) query.set('to', params.to);
    if (params.withinDays) query.set('withinDays', String(params.withinDays));

    const response = await authFetch(`${getApiBase()}/hr/reports/export?${query.toString()}`);

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ message: response.statusText }));
      const error = new Error(errorData.message || 'Export failed');
      (error as Error & { code?: string }).code = errorData.code;
      throw error;
    }

    const blob = await response.blob();
    const filename = parseFilename(
      response.headers.get('Content-Disposition'),
      `hr-${params.type}-export.csv`
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    return { filename };
  },
};

export async function getHrCyclesForReportFilter() {
  const { hrAppraisalService } = await import('@/services/hr-appraisal.service');
  return hrAppraisalService.getCycles();
}
