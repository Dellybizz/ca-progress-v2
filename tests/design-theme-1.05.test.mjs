import assert from 'node:assert/strict';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {createAppearanceController} from '../lib/preferences/appearance-controller.ts';
import {appearanceControllerSource,browserThemeColors} from '../lib/preferences/appearance-bootstrap.generated.ts';
import {themeOptions,accentOptions,densityOptions,defaultUiPreferences} from '../lib/preferences/contract.ts';

const options={key:'ca-progress:appearance',themes:themeOptions,accents:accentOptions,densities:densityOptions,defaults:defaultUiPreferences,browserThemeColors};

function browserFixture(stored=null){
 const events=new EventTarget();
 const media=new EventTarget();
 const root={dataset:{}};
 const themeColor=new Map();
 media.matches=false;
 return {
  document:{documentElement:root,getElementById:id=>id==="ca-browser-theme"?{setAttribute:(name,value)=>themeColor.set(name,value)}:null},
  themeColor,
  localStorage:{getItem:()=>stored,setItem:(_key,value)=>{stored=value;}},
  get stored(){return stored;},
  matchMedia:()=>media,
  addEventListener:events.addEventListener.bind(events),
  osDark(dark){media.matches=dark;media.dispatchEvent(new Event('change'));},
  otherTab(value,key=options.key){stored=value;events.dispatchEvent(Object.assign(new Event('storage'),{key}));},
 };
}

test('first-paint controller restores valid fields and resolves system mode immediately',()=>{
 const fixture=browserFixture(JSON.stringify({theme:'invalid',accent:'emerald',density:'compact',reduceMotion:true}));
 fixture.osDark(true);
 // The generated literal is the exact script body shipped before hydration.
 runInNewContext(`window.caProgressAppearance??=(${appearanceControllerSource})(window,options);`,{window:fixture,options});
 assert.equal(fixture.caProgressAppearance.getSnapshot().theme,'system');
 assert.equal(fixture.themeColor.get('content'),browserThemeColors.dark);
 assert.deepEqual(fixture.document.documentElement.dataset,{theme:'dark',themePreference:'system',accent:'emerald',density:'compact',reduceMotion:'true'});
});

test('explicit modes override the OS, then switching to System restores live updates',()=>{
 const fixture=browserFixture();
 const controller=createAppearanceController(fixture,options);
 const root=fixture.document.documentElement;
 controller.set({...defaultUiPreferences,theme:'dark'});
 fixture.osDark(false);
 assert.equal(root.dataset.theme,'dark');
 assert.equal(JSON.parse(fixture.stored).theme,'dark');
 controller.set({...defaultUiPreferences,theme:'light'});
 fixture.osDark(true);
 assert.equal(root.dataset.theme,'light');
 assert.equal(fixture.themeColor.get('content'),browserThemeColors.light);
 controller.set(defaultUiPreferences);
 assert.equal(root.dataset.theme,'dark');
 fixture.osDark(false);
 assert.equal(root.dataset.theme,'light');
 assert.equal(fixture.themeColor.get('content'),browserThemeColors.light);
});

test('cross-tab updates and storage clears notify controls, and blocked storage still permits changes',()=>{
 const fixture=browserFixture();
 const controller=createAppearanceController(fixture,options);
 let changes=0;
 const unsubscribe=controller.subscribe(()=>{changes++;});
 fixture.otherTab(JSON.stringify({...defaultUiPreferences,theme:'dark'}));
 assert.equal(controller.getSnapshot().theme,'dark');
 fixture.otherTab(null,null);
 assert.equal(controller.getSnapshot().theme,'system');
 fixture.localStorage.setItem=()=>{throw new Error('blocked storage');};
 controller.set({...defaultUiPreferences,theme:'light'});
 assert.equal(fixture.document.documentElement.dataset.theme,'light');
 assert.equal(changes,3);
 unsubscribe();
 fixture.otherTab('not json');
 assert.equal(controller.getSnapshot().theme,'system');
 assert.equal(changes,3);
});
