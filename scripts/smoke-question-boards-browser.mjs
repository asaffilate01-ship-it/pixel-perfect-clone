// Render actual BoardSession, QuestionCard, entitlement provider, checkpoint hook
// and styles against synthetic catalogue/answers only. Never contacts production.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { createServer } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { stableControlPoint } from "./browser-control-target.mjs";

const root=resolve(import.meta.dirname,"..");
const profile=await mkdtemp(join(tmpdir(),"fanzeno-boards-"));
const mock=join(root,"tests/browser/board-fixture/backend.ts");
const fixtureAliases=["@/hooks/useAuth","@/lib/quizPrefs","@/integrations/supabase/client","@/lib/arcadeRooms.functions","@/components/game/ConnectionsArena"];
let server,child,socket,seq=0,origin,touch=false,caseLabel="",lastClick=null;
const pending=new Map(),exceptions=[],consoleErrors=[],externalRequests=[];
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn,label,timeout=15000){
 const end=Date.now()+timeout;let last;
 while(Date.now()<end){try{const value=await fn();if(value)return value;}catch(e){last=e;}await wait(70);}
 throw Error(caseLabel+": "+label+(last?" ("+last.message+")":""));
}
function command(method,params={}){
 return new Promise((resolve,reject)=>{
  const id=++seq,timer=setTimeout(()=>{pending.delete(id);reject(Error("CDP timeout "+method));},15000);
  pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));
 });
}
async function evaluate(expression){
 const r=await command("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
 if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);
 return r.result.value;
}
const check=(expression,label)=>until(()=>evaluate(expression),label);
const json=JSON.stringify;
const active='[aria-label="Active board question"]';
const controls=(selector,kind,name)=>`Array.from(document.querySelectorAll(${json(selector)})).find(e=>!e.disabled&&!e.closest('[inert]')&&e.getClientRects().length&&(${kind==="regex"?`new RegExp(${json(name)},'i').test(e.textContent.trim())`:`e.textContent.trim()===${json(name)}`}))`;
async function clickExpression(expression){
 const point=await until(()=>evaluate(stableControlPoint(expression)),"stable, unobscured control "+expression);
 // Record the point but dispatch only one real pointer action. If the UI
 // fails to transition, the acceptance test still fails (no click retry).
 lastClick={expression,...point};
 if(touch){await command("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[point]});await command("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});}
 else{await command("Input.dispatchMouseEvent",{type:"mousePressed",...point,button:"left",clickCount:1});await command("Input.dispatchMouseEvent",{type:"mouseReleased",...point,button:"left",clickCount:1});}
}
const clickSelector=selector=>clickExpression("document.querySelector("+json(selector)+")");
const clickText=(name,scope="",regex=false)=>clickExpression(controls(scope?scope+" button":"button",regex?"regex":"exact",name));
const hasText=(name,scope="body")=>check(`document.querySelector(${json(scope)})?.textContent.includes(${json(name)})`,"text "+name);
const hasButton=(name,scope="",regex=false)=>check("!!("+controls(scope?scope+" button":"button",regex?"regex":"exact",name)+")","button "+name);
async function noOverflow(){
 const d=await evaluate("({scroll:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth})");
 assert.ok(d.scroll<=d.viewport+2,caseLabel+" horizontal overflow "+json(d));
}
async function visit(mode,account="signed",membership="pro"){
 const url=origin+"/tests/browser/board-fixture/index.html?mode="+mode+"&account="+account+"&membership="+membership;
 const result=await command("Page.navigate",{url});assert.ok(!result.errorText,result.errorText);
 await check("location.href==="+json(url)+"&&document.readyState==='complete'&&!!window.boardFixture","fixture ready");
}
async function reload(){
 await evaluate("window.__oldFixture=true");await command("Page.reload");
 await check("!window.__oldFixture&&document.readyState==='complete'&&!!window.boardFixture","fixture reload");
}
const titles={territory:"Territory","501":"Sports 501",draft:"Draft Five",bingo:"Sports Bingo",tower:"Category Tower",cards:"Stat Cards"};
const wins={territory:"Territory captured","501":"Checkout!",draft:"Full five signed",bingo:"Bingo!",tower:"Tower conquered",cards:"Deck mastered"};
const athletes=["Gianluigi Buffon","Paolo Maldini","Zinedine Zidane","Marta","Ronaldo Nazário"];
const squares=["World champion","Olympic medallist","Premier League","Grand Slam"];
const key=(mode,account="signed")=>"fanzeno:question-board:v1:"+(account==="guest"?"guest":"account:00000000-0000-4000-8000-000000000001")+":"+mode;
const progress=n=>hasText(n+"/1000 completed questions");
async function select(mode,index=0){
 if(mode==="territory")return clickSelector(`[aria-label="Zone ${index+1}"]`);
 if(mode==="bingo")return clickSelector(`[aria-label="${squares[index]}"]`);
 if(mode==="draft")return clickText(athletes[index],"",true);
 if(mode==="tower")return clickText("^Answer for level ","",true);
 if(mode==="cards")return clickText("Challenge next card");
 if(mode==="501")return clickText("^Start .* question","",true);
 throw Error("Unknown board "+mode);
}
async function answer(wrong=false,guest=false){
 await check(`!!document.querySelector(${json(active)})`,"active question");
 if(guest)await clickText(wrong?"Wrong":"Correct",active);
 else{
  await clickText(wrong?"Fixture wrong":"Fixture correct",active,true);
  if(wrong)await clickText("Continue",active);
 }
 await check(`!document.querySelector(${json(active)})`,"question resolved");
}
async function start(mode,account="signed"){
 await visit(mode,account);
 await hasText(titles[mode],"h1");
 await hasButton("Start practice");
 await clickSelector('input[type="checkbox"]');
 await hasText("Saving starts with practice.");
 // Do not wait for persistence after starting: the immediate first move
 // must remain usable while the first checkpoint finishes.
 await clickText("Start practice");
 await progress(0);
 await noOverflow();
}
async function finishDarts(){
 for(let i=0;i<30;i++){
  if(await evaluate("document.body.textContent.includes('Victory')"))return;
  const remaining=await evaluate("Number(document.querySelector('.scoreboard-slate p.font-mono')?.textContent)");
  assert.ok(remaining>=2&&remaining<=501,"valid remaining");
  const checkout=remaining===50||(remaining<=40&&remaining%2===0);
  if(checkout)await clickText("^Checkout ·","",true);
  else{
   const dart=[60,50,40,25].find(value=>remaining-value>=2);
   if(!dart)await clickText("^Setup dart","",true);
   else{
    await clickText("^"+dart+" ·","",true);
    await select("501");
   }
  }
  await answer();
 }
 throw Error("Sports 501 did not reach checkout");
}
try{
 server=await createServer({root,configFile:false,publicDir:false,envDir:false,plugins:[react(),tailwind()],
  resolve:{alias:[...fixtureAliases.map(find=>({find,replacement:mock})),{find:"@",replacement:join(root,"src")}]},
  server:{host:"127.0.0.1",port:0,strictPort:true,watch:{ignored:["**/.output/**"]}},
  clearScreen:false});
 await server.listen();
 origin="http://127.0.0.1:"+server.httpServer.address().port;
 child=spawn(process.env.CHROME_BIN??"google-chrome",["--headless=new","--no-sandbox","--disable-dev-shm-usage","--disable-background-networking","--disable-component-update","--disable-sync","--no-first-run","--no-default-browser-check","--no-proxy-server","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1","--remote-debugging-address=127.0.0.1","--remote-debugging-port=0","--user-data-dir="+profile,"about:blank"],{stdio:["ignore","ignore","pipe"]});
 let chromeError="";child.on("error",e=>{chromeError=e.message;});child.stderr.on("data",b=>{chromeError=(chromeError+b).slice(-2000);});
 const port=await until(async()=>{if(child.exitCode!==null)throw Error(chromeError);return (await readFile(join(profile,"DevToolsActivePort"),"utf8")).split("\n")[0];},"Chrome startup");
 const page=await until(async()=>(await(await fetch("http://127.0.0.1:"+port+"/json/list")).json()).find(p=>p.type==="page"),"CDP page");
 socket=new WebSocket(page.webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.addEventListener("open",resolve,{once:true});socket.addEventListener("error",reject,{once:true});});
 socket.addEventListener("message",event=>{
  const m=JSON.parse(event.data);
  if(m.id){const p=pending.get(m.id);if(!p)return;clearTimeout(p.timer);pending.delete(m.id);if(m.error)p.reject(Error(m.error.message));else p.resolve(m.result);}
  if(m.method==="Runtime.exceptionThrown")exceptions.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);
  if(m.method==="Runtime.consoleAPICalled"&&m.params.type==="error")consoleErrors.push(m.params.args.map(a=>a.value??a.description).join(" "));
  if(m.method==="Network.requestWillBeSent"){const url=m.params.request.url;if(!url.startsWith(origin+"/")&&!/^(data:|blob:|about:|chrome:|devtools:)/.test(url))externalRequests.push(url);}
 });
 await command("Runtime.enable");await command("Network.enable");await command("Page.enable");
 for(const [width,height,mobile] of [[390,844,true],[768,1024,true],[1440,900,false]]){
  touch=mobile;
  await command("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor:1,mobile});
  await command("Emulation.setTouchEmulationEnabled",{enabled:mobile,maxTouchPoints:1});
  for(const mode of Object.keys(titles)){
   caseLabel=mode+" "+width;
   await start(mode);
   await select(mode);await answer();await progress(1);
   // Wrong answers resolve exactly once; then select another question but do
   // not answer. Reload must offer only completed moves, never that question.
   const second=mode==="territory"||mode==="bingo"||mode==="draft"?1:0;
   await select(mode,second);await answer(true);await progress(2);
   const third=mode==="territory"?2:second;
   await select(mode,third);await hasButton("Fixture correct",active,true);
   await noOverflow();
   await reload();await hasButton("Resume board");await clickText("Resume board");await progress(2);
   assert.equal(await evaluate("!!document.querySelector("+json(active)+")"),false,"pending question restored");
   if(mode==="501")await finishDarts();
   else{
    const indices=mode==="territory"?[2,3,4,5,6,7,8,9,10]:mode==="bingo"?[1,2,3]:mode==="draft"?[1,2,3,4]:Array(mode==="tower"?7:9).fill(0);
    for(const i of indices){await select(mode,i);await answer();}
   }
   await hasText(wins[mode]);await hasText("Victory");await noOverflow();
   await clickText("Set up another game");await clickText("Confirm reset");await hasButton("Start practice");
   assert.equal(await evaluate("localStorage.getItem("+json(key(mode))+")"),null,"checkpoint was not deleted");
   console.log("PASS",titles[mode],width,"correct/miss, pending reload, resume, victory, reset");
  }
  for(const mode of Object.keys(titles).filter(mode=>mode!=="bingo")){
   caseLabel="guest gate "+mode+" "+width;await visit(mode,"guest");
   await hasText("This solo arcade game requires Fanzeno Pro.");
   assert.equal(await evaluate("document.body.textContent.includes('Start practice')"),false);
  }
  caseLabel="guest bingo "+width;
  await start("bingo","guest");await select("bingo");await answer(false,true);await progress(1);
  assert.equal(await evaluate("window.boardFixture.state.submissions"),0);
  await clickText("End practice");await clickText("Confirm reset");await hasButton("Start practice");
  console.log("PASS guest access and local-only Bingo",width);
 }
 // Failure and interrupted membership on desktop. These cases are intentionally
 // separate from the 18 complete games to keep the test deterministic.
 caseLabel="question unavailable";await start("territory");
 await evaluate("window.boardFixture.state.unavailable=true");
 await select("territory");await hasText("Fixture question unavailable",active);
 await clickText("Retry",active);await hasText("Fixture question unavailable",active);
 await clickText("Return to board · choose another setup",active);await progress(0);
 await evaluate("window.boardFixture.state.unavailable=false");
 await select("territory");await hasButton("Fixture correct",active,true);
 caseLabel="entitlement interruption";await evaluate("window.boardFixture.state.holdAnswer=true");
 await clickText("Fixture correct",active,true);
 await check("window.boardFixture.state.submissions===1","answer in flight");
 await evaluate("window.boardFixture.setMembership(false)");await hasText("This solo arcade game requires Fanzeno Pro.");
 await evaluate("window.boardFixture.releaseAnswer();window.boardFixture.state.holdAnswer=false;window.boardFixture.setMembership(true)");
 await progress(0);assert.equal(await evaluate("!!document.querySelector("+json(active)+")"),false);
 await select("territory");await answer();await progress(1);
 caseLabel="checkpoint conflict reset";
 const storageKey=key("territory");
 await check("!!localStorage.getItem("+json(storageKey)+")","checkpoint saved");
 const newer=await evaluate(`(()=>{const key=${json(storageKey)},oldValue=localStorage.getItem(key),next=JSON.parse(oldValue);next.savedAt+=1;const newValue=JSON.stringify(next);localStorage.setItem(key,newValue);window.dispatchEvent(new StorageEvent('storage',{key,oldValue,newValue}));return newValue})()`);
 await hasText("Another tab changed the checkpoint");
 await clickText("End practice");await clickText("Confirm reset");await hasText("The checkpoint was not removed.");
 await clickText("Keep playing");await progress(1);
 await clickText("End practice");await clickText("Confirm reset");await clickText("End without deleting checkpoint");await hasButton("Start practice");
 assert.equal(await evaluate("localStorage.getItem("+json(storageKey)+")"),newer,"newer checkpoint overwritten");
 assert.deepEqual(exceptions,[],"Uncaught browser exceptions");
 assert.deepEqual(consoleErrors,[],"Browser console errors");
 assert.deepEqual(externalRequests,[],"Fixture attempted external network");
 console.log("PASS unavailable/retry/cancel, entitlement interruption, cross-tab deletion conflict");
}catch(error){
 if(socket?.readyState===WebSocket.OPEN)try{console.error("Board fixture diagnostics",caseLabel,"last click",JSON.stringify(lastClick),await evaluate("document.body.innerText.slice(0,3000)"));}catch{}
 throw error;
}finally{
 socket?.close();for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error("Browser closed"));}
 if(child&&!child.killed){child.kill("SIGTERM");await Promise.race([new Promise(r=>child.once("exit",r)),wait(2000)]);if(child.exitCode===null)child.kill("SIGKILL");}
 if(server)await server.close();
 await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:150});
}
