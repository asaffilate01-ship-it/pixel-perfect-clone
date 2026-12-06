import { readdir, readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const directory = new URL("../public/practice/", import.meta.url);
const mimeTypes = {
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
        redirect: "error", signal: AbortSignal.timeout(15000),
      });
      const mime = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
      const expected = await readFile(new URL(file, directory));
      const correctType = mimeTypes[file.split(".").pop()]?.test(mime) ?? false;
      const matchesCheckout = response.ok && correctType &&
        expected.equals(Buffer.from(await response.arrayBuffer()));
      return { path, status: response.status, mime, matchesCheckout };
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
