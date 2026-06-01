import type { ReactNode } from 'react';

export function FormError({ message }: { message: ReactNode }) {
  if (!message) return null;
  return (
    <div className="text-[13px] text-destructive bg-[color-mix(in_oklch,var(--destructive)_12%,transparent)] border border-[color-mix(in_oklch,var(--destructive)_30%,transparent)] rounded-md px-3 py-2">
      {message}
    </div>
  );
}
