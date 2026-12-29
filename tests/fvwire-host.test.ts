import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { NextRequest } from "next/server";
import { middleware } from "../middleware";
import {
  buyerMagicLink,
  isFvWireAllowedPath,
  isFvWireHost,
  vendorMagicLink,
} from "../lib/fvwire-host";

const LAYOUT = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
const PRIVATE_PAGE = readFileSync(new URL("../app/fvwire-private/page.tsx", import.meta.url), "utf8");
const CHROME = readFileSync(new URL("../components/FvWireChrome.tsx", import.meta.url), "utf8");
const MIDDLEWARE = readFileSync(new URL("../middleware.ts", import.meta.url), "utf8");

function requestFor(url: string, host: string) {
  return new NextRequest(url, { headers: { host } });
}

describe("fvwire.com white-label host isolation", () => {
  it("recognizes fvwire hosts and allowed RFQ paths only", () => {
    assert.equal(isFvWireHost("fvwire.com"), true);
    assert.equal(isFvWireHost("www.fvwire.com:443"), true);
    assert.equal(isFvWireHost("www.banditwire.com"), false);
    assert.equal(isFvWireAllowedPath("/rfq/" + "a".repeat(48)), true);
    assert.equal(isFvWireAllowedPath("/vendors/rfq/" + "b".repeat(48)), true);
    assert.equal(isFvWireAllowedPath("/api/rfq/buyer/" + "c".repeat(48)), true);
    assert.equal(isFvWireAllowedPath("/"), false);
    assert.equal(isFvWireAllowedPath("/wire"), false);
    assert.equal(isFvWireAllowedPath("/quote"), false);
    assert.equal(isFvWireAllowedPath("/admin"), false);
    assert.equal(isFvWireAllowedPath("/admin/rfqs"), false);
  });

  it("rewrites disallowed fvwire.com routes to the private quote portal", () => {
    for (const path of ["/", "/wire", "/quote", "/admin", "/admin/rfqs"]) {
      const res = middleware(requestFor(`https://fvwire.com${path}`, "fvwire.com"));
      const rewrite = res.headers.get("x-middleware-rewrite") || "";
      assert.match(rewrite, /\/fvwire-private/);
    }
    const allowed = middleware(requestFor(`https://fvwire.com/rfq/${"d".repeat(48)}`, "fvwire.com"));
    assert.equal(allowed.headers.get("x-middleware-rewrite"), null);
    const banditHome = middleware(requestFor("https://www.banditwire.com/", "www.banditwire.com"));
    assert.equal(banditHome.headers.get("x-middleware-rewrite"), null);
  });

  it("keeps FV public chrome free of Bandit branding and builds fvwire magic links", () => {
    assert.match(LAYOUT, /FV Wire/);
    assert.match(LAYOUT, /FvWireChrome/);
    assert.match(CHROME, /FV_WIRE_BRAND\.logoSrc|\/images\/fvwire-logo\.jpg/);
    assert.match(readFileSync(new URL("../lib/fvwire-host.ts", import.meta.url), "utf8"), /\/images\/fvwire-logo\.jpg/);
    assert.match(CHROME, /FV_WIRE_BRAND\.domain|fvwire\.com/);
    assert.match(PRIVATE_PAGE, /Private Quote Portal/);
    assert.match(PRIVATE_PAGE, /please use the quote link emailed to you/i);
    assert.doesNotMatch(CHROME, /Bandit Wire|banditwire\.com|bandit-circle|raccoon/i);
    assert.doesNotMatch(PRIVATE_PAGE, /Bandit Wire|banditwire\.com|Hattiesburg|jason@oodaloli\.com|601-447-7987/);
    assert.match(MIDDLEWARE, /isFvWireHost/);
    assert.equal(buyerMagicLink("fvwire", "abc"), "https://fvwire.com/rfq/abc");
    assert.equal(vendorMagicLink("fvwire", "abc"), "https://fvwire.com/vendors/rfq/abc");
  });
});
