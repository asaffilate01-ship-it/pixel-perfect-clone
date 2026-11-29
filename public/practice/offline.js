export async function prepareOffline(status, page) {
  try {
    const registration = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
    const cache = await caches.open("fanzeno-kit-pairs-v3");
    const url = new URL(page, registration.scope).href;
    if (!(await cache.match(url))) {
      await registration.update();
      const worker = registration.installing ?? registration.waiting;
      if (worker)
        await new Promise((resolve, reject) => {
          function check() {
            if (worker.state === "activated" || worker.state === "redundant") {
              worker.removeEventListener("statechange", check);
              if (worker.state === "activated") resolve();
              else reject(new Error("Installation failed"));
            }
          }
          worker.addEventListener("statechange", check);
          check();
        });
    }
    await navigator.serviceWorker.ready;
    if (!(await cache.match(url))) throw new Error("Missing offline page");
    status.textContent = "Ready offline. Bookmark this page to return without a connection.";
  } catch {
    status.textContent =
      "You can play in this tab. Reopening offline is unavailable in this browser.";
  }
}
