let spreadsheetTrial=false;

export function readViewerRollout(){
 spreadsheetTrial=spreadsheetRolloutEnabled();
}

export function spreadsheetRolloutEnabled(){
 const value=new URLSearchParams(window.location.search).get('viewerRollout');
 if(value==='spreadsheet')return true;
 if(value==='off')return false;
 return spreadsheetTrial;
}

export const subscribeViewerRollout=()=>()=>{};
export const serverViewerRollout=()=>false;
