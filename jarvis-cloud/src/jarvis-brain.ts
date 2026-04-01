import { DurableObject } from "cloudflare:workers";
import {
  listWorkers,
  deployWorker,
  getAnalytics,
  getWorkerVersions,
  getWorkerScriptContent,
  rollbackWorker,
  healthCheck,
  type ApiContext,
} from "./cloudflare-api";

const DEFAULT_SCRIPT_PREVIEW_CHARS = 48_000;

export interface Env {
  JARVIS_BRAIN: DurableObjectNamespace;
  CLOUDFLARE_API_TOKEN: string;
  CLOUDFLARE_ACCOUNT_ID: string;
  ELEVENLABS_API_KEY: string;
  ELEVENLABS_AGENT_ID: string;
  ASSETS: Fetcher;
}

interface SessionState {
  lastDeployedWorker?: string;
  lastDeployedVersion?: string;
  deployHistory: Array<{
    worker: string;
    version: string;
    timestamp: string;
  }>;
}

export class JarvisBrain extends DurableObject<Env> {
  private state: SessionState = { deployHistory: [] };

  private getApiContext(): ApiContext {
    return {
      apiToken: this.env.CLOUDFLARE_API_TOKEN,
      accountId: this.env.CLOUDFLARE_ACCOUNT_ID,
    };
  }

  /** WebSocket upgrades must go through fetch(), not a custom RPC method with Request. */
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket", { status: 426 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    // Register with the runtime — do not rely on an in-memory Set: SQLite-backed DOs
    // hibernate and lose heap state; connected sockets are tracked via getWebSockets().
    this.ctx.acceptWebSocket(server);

    return new Response(null, { status: 101, webSocket: client });
  }

  private broadcast(tool: string, data: Record<string, unknown>): void {
    const msg = JSON.stringify({ tool, data, timestamp: Date.now() });
    for (const ws of this.ctx.getWebSockets()) {
      try {
        ws.send(msg);
      } catch {
        // Ignore send failures (client gone)
      }
    }
  }

  async handleToolCall(
    toolName: string,
    params: Record<string, string>
  ): Promise<Record<string, unknown>> {
    const ctx = this.getApiContext();
    let result: Record<string, unknown>;

    switch (toolName) {
      case "list_workers": {
        const workers = await listWorkers(ctx);
        result = {
          workers: workers.map((w) => w.name),
          count: workers.length,
        };
        break;
      }

      case "deploy_worker": {
        const { script_name, script_content } = params;
        if (!script_name) return { error: "script_name is required" };
        const deployResult = await deployWorker(
          ctx,
          script_name,
          script_content || 'export default { async fetch() { return new Response("OK"); } }'
        );
        this.state.lastDeployedWorker = script_name;
        this.state.lastDeployedVersion = deployResult.versionId;
        this.state.deployHistory.push({
          worker: script_name,
          version: deployResult.versionId,
          timestamp: new Date().toISOString(),
        });
        result = {
          success: true,
          worker: script_name,
          versionId: deployResult.versionId,
          message: `Worker ${script_name} deployed successfully.`,
        };
        break;
      }

      case "get_analytics": {
        const { script_name, period } = params;
        if (!script_name) return { error: "script_name is required" };
        const analytics = await getAnalytics(ctx, script_name, period || "24h");
        result = {
          worker: script_name,
          period: period || "24h",
          requests: analytics.requests,
          errors: analytics.errors,
          subrequests: analytics.subrequests,
          errorRate: `${analytics.errorRate}%`,
          cpuTimeP50: `${analytics.cpuTimeP50}ms`,
          cpuTimeP99: `${analytics.cpuTimeP99}ms`,
        };
        break;
      }

      case "get_worker_versions": {
        const { script_name } = params;
        if (!script_name) return { error: "script_name is required" };
        try {
          const versions = await getWorkerVersions(ctx, script_name);
          result = {
            worker: script_name,
            count: versions.length,
            versions: versions.map((v) => ({
              id: v.id,
              number: v.number,
              metadata: v.metadata,
            })),
          };
        } catch (e) {
          result = { error: e instanceof Error ? e.message : String(e) };
        }
        break;
      }

      case "get_worker_script": {
        const { script_name, max_chars } = params;
        if (!script_name) return { error: "script_name is required" };
        try {
          const limit = Math.min(
            Math.max(
              1,
              parseInt(max_chars || String(DEFAULT_SCRIPT_PREVIEW_CHARS), 10) ||
                DEFAULT_SCRIPT_PREVIEW_CHARS
            ),
            200_000
          );
          const full = await getWorkerScriptContent(ctx, script_name);
          const truncated = full.length > limit;
          result = {
            worker: script_name,
            content: truncated ? full.slice(0, limit) : full,
            totalLength: full.length,
            truncated,
            maxChars: limit,
          };
        } catch (e) {
          result = { error: e instanceof Error ? e.message : String(e) };
        }
        break;
      }

      case "rollback_worker": {
        const { script_name } = params;
        if (!script_name) return { error: "script_name is required" };
        const rollResult = await rollbackWorker(ctx, script_name);
        result = {
          success: true,
          worker: script_name,
          rolledBackToVersion: rollResult.rolledBackToVersion,
          message: `Worker ${script_name} rolled back to version ${rollResult.rolledBackToVersion}.`,
        };
        break;
      }

      case "health_check": {
        const { url } = params;
        if (!url) return { error: "url is required" };
        const healthResult = await healthCheck(url);
        result = {
          url,
          status: healthResult.status,
          statusText: healthResult.statusText,
          latencyMs: healthResult.latencyMs,
          healthy: healthResult.status >= 200 && healthResult.status < 400,
        };
        break;
      }

      default:
        return { error: `Unknown tool: ${toolName}` };
    }

    this.broadcast(toolName, result);
    return result;
  }
}
