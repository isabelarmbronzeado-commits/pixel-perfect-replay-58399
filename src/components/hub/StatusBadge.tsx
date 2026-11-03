import type { ReactNode } from "react";

import { statusClasses } from "@/lib/status";

export function StatusBadge({ status, children }: { status: string; children: ReactNode }) {
  return (
    <span
      className={`inline-flex max-w-full items-center rounded-md border px-2 py-1 text-xs font-medium ${statusClasses(status)}`}
    >
      {children}
    </span>
  );
}
