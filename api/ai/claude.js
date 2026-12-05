"use strict";

const { complete, UpstreamError } = require("../../lib/aichat");

const MAX_TEXT_LENGTH = Number(process.env.MAX_TEXT_LENGTH) || 4000;

const DEV = {
  developer: "⏤͟͞ू⃪ايـ,ـوب⃟ ❥•⃝⃕𝆺𝅥𝆹𝅥",
  "developer channel": "https://whatsapp.com/channel/0029VbEEFLT3mFY0SFy5vy27",
};

function send(res, status, msg, extra = {}) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res
    .status(status)
    .send(JSON.stringify({ status, msg, ...DEV, ...extra }, null, 2));
}

function readMessages(req) {
  const query = req.query || {};
  const body = req.body && typeof req.body === "object" ? req.body : {};

  if (Array.isArray(body.messages) && body.messages.length) return body.messages;

  const text = query.text ?? query.q ?? body.text ?? body.message;
  if (typeof text === "string" && text.trim()) {
    return [{ role: "user", content: text.trim() }];
  }
  return null;
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "GET" && req.method !== "POST") {
    return send(res, 405, "method not allowed");
  }

  const messages = readMessages(req);
  if (!messages) {
    return send(res, 400, "missing 'text' parameter", {
      example: "/api/ai/claude?text=hyy",
    });
  }
  const size = messages.reduce((n, m) => n + String(m?.content ?? "").length, 0);
  if (size > MAX_TEXT_LENGTH) {
    return send(res, 413, `text too long (max ${MAX_TEXT_LENGTH} characters)`);
  }

  try {
    const result = await complete(messages);
    return send(res, 200, "success", { result });
  } catch (err) {
    if (err?.name === "TimeoutError" || err?.name === "AbortError") {
      return send(res, 504, "upstream timeout");
    }
    if (err instanceof UpstreamError) {
      const status = err.status === 429 ? 429 : 502;
      return send(res, status, err.message);
    }
    console.error(err);
    return send(res, 500, "internal error");
  }
};
