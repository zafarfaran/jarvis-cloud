import { JarvisBrain, type Env } from "./jarvis-brain";

export { JarvisBrain };

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // API routes
    if (url.pathname === "/api/signed-url") {
      return handleSignedUrl(env);
    }

    if (url.pathname.startsWith("/api/tool/") && request.method === "POST") {
      return handleToolCall(request, url, env);
    }

    // Static assets (SPA fallback handled by wrangler assets config)
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

async function handleSignedUrl(env: Env): Promise<Response> {
  const res = await fetch(
    `https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${env.ELEVENLABS_AGENT_ID}`,
    {
      headers: { "xi-api-key": env.ELEVENLABS_API_KEY },
    }
  );

  if (!res.ok) {
    return new Response(
      JSON.stringify({ error: "Failed to get signed URL" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  const data = await res.json() as { signed_url: string };
  return new Response(JSON.stringify({ signed_url: data.signed_url }), {
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
    },
  });
}

async function handleToolCall(
  request: Request,
  url: URL,
  env: Env
): Promise<Response> {
  // URL: /api/tool/{tool_name}?session_id={session_id}
  const toolName = url.pathname.replace("/api/tool/", "");
  const sessionId = url.searchParams.get("session_id") || "default";

  let params: Record<string, string> = {};
  try {
    params = await request.json() as Record<string, string>;
  } catch {
    // Empty body is OK for some tools
  }

  // Route to Durable Object
  const id = env.JARVIS_BRAIN.idFromName(sessionId);
  const stub = env.JARVIS_BRAIN.get(id);
  const result = await stub.handleToolCall(toolName, params);

  return new Response(JSON.stringify(result), {
    headers: {
      "Content-Type": "application/json",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
