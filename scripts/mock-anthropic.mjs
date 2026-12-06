// Minimal stand-in for the Anthropic Messages API, used only by the e2e tests.
import http from "node:http";

export const validReport = (price = 2900) => ({
  summary: "Compact LED car light aimed at drivers who want better night visibility.",
  advantages: ["Light and cheap to ship", "Easy to demonstrate in a short video"],
  disadvantages: ["Many look-alike products", "Quality complaints are likely with the cheapest suppliers"],
  targetAudience: { summary: "Young male drivers, 20-40.", segments: ["Taxi drivers", "Car enthusiasts"] },
  objections: [
    { objection: "Is it legal on the road?", response: "Explain it is an interior accessory." },
    { objection: "Will it break quickly?", response: "Offer a short exchange guarantee." },
  ],
  pricing: { minDzd: 2400, recommendedDzd: price, maxDzd: 3400, rationale: "Above landed cost with room for COD returns." },
  costEstimates: { shippingCostUsd: 1.2, customsCostUsd: 0.6, deliveryCostDzd: 500, adCostPerOrderDzd: 700, rationale: "Typical air-freight small parcel." },
  marketing: {
    angles: ["Night safety", "Cheap upgrade"],
    hooks: [{ fr: "Voyez la route comme en plein jour", ar: "شاهد الطريق كأنه النهار" }, { fr: "Livraison partout en Algérie", ar: "التوصيل لجميع الولايات" }],
    creativeIdeas: ["Before/after night drive", "Unboxing and install in 10 seconds"],
    offerIdeas: ["Free delivery for 2 units"],
    placements: ["Facebook Reels", "Instagram Stories"],
  },
  testing: { suggestedBudgetDzd: 15000, durationDays: 5, creativesToTest: 3, successCriteria: ["Cost per order below break-even"], stopCriteria: ["No orders after the full budget"], notes: "Start with 3 creatives." },
  signalEstimates: {
    demand: { rating: 4, reasoning: "General interest in car accessories; no live data." },
    competition: { rating: 4, reasoning: "Common product; guess only." },
    advertising: { rating: 5, reasoning: "Very demonstrable." },
    uniqueness: { rating: 2, reasoning: "Many similar items." },
  },
  dataGaps: ["Check the Meta Ad Library for Algeria", "Get a real shipping quote"],
});

export function startMock(port) {
  const state = { mode: "ok", requests: [] };
  const server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const url = new URL(req.url, "http://x");
      if (url.pathname === "/__mode") { state.mode = url.searchParams.get("m"); res.end("ok"); return; }
      if (url.pathname === "/__requests") { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(state.requests)); return; }
      if (url.pathname !== "/v1/messages") { res.statusCode = 404; res.end(); return; }
      state.requests.push({ headers: req.headers, body: JSON.parse(body) });
      const send = (status, obj) => { res.statusCode = status; res.setHeader("content-type", "application/json"); res.end(JSON.stringify(obj)); };
      if (state.mode === "401") return send(401, { error: { type: "authentication_error", message: "invalid x-api-key" } });
      if (state.mode === "429") return send(429, { error: { type: "rate_limit_error", message: "slow down" } });
      if (state.mode === "500") return send(500, { error: { message: "boom" } });
      if (state.mode === "bad") return send(200, { model: "mock", content: [{ type: "tool_use", name: "submit_report", input: { summary: "only a summary" } }] });
      if (state.mode === "text") return send(200, { model: "mock", content: [{ type: "text", text: "hello" }] });
      send(200, { model: "mock-model", content: [{ type: "tool_use", name: "submit_report", input: validReport() }] });
    });
  });
  return new Promise((r) => server.listen(port, "127.0.0.1", () => r({ server, state })));
}

if (process.argv[1].endsWith("mock-anthropic.mjs")) {
  const port = Number(process.argv[2] || 4010);
  await startMock(port);
  console.log(`mock anthropic on :${port}`);
}
