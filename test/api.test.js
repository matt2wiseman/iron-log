// The serverless WOD parser: size limit, origin check, error bodies, the
// structured-output request, and output checks. fetch is mocked throughout;
// the upstream replies follow the Messages API response shape.
import test from "node:test";
import assert from "node:assert/strict";
import { parseWod } from "../js/api.js";
import handler, { originAllowed, cleanParsed, rateLimited, clientIp, RATE_LIMIT, buildRequest, MAX_RAW_CHARS, MAX_TOKENS, MODEL, API_URL, API_VERSION, WOD_SCHEMA, SYSTEM_PROMPT, UPSTREAM_TIMEOUT_MS } from "../api/parse-wod.js";

function mockRes(){
  const r = { statusCode: 0, body: undefined };
  r.status = c => { r.statusCode = c; return r; };
  r.json = b => { r.body = b; return r; };
  return r;
}
const SITE = { host: "iron-log.vercel.app", origin: "https://iron-log.vercel.app" };
const post = (body, headers = SITE) => ({ method: "POST", headers, body });

// A Messages API reply. With a JSON-schema output format the answer is one
// text block of JSON; thinking blocks, if any, come first.
const message = (content, stop_reason = "end_turn", extra = {}) => ({
  id: "msg_test", type: "message", role: "assistant", model: MODEL, content, stop_reason, stop_details: null,
  usage: { input_tokens: 900, output_tokens: 120 }, ...extra });
const replyWith = body => async () => ({ ok: true, status: 200, json: async () => body });
const modelSays = obj => replyWith(message([{ type: "text", text: typeof obj === "string" ? obj : JSON.stringify(obj) }]));

async function call(req, fetchImpl){
  const saved = { fetch: globalThis.fetch, key: process.env.ANTHROPIC_API_KEY, err: console.error };
  globalThis.fetch = fetchImpl || (async () => { throw new Error("fetch should not be called"); });
  process.env.ANTHROPIC_API_KEY = "test-key";
  const logged = [];
  console.error = (...a) => logged.push(a.join(" "));
  try{ const res = mockRes(); await handler(req, res); return { res, logged }; }
  finally{ globalThis.fetch = saved.fetch; console.error = saved.err; if(saved.key === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = saved.key; }
}

const ROW = { title: "A", format: "", timeCap: "", movements: [{ name: "Row", scheme: "500m", load: "" }], notes: "" };

test("rejects text over 4000 characters with 413, before calling the model", async () => {
  const { res } = await call(post({ rawText: "x".repeat(MAX_RAW_CHARS + 1) }));
  assert.equal(res.statusCode, 413);
  assert.match(res.body.error, /too long/);
  const ok = await call(post({ rawText: "x".repeat(MAX_RAW_CHARS) }), modelSays(ROW));
  assert.equal(ok.res.statusCode, 200);
});

test("origin check: same host, localhost and this project's previews only", () => {
  const env = { VERCEL_PROJECT_PRODUCTION_URL: "iron-log.vercel.app", VERCEL_URL: "iron-log-a1b2c3d4e-jane-team.vercel.app" };
  const h = (origin, host = "iron-log.vercel.app", extra = {}) => originAllowed({ host, origin, ...extra }, env);
  assert.equal(h("https://iron-log.vercel.app"), true);
  assert.equal(h("https://gym.example.com", "gym.example.com"), true, "custom domain serving itself");
  assert.equal(h("http://localhost:8000"), true);
  assert.equal(h("http://127.0.0.1:5500"), true);
  assert.equal(h("https://iron-log-git-feature-x-jane-team.vercel.app"), true, "branch preview");
  assert.equal(h("https://iron-log-z9y8x7w6v-jane-team.vercel.app"), true, "deployment preview");
  assert.equal(h("https://iron-log-evil.vercel.app"), false, "someone else's project with a similar name");
  assert.equal(h("https://iron-log-git-x-other-team.vercel.app"), false, "same name, other team");
  assert.equal(h("https://evil.example"), false);
  assert.equal(h(undefined), false, "no Origin or Referer");
  assert.equal(originAllowed({ host: "iron-log.vercel.app", referer: "https://iron-log.vercel.app/index.html" }, env), true, "Referer when Origin is absent");
  assert.equal(originAllowed({ host: "iron-log.vercel.app", origin: "https://evil.example", referer: "https://iron-log.vercel.app/" }, env), false, "Origin wins over Referer");
  assert.equal(originAllowed({ host: "a.example", origin: "https://iron-log-git-x-jane-team.vercel.app" }, {}), false, "no Vercel env: previews need an exact match");
});

test("a request from another site gets 403, before calling the model", async () => {
  const { res } = await call(post({ rawText: "21-15-9" }, { host: "iron-log.vercel.app", origin: "https://evil.example" }));
  assert.equal(res.statusCode, 403);
  const none = await call(post({ rawText: "21-15-9" }, { host: "iron-log.vercel.app" }));
  assert.equal(none.res.statusCode, 403, "no Origin or Referer at all");
});

test("upstream errors are logged, not returned", async () => {
  for(const status of [400, 401, 429, 500, 529]){
    const { res, logged } = await call(post({ rawText: "21-15-9" }), async () => ({ ok: false, status, text: async () => `secret upstream detail ${status}` }));
    assert.equal(res.statusCode, 502, `upstream ${status}`);
    assert.deepEqual(Object.keys(res.body), ["error"]);
    assert.ok(!JSON.stringify(res.body).includes("secret"), "no upstream body in the response");
    assert.ok(logged.some(l => l.includes(`secret upstream detail ${status}`)), "logged server-side");
  }
  const thrown = await call(post({ rawText: "21-15-9" }), async () => { throw new Error("socket hang up"); });
  assert.equal(thrown.res.statusCode, 500);
  assert.ok(!JSON.stringify(thrown.res.body).includes("socket"));
});

test("a slow upstream is cut off at 20s with a friendly 504", async (t) => {
  assert.equal(UPSTREAM_TIMEOUT_MS, 20_000);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  // Like real fetch: settles only when the signal aborts.
  const hang = signal => new Promise((_, reject) =>
    signal.addEventListener("abort", () => reject(new DOMException("This operation was aborted", "AbortError"))));
  const cases = {
    "no response": async (u, init) => hang(init.signal),
    "body never finishes": async (u, init) => ({ ok: true, status: 200, json: () => hang(init.signal) }),
  };
  for(const [label, slow] of Object.entries(cases)){
    let signal;
    const pending = call(post({ rawText: "fran" }), (u, init) => { signal = init.signal; return slow(u, init); });
    await new Promise(r => setImmediate(r));
    t.mock.timers.tick(UPSTREAM_TIMEOUT_MS - 1);
    assert.equal(signal.aborted, false, `${label}: still waiting just before the limit`);
    t.mock.timers.tick(1);
    const { res, logged } = await pending;
    assert.equal(res.statusCode, 504, label);
    assert.deepEqual(Object.keys(res.body), ["error"]);
    assert.match(res.body.error, /took too long/);
    assert.ok(logged.some(l => l.includes("timed out")), `${label}: logged`);
  }
  // A quick reply clears the timer, so nothing is aborted afterwards.
  let signal;
  const { res } = await call(post({ rawText: "row" }), async (u, init) => { signal = init.signal; return modelSays(ROW)(); });
  assert.equal(res.statusCode, 200);
  t.mock.timers.tick(UPSTREAM_TIMEOUT_MS * 2);
  assert.equal(signal.aborted, false);
});

test("the request asks for schema-constrained output from the small model", async () => {
  let url, init;
  await call(post({ rawText: "21-15-9 thrusters 43/30kg" }), async (u, i) => { url = u; init = i; return modelSays(ROW)(); });
  assert.equal(url, API_URL);
  assert.equal(init.method, "POST");
  assert.equal(init.headers["x-api-key"], "test-key");
  assert.equal(init.headers["anthropic-version"], API_VERSION);
  assert.equal(API_VERSION, "2026-10-21");
  const sent = JSON.parse(init.body);
  assert.equal(sent.model, "claude-haiku-5-5");
  assert.equal(sent.max_tokens, MAX_TOKENS);
  assert.ok(MAX_TOKENS < 1000, "lower than the old cap");
  assert.deepEqual(sent.output_config, { effort: "low", format: { type: "json_schema", schema: WOD_SCHEMA } });
  assert.deepEqual(sent.thinking, { type: "disabled" });
  for(const k of ["temperature", "top_p", "top_k", "output_format", "tools", "tool_choice"]) assert.ok(!(k in sent), `no ${k}`);
  assert.equal(sent.system, SYSTEM_PROMPT);
  assert.equal(sent.messages.length, 1);
  assert.equal(sent.messages.at(-1).role, "user", "no assistant prefill");
  assert.equal(sent.messages[0].content, "<workout>\n21-15-9 thrusters 43/30kg\n</workout>");
  assert.deepEqual(buildRequest("x"), JSON.parse(JSON.stringify(buildRequest("x"))), "plain JSON");
});

test("the schema meets the structured-output rules", () => {
  const unsupported = ["minLength", "maxLength", "minimum", "maximum", "multipleOf", "pattern", "minItems", "maxItems"];
  const walk = (s, where) => {
    for(const k of unsupported) assert.ok(!(k in s), `${where}: ${k} isn't supported`);
    if(s.type === "object"){
      assert.equal(s.additionalProperties, false, `${where}: additionalProperties must be false`);
      assert.deepEqual([...s.required].sort(), Object.keys(s.properties).sort(), `${where}: every field required`);
      for(const [k, v] of Object.entries(s.properties)) walk(v, `${where}.${k}`);
    }
    if(s.type === "array") walk(s.items, `${where}[]`);
  };
  walk(WOD_SCHEMA, "wod");
  assert.deepEqual(Object.keys(WOD_SCHEMA.properties.movements.items.properties), ["name", "scheme", "load"]);
});

test("the prompt covers CrossFit and Hyrox notation", () => {
  for(const s of ["21-15-9", "EMOM", "AMRAP", "For Time", "Every 2:00", "43/30kg", "95/65#", '24\\"/20\\"', "15/12 cal",
                  "Never convert units", "male/female", "Hyrox", "Sled Push", "SkiErg", "Farmers Carry", "Wall Ball"]){
    assert.ok(SYSTEM_PROMPT.includes(s), `mentions ${s}`);
  }
  // Each worked example is valid JSON in exactly the schema's shape.
  const examples = SYSTEM_PROMPT.split("\n").filter(l => l.startsWith("{")).map(l => JSON.parse(l));
  assert.ok(examples.length >= 3);
  for(const e of examples){
    assert.deepEqual(Object.keys(e).sort(), [...WOD_SCHEMA.required].sort());
    e.movements.forEach(m => assert.deepEqual(Object.keys(m), ["name", "scheme", "load"]));
  }
  assert.ok(examples.some(e => e.movements.some(m => m.load === '24"/20"')), "inches kept as written");
});

test("a schema-valid reply becomes a tidy workout with loads", async () => {
  const hyrox = { title: "Hyrox Sim", format: "Hyrox", timeCap: "", notes: "",
    movements: [{ name: "Run", scheme: "1km", load: "" }, { name: "Sled Push", scheme: "50m", load: "152/102kg" },
                { name: "Wall Ball", scheme: "100", load: "6/4kg" }, { name: "Box Jump", scheme: "15", load: '24"/20"' }] };
  // Thinking blocks, if any, come before the answer and are skipped.
  const reply = message([{ type: "thinking", thinking: "", signature: "sig" }, { type: "text", text: JSON.stringify(hyrox) }]);
  const { res } = await call(post({ rawText: "hyrox sim" }), replyWith(reply));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { title: "Hyrox Sim", format: "Hyrox", timeCap: null, notes: null, movements: [
    { name: "Run", scheme: "1km" }, { name: "Sled Push", scheme: "50m", load: "152/102kg" },
    { name: "Wall Ball", scheme: "100", load: "6/4kg" }, { name: "Box Jump", scheme: "15", load: '24"/20"' } ] });
});

test("load flows from the model, through the server, into the client parser", async () => {
  const wod = { title: "Mixed", format: "AMRAP 15", timeCap: "", notes: "",
    movements: [{ name: "Thruster", scheme: "21-15-9", load: "43/30kg" }, { name: "Pull-up", scheme: "21-15-9", load: "" },
                { name: "Box Jump", scheme: "15", load: '24"/20"' }, { name: "Wall Ball", scheme: "20", load: "20/14#" }] };
  const { res } = await call(post({ rawText: "mixed" }), modelSays(wod));
  assert.equal(res.statusCode, 200);
  // The client fetches the server's JSON body as is.
  const server = async () => ({ ok: true, status: res.statusCode, json: async () => JSON.parse(JSON.stringify(res.body)) });
  const female = await parseWod("mixed", server, { sex: "female" });
  assert.deepEqual(female.wod.movements, [
    { name: "Thruster", scheme: "21-15-9", load: "30", rx: "43/30kg" },
    { name: "Pull-up", scheme: "21-15-9", load: "" },
    { name: "Box Jump", scheme: "15", load: "", rx: '24"/20"' },
    { name: "Wall Ball", scheme: "20", load: "", rx: "20/14#" } ]);
  assert.equal((await parseWod("mixed", server, { sex: "male" })).wod.movements[0].load, "43");
  assert.equal((await parseWod("mixed", server)).wod.movements[0].load, "");
  assert.equal(female.wod.format, "AMRAP 15");
});

test("a declined or cut-off reply is a friendly 422", async () => {
  const declined = message([], "refusal", { stop_details: { type: "refusal", category: "general_harms", explanation: "internal detail" } });
  const r1 = await call(post({ rawText: "x" }), replyWith(declined));
  assert.equal(r1.res.statusCode, 422);
  assert.ok(!JSON.stringify(r1.res.body).includes("internal detail"));
  assert.ok(r1.logged.some(l => l.includes("general_harms")));
  const cut = message([{ type: "text", text: '{"title":"A","movements":[{"name":"Ro' }], "max_tokens");
  const r2 = await call(post({ rawText: "x" }), replyWith(cut));
  assert.equal(r2.res.statusCode, 422);
  assert.match(r2.res.body.error, /one workout at a time/);
});

test("model output is checked and coerced", async () => {
  const { res } = await call(post({ rawText: "fran" }), modelSays({ title: 5, format: "For Time", timeCap: 12, notes: null, movements: [
    { name: "Thruster", scheme: "21-15-9", load: 42.5 }, { scheme: "x" }, null, { name: "Pull-up", scheme: [1], load: "  " }, { name: "Row", load: { kg: 1 } }] }));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { title: "5", format: "For Time", timeCap: "12", notes: null,
    movements: [{ name: "Thruster", scheme: "21-15-9", load: "42.5" }, { name: "Pull-up", scheme: "" }, { name: "Row", scheme: "" }] });
  assert.equal((await call(post({ rawText: "x" }), modelSays("not json"))).res.statusCode, 422);
  assert.equal((await call(post({ rawText: "x" }), modelSays({ ...ROW, movements: [] }))).res.statusCode, 422);
  assert.equal((await call(post({ rawText: "x" }), modelSays("null"))).res.statusCode, 422);
  assert.equal((await call(post({ rawText: "x" }), replyWith(message([])))).res.statusCode, 422, "no text block");
  assert.equal((await call(post({ rawText: "x" }), replyWith({}))).res.statusCode, 422, "not a message at all");
  assert.equal(cleanParsed({ movements: [{ name: "Row" }] }).title, "Custom WOD");
});

test("a best-effort per-IP limit answers 429 before calling the model (REVIEW: no rate limit)", async () => {
  const store = new Map(), t0 = 1_000_000;
  for (let i = 0; i < RATE_LIMIT.max; i++) assert.equal(rateLimited("1.2.3.4", t0 + i, store), false);
  assert.equal(rateLimited("1.2.3.4", t0 + 100, store), true);
  assert.equal(rateLimited("5.6.7.8", t0 + 100, store), false, "other clients are not affected");
  assert.equal(rateLimited("1.2.3.4", t0 + RATE_LIMIT.windowMs, store), false, "a new window starts over");
  assert.equal(rateLimited(null, t0, store), false);
  assert.equal(clientIp({ "x-forwarded-for": "9.9.9.9, 10.0.0.1" }), "9.9.9.9");
  // Through the handler: the 21st read from one IP is refused without an upstream call.
  const headers = { ...SITE, "x-forwarded-for": "203.0.113.7" };
  let upstream = 0;
  const fetchImpl = async () => { upstream++; return { ok: true, status: 200, json: async () => message([{ type: "text", text: JSON.stringify(ROW) }]) }; };
  for (let i = 0; i < RATE_LIMIT.max; i++) assert.equal((await call(post({ rawText: "row 500m" }, headers), fetchImpl)).res.statusCode, 200);
  const { res } = await call(post({ rawText: "row 500m" }, headers), fetchImpl);
  assert.equal(res.statusCode, 429);
  assert.match(res.body.error, /Try again in a few minutes/);
  assert.equal(upstream, RATE_LIMIT.max);
});
