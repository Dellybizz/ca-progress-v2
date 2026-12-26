import {createAppearanceController} from './appearance-controller';
import {accentOptions,defaultUiPreferences,densityOptions,themeOptions} from './contract';

const options={
 key:'ca-progress:appearance',defaults:defaultUiPreferences,
 themes:themeOptions,accents:accentOptions,densities:densityOptions,
};
type AppearanceWindow=Window & {caProgressAppearance?:ReturnType<typeof createAppearanceController>};

export const appearanceBootScript=`window.caProgressAppearance??=(${createAppearanceController.toString()})(window,${JSON.stringify(options)});`;

export function browserAppearance(){
 const browser=window as AppearanceWindow;
 return browser.caProgressAppearance??=createAppearanceController(browser,options);
}
