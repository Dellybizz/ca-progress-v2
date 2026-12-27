"use client";

import { useSyncExternalStore } from "react";
import { ResponsiveField, ResponsiveFieldGroup } from "@/components/ui/layout";
import { accentOptions, defaultUiPreferences, densityOptions, themeOptions } from "@/lib/preferences/contract";
import { browserAppearance } from "@/lib/preferences/appearance";

const labels = { system: "System", light: "Light", dark: "Dark", comfortable: "Comfortable", compact: "Compact" } as const;
const swatches = { indigo: "var(--palette-accent-indigo)", violet: "var(--palette-accent-violet)", emerald: "var(--palette-accent-emerald)", rose: "var(--palette-accent-rose)" } as const;
const subscribe = (listener: () => void) => browserAppearance().subscribe(listener);
const clientSnapshot = () => browserAppearance().getSnapshot();
const serverSnapshot = () => defaultUiPreferences;

export function AppearanceControls() {
  const preferences = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot);
  const update = (next: typeof preferences) => browserAppearance().set(next);

  return <ResponsiveFieldGroup className="ui-appearance" aria-label="Appearance preferences">
    <ResponsiveField className="ui-appearance__group"><span>Theme</span><div className="ui-segmented">{themeOptions.map(theme => <button type="button" key={theme} aria-pressed={preferences.theme === theme} onClick={() => update({ ...preferences, theme })}>{labels[theme]}</button>)}</div></ResponsiveField>
    <ResponsiveField className="ui-appearance__group"><span>Accent</span><div className="ui-accent-options">{accentOptions.map(accent => <button type="button" className="ui-accent-option" style={{ "--swatch": swatches[accent] } as React.CSSProperties} key={accent} aria-label={`${accent} accent`} aria-pressed={preferences.accent === accent} onClick={() => update({ ...preferences, accent })}/>)}</div></ResponsiveField>
    <ResponsiveField className="ui-appearance__group"><span>Density</span><div className="ui-segmented">{densityOptions.map(density => <button type="button" key={density} aria-pressed={preferences.density === density} onClick={() => update({ ...preferences, density })}>{labels[density]}</button>)}</div></ResponsiveField>
    <div className="ui-switch-row"><span><strong>Reduce motion</strong><small>Minimize nonessential transitions and animation.</small></span><button type="button" role="switch" className="ui-switch" aria-checked={preferences.reduceMotion} aria-label="Reduce motion" onClick={() => update({ ...preferences, reduceMotion: !preferences.reduceMotion })}/></div>
    <p className="ui-appearance__status" role="status">Changes apply immediately.</p>
  </ResponsiveFieldGroup>;
}
