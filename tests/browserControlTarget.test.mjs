import test from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { stableControlPoint } from "../scripts/browser-control-target.mjs";

function fixture({ shift = 0, hidden = false, disabled = false, ariaDisabled = false,
  inert = false, detached = false, replace = false, resize = false, covered = false } = {}) {
  let frame = 0, scroll = null;
  const icon = {}, overlay = {};
  const control = {
    isConnected: !detached,
    disabled,
    getAttribute: name => name === "aria-disabled" && ariaDisabled ? "true" : null,
    closest: () => inert ? {} : null,
    scrollIntoView: options => { scroll = options; },
    getBoundingClientRect: () => ({ x: 90 + (frame >= 2 ? shift : 0), y: 20,
      width: hidden ? 0 : 120 + (frame >= 2 && resize ? 20 : 0), height: 44 }),
    contains: element => element === control || element === icon,
  };
  const sandbox = {
    document: {
      querySelector: () => frame >= 2 && replace ? {} : control,
      elementFromPoint: () => covered ? overlay : icon,
    },
    requestAnimationFrame: callback => { frame++; callback(); },
  };
  return {
    run: async () => JSON.parse(JSON.stringify(await runInNewContext(
      stableControlPoint("document.querySelector('button')"), sandbox,
    ))),
    scroll: () => scroll,
  };
}

test("a stable visible control accepts a hit on its descendant", async () => {
  const f = fixture();
  assert.deepEqual(await f.run(), { x: 150, y: 42 });
  assert.equal(f.scroll().behavior, "instant");
});

test("a shifted or resized control must be sampled again, never clicked using a stale coordinate", async () => {
  for (const f of [fixture({shift: 18}), fixture({resize: true}), fixture({replace: true})])
    assert.equal(await f.run(), null);
});

test("a detached, hidden, disabled, aria-disabled, inert or covered control is not actionable", async () => {
  for (const options of [{hidden:true},{disabled:true},{ariaDisabled:true},{inert:true},
    {detached:true},{covered:true}])
    assert.equal(await fixture(options).run(), null);
});
