import {readFile} from "node:fs/promises";
const assets=[
  ["manifest.webmanifest",/^(application\/manifest\+json|application\/json)$/],
  ["fanzeno-icon.svg",/^image\/svg\+xml$/],
  ["fanzeno-maskable.svg",/^image\/svg\+xml$/],
  ["fanzeno-offline.html",/^text\/html$/],
  ["fanzeno-sw.js",/^(application|text)\/(javascript|ecmascript)$/],
];
export async function checkPwaPublication(base){
  return Promise.all(assets.map(async([file,type])=>{
    const path="/"+file;
    try{
      const response=await fetch(new URL(path,base),{redirect:"error",signal:AbortSignal.timeout(15000)});
      const mime=response.headers.get("content-type")?.split(";")[0].trim().toLowerCase()??"";
      const expected=await readFile(new URL("../public/"+file,import.meta.url));
      return {path,status:response.status,mime,matchesCheckout:response.ok&&type.test(mime)&&expected.equals(Buffer.from(await response.arrayBuffer()))};
    }catch(error){return {path,matchesCheckout:false,error:String(error instanceof Error?error.message:error)};}
  }));
}
