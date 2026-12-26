import type { CSSProperties } from "react";
import { brandSymbolPath, brandWordPath, brandGreenPath, brandColors } from "../../config/assets/brand-geometry.mjs";
import { brandPlacements, type BrandPlacement } from "../../config/assets/placements";
export { brandSymbolPath, brandWordPath, brandGreenPath };
export function BrandLogo({placement="desktopNavigation",variant:variantOverride,tone:toneOverride,decorative=false}:{placement?:BrandPlacement;variant?:"horizontal"|"symbol";tone?:"auto"|"light"|"mono";decorative?:boolean}){
 const policy=brandPlacements[placement],variant=variantOverride??policy.variant,tone=toneOverride??policy.tone;
 const palette={"--ca-brand-ink":brandColors.ink,"--ca-brand-green":brandColors.green,"--ca-brand-dark-ink":brandColors.darkInk,"--ca-brand-dark-green":brandColors.darkGreen,...(tone==="light"?{color:brandColors.darkInk}:{})} as CSSProperties;
 return <svg className="ca-brand-logo" data-placement={placement} data-tone={tone} viewBox={variant==="symbol"?"0 0 512 224":"0 0 1328 224"} width={variant==="symbol"?512:1328} height={224} role={decorative?undefined:"img"} aria-label={decorative?undefined:"CA Progress"} aria-hidden={decorative||undefined} focusable="false" style={palette}><path fill="currentColor" fillRule="evenodd" d={brandSymbolPath}/><path fill={tone==="mono"?"currentColor":tone==="light"?brandColors.darkGreen:"var(--brand-green,"+brandColors.green+")"} d={brandGreenPath}/>{variant==="horizontal"&&<path fill="currentColor" fillRule="evenodd" d={brandWordPath}/>}</svg>;
}
