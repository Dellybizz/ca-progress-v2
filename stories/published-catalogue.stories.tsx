import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import { CuratedLibrary } from "@/components/resources/curated-library";
import type { CuratedResource } from "@/lib/resources/curated-types";

const primary = "/published-catalogue-story";
const alternate = "/alternate-catalogue-story";
const row: CuratedResource = {
  id: "intermediate-audit-paper",
  title: "Intermediate Audit Paper",
  level: "intermediate",
  subject: "Audit",
  group_label: "Group II",
  chapter: "",
  year: 2026,
  session: "September",
  category: "pyq",
  scheme: "New scheme",
  applicability: "",
  has_answer: 0,
};

function CatalogueExample() {
  const [endpoint, setEndpoint] = useState<string | null>(primary);
  return <>
    <button type="button" onClick={() => setEndpoint(null)}>Close catalogue</button>
    <button type="button" onClick={() => setEndpoint(primary)}>Open catalogue</button>
    <button type="button" onClick={() => setEndpoint(alternate)}>Open alternate catalogue</button>
    {endpoint !== null && <CuratedLibrary apiBase={endpoint}/>}
  </>;
}

const meta = {
  title: "Resources/Published catalogue query",
  component: CatalogueExample,
} satisfies Meta<typeof CatalogueExample>;
export default meta;

const requests: { endpoint: string; credentials: RequestCredentials | undefined }[] = [];

export const RetryAndReuse: StoryObj<typeof meta> = {
  beforeEach: () => {
    requests.length = 0;
    const fetch = globalThis.fetch;
    globalThis.fetch = async (input, init) => {
      const endpoint = String(input).replace(/\/api\/curated-resources$/, "");
      if (endpoint !== primary && endpoint !== alternate) return fetch(input, init);
      requests.push({ endpoint, credentials: init?.credentials });
      if (requests.length === 1) return new Response(null, { status: 503 });
      return Response.json([endpoint === primary ? row : { ...row, title: "Alternate Audit Paper" }]);
    };
    return () => { globalThis.fetch = fetch; };
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByRole("button", { name: "Retry" })).toBeVisible());
    await userEvent.click(canvas.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(canvas.getByText(row.title)).toBeVisible());

    await userEvent.click(canvas.getByRole("button", { name: "Close catalogue" }));
    await expect(canvas.queryByText(row.title)).not.toBeInTheDocument();
    await userEvent.click(canvas.getByRole("button", { name: "Open catalogue" }));
    await expect(canvas.getByText(row.title)).toBeVisible();
    await expect(requests).toEqual([
      { endpoint: primary, credentials: "omit" },
      { endpoint: primary, credentials: "omit" },
    ]);

    await userEvent.click(canvas.getByRole("button", { name: "Open alternate catalogue" }));
    await waitFor(() => expect(canvas.getByText("Alternate Audit Paper")).toBeVisible());
    await expect(canvas.queryByText(row.title)).not.toBeInTheDocument();
    await expect(requests).toHaveLength(3);
    await expect(requests[2]).toEqual({ endpoint: alternate, credentials: "omit" });
  },
};
