"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { PUBLIC_RESOURCES_PATH, PUBLIC_SITE_ORIGIN } from "@/config/public-site";

const title = "ICAI CA Exam Papers and Suggested Answers";
const campaign = new URLSearchParams({ utm_source: "student_share", utm_medium: "referral", utm_campaign: "resources" });
const url = PUBLIC_SITE_ORIGIN + PUBLIC_RESOURCES_PATH + "?" + campaign.toString();

export function SharePublicLibrary() {
  const [status, setStatus] = useState<"copied" | "manual" | null>(null);

  async function share() {
    setStatus(null);
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }

  return <div>
    <Button size="sm" variant="secondary" onClick={share}>Share library</Button>
    {status === "copied" && <span role="status"> Link copied.</span>}
    {status === "manual" && <p><a href={url}>Copy the library link from this link’s menu</a></p>}
  </div>;
}
