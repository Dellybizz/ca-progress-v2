import { LoginPanel } from "@/components/auth/login-panel";
import { sanitizeReturnPath } from "@/lib/auth/navigation";

export const dynamic = "force-dynamic";

const errors: Record<string, string> = {
  google_unavailable: "Google sign-in is not configured for this staging project yet.",
  linkedin_unavailable: "LinkedIn sign-in is not configured for this staging project yet.",
  missing_auth_code: "The sign-in callback was missing its authorization code. Please try again.",
  auth_callback_failed: "We could not complete that sign-in. Please try again.",
  password_invalid: "Username or password is incorrect.",
  password_input: "Enter a valid username and password.",
  password_rate: "Too many attempts. Try again later.",
  password_unavailable: "Sign-in is temporarily unavailable. Please try again.",
  password_session: "This browser couldn't keep you signed in. Allow cookies for CA Progress and try again.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const next = sanitizeReturnPath(typeof params.next === "string" ? params.next : null, "/planner/today");
  const errorKey = typeof params.error === "string" ? params.error : "";
  return <LoginPanel next={next} initialError={errors[errorKey] ?? null} resetComplete={params.reset === "complete"}/>;
}
