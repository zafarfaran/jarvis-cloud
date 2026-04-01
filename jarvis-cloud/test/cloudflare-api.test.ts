import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  listWorkers,
  deployWorker,
  getAnalytics,
  getWorkerScriptContent,
  getWorkerVersions,
  rollbackWorker,
  healthCheck,
  type ApiContext,
} from "../src/cloudflare-api";

const ctx: ApiContext = {
  apiToken: "test-token",
  accountId: "test-account-id",
};

function makeFetch(responses: unknown[]) {
  let callIndex = 0;
  return vi.fn(async (_url: string, _init?: RequestInit) => {
    const data = responses[callIndex++];
    return {
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => data,
    } as Response;
  });
}

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("listWorkers", () => {
  it("returns array of worker names and modifiedOn", async () => {
    const mockFetch = makeFetch([
      {
        success: true,
        result: [
          { id: "worker-one", modified_on: "2024-01-01T00:00:00Z" },
          { id: "worker-two", modified_on: "2024-02-01T00:00:00Z" },
        ],
      },
    ]);
    vi.stubGlobal("fetch", mockFetch);

    const workers = await listWorkers(ctx);

    expect(workers).toHaveLength(2);
    expect(workers[0]).toEqual({ name: "worker-one", modifiedOn: "2024-01-01T00:00:00Z" });
    expect(workers[1]).toEqual({ name: "worker-two", modifiedOn: "2024-02-01T00:00:00Z" });
    expect(mockFetch).toHaveBeenCalledWith(
      "https://api.cloudflare.com/client/v4/accounts/test-account-id/workers/scripts",
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: "Bearer test-token" }) })
    );
  });
});

describe("deployWorker", () => {
  it("deploys a worker and returns success and versionId", async () => {
    const mockFetch = makeFetch([
      {
        success: true,
        result: {
          id: "version-abc-123",
        },
      },
    ]);
    vi.stubGlobal("fetch", mockFetch);

    const result = await deployWorker(ctx, "my-worker", "addEventListener('fetch', e => {})");

    expect(result.success).toBe(true);
    expect(result.versionId).toBe("version-abc-123");
    expect(mockFetch).toHaveBeenCalledWith(
      "https://api.cloudflare.com/client/v4/accounts/test-account-id/workers/scripts/my-worker",
      expect.objectContaining({ method: "PUT" })
    );
  });
});

describe("getAnalytics", () => {
  it("returns formatted analytics with errorRate as percentage", async () => {
    const mockFetch = makeFetch([
      {
        data: {
          viewer: {
            accounts: [
              {
                workersInvocationsAdaptive: [
                  {
                    sum: {
                      requests: 1000,
                      errors: 50,
                      subrequests: 200,
                    },
                    quantiles: {
                      cpuTimeP50: 500,
                      cpuTimeP99: 9000,
                    },
                  },
                ],
              },
            ],
          },
        },
      },
    ]);
    vi.stubGlobal("fetch", mockFetch);

    const analytics = await getAnalytics(ctx, "my-worker", "24h");

    expect(analytics.requests).toBe(1000);
    expect(analytics.errors).toBe(50);
    expect(analytics.errorRate).toBeCloseTo(5.0); // 50/1000 * 100 = 5%
    expect(analytics.subrequests).toBe(200);
    expect(analytics.cpuTimeP50).toBe(500);
    expect(analytics.cpuTimeP99).toBe(9000);
  });

  it("handles zero requests by returning 0 errorRate", async () => {
    const mockFetch = makeFetch([
      {
        data: {
          viewer: {
            accounts: [
              {
                workersInvocationsAdaptive: [
                  {
                    sum: { requests: 0, errors: 0, subrequests: 0 },
                    quantiles: { cpuTimeP50: 0, cpuTimeP99: 0 },
                  },
                ],
              },
            ],
          },
        },
      },
    ]);
    vi.stubGlobal("fetch", mockFetch);

    const analytics = await getAnalytics(ctx, "my-worker", "1h");

    expect(analytics.errorRate).toBe(0);
  });
});

describe("getWorkerScriptContent", () => {
  it("returns raw script text from GET workers/scripts/:name", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => "export default { async fetch() {} }",
    });
    vi.stubGlobal("fetch", mockFetch);

    const src = await getWorkerScriptContent(ctx, "my-worker");

    expect(src).toContain("export default");
    expect(mockFetch).toHaveBeenCalledWith(
      "https://api.cloudflare.com/client/v4/accounts/test-account-id/workers/scripts/my-worker",
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer test-token" }),
      })
    );
  });

  it("throws when Cloudflare returns an error status", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      text: async () => "not found",
    });
    vi.stubGlobal("fetch", mockFetch);

    await expect(getWorkerScriptContent(ctx, "missing")).rejects.toThrow();
  });
});

describe("getWorkerVersions", () => {
  it("returns list of versions", async () => {
    const mockFetch = makeFetch([
      {
        success: true,
        result: [
          { id: "ver-1", number: 3, metadata: { author: "alice" } },
          { id: "ver-2", number: 2, metadata: {} },
          { id: "ver-3", number: 1, metadata: {} },
        ],
      },
    ]);
    vi.stubGlobal("fetch", mockFetch);

    const versions = await getWorkerVersions(ctx, "my-worker");

    expect(versions).toHaveLength(3);
    expect(versions[0]).toEqual({ id: "ver-1", number: 3, metadata: { author: "alice" } });
    expect(mockFetch).toHaveBeenCalledWith(
      "https://api.cloudflare.com/client/v4/accounts/test-account-id/workers/scripts/my-worker/versions?deployable=true&per_page=10",
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: "Bearer test-token" }) })
    );
  });
});

describe("rollbackWorker", () => {
  it("creates deployment with previous version (versions[1]) at 100%", async () => {
    const mockFetch = vi.fn();
    // First call: getWorkerVersions
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => ({
        success: true,
        result: [
          { id: "ver-current", number: 5, metadata: {} },
          { id: "ver-previous", number: 4, metadata: {} },
        ],
      }),
    });
    // Second call: POST deployment
    mockFetch.mockResolvedValueOnce({
      ok: true,
      status: 200,
      statusText: "OK",
      json: async () => ({
        success: true,
        result: { id: "deploy-xyz" },
      }),
    });
    vi.stubGlobal("fetch", mockFetch);

    const result = await rollbackWorker(ctx, "my-worker");

    expect(result.rolledBackToVersion).toBe("ver-previous");
    // Verify the second fetch call (deployment POST) used the previous version
    const [deployUrl, deployInit] = mockFetch.mock.calls[1];
    expect(deployUrl).toContain("deployments");
    expect(deployInit.method).toBe("POST");
    const body = JSON.parse(deployInit.body as string);
    expect(body.strategy).toBe("percentage");
    expect(body.versions).toEqual([{ versionId: "ver-previous", percentage: 100 }]);
  });

  it("throws if fewer than 2 versions exist", async () => {
    const mockFetch = makeFetch([
      {
        success: true,
        result: [{ id: "ver-only", number: 1, metadata: {} }],
      },
    ]);
    vi.stubGlobal("fetch", mockFetch);

    await expect(rollbackWorker(ctx, "my-worker")).rejects.toThrow();
  });
});

describe("healthCheck", () => {
  it("returns status, statusText and latencyMs", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: "OK",
    });
    vi.stubGlobal("fetch", mockFetch);

    const result = await healthCheck("https://example.com/health");

    expect(result.status).toBe(200);
    expect(result.statusText).toBe("OK");
    expect(typeof result.latencyMs).toBe("number");
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);
    expect(mockFetch).toHaveBeenCalledWith("https://example.com/health");
  });
});
