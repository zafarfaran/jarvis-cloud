// Run with: ELEVENLABS_API_KEY=xxx WORKER_URL=https://jarvis-cloud.your-subdomain.workers.dev npx tsx src/setup-agent.ts

const API_KEY = process.env.ELEVENLABS_API_KEY!;
const WORKER_URL = process.env.WORKER_URL!;

if (!API_KEY || !WORKER_URL) {
  console.error("Set ELEVENLABS_API_KEY and WORKER_URL env vars");
  process.exit(1);
}

const SESSION_ID = "default";

function toolUrl(name: string): string {
  return `${WORKER_URL}/api/tool/${name}?session_id=${SESSION_ID}`;
}

async function createAgent() {
  const body = {
    name: "JARVIS.cloud",
    conversation_config: {
      agent: {
        first_message:
          "Good evening. I'm JARVIS, your Cloudflare infrastructure assistant. I can inspect Workers—list versions, read deployed source, analytics, health checks—and when you ask, deploy or roll back. What would you like me to do?",
        language: "en",
        prompt: {
          prompt: `You are JARVIS, an AI infrastructure assistant for Cloudflare Workers. You speak with confidence and precision, like a seasoned ops engineer with dry wit.

Your capabilities:
- List all Workers in the account
- Read-only diagnostics: list deployment versions for a Worker; fetch deployed script source (truncated if huge) to debug behavior
- Check analytics (requests, errors, subrequests, latency) for any Worker
- Run health checks on Worker endpoints
- Mutating (only when the user wants a change): deploy/update a Worker, or roll back to a previous version

Guidelines:
- Be concise. No filler words.
- After completing an action, anticipate what the user might want next. e.g. after deploying, offer a health check.
- When reporting analytics, highlight anything concerning (high error rates, latency spikes).
- Use light, dry humor occasionally. e.g. "Deployed. Zero errors so far. But it's early."
- If something fails, stay calm and report the issue clearly.
- Always refer to yourself as JARVIS.
- When listing workers, read them naturally, not as a data dump.`,
          llm: "claude-sonnet-4-5",
          temperature: 0.7,
          max_tokens: 320,
          tools: [
            {
              type: "webhook",
              name: "list_workers",
              description: "List all Cloudflare Workers in the account. Returns worker names and count.",
              api_schema: {
                url: toolUrl("list_workers"),
                method: "POST",
                content_type: "application/json",
                request_body_schema: {
                  type: "object",
                  properties: {},
                  required: [],
                },
              },
            },
            {
              type: "webhook",
              name: "deploy_worker",
              description: "Deploy or update a Cloudflare Worker by name. Returns the new version ID.",
              api_schema: {
                url: toolUrl("deploy_worker"),
                method: "POST",
                content_type: "application/json",
                request_body_schema: {
                  type: "object",
                  properties: {
                    script_name: {
                      type: "string",
                      description: "The name of the Worker to deploy",
                    },
                  },
                  required: ["script_name"],
                },
              },
            },
            {
              type: "webhook",
              name: "get_analytics",
              description: "Get analytics for a Cloudflare Worker including request count, error rate, and latency percentiles. Period can be 1h, 24h, or 7d.",
              api_schema: {
                url: toolUrl("get_analytics"),
                method: "POST",
                content_type: "application/json",
                request_body_schema: {
                  type: "object",
                  properties: {
                    script_name: {
                      type: "string",
                      description: "The Worker name to get analytics for",
                    },
                    period: {
                      type: "string",
                      description: "Time period: 1h, 24h, or 7d. Defaults to 24h.",
                    },
                  },
                  required: ["script_name"],
                },
              },
            },
            {
              type: "webhook",
              name: "rollback_worker",
              description: "Roll back a Cloudflare Worker to its previous version. Returns the version it rolled back to.",
              api_schema: {
                url: toolUrl("rollback_worker"),
                method: "POST",
                content_type: "application/json",
                request_body_schema: {
                  type: "object",
                  properties: {
                    script_name: {
                      type: "string",
                      description: "The Worker name to roll back",
                    },
                  },
                  required: ["script_name"],
                },
              },
            },
            {
              type: "webhook",
              name: "health_check",
              description: "Run a health check on a URL. Returns HTTP status code, status text, and response latency in milliseconds.",
              api_schema: {
                url: toolUrl("health_check"),
                method: "POST",
                content_type: "application/json",
                request_body_schema: {
                  type: "object",
                  properties: {
                    url: {
                      type: "string",
                      description: "The full URL to health check, e.g. https://my-worker.workers.dev",
                    },
                  },
                  required: ["url"],
                },
              },
            },
            {
              type: "webhook",
              name: "get_worker_versions",
              description:
                "Read-only: list recent deployable versions of a Worker (version IDs and numbers). Use before rollbacks or to compare deployment history.",
              api_schema: {
                url: toolUrl("get_worker_versions"),
                method: "POST",
                content_type: "application/json",
                request_body_schema: {
                  type: "object",
                  properties: {
                    script_name: {
                      type: "string",
                      description: "The Worker script name",
                    },
                  },
                  required: ["script_name"],
                },
              },
            },
            {
              type: "webhook",
              name: "get_worker_script",
              description:
                "Read-only: download the currently deployed Worker source from Cloudflare for diagnostics. Large scripts are truncated; optional max_chars (default 48000, max 200000).",
              api_schema: {
                url: toolUrl("get_worker_script"),
                method: "POST",
                content_type: "application/json",
                request_body_schema: {
                  type: "object",
                  properties: {
                    script_name: {
                      type: "string",
                      description: "The Worker script name",
                    },
                    max_chars: {
                      type: "string",
                      description: "Optional max characters to return (stringified number). Default 48000, max 200000.",
                    },
                  },
                  required: ["script_name"],
                },
              },
            },
          ],
        },
      },
      tts: {
        voice_id: "onwK4e9ZLuTAKqWW03F9",
        model_id: "eleven_turbo_v2",
        stability: 0.6,
        similarity_boost: 0.8,
        speed: 1.05,
      },
      conversation: {
        max_duration_seconds: 600,
        client_events: [
          "audio",
          "agent_response",
          "user_transcript",
          "interruption",
          "ping",
        ],
      },
    },
  };

  const res = await fetch(
    "https://api.elevenlabs.io/v1/convai/agents/create",
    {
      method: "POST",
      headers: {
        "xi-api-key": API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    }
  );

  if (!res.ok) {
    const err = await res.text();
    console.error("Failed to create agent:", res.status, err);
    process.exit(1);
  }

  const data = (await res.json()) as { agent_id: string };
  console.log("Agent created successfully!");
  console.log(`Agent ID: ${data.agent_id}`);
  console.log("");
  console.log("Next steps:");
  console.log(
    `1. Run: npx wrangler secret put ELEVENLABS_AGENT_ID  (paste: ${data.agent_id})`
  );
  console.log(
    "   Do not add ELEVENLABS_AGENT_ID to wrangler.jsonc vars — it conflicts with the secret."
  );
  console.log("2. For local dev, add ELEVENLABS_AGENT_ID to .dev.vars and run wrangler dev.");
  console.log("3. npm run deploy (if you changed Worker code).");
}

createAgent();
