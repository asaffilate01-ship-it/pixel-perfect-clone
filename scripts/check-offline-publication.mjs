import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const directory = new URL("../public/practice/", import.meta.url);
const mimeTypes = {
  svg: /^image\/svg\+xml$/,
  js: /^(application|text)\/(javascript|ecmascript)$/,
  css: /^text\/css$/,
  html: /^text\/html$/,
};

export async function checkOfflinePublication(base) {
  const files = await readdir(directory);
  return Promise.all(files.map(async file => {
    const path = "/practice/" + file;
    try {
      const response = await fetch(new URL(path, base), {
        redirect: "error", headers: { "Cache-Control": "no-cache" }, signal: AbortSignal.timeout(15000),
      });
      const mime = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
      const expected = await readFile(new URL(file, directory));
      const correctType = mimeTypes[file.split(".").pop()]?.test(mime) ?? false;
      const actual = Buffer.from(await response.arrayBuffer());
      const matchesCheckout = response.ok && correctType && expected.equals(actual);
      const hash = value => createHash("sha256").update(value).digest("hex");
      return { path, status: response.status, mime, matchesCheckout, expected_sha256: hash(expected), observed_sha256: hash(actual), age: response.headers.get("age"), etag: response.headers.get("etag"), cache_control: response.headers.get("cache-control") };
    } catch (error) {
      return { path, matchesCheckout: false, error: error.message };
    }
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const results = await checkOfflinePublication(process.env.FANZENO_LIVE_URL || "https://amerfangame.lovable.app");
  console.log(JSON.stringify(results, null, 2));
  if (results.some(result => !result.matchesCheckout)) process.exitCode = 1;
}
