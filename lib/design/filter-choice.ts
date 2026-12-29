/** Shared policy for single-select filters. Count includes the neutral/all option. */
export type FilterChoiceKind = "standard" | "academic";
export type FilterChoiceOption = readonly [value: string, label: string, shortLabel?: string];

export function filterChoicePresentation(optionCount: number, kind: FilterChoiceKind = "standard"): "segments" | "tiles" | "menu" {
  return optionCount <= (kind === "academic" ? 8 : 4) ? kind === "academic" ? "tiles" : "segments" : "menu";
}

