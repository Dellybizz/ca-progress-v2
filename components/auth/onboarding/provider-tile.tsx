import { AssetImage } from '../../assets/asset-image';
import type { AssetTarget } from '../../../lib/assets/catalog';
import './provider-tile.css';
export function ProviderTile({provider,target="web",disabled=false,onClick}:{provider:'google'|'linkedin';target?:AssetTarget;disabled?:boolean;onClick:()=>void}){
 const label=provider==='google'?'Continue with Google':'Continue with LinkedIn';
 return <button type="button" className="ca-provider-tile" aria-label={label} title={label} disabled={disabled} onClick={onClick}><AssetImage id={provider==='google'?'provider.google':'provider.linkedin'} target={target} alt="" aria-hidden="true" width={provider==='google'?26:30} height={provider==='google'?26:30} loading="eager"/></button>;
}
