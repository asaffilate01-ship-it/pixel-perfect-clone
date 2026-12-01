function checkPack(worker) {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timeout = setTimeout(() => {
      channel.port1.close();
      reject(new Error("No offline pack response"));
    }, 10000);
    channel.port1.onmessage = ({ data }) => {
      clearTimeout(timeout);
      channel.port1.close();
      resolve(data === true);
    };
    worker.postMessage({ type: "check-practice-pack", repair: navigator.onLine }, [channel.port2]);
  });
}

export function prepareOffline(status) {
  const retry = document.getElementById("retry-offline");
  let pending = false;
  let ready = false;
  function render() {
    status.textContent = ready
      ? navigator.onLine
        ? "Both games are ready offline. Bookmark this page to play later."
        : "You’re offline. Both practice games are available."
      : pending
        ? "Checking offline games…"
        : "Offline games aren’t ready. Reconnect and retry to save both games.";
    retry.hidden = ready || pending || !navigator.onLine || !("serviceWorker" in navigator);
    for (const link of document.querySelectorAll("header a[data-online-href]")) {
      if (navigator.onLine) {
        link.href = link.dataset.onlineHref;
        link.removeAttribute("aria-disabled");
      } else {
        link.removeAttribute("href");
        link.setAttribute("aria-disabled", "true");
      }
    }
  }
  async function prepare() {
    if (pending) return;
    pending = true;
    render();
    let timer;
    try {
      const registration = await navigator.serviceWorker.register("./sw.js", { scope: "./" });
      const active = registration.installing ?? registration.waiting;
      if (active && active.state !== "activated") {
        await new Promise((resolve, reject) => {
          function finish(ok) {
            active.removeEventListener("statechange", changed);
            clearTimeout(timer);
            if (ok) resolve();
            else reject(new Error("Offline installation unavailable"));
          }
          function changed() {
            if (active.state === "activated") finish(true);
            if (active.state === "redundant") finish(false);
          }
          timer = setTimeout(() => finish(false), 15000);
          active.addEventListener("statechange", changed);
          changed();
        });
      }
      ready = await checkPack(registration.active);
    } catch {
      ready = false;
    } finally {
      pending = false;
      render();
    }
  }
  retry.onclick = prepare;
  window.addEventListener("offline", render);
  window.addEventListener("online", () => { render(); void prepare(); });
  void prepare();
}
