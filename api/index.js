"use strict";

const DEV = {
  developer: "⏤͟͞ू⃪ايـ,ـوب⃟ ❥•⃝⃕𝆺𝅥𝆹𝅥",
  "developer channel": "https://whatsapp.com/channel/0029VbEEFLT3mFY0SFy5vy27",
};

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
      methods: ["GET", "POST"],
      parameters: {
        text: "string, required. Your message to the AI (GET query or POST body)",
        messages:
          "array, optional (POST only). Full conversation: [{ role, content }]",
      },
      examples: {
        browser: `${endpoint}?text=hyy`,
        curl_get: `curl "${endpoint}?text=hyy"`,
        curl_post: `curl -X POST ${endpoint} -H "Content-Type: application/json" -d '{"text":"hyy"}'`,
        fetch: `fetch("${endpoint}?text=hyy").then(r => r.json()).then(console.log)`,
      },
      response_example: {
        status: 200,
        msg: "success",
        developer: DEV.developer,
        "developer channel": DEV["developer channel"],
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
