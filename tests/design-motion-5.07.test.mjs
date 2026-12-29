import test from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { appearanceControllerSource } from "../lib/preferences/appearance-bootstrap.generated.ts";
import { defaultUiPreferences, themeOptions, accentOptions, densityOptions } from "../lib/preferences/contract.ts";
import { motionMode, motionScrollBehavior } from "../lib/design/motion-policy.mjs";

function fixture(hints, osReduced = false) {
  const reduce = Object.assign(new EventTarget(), { matches: osReduced });
  const dark = Object.assign(new EventTarget(), { matches: false });
  const connection = Object.assign(new EventTarget(), { saveData: false });
  let stored;
  const browser = Object.assign(new EventTarget(), {
    navigator: { ...hints, connection },
    matchMedia: query => query.includes("reduced-motion") ? reduce : dark,
    localStorage: { getItem: () => stored, setItem: (_key, value) => { stored = value; } },
    document: { documentElement: { dataset: {} } },
  });
  const options = { key:"appearance", defaults:defaultUiPreferences, themes:themeOptions, accents:accentOptions, densities:densityOptions };
  const controller = runInNewContext(`(${appearanceControllerSource})(browser,options)`, {browser,options});
  return { browser, controller, reduce, connection, stored: () => stored };
}

test("the early script classifies available device hints without classifying absent or invalid hints", () => {
  for (const [hints, expected] of [
    [{}, "full"], [{deviceMemory: 8, hardwareConcurrency: 8}, "full"],
    [{deviceMemory: 2, hardwareConcurrency: 8}, "lightweight"],
    [{hardwareConcurrency: 2}, "lightweight"],
    [{deviceMemory: 0, hardwareConcurrency: 0}, "full"],
  ]) {
    const {browser, stored}=fixture(hints);
    assert.equal(motionMode(browser.document),expected);
    assert.equal(stored(),undefined);
  }
});

test("OS and site reduction take priority over lightweight mode and update without a reload", () => {
  const {browser,controller,reduce,connection,stored}=fixture({hardwareConcurrency:8}, true);
  assert.equal(motionMode(browser.document),"reduced");
  connection.saveData=true;
  connection.dispatchEvent(new Event("change"));
  assert.equal(motionMode(browser.document),"reduced");
  reduce.matches=false;
  reduce.dispatchEvent(new Event("change"));
  assert.equal(motionMode(browser.document),"lightweight");
  controller.set({...defaultUiPreferences,reduceMotion:true});
  assert.equal(motionMode(browser.document),"reduced");
  assert.equal(JSON.parse(stored()).reduceMotion,true);
  controller.set(defaultUiPreferences);
  connection.saveData=false;
  connection.dispatchEvent(new Event("change"));
  assert.equal(motionMode(browser.document),"full");
});

test("preview only affects the current document and explicit smooth scrolling follows the active policy", () => {
  const {browser,controller,stored}=fixture({});
  const doc=browser.document;
  assert.equal(motionScrollBehavior(doc),"smooth");
  doc.documentElement.dataset.motionPreview="lightweight";
  assert.equal(motionMode(doc),"lightweight");
  assert.equal(motionScrollBehavior(doc),"instant");
  assert.equal(stored(),undefined);
  controller.set({...defaultUiPreferences,reduceMotion:true});
  assert.equal(motionMode(doc),"reduced");
  assert.equal(motionScrollBehavior(doc),"instant");
});
