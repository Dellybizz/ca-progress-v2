import type { ReactNode } from "react";
import { Icon } from "@/components/ui/icon";

const rows = [
  ["ca-level", "CA level"],
  ["ca-group-selector", "Groups"],
  ["ca-attempt", "Target attempt"],
  ["study-target", "Daily study target"],
] as const;

export function ProfileAboutRows({ values }: { values: readonly ReactNode[] }) {
  return <dl className="student-profile-about">
    {rows.map(([icon, label], index) => <div key={label}>
      <dt><Icon name={icon} />{label}</dt>
      <dd>{values[index]}</dd>
    </div>)}
  </dl>;
}
