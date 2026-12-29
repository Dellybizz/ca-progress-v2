import type { Metadata } from "next";
import { AnimationTest } from "./animation-test";

export const metadata: Metadata = {
  title: "Animation test | CA Progress",
  robots: { index: false, follow: false },
};
export default function AnimationTestPage() { return <AnimationTest/>; }
