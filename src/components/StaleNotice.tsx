import type { ReactNode } from "react";
import { type Freshness, freshnessSuffix } from "~/domain/freshness";
import { FreshnessBadge } from "./FreshnessBadge";

// Says beside a chart that its data is out of date; nothing when it is not.
export function StaleNotice({
  state,
  children,
}: {
  state: Freshness | undefined;
  children: ReactNode;
}) {
  if (!state || !freshnessSuffix(state)) return null;
  return (
    <p className="chart-stale">
      <FreshnessBadge state={state} /> {children}
    </p>
  );
}
