"use strict";

/**
 * aichat.org client.
 * Bootstraps a fresh browser-like session (cookies + CSRF token) on every
 * request, so no tokens have to be stored or refreshed by hand.
 */

const BASE_URL = "https://aichat.org";
const DEFAULT_MODEL = process.env.MODEL || "anthropic/claude-haiku-4-5";
const TIMEOUT_MS = Number(process.env.TIMEOUT_MS) || 25000;
// 0 = brand-new session for every request (default).
const SESSION_TTL_MS = Number(process.env.SESSION_TTL_MS) || 0;

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0.0.0 Mobile Safari/537.36",
  "Accept-Language": "ar-MA,ar;q=0.8",
};

class UpstreamError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = "UpstreamError";
    this.status = status;
  }
}

/* ----------------------------- cookie helpers ----------------------------- */

function readSetCookies(headers) {
  if (typeof headers.getSetCookie === "function") return headers.getSetCookie();
  const raw = headers.get("set-cookie");
  return raw ? raw.split(/,(?=\s*[^;,=\s]+=)/) : [];
}

function collectCookies(jar, headers) {
  for (const line of readSetCookies(headers)) {
    const pair = line.split(";")[0];
    const i = pair.indexOf("=");
    if (i < 1) continue;
    jar.set(pair.slice(0, i).trim(), pair.slice(i + 1).trim());
  }
}

function cookieHeader(jar) {
  return [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
}

/* ------------------------------ CSRF helpers ------------------------------ */

const CSRF_PATTERNS = [
  /<meta[^>]+name=["']csrf-token["'][^>]*content=["']([^"']+)["']/i,
  /<meta[^>]+content=["']([^"']+)["'][^>]*name=["']csrf-token["']/i,
  /name=["']_token["'][^>]*value=["']([^"']+)["']/i,
  /csrf[_-]?token["']?\s*[:=]\s*["']([^"']+)["']/i,
];

function extractCsrf(html, jar) {
  for (const re of CSRF_PATTERNS) {
    const m = html.match(re);
    if (m) return { name: "X-CSRF-TOKEN", value: m[1] };
  }
  // Laravel also accepts the (URL-decoded) XSRF-TOKEN cookie as a header.
  const xsrf = jar.get("XSRF-TOKEN");
  if (xsrf) return { name: "X-XSRF-TOKEN", value: decodeURIComponent(xsrf) };
  throw new UpstreamError("Could not find a CSRF token on aichat.org", 502);
}

/* -------------------------------- session -------------------------------- */

async function createSession() {
  const jar = new Map();
  let url = `${BASE_URL}/chat`;
  let html = null;

  for (let hop = 0; hop < 5; hop++) {
    const res = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: {
        ...BROWSER_HEADERS,
        Accept: "text/html,application/xhtml+xml,*/*;q=0.8",
        ...(jar.size ? { Cookie: cookieHeader(jar) } : {}),
      },
    });
    collectCookies(jar, res.headers);

    const location = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && location) {
      await res.text().catch(() => {});
      url = new URL(location, url).href;
      continue;
    }
    if (!res.ok) {
      throw new UpstreamError(`Session bootstrap failed (${res.status})`, res.status);
    }
    html = await res.text();
    break;
  }

  if (html === null) throw new UpstreamError("Too many redirects while bootstrapping session");
  if (!jar.size) throw new UpstreamError("aichat.org did not issue any cookies");

  return { jar, csrf: extractCsrf(html, jar), createdAt: Date.now() };
}

let cached = null;

async function getSession({ force = false } = {}) {
  const fresh = cached && Date.now() - cached.createdAt < SESSION_TTL_MS;
  if (!force && SESSION_TTL_MS > 0 && fresh) return cached;
  const session = await createSession();
  cached = SESSION_TTL_MS > 0 ? session : null;
  return session;
}

/* --------------------------------- chat ---------------------------------- */

function parseSSE(raw) {
  let out = "";
  for (const line of raw.split("\n")) {
    if (!line.startsWith("data: ")) continue;
    const data = line.slice(6).trim();
    if (data === "[DONE]") continue;
    try {
      out += JSON.parse(data).choices?.[0]?.delta?.content ?? "";
    } catch (_) {
      /* ignore keep-alive / malformed chunks */
    }
  }
  return out;
}

async function sendChat(session, messages, model) {
  const res = await fetch(`${BASE_URL}/api/chat`, {
    method: "POST",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      ...BROWSER_HEADERS,
      "Content-Type": "application/json",
      Accept: "*/*",
      Origin: BASE_URL,
      Referer: `${BASE_URL}/chat`,
      Cookie: cookieHeader(session.jar),
      [session.csrf.name]: session.csrf.value,
    },
    body: JSON.stringify({ model, messages }),
  });

  if (!res.ok) {
    await res.text().catch(() => {});
    throw new UpstreamError(`Upstream error ${res.status}`, res.status);
  }

  const result = parseSSE(await res.text());
  if (!result) throw new UpstreamError("Empty response from upstream", 502);
  return result;
}

/** Sends `messages` to `model` and returns the full reply text. Retries once on 419. */
async function complete(messages, model = DEFAULT_MODEL) {
  let session = await getSession();
  try {
    return await sendChat(session, messages, model);
  } catch (err) {
    if (err instanceof UpstreamError && (err.status === 419 || err.status === 403)) {
      session = await getSession({ force: true });
      return sendChat(session, messages, model);
    }
    throw err;
  }
}

module.exports = { complete, UpstreamError };
