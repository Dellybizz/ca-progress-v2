import { readFileSync } from "node:fs";

export function readResponsiveRegistry(source = readFileSync("app/styles/tokens.css", "utf8")) {
  const collect = (pattern) => {
    const entries=[...source.matchAll(pattern)].map(([,name,value])=>[name,Number(value)]);
    if(new Set(entries.map(([name])=>name)).size!==entries.length)throw Error("Duplicate responsive role");
    return Object.fromEntries(entries);
  };
  const viewports=collect(/--viewport-([\w-]+):\s*(\d+)px\s*;/g);
  const containers=collect(/--responsive-container-([\w-]+):\s*(\d+)px\s*;/g);
  const breakpoints = Object.fromEntries(Object.entries(viewports).filter(([name]) => !name.startsWith("fit-")).sort((a,b) => a[1]-b[1]));
  for (const name of ["phone-small","phone-comfort","phone","phone-large","content-comfort","tablet","desktop","wide","expanded"]) {
    if (!viewports[name]) throw Error("Missing responsive viewport role: " + name);
  }
  const ordered = ["phone-small","phone-comfort","phone","phone-large","content-comfort","tablet","desktop","wide","expanded"];
  if (ordered.some((name,i) => i && viewports[name] <= viewports[ordered[i-1]])) throw Error("Responsive viewport roles must increase");
  for (const name of ["data-table","progress-compact","progress-medium","progress-wide"]) if (!containers[name]) throw Error("Missing responsive container role: "+name);
  if (!(containers["progress-compact"] < containers["progress-medium"] && containers["progress-medium"] < containers["progress-wide"])) throw Error("Progress container roles must increase");
  const resolve = (role) => {
    const [kind,name] = role.split(":");
    if (kind === "container" && Object.hasOwn(containers,name)) return containers[name];
    if (kind === "viewport") {
      if (Object.hasOwn(viewports,name)) return viewports[name];
      const match = name.match(/^(.*)-(prev|next)$/);
      if (match && Object.hasOwn(viewports,match[1])) return viewports[match[1]] + (match[2] === "prev" ? -1 : 1);
    }
    throw Error("Unknown responsive role: "+role);
  };
  return {viewports,containers,breakpoints,resolve};
}
