import { PUBLIC_SITE_ORIGIN } from "@/config/public-site";
import { assetUrl } from "@/lib/assets/catalog";
import type { Metadata, Viewport } from "next";
import {Suspense} from "react";
import {PageTransitionRuntime} from "@/components/shell/navigation-progress";
import "./globals.css";
import { browserThemeColors } from "@/lib/preferences/appearance-bootstrap.generated";
import { appearanceBootScript } from "@/lib/preferences/appearance";
import { AppearanceRuntime } from "@/components/preferences/appearance-runtime";
import { PwaRuntime } from "@/components/pwa/pwa-runtime";
import { APP_RELEASE_CONTRACT } from "@/config/app-release";
import { NativeRuntime } from "@/components/mobile/native-runtime";
import { NativeUpdateGate } from "@/components/mobile/native-update-gate";

import {SetupSyncRuntime} from '@/components/auth/onboarding/setup-sync-runtime';


export const metadata: Metadata = {
  metadataBase: new URL(PUBLIC_SITE_ORIGIN),
  title: { default: "CA Progress", template: "%s · CA Progress" },
  description: "Plan, study and track your CA journey in one focused workspace.",
  applicationName: "CA Progress",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "CA Progress" },
  formatDetection: { telephone: false },
  icons: {
    icon: [{ url: assetUrl("icon.favicon"), sizes: "any" }, { url: assetUrl("icon.appVector"), type: "image/svg+xml" }, { url: assetUrl("icon.app192"), sizes: "192x192", type: "image/png" }],
    apple: [{ url: assetUrl("icon.apple"), sizes: "180x180", type: "image/png" }],
  },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" data-scroll-behavior="smooth" data-accent="indigo" data-density="comfortable" suppressHydrationWarning><head><meta id="ca-browser-theme" name="theme-color" content={browserThemeColors.light} suppressHydrationWarning/><script dangerouslySetInnerHTML={{ __html: appearanceBootScript }}/></head><body><AppearanceRuntime/><Suspense fallback={null}><PageTransitionRuntime/></Suspense>{children}<SetupSyncRuntime ownerId={null}/><NativeRuntime/><NativeUpdateGate/><PwaRuntime releaseVersion={APP_RELEASE_CONTRACT.web.version}/></body></html>;
}
