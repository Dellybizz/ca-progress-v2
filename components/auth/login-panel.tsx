"use client";

import { useRouter } from "next/navigation";
import { sanitizeReturnPath } from "@/lib/auth/navigation";
import { AccountLogin } from "./onboarding/accounts";
import { useOnline } from "./onboarding/use-online";

export function LoginPanel({ next, initialError, resetComplete = false }: {
  next: string;
  initialError?: string | null;
  resetComplete?: boolean;
}) {
  const router = useRouter();
  const online = useOnline();

  async function signIn(username: string, password: string, remember: boolean) {
    const response = await fetch("/api/v1/password-auth", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "login", username, password, remember }),
    });
    const result = await response.json().catch(() => null) as {
      authenticated?: boolean;
      applicationUserId?: string;
      error?: { message?: string };
    } | null;
    if (!response.ok || result?.authenticated !== true || !result.applicationUserId) {
      throw new Error(result?.error?.message || "Sign-in failed. Please try again.");
    }

    const sessionResponse = await fetch("/api/v1/session", {
      cache: "no-store",
      credentials: "same-origin",
    }).catch(() => null);
    if (!sessionResponse || (!sessionResponse.ok && sessionResponse.status !== 401)) {
      throw new Error("We couldn't confirm your sign-in. Please try again.");
    }
    const session = await sessionResponse.json().catch(() => null) as {
      authenticated?: boolean;
      user?: { applicationUserId?: string };
    } | null;
    if (!sessionResponse.ok || session?.authenticated !== true || session.user?.applicationUserId !== result.applicationUserId) {
      throw new Error("This browser couldn't keep you signed in. Allow cookies for CA Progress and try again.");
    }

    // Load the destination with the new session instead of reusing a signed-out route.
    window.location.replace(window.location.origin + sanitizeReturnPath(next));
  }

  return <AccountLogin
    online={online}
    error={initialError || ""}
    success={resetComplete ? "Password changed. Log in with your new password." : ""}
    onBack={() => router.push("/welcome")}
    onSignup={() => router.push(`/welcome?next=${encodeURIComponent(next)}`)}
    onRecovery={() => router.push("/account/recover")}
    onProvider={(provider, remember) => window.location.assign(new URL(
      `/auth/${provider === "google" ? "google" : "linkedin"}?next=${encodeURIComponent(next)}&remember=${remember}`,
      window.location.origin,
    ).href)}
    onLogin={signIn}
  />;
}
