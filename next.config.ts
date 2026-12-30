import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: { unoptimized: true },
  poweredByHeader: false,
  reactStrictMode: true,
  // OpenNext does not automatically retain arbitrary GitHub Actions variables at
  // Worker runtime. Embed the non-secret build SHA so /api/app-config reports the
  // exact deployment instead of silently falling back to the Phase 0 baseline.
  env: {
    DEPLOY_SHA: process.env.DEPLOY_SHA ?? "development",
  },
  async headers() {
    return [
      { source: "/viewers/pdf/3.6.0-cp-pointer1/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }, { key: "X-Content-Type-Options", value: "nosniff" }] },
      { source: "/viewers/hls/1.6.13/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }, { key: "X-Content-Type-Options", value: "nosniff" }] },
      { source: "/viewers/video/10.10.0-cp5/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }, { key: "X-Content-Type-Options", value: "nosniff" }] },
      { source: "/viewers/spreadsheet/5.0.4-0.20.3-cp1/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }, { key: "X-Content-Type-Options", value: "nosniff" }] },
      { source: "/assets/v1/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }, { key: "X-Content-Type-Options", value: "nosniff" }] },
      { source: "/assets/manifest.json", headers: [{ key: "Cache-Control", value: "public, max-age=0, must-revalidate" }] },
      { source: "/assets/worker-manifest.js", headers: [{ key: "Cache-Control", value: "public, max-age=0, must-revalidate" }] },
    ];
  },
  // Main Notes remains the default. Preserve the original independent editor entry.
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [
        { source: "/notes-2", destination: "/notes-2/index.html" },
        { source: "/notes-2/app", destination: "/notes-2/app/index.html" },
        ...["privacy", "terms", "imprint", "tour"].map(page => ({
          source: `/notes-2/app/${page}`,
          destination: `/notes-2/app/${page}/index.html`,
        })),
      ],
      // Physical v1 handlers (for example bootstrap and capabilities) win first.
      // All other approved v1 paths reuse the established route/service layer.
      fallback: [{ source: "/api/v1/:path*", destination: "/api/:path*" }],
    };
  },
};

export default nextConfig;
