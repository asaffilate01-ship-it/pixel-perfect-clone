/* Network-first navigation only. Do not cache authenticated pages, API calls, answers or user data. */
const CACHE = "fanzeno-shell-v1";
const FALLBACK = "/fanzeno-offline.html";
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const res = await fetch(FALLBACK, {cache:"reload", credentials:"omit", redirect:"error"});
    if (!res.ok || !res.headers.get("content-type")?.includes("text/html") || !(await res.clone().text()).includes("<title>Offline · Fanzeno</title>")) throw Error("Offline fallback unavailable");
    await (await caches.open(CACHE)).put(FALLBACK,res);
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async()=>{
    for(const key of await caches.keys()) if(key.startsWith("fanzeno-shell-") && key!==CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event=>{
  const request=event.request;
  const url=new URL(request.url);
  if(request.method!=="GET" || request.mode!=="navigate" || url.origin!==self.location.origin) return;
  // The separate, narrower practice worker owns its own validated pack.
  if(url.pathname.startsWith("/practice/") || url.pathname==="/practice") return;
  // Never substitute an offline HTML page for auth callbacks or service endpoints.
  if(/^\/(?:auth|api|_server|_serverFn|_build)(?:\/|$)/.test(url.pathname) || url.searchParams.has("code") || url.searchParams.has("token")) return;
  event.respondWith(fetch(request).catch(async()=>{
    return (await caches.match(FALLBACK,{cacheName:CACHE})) ?? Response.error();
  }));
});
