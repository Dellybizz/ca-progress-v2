import type {UiPreferences} from './contract';

type Options = {
 key:string;
 browserThemeColors?:Readonly<Record<'light'|'dark',string>>;
 defaults:UiPreferences;
 themes:readonly UiPreferences['theme'][];
 accents:readonly UiPreferences['accent'][];
 densities:readonly UiPreferences['density'][];
};

/** This self-contained factory also supplies the generated early browser script. */
export function createAppearanceController(browser:Window, options:Options){
 const root=browser.document.documentElement;
 const media=browser.matchMedia('(prefers-color-scheme: dark)');
 const reduced=browser.matchMedia('(prefers-reduced-motion: reduce)');
 const device=browser.navigator as (Navigator & {deviceMemory?:number;connection?:EventTarget & {saveData?:boolean}}) | undefined;
 const memory=device?.deviceMemory;
 const threads=device?.hardwareConcurrency;
 const limitedMemory=typeof memory==='number'&&memory>0&&memory<=2;
 const limitedThreads=typeof threads==='number'&&threads>0&&threads<=2;
 const listeners=new Set<()=>void>();
 let preferences=read();

 function normalize(value:unknown):UiPreferences {
  const input=value&&typeof value==='object'?value as Partial<UiPreferences>:{};
  return {
   theme:input.theme&&options.themes.includes(input.theme)?input.theme:options.defaults.theme,
   accent:input.accent&&options.accents.includes(input.accent)?input.accent:options.defaults.accent,
   density:input.density&&options.densities.includes(input.density)?input.density:options.defaults.density,
   reduceMotion:typeof input.reduceMotion==='boolean'?input.reduceMotion:options.defaults.reduceMotion,
  };
 }
 function read(){
  try{return normalize(JSON.parse(browser.localStorage.getItem(options.key)||'null'));}
  catch{return normalize(null);}
 }
 function applyMotion(){
  root.dataset.reduceMotion=String(preferences.reduceMotion);
  const mode=preferences.reduceMotion||reduced.matches?'reduced'
   :device?.connection?.saveData||limitedMemory||limitedThreads?'lightweight':'full';
  if(root.dataset.motionMode!==mode)root.dataset.motionMode=mode;
 }
 function apply(){
  const theme=preferences.theme==='system'?(media.matches?'dark':'light'):preferences.theme;
  root.dataset.theme=theme;
  if(options.browserThemeColors){
   browser.document.getElementById('ca-browser-theme')?.setAttribute('content',options.browserThemeColors[theme]);
  }
  root.dataset.themePreference=preferences.theme;
  root.dataset.accent=preferences.accent;
  root.dataset.density=preferences.density;
  applyMotion();
 }
 function update(next:UiPreferences){
  preferences=next;
  apply();
  for(const listener of listeners)listener();
 }
 apply();
 reduced.addEventListener('change',applyMotion);
 device?.connection?.addEventListener?.('change',applyMotion);
 media.addEventListener('change',()=>{
  if(preferences.theme==='system')apply();
 });
 browser.addEventListener('storage',event=>{
  if(event.key===null||event.key===options.key)update(read());
 });
 return {
  getSnapshot:()=>preferences,
  subscribe(listener:()=>void){listeners.add(listener);return ()=>{listeners.delete(listener);};},
  set(next:UiPreferences){
   const value=normalize(next);
   try{browser.localStorage.setItem(options.key,JSON.stringify(value));}catch{/* Keep the selection for this page session. */}
   update(value);
  },
 };
}
