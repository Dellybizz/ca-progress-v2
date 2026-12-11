import { NextResponse, type NextRequest } from "next/server";
import { assertSameOriginMutation } from "@/lib/auth/csrf";
import { getProfileForUser, optionalUser } from "@/lib/auth/server";
import { AvatarPersistenceError, removeUserAvatar, replaceUserAvatar } from "@/lib/profile/service";
import { getOwnedAvatarObject } from "@/lib/resources/r2";

export const dynamic = "force-dynamic";
const allowed = new Map([["image/jpeg", "jpg"], ["image/png", "png"], ["image/webp", "webp"]]);

export async function GET(request: NextRequest) {
  const user = await optionalUser();
  if (!user) return NextResponse.json({ ok: false, error: "Sign in to view this avatar." }, { status: 401 });
  const path = request.nextUrl.searchParams.get("path") || "";
  const object = await getOwnedAvatarObject(user.id, path);
  if (!object) return NextResponse.json({ ok: false, error: "Avatar not found." }, { status: 404 });
  const headers = new Headers({
    "cache-control": "private, max-age=3600",
    etag: object.httpEtag,
    "x-content-type-options": "nosniff",
  });
  object.writeHttpMetadata(headers);
  return new Response(object.body, { headers });
}

export async function POST(request: NextRequest) {
  try {
    assertSameOriginMutation(request);
  } catch {
    return NextResponse.json({ ok: false, error: "Cross-site upload request rejected." }, { status: 403 });
  }
  const user = await optionalUser();
  if (!user) return NextResponse.json({ ok: false, error: "Sign in to upload an avatar." }, { status: 401 });
  const form = await request.formData().catch(() => null);
  if (!form) return NextResponse.json({ ok: false, error: "Invalid photo upload." }, { status: 400 });
  const file = form.get("avatar");
  if (!(file instanceof File)) return NextResponse.json({ ok: false, error: "Choose an image to upload." }, { status: 400 });
  const extension = allowed.get(file.type);
  if (!extension || file.size <= 0 || file.size > 2 * 1024 * 1024) return NextResponse.json({ ok: false, error: "Avatar must be a JPEG, PNG or WebP file no larger than 2 MB." }, { status: 400 });
  const previous = await getProfileForUser(user.id);
  const payload = new Uint8Array(await file.arrayBuffer());
  const matches = (...bytes: number[]) => bytes.every((value, index) => payload[index] === value);
  const validImage = extension === "jpg" ? matches(255, 216, 255)
    : extension === "png" ? matches(137, 80, 78, 71, 13, 10, 26, 10)
    : matches(82, 73, 70, 70) && [87, 69, 66, 80].every((value, index) => payload[8 + index] === value);
  if (!validImage) return NextResponse.json({ ok: false, error: "The file does not match its image format." }, { status: 400 });
  try {
    const result = await replaceUserAvatar({
      userId: user.id,
      previousPath: previous?.avatar_url ?? null,
      payload,
      contentType: file.type,
      extension,
    });
    return NextResponse.json({ ok: true, path: result.path, signedUrl: result.signedUrl });
  } catch (error) {
    const message = error instanceof AvatarPersistenceError && error.stage === "attach"
      ? "Could not attach the avatar to your profile."
      : "Could not upload this avatar.";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    assertSameOriginMutation(request);
  } catch {
    return NextResponse.json({ ok: false, error: "Cross-site removal request rejected." }, { status: 403 });
  }
  const user = await optionalUser();
  if (!user) return NextResponse.json({ ok: false, error: "Sign in to remove your profile photo." }, { status: 401 });
  const { path } = await request.json().catch(() => ({})) ?? {};
  if (typeof path !== "string" || !path) return NextResponse.json({ ok: false, error: "Choose the current profile photo." }, { status: 400 });
  try {
    const profile = await getProfileForUser(user.id);
    if (!profile?.avatar_url) return NextResponse.json({ ok: true });
    if (profile.avatar_url !== path || !await removeUserAvatar(user.id, path)) {
      return NextResponse.json({ ok: false, error: "The photo changed. Reload your profile and try again." }, { status: 409 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "Could not remove your profile photo." }, { status: 500 });
  }
}
