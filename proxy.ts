import { NextResponse, type NextRequest } from "next/server";
import { PUBLIC_RESOURCES_PATH, PUBLIC_SITE_HOST, PUBLIC_SITE_ORIGIN, isPublicIndexablePath, isPublicResourcesQuery } from "@/config/public-site";
import { updateAuthSession } from "@/lib/auth/proxy";

export async function proxy(request: NextRequest) {
  const host = request.nextUrl.hostname.toLowerCase();
  if (host === "www." + PUBLIC_SITE_HOST) {
    // Preserve paths and query strings; redirect to the sole canonical origin.
    const destination = new URL(PUBLIC_SITE_ORIGIN);
    destination.pathname = request.nextUrl.pathname;
    destination.search = request.nextUrl.search;
    return NextResponse.redirect(destination, 308);
  }
  // A session-cookie presence hint is navigation only, not authorization. The
  // dashboard still verifies the real session. Public landing never reads D1.
  if (request.nextUrl.pathname === "/" && ["GET", "HEAD"].includes(request.method) && request.cookies.has("ca_session")) {
    const response = NextResponse.redirect(new URL("/dashboard", request.nextUrl.origin));
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }
  const response = await updateAuthSession(request);
  const metadataFile = request.nextUrl.pathname === "/robots.txt" || request.nextUrl.pathname === "/sitemap.xml";
  const privateResourcesView = request.nextUrl.pathname === PUBLIC_RESOURCES_PATH
    && (request.cookies.has("ca_session") || !isPublicResourcesQuery(request.nextUrl.searchParams.keys()));
  if (host !== PUBLIC_SITE_HOST || privateResourcesView || (!metadataFile && !isPublicIndexablePath(request.nextUrl.pathname))) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
