/* eslint-disable @next/next/no-img-element -- Registered immutable assets are already optimized static files and also run in the native bundle. */
import type { ImgHTMLAttributes } from "react";
import { assetUrl, getAsset, type AssetId, type AssetTarget } from "../../lib/assets/catalog";
export function AssetImage({id,target="web",alt,width,height,loading="lazy",...props}:Omit<ImgHTMLAttributes<HTMLImageElement>,"src"|"srcSet"|"alt"|"width"|"height">&{id:AssetId;target?:AssetTarget;alt:string;width?:number;height?:number}){
 const entry=getAsset(id);
 return <img {...props} src={assetUrl(id,target)} alt={alt} width={width??("width" in entry?entry.width:undefined)} height={height??("height" in entry?entry.height:undefined)} loading={loading} decoding="async"/>;
}
