import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  parseDestinationAccessorials,
  priority1AccessorialsForDelivery,
} from "../lib/freight/accessorials";
import {
  buildRateQuoteRequest,
  buildSuggestedClassRequest,
  isPriority1Configured,
  parseRateQuoteResponse,
  parseSuggestedClassResponse,
  rateAcrossWarehouseZips,
  requestLtlRates,
  requestSuggestedClass,
  selectLowestValidRate,
} from "../lib/freight/priority1";
import type { Priority1HandlingItem } from "../lib/freight/packaging";

const ITEMS: Priority1HandlingItem[] = [
  {
    freightClass: "70",
    packagingType: "Pallet",
    units: 1,
    pieces: 50,
    totalWeight: 3145,
    length: 48,
    width: 40,
    height: 48,
    isStackable: false,
    isHazardous: false,
    isUsed: false,
    isMachinery: false,
    nmfcItemCode: null,
    nmfcSubCode: null,
    description: "Coiled single-loop pallet",
  },
];

const OPENAPI_RATE_RESPONSE = {
  id: 123456,
  rateQuotes: [
    {
      id: 21108,
      carrierName: "Southeastern Freight",
      carrierCode: "SEFL",
      serviceLevel: "STANDARD",
      serviceLevelDescription: null,
      transitDays: 4,
      laneType: "DIRECT",
      deliveryDate: "2027-01-01T20:23:55.0464879+00:00",
      effectiveDate: "2026-12-28T20:23:55.046488+00:00",
      expirationDate: "2027-01-04T20:23:55.046488+00:00",
      totalNewCarrierLiabilityAmount: 0,
      totalUsedCarrierLiabilityAmount: 0,
      totalMachineryCarrierLiabilityAmount: 0,
      carrierQuoteNumber: "Q1234",
      rateQuoteDetail: {
        total: 235.89,
        charges: [
          { code: "FSC", description: "Fuel Surcharge", amount: 39.46 },
          { code: "GFC", description: "Gross Freight Charge", amount: 196.43 },
        ],
      },
      mode: null,
      message: null,
    },
    {
      id: 21109,
      carrierName: "R&L Carriers",
      carrierCode: "RLCA",
      serviceLevel: "STANDARD",
      transitDays: 5,
      carrierQuoteNumber: "98765",
      rateQuoteDetail: {
        total: 282.46,
        charges: [
          { code: "FSC", description: "Fuel Surcharge", amount: 42.96 },
          { code: "ITEM", description: "Item Charge", amount: 440.98 },
        ],
      },
    },
  ],
  invalidRateQuotes: [
    {
      carrierCode: "ODFL",
      carrierName: "Old Dominion Freight Line",
      errorMessages: [{ severity: "Error", text: "An error occurred while retrieving rates.", source: "CAPACITY_PROVIDER" }],
    },
  ],
  messages: null,
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Priority1 accessorials", () => {
  it("maps liftgate and destination checkboxes onto Priority1 v2 codes", () => {
    const accessorials = parseDestinationAccessorials({
      residential_delivery: true,
      limited_access: "yes",
      delivery_appointment: true,
      inside_delivery: false,
    });
    assert.deepEqual(
      priority1AccessorialsForDelivery({ receiving: "liftgate", accessorials, notify: true }).map((row) => row.code),
      ["LGDEL", "RESDEL", "LTDDEL", "APPT", "NOTIFY"]
    );
  });
});

describe("Priority1 v2 request builder and parser", () => {
  it("builds a rates request that matches the OpenAPI v2 example shape", () => {
    const request = buildRateQuoteRequest({
      originZipCode: "16117-1234",
      destinationZipCode: "60606",
      items: ITEMS,
      pickupDate: "2026-12-29T00:00:00",
      accessorialServices: [{ code: "LGDEL" }, { code: "APPT" }],
    });
    assert.equal(request.originZipCode, "16117");
    assert.equal(request.destinationZipCode, "60606");
    assert.equal(request.originCountryCode, "US");
    assert.equal(request.items[0]?.packagingType, "Pallet");
    assert.equal(request.items[0]?.freightClass, "70");
    assert.deepEqual(request.accessorialServices, [{ code: "LGDEL" }, { code: "APPT" }]);
  });

  it("parses the OpenAPI rate response and selects the lowest valid carrier", () => {
    const parsed = parseRateQuoteResponse(OPENAPI_RATE_RESPONSE);
    assert.equal(parsed.id, 123456);
    assert.equal(parsed.rateQuotes.length, 2);
    assert.equal(parsed.invalidRateQuotes[0]?.carrierCode, "ODFL");
    const lowest = selectLowestValidRate(parsed.rateQuotes);
    assert.equal(lowest?.carrierName, "Southeastern Freight");
    assert.equal(lowest?.totalCents, 23589);
    assert.equal(lowest?.transitDays, 4);
    assert.equal(lowest?.charges[0]?.code, "FSC");
  });

  it("builds and parses suggested class payloads", () => {
    const request = buildSuggestedClassRequest({
      totalWeight: 200,
      width: 40,
      height: 48,
      length: 48,
      units: 1,
    });
    assert.equal(request.units, 1);
    assert.equal(parseSuggestedClassResponse({ suggestedClass: "50" }), "50");
  });
});

describe("Priority1 client and multi-origin rater", () => {
  it("no-ops when PRIORITY1_API_KEY is unset", async () => {
    const previous = process.env.PRIORITY1_API_KEY;
    delete process.env.PRIORITY1_API_KEY;
    assert.equal(isPriority1Configured(), false);
    const rates = await requestLtlRates({
      originZipCode: "16117",
      destinationZipCode: "60606",
      items: ITEMS,
    });
    const suggested = await requestSuggestedClass({
      totalWeight: 200,
      width: 40,
      height: 48,
      length: 48,
      units: 1,
    });
    assert.equal(rates.status, "disabled");
    assert.equal(suggested.status, "disabled");
    if (previous == null) delete process.env.PRIORITY1_API_KEY;
    else process.env.PRIORITY1_API_KEY = previous;
  });

  it("sends X-API-KEY and selects the lowest valid rate across warehouse ZIPs", async () => {
    const calls: Array<{ url: string; key: string | null; origin: string }> = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      const body = JSON.parse(String(init?.body || "{}")) as { originZipCode?: string };
      calls.push({ url, key: headers.get("X-API-KEY"), origin: body.originZipCode || "" });
      if (url.endsWith("/v2/ltl/quotes/suggestedclass")) {
        return jsonResponse({ suggestedClass: "70" });
      }
      if (body.originZipCode === "65803") {
        return jsonResponse({
          ...OPENAPI_RATE_RESPONSE,
          id: 222,
          rateQuotes: [
            {
              ...OPENAPI_RATE_RESPONSE.rateQuotes[0],
              carrierName: "Old Dominion Freight Line",
              transitDays: 3,
              rateQuoteDetail: { total: 199.5, charges: [{ code: "GFC", description: "Gross Freight Charge", amount: 199.5 }] },
            },
          ],
        });
      }
      return jsonResponse(OPENAPI_RATE_RESPONSE);
    };

    const rated = await rateAcrossWarehouseZips(
      {
        warehouseZips: ["16117", "65803", "28630", "64836"],
        destinationZipCode: "39201",
        items: ITEMS,
        accessorialServices: [{ code: "LGDEL" }],
      },
      { apiKey: "test-key", fetchImpl }
    );

    assert.equal(rated.status, "ok");
    if (rated.status !== "ok") return;
    assert.equal(rated.originZipCode, "65803");
    assert.equal(rated.carrierName, "Old Dominion Freight Line");
    assert.equal(rated.lowestRateCents, 19950);
    assert.equal(rated.transitDays, 3);
    assert.equal(rated.quoteId, "222");
    assert.equal(calls.length, 4);
    assert.ok(calls.every((call) => call.key === "test-key"));
    assert.ok(calls.every((call) => call.url === "https://api.priority1.com/v2/ltl/quotes/rates"));

    const suggested = await requestSuggestedClass(
      { totalWeight: 3145, width: 40, height: 48, length: 48, units: 1 },
      { apiKey: "test-key", fetchImpl }
    );
    assert.equal(suggested.status, "ok");
    if (suggested.status === "ok") assert.equal(suggested.suggestedClass, "70");
  });
});
