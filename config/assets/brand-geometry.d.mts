export const brandSymbolPath:string;
export const brandWordPath:string;
export const brandGreenPath:string;
export const brandColors:Readonly<{ink:string;green:string;darkInk:string;darkGreen:string}>;
export function brandSvg(variant:"horizontal"|"symbol"|"square",ink?:string,green?:string):string;
export function brandPdfMark():string;
