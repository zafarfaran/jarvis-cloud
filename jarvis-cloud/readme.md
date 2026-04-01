
  To Deploy (this folder → Worker **`jarvis-cloud-inner`**)

  You need three things:

  1. Cloudflare account — Account ID and API Token
  2. ElevenLabs API key — elevenlabs.io/app/settings

  Notes:
  - Workers Free plan: `new_sqlite_classes` in wrangler.jsonc (already set).
  - Use **`ELEVENLABS_AGENT_ID` only as a Wrangler secret** (and in `.dev.vars` locally). Do not add it under `vars` in wrangler.jsonc.

  From this directory:

  cd d:\Projects\hackathon\jarvis-cloud\jarvis-cloud

  # Deploy first
  npm install
  npm run deploy

  # Secrets (use your real values)
  echo "YOUR_CF_TOKEN" | npx wrangler secret put CLOUDFLARE_API_TOKEN
  echo "YOUR_ACCOUNT_ID" | npx wrangler secret put CLOUDFLARE_ACCOUNT_ID
  echo "YOUR_11LABS_KEY" | npx wrangler secret put ELEVENLABS_API_KEY

  # Agent (use URL printed after deploy, e.g. jarvis-cloud-inner.*.workers.dev)
  ELEVENLABS_API_KEY=YOUR_KEY WORKER_URL=https://jarvis-cloud-inner.YOUR_SUBDOMAIN.workers.dev npm run setup-agent

  echo "AGENT_ID_FROM_SCRIPT" | npx wrangler secret put ELEVENLABS_AGENT_ID

  npm run deploy

  Local dev:
  - Put keys in `.dev.vars` in this folder (see above).
  - One terminal: `npm run dev:local` — starts Wrangler (8787) and Vite (5173) together.
  - Open **http://localhost:5173** (not 8787 — that is API-only in dev).
  - Or two terminals: `npx wrangler dev` then `npm run dev`.
