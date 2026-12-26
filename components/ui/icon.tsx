import { createElement, type ReactElement, type SVGProps } from "react";
import catalog from "../../config/assets/icon-catalog.json";
import { iconSizes, iconStroke } from "../../config/assets/placements";

export type IconName = keyof typeof catalog.icons | keyof typeof catalog.aliases;
export type IconSize = keyof typeof iconSizes;

type IconNode = { tag: string; attrs: Record<string, string>; children?: IconNode[] };
type IconDefinition = { source: string; viewBox: string; fill: string; stroke: string; nodes: IconNode[] };
const icons = catalog.icons as unknown as Readonly<Record<string, IconDefinition>>;
const aliases = catalog.aliases as Readonly<Record<string, string>>;
function renderNode(node: IconNode, index: number): ReactElement {
  return createElement(node.tag, { ...node.attrs, key: index }, node.children?.map(renderNode));
}

/** The only first-party UI icon renderer. Glyphs are vetted, local and semantic. */
export function Icon({ name, size = iconSizes.normal, ...props }: { name: IconName; size?: number | IconSize } & Omit<SVGProps<SVGSVGElement>, "name" | "size">) {
  const definition = icons[aliases[name] ?? name];
  const dimension = typeof size === "number" ? size : iconSizes[size];
  const accessible = Boolean(props["aria-label"] || props["aria-labelledby"] || props.role === "img");
  return <svg width={dimension} height={dimension} viewBox={definition.viewBox} fill={definition.fill} stroke={definition.stroke} strokeWidth={definition.source === "embedpdf" ? iconStroke.viewer : iconStroke.normal} strokeLinecap="round" strokeLinejoin="round" aria-hidden={accessible ? undefined : true} focusable="false" {...props}>{definition.nodes.map(renderNode)}</svg>;
}
