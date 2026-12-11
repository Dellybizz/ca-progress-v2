"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { ProfileAboutRows } from "./profile-about-rows";
import { StudyProfilePrivacy } from "@/components/auth/study-profile-privacy";
import { attemptAppliesToSelection, type AttemptOption, type CALevel, type GroupChoice } from "@/lib/profile/validation";
import type { OwnerStudyProfileSettings } from "@/lib/profile/study-profile";

export type ProfileStudyOptions = {
  level: CALevel | "";
  group: GroupChoice | "";
  attemptKey: string;
  dailyMinutes: number;
  attempts: AttemptOption[];
};

type Props = { children: ReactNode; initiallyOpen?: boolean } & (
  | { section: "identity"; name: string; bio: string }
  | { section: "about"; options: ProfileStudyOptions }
  | { section: "privacy"; userId: string; settings: OwnerStudyProfileSettings }
);

const labels = { identity: "Edit name and bio", about: "Edit study settings", privacy: "Edit profile visibility" };

export function ProfileInlineSection(props: Props) {
  const [editing, setEditing] = useState(props.initiallyOpen ?? false);
  const router = useRouter();

  function saved() {
    setEditing(false);
    router.refresh();
  }

  return <div className={`profile-inline-section profile-inline-section--${props.section}`}>
    {editing ? props.section === "privacy"
      ? <div className="profile-inline-fields">
          <StudyProfilePrivacy ownerUserId={props.userId} initialSettings={props.settings} expanded inline onSaved={saved} />
          <Button type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
        </div>
      : <InlineProfileForm {...props} onSaved={saved} onCancel={() => setEditing(false)} />
      : <>
          {props.children}
          <button type="button" className="profile-inline-edit profile-inline-pencil" aria-label={labels[props.section]} onClick={() => setEditing(true)}>
            <Icon name="pencil" size={17} />
          </button>
        </>}
  </div>;
}

function InlineProfileForm(props: Exclude<Props, { section: "privacy" }> & { onSaved: () => void; onCancel: () => void }) {
  const options = props.section === "about" ? props.options : null;
  const [level, setLevel] = useState<CALevel | "">(options?.level ?? "");
  const [group, setGroup] = useState<GroupChoice | "">(options?.group ?? "");
  const [attemptKey, setAttemptKey] = useState(options?.attemptKey ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const effectiveGroup = level === "foundation" ? "not_applicable" : group;
  const attempts = options?.attempts.filter(option => level && effectiveGroup && attemptAppliesToSelection(option, level, effectiveGroup)) ?? [];
  const selectedAttempt = attempts.some(option => option.key === attemptKey) ? attemptKey : "";

  return <form className={props.section === "about" ? "profile-about-form" : "profile-inline-fields"} aria-label={labels[props.section]} onSubmit={async event => {
    event.preventDefault();
    if (busy) return;
    const fields = new FormData(event.currentTarget);
    const body = props.section === "identity"
      ? { section: props.section, displayName: fields.get("displayName"), publicBio: fields.get("publicBio") }
      : { section: props.section, level, group: effectiveGroup, attemptKey: selectedAttempt, dailyTargetMinutes: Number(fields.get("dailyMinutes")) };
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/v1/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json() as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) {
        setError(result.error || "Could not save your changes.");
        return;
      }
      props.onSaved();
    } catch {
      setError("Could not save your changes. Try again.");
    } finally {
      setBusy(false);
    }
  }}>
    <fieldset className="profile-inline-fields" disabled={busy}>
      <legend className="sr-only">{labels[props.section]}</legend>
      {props.section === "identity" ? <>
        <Input label="Display name" name="displayName" defaultValue={props.name} maxLength={80} autoComplete="name" required />
        <label className="ui-field"><span className="ui-field__label">Bio</span>
          <textarea className="ui-field__control" name="publicBio" defaultValue={props.bio} rows={3} maxLength={240} />
        </label>
      </> : <ProfileAboutRows values={[
        <select key="level" aria-label="CA level" value={level} required onChange={event => {
          const next = event.target.value as CALevel | "";
          setLevel(next);
          setGroup(next === "foundation" ? "not_applicable" : "");
        }}>
          <option value="">Select level</option><option value="foundation">Foundation</option><option value="intermediate">Intermediate</option><option value="final">Final</option>
        </select>,
        <select key="group" aria-label="Groups" value={effectiveGroup} required disabled={!level || level === "foundation"} onChange={event => setGroup(event.target.value as GroupChoice | "")}>
          {level === "foundation" ? <option value="not_applicable">All papers</option> : <>
            <option value="">Select groups</option><option value="group_1">Group 1</option><option value="group_2">Group 2</option><option value="both">Both groups</option>
          </>}
        </select>,
        <select key="attempt" aria-label="Target attempt" value={selectedAttempt} required onChange={event => setAttemptKey(event.target.value)}>
          <option value="">Select attempt</option>
          {attempts.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}
        </select>,
        <input key="dailyMinutes" aria-label="Daily study target (minutes)" name="dailyMinutes" type="number" min={15} max={720} step={1} defaultValue={options?.dailyMinutes} required />,
      ]} />}
      {error ? <p role="alert">{error}</p> : null}
      <div className={props.section === "about" ? "profile-about-actions" : "profile-photo-actions"}>
        <Button type="submit" isLoading={busy} loadingLabel="Saving…">{props.section === "about" ? "Save" : "Save changes"}</Button>
        <Button type="button" variant="ghost" onClick={props.onCancel}>Cancel</Button>
      </div>
    </fieldset>
  </form>;
}
