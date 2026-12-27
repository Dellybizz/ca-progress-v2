import type { Metadata } from "next";
import { DesignSystemTest } from "./design-system-test";

export const metadata: Metadata = {
  title: "Design system test",
  robots: { index: false, follow: false },
};

export default function DesignSystemTestPage() {
  return <DesignSystemTest />;
}
