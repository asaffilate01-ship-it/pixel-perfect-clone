import { test } from "node:test";
import assert from "node:assert/strict";
import { entitlementState } from "../src/lib/entitlementState.ts";
import { preferenceStorageKey, preferenceSaveStatus, canApplyRemotePreference } from "../src/lib/preferenceStorage.ts";
test("only a verified membership grants Pro; unknown membership never enables ads", () => {
  const pro = { pro_active: true, ad_free: true };
  assert.deepEqual(entitlementState(false,true,false,false,pro), {loading:false,error:false,pro:true,adFree:true,showAds:false});
  assert.deepEqual(entitlementState(false,true,false,true,pro), {loading:false,error:true,pro:false,adFree:false,showAds:false});
  assert.equal(entitlementState(true,true,false,false,pro).showAds,false);
  assert.equal(entitlementState(false,true,true,false,pro).pro,false);
  assert.equal(entitlementState(false,false,false,false,pro).showAds,true);
  assert.equal(entitlementState(false,false,false,false,pro).pro,false);
});
test("verified free and ad-free-only entitlements are distinct", () => {
  assert.equal(entitlementState(false,true,false,false,{pro_active:false,ad_free:false}).showAds,true);
  assert.equal(entitlementState(false,true,false,false,{pro_active:false,ad_free:true}).showAds,false);
  assert.equal(entitlementState(false,true,false,false,{pro_active:false,ad_free:true}).pro,false);
});
test("guest and individual account local preference keys do not overlap", () => {
  assert.equal(preferenceStorageKey(null),"fz.quizPrefs");
  assert.notEqual(preferenceStorageKey("a"),preferenceStorageKey("b"));
  assert.notEqual(preferenceStorageKey("a"),preferenceStorageKey(null));
});
test("persistence states distinguish actual account sync from local and memory fallbacks", () => {
  assert.equal(preferenceSaveStatus(false,true),"account");
  assert.equal(preferenceSaveStatus(true,false),"device");
  assert.equal(preferenceSaveStatus(false,false),"session");
});
test("stale hydration and cancelled account loads cannot overwrite a newer edit", () => {
  assert.equal(canApplyRemotePreference(1,1,false),true);
  assert.equal(canApplyRemotePreference(1,2,false),false);
  assert.equal(canApplyRemotePreference(1,1,true),false);
});
