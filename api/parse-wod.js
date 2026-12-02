// Serverless WOD parser: forwards pasted workout text to the model and
// returns the parsed JSON, checked and tidied.

export const MAX_RAW_CHARS = 4000;

// Only the app itself may call this. Browsers send Origin (or at least
// Referer) with every POST; its host must be the host serving this request,
// localhost during development, or a *.vercel.app preview of this project.
function hostOf(url) {
  try { return new URL(url).host.toLowerCase(); } catch { return null; }
}
const bare = (host) => String(host || "").toLowerCase().replace(/:\d+$/, "");

const vercelName = (h) => (bare(h).match(/^([a-z0-9-]+)\.vercel\.app$/) || [])[1] || null;
const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Preview URLs of this project look like <project>-<9-char hash>-<scope> or
// <project>-git-<branch>-<scope> on vercel.app. The project and scope come
// from the URLs Vercel sets on this deployment, so another project's
// previews never match.
function previewPattern(env) {
  const project = vercelName(env.VERCEL_PROJECT_PRODUCTION_URL);
  const own = vercelName(env.VERCEL_URL);
  if (!project || !own || !own.startsWith(project + "-")) return null;
  const scope = own.slice(project.length + 1).replace(/^[a-z0-9]{9}-/, "");
  if (!scope) return null;
  return new RegExp(`^${escapeRe(project)}-(git-[a-z0-9-]+|[a-z0-9]{9})-${escapeRe(scope)}$`);
}

export function originAllowed(headers = {}, env = process.env) {
  const from = hostOf(headers.origin) || hostOf(headers.referer);
  if (!from) return false;
  const name = bare(from);
  if (name === "localhost" || name === "127.0.0.1" || name === "[::1]") return true;
  const own = [headers["x-forwarded-host"], headers.host, env.VERCEL_URL, env.VERCEL_BRANCH_URL, env.VERCEL_PROJECT_PRODUCTION_URL]
    .filter(Boolean).map((h) => String(h).toLowerCase());
  if (own.includes(from) || own.includes(name)) return true;
  const preview = vercelName(name);
  const pattern = previewPattern(env);
  return !!(preview && pattern && pattern.test(preview));
}

// The model's JSON is checked, not trusted: title and format are strings,
// movements are { name, scheme } with a name. Returns null if nothing usable.
const str = (v) => (typeof v === "string" ? v.trim() : typeof v === "number" && isFinite(v) ? String(v) : "");
export function cleanParsed(p) {
  if (!p || typeof p !== "object" || Array.isArray(p)) return null;
  const movements = (Array.isArray(p.movements) ? p.movements : [])
    .filter((m) => m && typeof m === "object" && str(m.name))
    .map((m) => ({ name: str(m.name), scheme: str(m.scheme) }));
  if (!movements.length) return null;
  return {
    title: str(p.title) || "Custom WOD",
    format: str(p.format) || null,
    timeCap: str(p.timeCap) || null,
    movements,
    notes: str(p.notes) || null,
  };
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  if (!originAllowed(req.headers || {})) {
    return res.status(403).json({ error: "Not allowed from this site." });
  }

  const { rawText } = req.body || {};
  if (typeof rawText === "string" && rawText.length > MAX_RAW_CHARS) {
    return res.status(413).json({ error: `That's too long to read - ${MAX_RAW_CHARS} characters at most.` });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return res.status(500).json({
      error: "ANTHROPIC_API_KEY is not set. Add it in Vercel > Project Settings > Environment Variables, then redeploy.",
    });
  }

  if (!rawText || typeof rawText !== "string" || !rawText.trim()) {
    return res.status(400).json({ error: "No workout text provided." });
  }

  const prompt = `Parse this CrossFit-style workout into JSON only. No markdown fences, no preamble, no commentary — return only a raw JSON object matching this schema exactly:
{"title": string, "format": string (e.g. "For Time", "AMRAP 20", "EMOM 12", "5 Rounds"), "timeCap": string or null, "movements": [{"name": string, "scheme": string}], "notes": string or null}

Workout text:
"""
${rawText}
"""`;

  try {
    const upstream = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 1000,
        messages: [{ role: "user", content: prompt }],
      }),
    });

    if (!upstream.ok) {
      // Details stay in the server log; the client gets a plain message.
      const detail = await upstream.text().catch(() => "");
      console.error("parse-wod: upstream error", upstream.status, detail.slice(0, 2000));
      return res.status(502).json({ error: "The WOD reader isn't available right now." });
    }

    const data = await upstream.json();
    const text = (data.content || [])
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("\n");
    const cleaned = text.replace(/```json|```/g, "").trim();

    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      return res.status(422).json({ error: "Couldn't read that as a workout." });
    }

    const wod = cleanParsed(parsed);
    if (!wod) {
      return res.status(422).json({ error: "Couldn't pick out any movements from that." });
    }
    return res.status(200).json(wod);
  } catch (err) {
    console.error("parse-wod: request failed", err);
    return res.status(500).json({ error: "Couldn't read that workout right now." });
  }
}
