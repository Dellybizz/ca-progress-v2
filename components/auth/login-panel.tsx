"use client";

import { useRouter } from "next/navigation";
import { AccountLogin } from "./onboarding/accounts";
import { useOnline } from "./onboarding/use-online";

export function LoginPanel({ next, initialError, resetComplete = false }: {
  next: string;
  initialError?: string | null;
  resetComplete?: boolean;
}) {
  const router = useRouter();
  const online = useOnline();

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
    webNext={next}
  />;
}
