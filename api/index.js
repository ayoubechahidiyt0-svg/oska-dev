"use strict";

const { DEV, ALLOWED_MODELS } = require("../lib/handler");

/** Root endpoint: returns a JSON guide on how to call the API. */
module.exports = (req, res) => {
  const host = req.headers["x-forwarded-host"] || req.headers.host || "YOUR-DOMAIN";
  const base = `https://${host}`;
  const endpoint = `${base}/api/ai/claude`;

  const body = {
    status: 200,
    msg: "API is running",
    ...DEV,
    usage: {
      endpoint,
      endpoints: {
        claude: endpoint,
        gpt: `${base}/api/ai/gpt`,
      },
      methods: ["GET", "POST"],
      parameters: {
        text: "string, required. Your message to the AI (GET query or POST body)",
        model: `string, optional. One of: ${[...ALLOWED_MODELS].join(", ")}`,
        messages:
          "array, optional (POST only). Full conversation: [{ role, content }]",
      },
      examples: {
        browser: `${endpoint}?text=hyy`,
        gpt: `${base}/api/ai/gpt?text=hyy`,
        custom_model: `${endpoint}?text=hyy&model=openai/gpt-4o-mini`,
        curl_get: `curl "${endpoint}?text=hyy"`,
        curl_post: `curl -X POST ${endpoint} -H "Content-Type: application/json" -d '{"text":"hyy"}'`,
        fetch: `fetch("${endpoint}?text=hyy").then(r => r.json()).then(console.log)`,
      },
      response_example: {
        status: 200,
        msg: "success",
        developer: DEV.developer,
        "developer channel": DEV["developer channel"],
        model: "anthropic/claude-haiku-4-5",
        result: "# Hey there! 👋\n\nWhat's up? How can I help you today?",
      },
      error_codes: {
        400: "missing 'text' parameter",
        413: "text too long",
        429: "rate limited",
        502: "upstream error",
        504: "upstream timeout",
      },
    },
  };

  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.status(200).send(JSON.stringify(body, null, 2));
};
