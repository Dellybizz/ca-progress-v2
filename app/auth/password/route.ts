import { NextResponse, type NextRequest } from "next/server";
import { getCloudflareApplicationSession, webSessionCookie } from "@/lib/auth/cloudflare";
import { assertSameOriginMutation } from "@/lib/auth/csrf";
import { sanitizeReturnPath } from "@/lib/auth/navigation";
import { PasswordAuthError, passwordAccount } from "@/lib/auth/password";

export const dynamic = "force-dynamic";

const MAX_FORM_BYTES = 4096;
const privateHeaders = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
const passwordErrors = {
  INVALID_CREDENTIALS: "password_invalid",
  INVALID_INPUT: "password_input",
  RATE_LIMITED: "password_rate",
};

function redirect(destination: URL) {
  return NextResponse.redirect(destination, { status: 303, headers: privateHeaders });
}

function loginError(origin: string, next: string, error: string) {
  const url = new URL("/login", origin);
  url.searchParams.set("next", next);
  url.searchParams.set("error", error);
  return redirect(url);
}

async function readPasswordForm(request: NextRequest) {
  if (
    request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/x-www-form-urlencoded"
    || Number(request.headers.get("content-length") || 0) > MAX_FORM_BYTES
    || !request.body
  ) return null;

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    bytes += chunk.value.byteLength;
    if (bytes > MAX_FORM_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(chunk.value, { stream: true });
  }
  return new URLSearchParams(text + decoder.decode());
}

export async function POST(request: NextRequest) {
  const { origin } = request.nextUrl;
  try { assertSameOriginMutation(request); }
  catch { return new NextResponse("Invalid login origin.", { status: 403, headers: privateHeaders }); }

  const form = await readPasswordForm(request).catch(() => null);
  const next = sanitizeReturnPath(form?.get("next"));
  if (!form) return loginError(origin, next, "password_input");
  try {
    const { session } = await passwordAccount(request, {
      username: form.get("username") || "",
      password: form.get("password") || "",
      remember: form.get("remember") === "on",
      native: false,
    });
    // The ID only correlates the redirect with the newly issued session.
    // The next request still needs the actual HttpOnly cookie.
    const confirmation = new URL("/auth/password", origin);
    confirmation.searchParams.set("session", session.sessionId);
    confirmation.searchParams.set("next", next);
    const response = redirect(confirmation);
    response.cookies.set(webSessionCookie(session));
    return response;
  } catch (error) {
    return loginError(origin, next, error instanceof PasswordAuthError ? passwordErrors[error.code] : "password_unavailable");
  }
}

export async function GET(request: NextRequest) {
  const { origin, searchParams } = request.nextUrl;
  const next = sanitizeReturnPath(searchParams.get("next"));
  const expected = searchParams.get("session");
  if (!expected || !/^[0-9a-f-]{36}$/i.test(expected)) return loginError(origin, next, "password_session");
  try {
    const session = await getCloudflareApplicationSession();
    if (session?.sessionId !== expected) return loginError(origin, next, "password_session");
    return redirect(new URL(origin + next));
  } catch {
    return loginError(origin, next, "password_unavailable");
  }
}
