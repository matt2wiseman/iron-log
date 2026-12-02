// The serverless WOD parser: size limit, origin check, error bodies, output checks.
import test from "node:test";
import assert from "node:assert/strict";
import handler, { originAllowed, cleanParsed, MAX_RAW_CHARS } from "../api/parse-wod.js";

function mockRes(){
  const r = { statusCode: 0, body: undefined };
  r.status = c => { r.statusCode = c; return r; };
  r.json = b => { r.body = b; return r; };
  return r;
}
const SITE = { host: "iron-log.vercel.app", origin: "https://iron-log.vercel.app" };
const post = (body, headers = SITE) => ({ method: "POST", headers, body });
const modelSays = text => async () => ({ ok: true, json: async () => ({ content: [{ type: "text", text }] }) });

async function call(req, fetchImpl){
  const saved = { fetch: globalThis.fetch, key: process.env.ANTHROPIC_API_KEY, err: console.error };
  globalThis.fetch = fetchImpl || (async () => { throw new Error("fetch should not be called"); });
  process.env.ANTHROPIC_API_KEY = "test-key";
  const logged = [];
  console.error = (...a) => logged.push(a.join(" "));
  try{ const res = mockRes(); await handler(req, res); return { res, logged }; }
  finally{ globalThis.fetch = saved.fetch; console.error = saved.err; if(saved.key === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = saved.key; }
}

test("rejects text over 4000 characters with 413, before calling the model", async () => {
  const { res } = await call(post({ rawText: "x".repeat(MAX_RAW_CHARS + 1) }));
  assert.equal(res.statusCode, 413);
  assert.match(res.body.error, /too long/);
  const ok = await call(post({ rawText: "x".repeat(MAX_RAW_CHARS) }), modelSays('{"title":"A","movements":[{"name":"Row","scheme":"500m"}]}'));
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

test("a request from another site gets 403", async () => {
  const { res } = await call(post({ rawText: "21-15-9" }, { host: "iron-log.vercel.app", origin: "https://evil.example" }));
  assert.equal(res.statusCode, 403);
});

test("upstream errors are logged, not returned", async () => {
  const { res, logged } = await call(post({ rawText: "21-15-9" }), async () => ({ ok: false, status: 529, text: async () => "secret upstream detail" }));
  assert.equal(res.statusCode, 502);
  assert.ok(!JSON.stringify(res.body).includes("secret"), "no upstream body in the response");
  assert.ok(!("detail" in res.body));
  assert.ok(logged.some(l => l.includes("secret upstream detail")), "logged server-side");
  const thrown = await call(post({ rawText: "21-15-9" }), async () => { throw new Error("socket hang up"); });
  assert.equal(thrown.res.statusCode, 500);
  assert.ok(!JSON.stringify(thrown.res.body).includes("socket"));
});

test("model output is checked and coerced", async () => {
  const { res } = await call(post({ rawText: "fran" }), modelSays('```json\n{"title":5,"format":"For Time","timeCap":12,"movements":[{"name":"Thruster","scheme":"21-15-9"},{"scheme":"x"},null,{"name":"Pull-up","scheme":[1]}],"notes":null}\n```'));
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { title: "5", format: "For Time", timeCap: "12", notes: null,
    movements: [{ name: "Thruster", scheme: "21-15-9" }, { name: "Pull-up", scheme: "" }] });
  assert.equal((await call(post({ rawText: "x" }), modelSays("not json"))).res.statusCode, 422);
  assert.equal((await call(post({ rawText: "x" }), modelSays('{"title":"A","movements":[]}'))).res.statusCode, 422);
  assert.equal((await call(post({ rawText: "x" }), modelSays("null"))).res.statusCode, 422);
  assert.equal(cleanParsed({ movements: [{ name: "Row" }] }).title, "Custom WOD");
});

test("the request to the model keeps its prompt", async () => {
  let sent;
  await call(post({ rawText: "21-15-9 thrusters" }), async (url, init) => { sent = JSON.parse(init.body); return modelSays('{"title":"A","movements":[{"name":"Row"}]}')(); });
  assert.equal(typeof sent.model, "string");
  assert.equal(sent.max_tokens, 1000);
  assert.match(sent.messages[0].content, /^Parse this CrossFit-style workout into JSON only\./);
  assert.match(sent.messages[0].content, /"""\n21-15-9 thrusters\n"""$/);
});
