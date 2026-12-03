
import type { ReactNode } from 'react';

type HrPageShellProps = {
  title: string;
  description: string;
  children: ReactNode;
  actions?: ReactNode;
};

export function HrPageShell({
  title,
  description,
  children,
  actions,
}: HrPageShellProps) {
  return (
    <div className="w-full min-w-0 max-w-full p-6 space-y-6">
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
          <p className="mt-1 text-gray-500">{description}</p>
        </div>

        {actions ? (
          <div className="flex min-w-0 flex-wrap gap-2">
            {actions}
          </div>
        ) : null}
      </div>

      <div className="w-full min-w-0 max-w-full">
        {children}
      </div>
    </div>
  );
}
