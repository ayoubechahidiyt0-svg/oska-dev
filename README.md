# aichat-api

`GET /api/ai/claude?text=hello` (Claude) and `GET /api/ai/gpt?text=hello` (GPT-4o mini) → JSON reply. Add `&model=...` to pick another allowed model.
Cookies and CSRF token are fetched automatically on every request. No secrets needed.

Optional env vars (Vercel → Settings → Environment Variables):

| Name | Default | Purpose |
| --- | --- | --- |
| `MODEL` | `anthropic/claude-haiku-4-5` | default model for `lib/aichat.js` |
| `MODELS` | – | extra allowed models, comma separated |
| `SESSION_TTL_MS` | `0` | reuse a session for N ms (0 = fresh each request) |
| `TIMEOUT_MS` | `25000` | per upstream call timeout |
| `MAX_TEXT_LENGTH` | `4000` | max input length |
