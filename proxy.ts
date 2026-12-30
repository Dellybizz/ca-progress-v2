import { NextResponse, type NextRequest } from "next/server";
import { PUBLIC_SITE_HOST, PUBLIC_SITE_ORIGIN, isPublicIndexablePath } from "@/config/public-site";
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
  const response = await updateAuthSession(request);
  const metadataFile = request.nextUrl.pathname === "/robots.txt" || request.nextUrl.pathname === "/sitemap.xml";
  if (host !== PUBLIC_SITE_HOST || (!metadataFile && !isPublicIndexablePath(request.nextUrl.pathname))) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
