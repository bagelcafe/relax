import { afterEach, describe, expect, it, vi } from "vitest";

import { baseUrlFor, readAzureConfig, toOpenAiBaseUrl, usesDeploymentUrls } from "./model";

afterEach(() => vi.unstubAllEnvs());

const clearAzureEnv = () => {
  for (const name of Object.keys(process.env)) if (name.startsWith("AZURE_")) vi.stubEnv(name, "");
};

describe("readAzureConfig", () => {
  it("reads the AZURE_OPENAI_* spelling with an endpoint", () => {
    clearAzureEnv();
    vi.stubEnv("AZURE_OPENAI_API_KEY", "k");
    vi.stubEnv("AZURE_OPENAI_ENDPOINT", "https://my-res.openai.azure.com/");
    vi.stubEnv("AZURE_OPENAI_DEPLOYMENT_NAME", "gpt-chat");
    vi.stubEnv("AZURE_OPENAI_API_VERSION", "2024-10-21");

    expect(readAzureConfig()).toEqual({
      ok: true,
      config: {
        apiKey: "k",
        deployment: "gpt-chat",
        baseURL: "https://my-res.openai.azure.com/openai",
        resourceName: undefined,
        apiVersion: "2024-10-21",
      },
    });
  });

  it("falls back to the @ai-sdk/azure default names", () => {
    clearAzureEnv();
    vi.stubEnv("AZURE_API_KEY", "k");
    vi.stubEnv("AZURE_RESOURCE_NAME", "my-res");
    vi.stubEnv("AZURE_DEPLOYMENT_NAME", "chat");
    const result = readAzureConfig();
    expect(result.ok && result.config.resourceName).toBe("my-res");
  });

  it("names what is missing", () => {
    clearAzureEnv();
    vi.stubEnv("AZURE_OPENAI_API_KEY", "k");
    expect(readAzureConfig()).toEqual({ ok: false, missing: ["AZURE_OPENAI_ENDPOINT", "AZURE_OPENAI_DEPLOYMENT"] });
  });
});

describe("url helpers", () => {
  it("normalizes endpoints to the /openai prefix", () => {
    expect(toOpenAiBaseUrl("https://x.openai.azure.com")).toBe("https://x.openai.azure.com/openai");
    expect(toOpenAiBaseUrl("https://x.openai.azure.com/openai/v1/")).toBe("https://x.openai.azure.com/openai/v1");
  });

  it("uses deployment URLs for dated API versions unless the endpoint is already v1", () => {
    expect(usesDeploymentUrls("2025-04-01-preview")).toBe(true);
    expect(usesDeploymentUrls("2025-04-01-preview", "https://x.services.ai.azure.com/openai/v1")).toBe(false);
    expect(usesDeploymentUrls("v1")).toBe(false);
    expect(usesDeploymentUrls(undefined)).toBe(false);
  });

  it("drops /v1 from the base URL for deployment URLs only", () => {
    const base = "https://x.services.ai.azure.com/openai/v1";
    expect(baseUrlFor(base, true)).toBe("https://x.services.ai.azure.com/openai");
    expect(baseUrlFor(base, false)).toBe(base);
  });
});
