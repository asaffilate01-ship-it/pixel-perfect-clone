// Real browser acceptance of the packaged public practice games.
// Run only against a disposable loopback server and temporary browser profile.
// Node 22 built-in WebSocket + Chrome DevTools Protocol; no app dependencies.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {spawn} from "node:child_process";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {pathToFileURL} from "node:url";
const root=resolve(process.argv[2]??".output/public","practice");
const chrome=process.env.CHROME_BIN??"google-chrome";
const files=new Set(["checked.js","world.js","players.js","records.js","studio.html","studio.css","studio-engine.js","studio.js","seasons.js","circuit.html","circuit.js","circuit-engine.js","honours.js","board.js","circuit.css","final.svg","rare.svg","oche.svg","index.html","training.html","practice.css","practice.js","kit-pairs.js","offline.js","training.js","drills.js","sw.js","podium.html","podium.js","podium-engine.js","podium.css","podium.svg"]);
const profile=await mkdtemp(join(tmpdir(),"fanzeno-browser-"));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let networkEnabled=true,server,child,socket,seq=0;
const pending=new Map(),exceptions=[],workerDiagnostics=[],requests=[];
async function until(fn,label,timeout=20000){
 const end=Date.now()+timeout;let failure;
 while(Date.now()<end){try{const value=await fn();if(value)return value;}catch(e){failure=e;}await wait(100);}
 throw Error("Timed out: "+label+(failure?" ("+failure.message+")":""));
}
function command(method,params={}){
 return new Promise((resolve,reject)=>{
  const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error("CDP timeout "+method));},15000);
  pending.set(id,{resolve,reject,timer});
  socket.send(JSON.stringify({id,method,params}));
 });
}
async function evaluate(expression){
 const res=await command("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
 if(res.exceptionDetails)throw Error(res.exceptionDetails.exception?.description??res.exceptionDetails.text);
 return res.result.value;
}
async function waitFor(expression,label){return until(()=>evaluate(expression),label);}
async function visit(path,selector){
 const url=origin+"/practice/"+path;
 const result=await command("Page.navigate",{url});
 assert.ok(!result.errorText,result.errorText);
 await waitFor("location.href==="+JSON.stringify(url)+" && document.readyState==='complete' && !!document.querySelector("+JSON.stringify(selector)+")","load "+path);
}
async function reload(selector){
 await evaluate("window.__fanzenoOldDocument=true");
 await command("Page.reload");
 await waitFor("!window.__fanzenoOldDocument && document.readyState==='complete' && !!document.querySelector("+JSON.stringify(selector)+")","reload page");
}
let touch=false,origin;
async function click(selector){
 const point=await evaluate("(function(){const el=document.querySelector("+JSON.stringify(selector)+"); if(!el||el.disabled||el.hidden||el.getAttribute('aria-disabled')==='true')return null;el.scrollIntoView({block:'center',inline:'center'});const r=el.getBoundingClientRect();return r.width&&r.height?{x:r.x+r.width/2,y:r.y+r.height/2}:null;})()");
 assert.ok(point,"visible clickable "+selector);
 if(touch){
  await command("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[point]});
  await command("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
 }else{
  await command("Input.dispatchMouseEvent",{type:"mousePressed",...point,button:"left",clickCount:1});
  await command("Input.dispatchMouseEvent",{type:"mouseReleased",...point,button:"left",clickCount:1});
 }
}
async function enter(selector,value){
 await click(selector);
 await evaluate("document.querySelector("+JSON.stringify(selector)+").select()");
 await command("Input.insertText",{text:String(value)});
}
async function viewport(width,height,mobile){
 touch=mobile;
 await command("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile});
 await command("Emulation.setTouchEmulationEnabled",{enabled:mobile,maxTouchPoints:1});
}
async function noOverflow(){
 const dimensions=await evaluate("({scroll:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth})");
 assert.ok(dimensions.scroll<=dimensions.viewport+2,"horizontal overflow: "+JSON.stringify(dimensions));
}
try{
 server=createServer(async(req,res)=>{
  const url=new URL(req.url,"http://127.0.0.1"),name=url.pathname.slice("/practice/".length);
  if(requests.length<100)requests.push({path:url.pathname,online:networkEnabled});
  if(!networkEnabled){res.writeHead(503);res.end("Synthetic offline");return;}
  if(!url.pathname.startsWith("/practice/")||!files.has(name)){res.writeHead(404);res.end();return;}
  try{
   const data=await readFile(join(root,name));
   const type=name.endsWith(".svg")?"image/svg+xml":name.endsWith(".js")?"text/javascript":name.endsWith(".css")?"text/css":"text/html";
   res.writeHead(200,{"Content-Type":type+"; charset=utf-8","Cache-Control":"no-store","Connection":"close"});
   res.end(data);
  }catch{res.writeHead(404);res.end();}
 });
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
 origin="http://127.0.0.1:"+server.address().port;
 child=spawn(chrome,["--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-background-networking","--disable-component-update","--disable-sync","--no-first-run","--no-default-browser-check","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1","--remote-debugging-address=127.0.0.1","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{stdio:["ignore","ignore","pipe"]});
 let chromeError="";
 child.on("error",e=>{chromeError=e.message;});
 child.stderr.on("data",b=>{chromeError=(chromeError+b.toString()).slice(-2000);});
 const port=await until(async()=>{
  if(child.exitCode!==null)throw Error("Chrome exited: "+chromeError);
  const p=(await readFile(join(profile,"DevToolsActivePort"),"utf8")).split("\n")[0];
  return /^\d+$/.test(p)?p:null;
 },"Chrome startup");
 const page=await until(async()=>(await (await fetch("http://127.0.0.1:"+port+"/json/list")).json()).find(p=>p.type==="page"),"browser page");
 socket=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.addEventListener("open",resolve,{once:true});socket.addEventListener("error",reject,{once:true});});
 socket.addEventListener("message",event=>{
  const msg=JSON.parse(event.data);
  if(msg.id){const p=pending.get(msg.id);if(!p)return;clearTimeout(p.timer);pending.delete(msg.id);if(msg.error)p.reject(Error(msg.error.message));else p.resolve(msg.result);}
  if(msg.method==="Runtime.exceptionThrown")exceptions.push(msg.params.exceptionDetails.text+" "+(msg.params.exceptionDetails.exception?.description??""));
  if(msg.method==="Runtime.consoleAPICalled"&&["warning","error"].includes(msg.params.type)&&workerDiagnostics.length<30)workerDiagnostics.push(msg.params.args.map(a=>a.value??a.description).join(" ").slice(0,400));
  if(msg.method==="ServiceWorker.workerErrorReported"&&workerDiagnostics.length<30)workerDiagnostics.push(JSON.stringify(msg.params.errorMessage).slice(0,400));
 });
 await command("Runtime.enable");await command("Page.enable");await command("Network.enable");await command("ServiceWorker.enable");
 await visit("index.html","#board button:nth-child(12)");
 // Let the initial service worker installation finish before exercising rapid
 // reloads. Verify the complete pack rather than assume registration succeeded.
 await waitFor("navigator.serviceWorker.controller && document.querySelector('#offline').textContent.includes('ready offline')","initial offline pack");
 const {drill}=await import(pathToFileURL(join(root,"drills.js")).href);
 const layouts=[{width:390,height:844,mobile:true,sport:"cricket"},{width:768,height:1024,mobile:true,sport:"basketball"},{width:1440,height:900,mobile:false,sport:"darts"}];
 for(const config of layouts){
  await viewport(config.width,config.height,config.mobile);
  await visit("index.html","#board button:nth-child(12)");
  await evaluate("localStorage.setItem('fanzeno:kit-pairs:v1',"+JSON.stringify(JSON.stringify({players:2,deck:[3,7,3,7,9,9,10,10,11,11,23,23],moves:[]}))+")");
  await reload("#board button:nth-child(12)");
  await waitFor("document.querySelector('#players').value==='2'","two-player restored");
  await noOverflow();
  await click("#board button:nth-child(1)");await click("#board button:nth-child(2)");
  await waitFor("!document.querySelector('#advance').hidden","mismatch cover");
  await click("#advance");
  assert.match(await evaluate("document.querySelector('#turn').textContent"),/Player 2/);
  await click("#board button:nth-child(1)");await click("#board button:nth-child(3)");
  assert.equal(await evaluate("document.querySelectorAll('#board [data-face=matched]').length"),2);
  await reload("#board button:nth-child(12)");
  await waitFor("document.querySelectorAll('#board [data-face=matched]').length===2","matched pair retained");
  assert.match(await evaluate("document.querySelector('#turn').textContent"),/Player 2/);
  for(const [a,b] of [[2,4],[5,6],[7,8],[9,10],[11,12]]){await click("#board button:nth-child("+a+")");await click("#board button:nth-child("+b+")");}
  assert.match(await evaluate("document.querySelector('#feedback').textContent"),/Player 2 wins/);
  await click("#restart");assert.equal(await evaluate("document.querySelectorAll('#board [data-face=down]').length"),12);
  if(!config.mobile){
   await evaluate("document.querySelector('#board button').focus()");
   assert.equal(await evaluate("document.activeElement===document.querySelector('#board button')"),true);
   // CDP requires the Enter character to trigger native button activation.
   await command("Input.dispatchKeyEvent",{type:"keyDown",key:"Enter",code:"Enter",windowsVirtualKeyCode:13,nativeVirtualKeyCode:13,text:"\r",unmodifiedText:"\r"});
   await command("Input.dispatchKeyEvent",{type:"keyUp",key:"Enter",code:"Enter",windowsVirtualKeyCode:13,nativeVirtualKeyCode:13});
   await waitFor("document.querySelectorAll('#board [data-face=up]').length===1","keyboard Enter card flip");
   await evaluate("document.querySelector('#board button:nth-child(2)').focus()");
   await command("Input.dispatchKeyEvent",{type:"rawKeyDown",key:" ",code:"Space",windowsVirtualKeyCode:32,nativeVirtualKeyCode:32});
   await command("Input.dispatchKeyEvent",{type:"keyUp",key:" ",code:"Space",windowsVirtualKeyCode:32,nativeVirtualKeyCode:32});
   await waitFor("document.querySelectorAll('#board [data-face=up]').length===2 || document.querySelectorAll('#board [data-face=matched]').length===2","keyboard Space second card");
   if(await evaluate("!document.querySelector('#advance').hidden"))await click("#advance");
  }
  console.log("PASS Kit Pairs",config.width,"two players, mismatch, match, refresh, win, restart");
  await visit("training.html","#prompt");
  const seed=42;
  await evaluate("localStorage.setItem('fanzeno:drills:last',"+JSON.stringify(config.sport)+");localStorage.setItem("+JSON.stringify("fanzeno:drills:v1:"+config.sport)+","+JSON.stringify(JSON.stringify({seed,answers:[],reviewed:0}))+")");
  await reload("#prompt");
  await waitFor("document.querySelector('#sport').value==="+JSON.stringify(config.sport)+" && document.querySelector('#pack-progress').value===0","training setup");
  await noOverflow();
  for(let i=0;i<3;i++){
   const answer=drill(config.sport,seed,i).answer;
   await enter("#answer",i===1?answer+1:answer);
   await click("#entry button");
   await waitFor("document.querySelector('#entry').hidden && !document.querySelector('#next').hidden","submitted drill");
   if(i===0){
    await reload("#prompt");
    await waitFor("document.querySelector('#entry').hidden && document.querySelector('#pack-progress').value===1","answered drill retained");
    assert.match(await evaluate("document.querySelector('#result').textContent"),/Correct/);
   }
   await click("#next");
  }
  assert.match(await evaluate("document.querySelector('#prompt').textContent"),/2 of 3 correct first time/);
  await click("#retry-drill");
  await enter("#answer",drill(config.sport,seed,1).answer);await click("#entry button");
  await waitFor("document.querySelector('#review-list').textContent.includes('Correct on retry')","missed drill recovery");
  assert.match(await evaluate("document.querySelector('#prompt').textContent"),/2 of 3 correct first time/);
  await click("#history summary");
  await waitFor("document.querySelector('#history').open && document.querySelector('#history-summary').textContent.includes('2 of 3')","rendered pack history");
  assert.match(await evaluate("document.querySelector('#history-summary').textContent"),/2 of 3/);
  await visit("podium.html","#game");
  // This disposable browser profile plays the daily draw anew at each width.
  await evaluate("Object.keys(localStorage).filter(k=>k.startsWith('fanzeno:podium:v1:')).forEach(k=>localStorage.removeItem(k))");
  await reload("[data-pick]");
  await noOverflow();
  await click("#help");await click("dialog[open] button");
  for(let round=0;round<3;round++){
   for(let j=0;j<3;j++)await click('[data-pick="'+j+'"]');
   assert.equal(await evaluate("document.querySelector('#lock').disabled"),true);
   await click('[data-star="1"]');
   if(round===0){
    await reload("#lock:not(:disabled)");
    await click('[data-pick="1"]');
    assert.equal(await evaluate("document.querySelector('#lock').disabled"),true);
    await click('[data-pick="1"]');await click('[data-star="2"]');
   }
   await noOverflow();
   await click("#lock");
   await waitFor("document.querySelectorAll('#game .row').length===3","three scored picks");
   if(round<2)await click("#next");
  }
  await noOverflow();
  await click("#archive");
  assert.equal(await evaluate("document.querySelectorAll('[data-day]').length"),7);
  await click("[data-day]");await click("#daily");
  await click("#again");await waitFor("document.querySelectorAll('[data-pick]').length===8","fresh practice");
  console.log("PASS Podium Picks",config.width,"daily, double, resume, result, archive and practice");
  console.log("PASS Score School",config.width,config.sport,"three drills, refresh, retry and history");
 }
 await waitFor("navigator.serviceWorker.controller && document.querySelector('#offline').textContent.includes('ready offline')","complete offline pack");
 // Disable both the tab network and the loopback origin. A cache miss cannot
 // succeed via HTTP; the worker must serve the actual packaged pages.
 networkEnabled=false;
 await command("Network.emulateNetworkConditions",{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
 await visit("index.html","#board button:nth-child(12)");
 await waitFor("!navigator.onLine && document.querySelector('#offline').textContent.includes('Sports Studio and practice games are available')","offline Kit Pairs");
 assert.equal(await evaluate("document.querySelector('header a[data-online-href]').hasAttribute('href')"),false);
 await click("#board button[data-face=down]");
 await visit("training.html","#prompt");
 await waitFor("!navigator.onLine && document.querySelector('#offline').textContent.includes('Sports Studio and practice games are available')","offline Score School");
 assert.match(await evaluate("document.querySelector('#prompt').textContent"),/2 of 3 correct first time/);
 await click("#next");
 await waitFor("!document.querySelector('#entry').hidden","offline next pack");
 await visit("podium.html","#share");
 await waitFor("!navigator.onLine && document.querySelector('#offline').textContent.includes('Sports Studio and practice games are available')","offline Podium Picks");
 await click("#again");await click('[data-pick="0"]');
 assert.equal(await evaluate("document.querySelectorAll('[data-pick][aria-pressed=true]').length"),1);
 await visit("circuit.html?game=final","#start");
 await click("#start");await click("#pick0");await click("#next");
 await waitFor("document.querySelector('#pick0')","offline second Final Call question");
 await visit("circuit.html?game=rare","#start");
 await click("#start");await click("#pass");await click("#next");
 await visit("studio.html?mode=recall&q=world%20test%20championship","#start");
 await click('[data-act="order:1"]');await click("#start");
 for(const name of ["India","Australia","Australia","New Zealand","South Africa"]){
   await enter("form input",name);await click("form button");
 }
 await waitFor("document.querySelector('#studio h2')?.textContent.includes('30 pts · 3 / 3')","any-order recall skips duplicates and incorrect guesses");
 await noOverflow();
 await visit("studio.html?mode=sprint&q=world%20test%20championship","#start");
 await click("#type");await noOverflow();
 await click("#start");await click('[data-act="pause"]');
 await waitFor("document.querySelector('#rest').open","pause control");
 await click("#resume");
 await waitFor("!document.querySelector('#rest').open","resume control");
 for(let i=1;i<=3;i++){
   await waitFor("document.querySelector('.round small')?.textContent.includes('"+i+" of 3')","question "+i+" active after resuming");
   await click('[data-act="skip"]');
 }
 await waitFor("document.querySelector('.retry')","missed questions available");
 await click('[data-act="retry"]');
 await waitFor("document.querySelector('.round small')?.textContent.includes('1 of 3')","retry missed questions");
 await noOverflow();
 await visit("studio.html?mode=darts&sources=2","#start");
 await click("#choose");
 assert.ok(await evaluate("parseInt(document.querySelector('#found').textContent,10) >= 76"));
 await click('[data-act="pack:454"]');
 await waitFor("document.querySelector('#fresh').textContent.includes('ESPN + International results')","second source shown offline");
 await noOverflow();
 await visit("studio.html?mode=darts&pack=162","#start");
 assert.equal(await evaluate("document.documentElement.classList.contains('large')"),true);
 await click("#type");await click("#start");
 await waitFor("document.querySelector('.round h2')?.textContent.includes('Who won gold')","Olympic Quiz Darts");
 await visit("circuit.html?game=oche","#start");
 await click("#start");
 await waitFor("document.querySelector('#studio #start')","offline Quiz Darts");
 await click("#start");
 await waitFor("document.querySelector('.choices button')","question before dart");
 await click('[data-act="skip"]');
 await waitFor("document.querySelector('[data-act=next]') && !document.querySelector('#throw')","no dart for a skip");
 await visit("circuit.html?game=oche&drill=1","#start");
 await click('[data-field="level"][data-index="0"]');
 await waitFor("document.querySelector('[data-field=level][aria-pressed=true]')?.dataset.index==='0' && document.querySelector('button#start')","easy checkout drill ready");
 await evaluate("new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))");
 await click("button#start");
 await waitFor("document.querySelectorAll('[data-hit]').length===82","rendered dartboard");
 const double=Number((await evaluate("document.querySelector('#left').textContent")).split(" ")[0])/2;
 await click('[data-field="ring"][data-index="1"]');await click("#bed"+double);await click("#throw");
 await waitFor("document.querySelector('h1')?.textContent.includes('100')","double checkout");
 assert.deepEqual(exceptions,[],"Uncaught browser exceptions");
 console.log("PASS offline cache recovery for Sports Studio and six practice games");
}catch(error){
 if(socket?.readyState===WebSocket.OPEN){
  try{console.error("Offline readiness diagnostics",JSON.stringify(await evaluate("(async()=>({secure:isSecureContext,online:navigator.onLine,status:document.querySelector('#offline')?.textContent,controller:navigator.serviceWorker?.controller?.state,registrations:navigator.serviceWorker? (await navigator.serviceWorker.getRegistrations()).map(r=>({scope:r.scope,active:r.active?.state,installing:r.installing?.state,waiting:r.waiting?.state})):[],caches:await caches.keys()}))()")));}catch{/* preserve original failure */}
 }
 console.error("Practice worker messages",JSON.stringify(workerDiagnostics));console.error("Loopback requests",JSON.stringify(requests));
 throw error;
}finally{
 if(socket)socket.close();
 for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error("Browser closed"));}
 if(child&&!child.killed){child.kill("SIGTERM");await Promise.race([new Promise(r=>child.once("exit",r)),wait(2000)]);if(child.exitCode===null)child.kill("SIGKILL");}
 if(server)await new Promise(r=>server.close(r));
 await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:150});
}
