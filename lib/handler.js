"use strict";

const { complete, UpstreamError } = require("./aichat");

const MAX_TEXT_LENGTH = Number(process.env.MAX_TEXT_LENGTH) || 4000;

// Models callers may request with ?model=... (extend via MODELS="a/b,c/d").
const ALLOWED_MODELS = new Set([
  "anthropic/claude-haiku-4-5",
  "openai/gpt-4o-mini",
  ...(process.env.MODELS || "").split(",").map((m) => m.trim()).filter(Boolean),
]);

const DEV = {
  developer: "⏤͟͞ू⃪ايـ,ـوب⃟ ❥•⃝⃕𝆺𝅥𝆹𝅥",
  "developer channel": "https://whatsapp.com/channel/0029VbEEFLT3mFY0SFy5vy27",
};

function send(res, status, msg, extra = {}) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res
    .status(status)
    .send(JSON.stringify({ status, msg, ...DEV, ...extra }, null, 2));
}

function readInput(req) {
  const query = req.query || {};
  const body = req.body && typeof req.body === "object" ? req.body : {};

  let messages = null;
  if (Array.isArray(body.messages) && body.messages.length) {
    messages = body.messages;
  } else {
    const text = query.text ?? query.q ?? body.text ?? body.message;
    if (typeof text === "string" && text.trim()) {
      messages = [{ role: "user", content: text.trim() }];
    }
  }
  const model = query.model ?? body.model;
  return { messages, model: typeof model === "string" ? model.trim() : undefined };
}

/** Builds a Vercel handler bound to a default model. */
function createHandler(defaultModel) {
  return async function handler(req, res) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    if (req.method === "OPTIONS") return res.status(204).end();
    if (req.method !== "GET" && req.method !== "POST") {
      return send(res, 405, "method not allowed");
    }

    const { messages, model: requested } = readInput(req);
    if (!messages) {
      return send(res, 400, "missing 'text' parameter", {
        example: "?text=hyy",
      });
    }

    const model = requested || defaultModel;
    if (!ALLOWED_MODELS.has(model)) {
      return send(res, 400, "unsupported model", {
        supported_models: [...ALLOWED_MODELS],
      });
    }

    const size = messages.reduce((n, m) => n + String(m?.content ?? "").length, 0);
    if (size > MAX_TEXT_LENGTH) {
      return send(res, 413, `text too long (max ${MAX_TEXT_LENGTH} characters)`);
    }

    try {
      const result = await complete(messages, model);
      return send(res, 200, "success", { model, result });
    } catch (err) {
      if (err?.name === "TimeoutError" || err?.name === "AbortError") {
        return send(res, 504, "upstream timeout");
      }
      if (err instanceof UpstreamError) {
        return send(res, err.status === 429 ? 429 : 502, err.message);
      }
      console.error(err);
      return send(res, 500, "internal error");
    }
  };
}

module.exports = { createHandler, ALLOWED_MODELS, DEV };
