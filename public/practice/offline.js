// Only the narrower practice worker may attest to this public offline pack.
export async function practiceRegistration(serviceWorker, pageUrl, online) {
  const scope = new URL("./", pageUrl).href;
  const script = new URL("./sw.js", pageUrl).href;
  const existing = await serviceWorker.getRegistration(scope);
  const same = existing?.scope === scope ? existing : null;
  if (!online) {
    // Registration can require a network fetch. A cached page must not depend
    // on re-registering its already-installed worker while disconnected.
    if (!same) throw new Error("Practice worker not installed");
    return same;
  }
  try {
    const registration = await serviceWorker.register(script, { scope });
    if (registration.scope !== scope) throw new Error("Unexpected practice scope");
    return registration;
  } catch (error) {
    if (same?.active?.state === "activated") return same;
    throw error;
  }
}

export async function activePracticeWorker(registration, pageUrl, wait = ms => new Promise(resolve => setTimeout(resolve, ms)), attempts = 150) {
  const script = new URL("./sw.js", pageUrl).href;
  for (let i = 0; i <= attempts; i++) {
    const worker = registration.active;
    if (worker?.state === "activated" && worker.scriptURL === script) return worker;
    if (i < attempts) await wait(100);
  }
  throw new Error("Practice worker did not activate");
}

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
    try {
      worker.postMessage({ type: "check-practice-pack", repair: navigator.onLine }, [channel.port2]);
    } catch (error) {
      clearTimeout(timeout);
      channel.port1.close();
      reject(error);
    }
  });
}

export function prepareOffline(status) {
  const retry = document.getElementById("retry-offline");
  let pending = false;
  let ready = false;
  function render() {
    status.textContent = ready
      ? navigator.onLine
        ? "Sports Studio and practice games are ready offline. Bookmark this page to play later."
        : "You’re offline. Sports Studio and practice games are available."
      : pending
        ? "Checking offline games…"
        : "Offline games aren’t ready. Reconnect and retry to save the games.";
    retry.hidden = ready || pending || !navigator.onLine || !("serviceWorker" in navigator);
    for (const link of document.querySelectorAll("a[data-online-href]")) {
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
    try {
      const registration = await practiceRegistration(navigator.serviceWorker, location.href, navigator.onLine);
      const worker = await activePracticeWorker(registration, location.href);
      ready = await checkPack(worker);
    } catch (error) {
      ready = false;
      // A missing pack never prevents play on the loaded page. Record a
      // bounded diagnostic without account data, URLs or credentials.
      console.warn("Practice offline pack unavailable:", error instanceof Error ? error.name + ": " + error.message.slice(0, 160) : "Unknown error");
    } finally {
      pending = false;
      render();
    }
  }
  retry.onclick = prepare;
  window.addEventListener("offline", render);
  window.addEventListener("online", () => { render(); void prepare(); });
  navigator.serviceWorker?.addEventListener("controllerchange", () => { if (!ready && !pending) void prepare(); });
  void prepare();
}
