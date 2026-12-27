"use client";

export const workspaceContentId = "workspace-content";

export function SkipToWorkspaceContent() {
  return <a className="shell-skip-link" href={`#${workspaceContentId}`} onClick={event => {
    const content = event.currentTarget.ownerDocument.getElementById(workspaceContentId);
    if (!content) return;
    event.preventDefault();
    content.focus();
    content.scrollIntoView({ block: "nearest" });
  }}>Skip to content</a>;
}
