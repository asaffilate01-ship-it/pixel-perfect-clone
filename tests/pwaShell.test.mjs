import {test} from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const load=name=>fs.readFileSync(new URL("../public/"+name,import.meta.url),"utf8");
test("PWA manifest uses same-origin navigation and real icon assets",()=>{
  const manifest=JSON.parse(load("manifest.webmanifest"));
  assert.equal(manifest.scope,"/");
  assert.equal(manifest.start_url,"/");
  assert.equal(manifest.display,"standalone");
  for (const icon of manifest.icons) {
    assert.match(icon.src,/^\/fanzeno-[a-z]+\.svg$/);
    assert.match(load(icon.src.slice(1)),/viewBox="0 0 512 512"/);
  }
  for (const shortcut of manifest.shortcuts) assert.match(shortcut.url,/^\/(?!\/)/);
  assert.match(load("fanzeno-offline.html"),/Practice scores stay separate/);
});
test("root worker handles navigations only and never caches private/API responses",async()=>{
  const handlers=new Map(),writes=[],network=[];
  const fallback={offline:true};
  const cached={ok:true,headers:{get:()=>"text/html"},clone:()=>({text:async()=>"<title>Offline · Fanzeno</title>"})};
  const self={location:{origin:"https://example.org"},addEventListener:(name,fn)=>handlers.set(name,fn),clients:{claim:async()=>{}}};
  const caches={open:async()=>({put:async(...args)=>writes.push(args)}),match:async()=>fallback,keys:async()=>["other-app","fanzeno-kit-pairs-v7","fanzeno-shell-v0"],delete:async()=>true};
  const fetch=async(request,options)=>{network.push([request,options]);if(request==="/fanzeno-offline.html")return cached;throw Error("offline");};
  vm.runInNewContext(load("fanzeno-sw.js"),{self,caches,fetch,URL,Response});
  let installed;
  handlers.get("install")({waitUntil:p=>installed=p});
  await installed;
  assert.equal(writes.length,1);
  assert.equal(writes[0][0],"/fanzeno-offline.html");
  assert.equal(network[0][1].credentials,"omit");
  function invoke(path,mode="navigate",method="GET"){
    let response;
    handlers.get("fetch")({request:{url:new URL(path,self.location.origin).href,mode,method},respondWith:p=>response=p});
    return response;
  }
  for(const path of ["/practice/index.html","/api/score","/auth/callback","/?code=oauth","https://other.example/path","/_serverFn/test"]) assert.equal(invoke(path),undefined);
  assert.equal(invoke("/arcade","cors"),undefined);
  assert.equal(invoke("/arcade","navigate","POST"),undefined);
  assert.equal(await invoke("/profile"),fallback);
  assert.equal(await invoke("/arcade"),fallback);
  assert.equal(writes.length,1);
});
