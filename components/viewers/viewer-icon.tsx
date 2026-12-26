// Compatibility adapter: the original EmbedPDF icon paths are retained in
// config/assets/icon-catalog.json. No PDF engine is loaded for these icons.
import catalog from "../../config/assets/icon-catalog.json";
import { Icon, type IconName } from "../ui/icon";
import {iconSizes} from "../../config/assets/placements";

export type ViewerIconName = keyof typeof catalog.viewerAliases;
export function ViewerIcon({ name, size = iconSizes.normal }: { name: ViewerIconName; size?: number }) {
  return <Icon name={catalog.viewerAliases[name] as IconName} size={size}/>;
}
