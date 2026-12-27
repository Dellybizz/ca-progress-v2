"use client";

import { useSyncExternalStore } from "react";
import { ActionGroup, ActionGroupItem } from "@/components/ui/action-group";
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
    <ResponsiveField className="ui-appearance__group"><span>Theme</span><ActionGroup label="Theme" className="ui-segmented">{themeOptions.map(theme => <ActionGroupItem key={theme} active={preferences.theme === theme}><button type="button" aria-pressed={preferences.theme === theme} onClick={() => update({ ...preferences, theme })}>{labels[theme]}</button></ActionGroupItem>)}</ActionGroup></ResponsiveField>
    <ResponsiveField className="ui-appearance__group"><span>Accent</span><ActionGroup label="Accent" className="ui-accent-options">{accentOptions.map(accent => <ActionGroupItem key={accent} active={preferences.accent === accent}><button type="button" className="ui-accent-option" style={{ "--swatch": swatches[accent] } as React.CSSProperties} aria-label={`${accent} accent`} aria-pressed={preferences.accent === accent} onClick={() => update({ ...preferences, accent })}/></ActionGroupItem>)}</ActionGroup></ResponsiveField>
    <ResponsiveField className="ui-appearance__group"><span>Density</span><ActionGroup label="Density" className="ui-segmented">{densityOptions.map(density => <ActionGroupItem key={density} active={preferences.density === density}><button type="button" aria-pressed={preferences.density === density} onClick={() => update({ ...preferences, density })}>{labels[density]}</button></ActionGroupItem>)}</ActionGroup></ResponsiveField>
    <div className="ui-switch-row"><span><strong>Reduce motion</strong><small>Minimize nonessential transitions and animation.</small></span><button type="button" role="switch" className="ui-switch" aria-checked={preferences.reduceMotion} aria-label="Reduce motion" onClick={() => update({ ...preferences, reduceMotion: !preferences.reduceMotion })}/></div>
    <p className="ui-appearance__status" role="status">Changes apply immediately.</p>
  </ResponsiveFieldGroup>;
}
