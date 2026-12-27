import type { Preview } from "@storybook/nextjs-vite";
import { useLayoutEffect, type ReactNode } from "react";
import { createAppearanceController } from "../lib/preferences/appearance-controller";
import { themeOptions, accentOptions, densityOptions, defaultUiPreferences, type UiPreferences } from "../lib/preferences/contract";
import { viewportWidths } from "../lib/design/responsive";
import "../app/globals.css";
import "./preview-utilities.css";

let controller: ReturnType<typeof createAppearanceController> | undefined;
function AppearancePreview({ preferences, children }: { preferences: UiPreferences; children: ReactNode }) {
  useLayoutEffect(() => {
    controller ??= createAppearanceController(window, {
      key: "ca-progress:storybook:appearance", defaults: defaultUiPreferences,
      themes: themeOptions, accents: accentOptions, densities: densityOptions,
    });
    controller.set(preferences);
  }, [preferences]);
  return <div className="ca:p-4">{children}</div>;
}

const viewports = {
  phone: { name: `Phone · ${viewportWidths.phone}px`, styles: { width: `${viewportWidths.phone}px`, height: "844px" } },
  smallPhone: { name: `Small phone · ${viewportWidths["phone-small"]}px`, styles: { width: `${viewportWidths["phone-small"]}px`, height: "780px" } },
  largePhone: { name: `Large phone · ${viewportWidths["phone-large"]}px`, styles: { width: `${viewportWidths["phone-large"]}px`, height: "932px" } },
  tabletBoundary: { name: `Tablet boundary · ${viewportWidths.tablet}px`, styles: { width: `${viewportWidths.tablet}px`, height: "1024px" } },
  desktopBoundary: { name: `Desktop boundary · ${viewportWidths.desktop}px`, styles: { width: `${viewportWidths.desktop}px`, height: "900px" } },
  wideBoundary: { name: `Wide boundary · ${viewportWidths.wide}px`, styles: { width: `${viewportWidths.wide}px`, height: "900px" } },
  tablet: { name: "Tablet · 768px", styles: { width: "768px", height: "1024px" } },
  desktop: { name: "Desktop · 1440px", styles: { width: "1440px", height: "900px" } },
};

const preview: Preview = {
  tags: ["autodocs"],
  initialGlobals: {
    theme: defaultUiPreferences.theme, accent: defaultUiPreferences.accent,
    density: defaultUiPreferences.density, reduceMotion: defaultUiPreferences.reduceMotion,
    viewport: { value: undefined, isRotated: false },
  },
  globalTypes: {
    theme: { description: "Production appearance", toolbar: { title: "Theme", icon: "circlehollow", items: [...themeOptions], dynamicTitle: true } },
    accent: { description: "Production accent", toolbar: { title: "Accent", icon: "paintbrush", items: [...accentOptions], dynamicTitle: true } },
    density: { description: "Production density", toolbar: { title: "Density", icon: "listunordered", items: [...densityOptions], dynamicTitle: true } },
    reduceMotion: { description: "Reduced motion preference", toolbar: { title: "Motion", icon: "time", items: [{value: false, title: "Default"}, {value: true, title: "Reduced"}], dynamicTitle: true } },
  },
  parameters: {
    layout: "fullscreen",
    controls: { expanded: true },
    backgrounds: { disable: true },
    viewport: { options: viewports },
    a11y: { test: "error" },
    nextjs: { appDirectory: true },
  },
  decorators: [(Story, context) => <AppearancePreview preferences={{
    theme: context.globals.theme, accent: context.globals.accent,
    density: context.globals.density, reduceMotion: context.globals.reduceMotion,
  }}><Story /></AppearancePreview>],
};

export default preview;
