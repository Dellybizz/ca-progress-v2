import type { Metadata } from "next";
import { getStudentContext } from "@/lib/academic/student-context";
import { academicCatalogue } from "@/lib/resources/academic-catalogue";
import { ResourcesPreview } from "./resources-preview";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Resources preview | CA Progress",
  robots: { index: false, follow: false },
};

export default async function ResourcesPreviewPage() {
  const [materials, context] = await Promise.all([
    academicCatalogue().catch(error => {
      console.error("Resources preview catalogue unavailable", { type: error instanceof Error ? error.name : "unknown" });
      return null;
    }),
    getStudentContext(),
  ]);

  return <ResourcesPreview materials={materials} initialLevel={context.selection?.level ?? "intermediate"} sessionScope={context.userId ? context.contextKey : undefined} />;
}

