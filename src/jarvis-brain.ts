import { DurableObject } from "cloudflare:workers";
import {
  listWorkers,
  deployWorker,
  getAnalytics,
  rollbackWorker,
  healthCheck,
  type ApiContext,
} from "./cloudflare-api";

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

  async handleToolCall(
    toolName: string,
    params: Record<string, string>
  ): Promise<Record<string, unknown>> {
    const ctx = this.getApiContext();

    switch (toolName) {
      case "list_workers": {
        const workers = await listWorkers(ctx);
        return {
          workers: workers.map((w) => w.name),
          count: workers.length,
        };
      }

      case "deploy_worker": {
        const { script_name, script_content } = params;
        if (!script_name) return { error: "script_name is required" };
        const result = await deployWorker(
          ctx,
          script_name,
          script_content || 'export default { async fetch() { return new Response("OK"); } }'
        );
        this.state.lastDeployedWorker = script_name;
        this.state.lastDeployedVersion = result.versionId;
        this.state.deployHistory.push({
          worker: script_name,
          version: result.versionId,
          timestamp: new Date().toISOString(),
        });
        return {
          success: true,
          worker: script_name,
          versionId: result.versionId,
          message: `Worker ${script_name} deployed successfully.`,
        };
      }

      case "get_analytics": {
        const { script_name, period } = params;
        if (!script_name) return { error: "script_name is required" };
        const analytics = await getAnalytics(ctx, script_name, period || "24h");
        return {
          worker: script_name,
          period: period || "24h",
          requests: analytics.requests,
          errors: analytics.errors,
          errorRate: `${analytics.errorRate}%`,
          cpuTimeP50: `${analytics.cpuTimeP50}ms`,
          cpuTimeP99: `${analytics.cpuTimeP99}ms`,
        };
      }

      case "rollback_worker": {
        const { script_name } = params;
        if (!script_name) return { error: "script_name is required" };
        const result = await rollbackWorker(ctx, script_name);
        return {
          success: true,
          worker: script_name,
          rolledBackToVersion: result.rolledBackToVersion,
          message: `Worker ${script_name} rolled back to version ${result.rolledBackToVersion}.`,
        };
      }

      case "health_check": {
        const { url } = params;
        if (!url) return { error: "url is required" };
        const result = await healthCheck(url);
        return {
          url,
          status: result.status,
          statusText: result.statusText,
          latencyMs: result.latencyMs,
          healthy: result.status >= 200 && result.status < 400,
        };
      }

      default:
        return { error: `Unknown tool: ${toolName}` };
    }
  }
}
