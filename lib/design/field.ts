import { useId } from "react";

/** Shared native field accessibility contract: stable IDs and additive descriptions. */
export function useFieldIds(id: string | undefined, description: string | undefined, describedBy: string | undefined) {
  const generatedId = useId();
  const controlId = id || generatedId;
  const helpId = `${controlId}-help`;
  return {
    controlId,
    helpId,
    describedBy: [...new Set([...(describedBy?.split(/\s+/).filter(Boolean) ?? []), ...(description ? [helpId] : [])])].join(" ") || undefined,
  };
}
