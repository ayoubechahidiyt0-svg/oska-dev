const UPSTREAM = "https://aichat.org/api/chat";
const MODEL = process.env.MODEL || "anthropic/claude-haiku-4-5";

// كتجي من Environment Variables فـ Vercel
const CSRF = process.env.AICHAT_CSRF || "";
const COOKIE = process.env.AICHAT_COOKIE || "";

const DEV = {
  developer: "ᴺᵒᵘʳ ᴰᵉᵛ ↯˹<\\>˼↯",
  "developer channel":
    "https://whatsapp.com/channel/0029VbB3kTn17En2oHroub0O",
};

async function askAI(messages) {
  const r = await fetch(UPSTREAM, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "*/*",
      "X-CSRF-TOKEN": CSRF,
      Cookie: COOKIE,
      Origin: "https://aichat.org",
      Referer: "https://aichat.org/chat",
      "Accept-Language": "ar-MA,ar;q=0.8",
      "User-Agent":
        "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Mobile Safari/537.36",
    },
    body: JSON.stringify({ model: MODEL, messages }),
  });

  if (!r.ok) {
    const err = new Error(`Upstream error ${r.status}`);
    err.status = r.status;
    throw err;
  }

  const raw = await r.text();
  let out = "";
  for (const line of raw.split("\n")) {
    if (!line.startsWith("data: ")) continue;
    const data = line.slice(6).trim();
    if (data === "[DONE]") continue;
    try {
      out += JSON.parse(data).choices?.[0]?.delta?.content ?? "";
    } catch (_) {}
  }
  return out;
}

function send(res, status, msg, extra = {}) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  return res.status(status).send(
    JSON.stringify({ status, msg, ...DEV, ...extra }, null, 2)
  );
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  if (req.method === "OPTIONS") return res.status(204).end();

  const query = req.query || {};
  const body = req.body && typeof req.body === "object" ? req.body : {};
  const text = query.text || query.q || body.text || body.message;

  let messages;
  if (Array.isArray(body.messages)) messages = body.messages;
  else if (text) messages = [{ role: "user", content: String(text) }];

  if (!messages) {
    return send(res, 400, "missing 'text' parameter", {
      example: "/api/ai/claude?text=hyy",
    });
  }

  try {
    const result = await askAI(messages);
    return send(res, 200, "success", { result });
  } catch (e) {
    const code = e.status === 419 ? 502 : e.status || 500;
    return send(res, code, e.message, {
      hint: e.status === 419 ? "CSRF/Cookie expired" : undefined,
    });
  }
};
