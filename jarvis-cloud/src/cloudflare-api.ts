export interface ApiContext {
  apiToken: string;
  accountId: string;
}

interface WorkerInfo {
  name: string;
  modifiedOn: string;
}

interface Analytics {
  requests: number;
  errors: number;
  errorRate: number;
  subrequests: number;
  cpuTimeP50: number;
  cpuTimeP99: number;
}

interface WorkerVersion {
  id: string;
  number: number;
  metadata: Record<string, unknown>;
}

const CF_API = "https://api.cloudflare.com/client/v4";

function headers(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

const PERIOD_TO_MINUTES: Record<string, number> = {
  "1h": 60,
  "24h": 1440,
  "7d": 10080,
};

export async function listWorkers(ctx: ApiContext): Promise<WorkerInfo[]> {
  const url = `${CF_API}/accounts/${ctx.accountId}/workers/scripts`;
  const res = await fetch(url, { headers: headers(ctx.apiToken) });
  const data = (await res.json()) as { result: Array<{ id: string; modified_on: string }> };
  return data.result.map((w) => ({ name: w.id, modifiedOn: w.modified_on }));
}

export async function deployWorker(
  ctx: ApiContext,
  scriptName: string,
  scriptContent: string
): Promise<{ success: boolean; versionId: string }> {
  const url = `${CF_API}/accounts/${ctx.accountId}/workers/scripts/${scriptName}`;

  const formData = new FormData();
  const metadata = JSON.stringify({
    main_module: "worker.js",
    compatibility_date: new Date().toISOString().slice(0, 10),
  });
  formData.append("metadata", new Blob([metadata], { type: "application/json" }), "metadata.json");
  formData.append(
    "worker.js",
    new Blob([scriptContent], { type: "application/javascript+module" }),
    "worker.js"
  );

  const res = await fetch(url, {
    method: "PUT",
    headers: headers(ctx.apiToken),
    body: formData,
  });
  const data = (await res.json()) as { success: boolean; result: { id: string } };
  return { success: data.success, versionId: data.result.id };
}

export async function getAnalytics(
  ctx: ApiContext,
  scriptName: string,
  period: string
): Promise<Analytics> {
  const minutes = PERIOD_TO_MINUTES[period] ?? 60;
  const now = new Date();
  const since = new Date(now.getTime() - minutes * 60 * 1000).toISOString();
  const until = now.toISOString();

  const query = `
    query WorkerAnalytics($accountId: String!, $scriptName: String!, $since: String!, $until: String!) {
      viewer {
        accounts(filter: { accountTag: $accountId }) {
          workersInvocationsAdaptive(
            limit: 1
            filter: { scriptName: $scriptName, datetime_geq: $since, datetime_leq: $until }
          ) {
            sum {
              requests
              errors
              subrequests
            }
            quantiles {
              cpuTimeP50
              cpuTimeP99
            }
          }
        }
      }
    }
  `;

  const res = await fetch("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    headers: {
      ...headers(ctx.apiToken),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      query,
      variables: { accountId: ctx.accountId, scriptName, since, until },
    }),
  });

  const data = (await res.json()) as {
    data: {
      viewer: {
        accounts: Array<{
          workersInvocationsAdaptive: Array<{
            sum: { requests: number; errors: number; subrequests: number };
            quantiles: { cpuTimeP50: number; cpuTimeP99: number };
          }>;
        }>;
      };
    };
  };

  const row = data.data.viewer.accounts[0]?.workersInvocationsAdaptive[0];
  const requests = row?.sum?.requests ?? 0;
  const errors = row?.sum?.errors ?? 0;
  const subrequests = row?.sum?.subrequests ?? 0;
  const cpuTimeP50 = row?.quantiles?.cpuTimeP50 ?? 0;
  const cpuTimeP99 = row?.quantiles?.cpuTimeP99 ?? 0;
  const errorRate = requests > 0 ? (errors / requests) * 100 : 0;

  return { requests, errors, errorRate, subrequests, cpuTimeP50, cpuTimeP99 };
}

/** Download deployed Worker source (read-only). Large scripts are truncated client-side by the caller. */
export async function getWorkerScriptContent(
  ctx: ApiContext,
  scriptName: string
): Promise<string> {
  const url = `${CF_API}/accounts/${ctx.accountId}/workers/scripts/${encodeURIComponent(scriptName)}`;
  const res = await fetch(url, { headers: headers(ctx.apiToken) });
  if (!res.ok) {
    const detail = await res.text();
    throw new Error(
      `Failed to fetch worker script (${res.status}): ${detail.slice(0, 240)}`
    );
  }
  return res.text();
}

export async function getWorkerVersions(
  ctx: ApiContext,
  scriptName: string
): Promise<WorkerVersion[]> {
  const url = `${CF_API}/accounts/${ctx.accountId}/workers/scripts/${scriptName}/versions?deployable=true&per_page=10`;
  const res = await fetch(url, { headers: headers(ctx.apiToken) });
  const data = (await res.json()) as {
    result: Array<{ id: string; number: number; metadata: Record<string, unknown> }>;
  };
  return data.result.map((v) => ({ id: v.id, number: v.number, metadata: v.metadata }));
}

export async function rollbackWorker(
  ctx: ApiContext,
  scriptName: string
): Promise<{ rolledBackToVersion: string }> {
  const versions = await getWorkerVersions(ctx, scriptName);

  if (versions.length < 2) {
    throw new Error(
      `Cannot rollback: worker "${scriptName}" has fewer than 2 versions (found ${versions.length})`
    );
  }

  const previousVersion = versions[1];
  const deployUrl = `${CF_API}/accounts/${ctx.accountId}/workers/scripts/${scriptName}/deployments`;

  await fetch(deployUrl, {
    method: "POST",
    headers: {
      ...headers(ctx.apiToken),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      strategy: "percentage",
      versions: [{ versionId: previousVersion.id, percentage: 100 }],
    }),
  });

  return { rolledBackToVersion: previousVersion.id };
}

export async function healthCheck(
  url: string
): Promise<{ status: number; statusText: string; latencyMs: number }> {
  const start = Date.now();
  const res = await fetch(url);
  const latencyMs = Date.now() - start;
  return { status: res.status, statusText: res.statusText, latencyMs };
}
