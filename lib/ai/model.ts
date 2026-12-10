import { createAzure } from "@ai-sdk/azure";
import type { LanguageModel } from "ai";

/**
 * Chat model for the assistant: an Azure OpenAI deployment.
 *
 * Accepts the common variable spellings so an existing `.env` works as-is:
 *   key         AZURE_OPENAI_API_KEY | AZURE_API_KEY
 *   endpoint    AZURE_OPENAI_ENDPOINT | AZURE_OPENAI_BASE_URL   (https://<resource>.openai.azure.com/)
 *     or        AZURE_OPENAI_RESOURCE_NAME | AZURE_RESOURCE_NAME
 *   deployment  AZURE_OPENAI_DEPLOYMENT | AZURE_OPENAI_DEPLOYMENT_NAME | AZURE_OPENAI_CHAT_DEPLOYMENT
 *               | AZURE_DEPLOYMENT_NAME | AZURE_OPENAI_MODEL
 *   version     AZURE_OPENAI_API_VERSION | AZURE_API_VERSION   (optional; dated versions use deployment URLs)
 */

const first = (...names: string[]) => {
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return null;
};

export type AzureConfig = {
  apiKey: string;
  deployment: string;
  baseURL?: string;
  resourceName?: string;
  apiVersion?: string;
};

export type AzureConfigResult = { ok: true; config: AzureConfig } | { ok: false; missing: string[] };

export function readAzureConfig(): AzureConfigResult {
  const apiKey = first("AZURE_OPENAI_API_KEY", "AZURE_API_KEY");
  const endpoint = first("AZURE_OPENAI_ENDPOINT", "AZURE_OPENAI_BASE_URL");
  const resourceName = first("AZURE_OPENAI_RESOURCE_NAME", "AZURE_RESOURCE_NAME");
  const deployment = first(
    "AZURE_OPENAI_DEPLOYMENT",
    "AZURE_OPENAI_DEPLOYMENT_NAME",
    "AZURE_OPENAI_CHAT_DEPLOYMENT",
    "AZURE_DEPLOYMENT_NAME",
    "AZURE_OPENAI_MODEL",
  );
  const apiVersion = first("AZURE_OPENAI_API_VERSION", "AZURE_API_VERSION") ?? undefined;

  const missing = [
    !apiKey && "AZURE_OPENAI_API_KEY",
    !endpoint && !resourceName && "AZURE_OPENAI_ENDPOINT",
    !deployment && "AZURE_OPENAI_DEPLOYMENT",
  ].filter((v): v is string => Boolean(v));
  if (missing.length) return { ok: false, missing };

  return {
    ok: true,
    config: {
      apiKey: apiKey!,
      deployment: deployment!,
      baseURL: endpoint ? toOpenAiBaseUrl(endpoint) : undefined,
      resourceName: endpoint ? undefined : resourceName!,
      apiVersion,
    },
  };
}

/** "https://x.openai.azure.com/" -> "https://x.openai.azure.com/openai" (the prefix @ai-sdk/azure expects). */
export function toOpenAiBaseUrl(endpoint: string): string {
  const url = endpoint.replace(/\/+$/, "");
  if (/\/openai(\/v1)?$/.test(url) || /\/api\/projects\//.test(url)) return url;
  return `${url}/openai`;
}

/**
 * URL style. A complete "/openai/v1" endpoint uses v1 URLs ({base}/responses) and ignores
 * api-version. Otherwise a dated API version (e.g. 2025-04-01-preview) selects classic
 * deployment URLs: {base}/deployments/{deployment}/{path}?api-version=...
 * AZURE_OPENAI_URL_STYLE=deployment|v1 overrides.
 */
export function usesDeploymentUrls(apiVersion?: string, baseURL?: string) {
  const override = first("AZURE_OPENAI_URL_STYLE");
  if (override === "deployment") return true;
  if (override === "v1") return false;
  if (baseURL && /\/v1$/.test(baseURL)) return false;
  return Boolean(apiVersion && /^\d{4}-\d{2}-\d{2}/.test(apiVersion));
}

/** Deployment URLs hang off the unversioned "/openai" prefix, so drop a trailing "/v1". */
export function baseUrlFor(baseURL: string | undefined, deploymentUrls: boolean) {
  return baseURL && deploymentUrls ? baseURL.replace(/\/v1$/, "") : baseURL;
}

/**
 * Responses API by default: gpt-5.x and codex deployments support only Responses.
 * AZURE_OPENAI_API_MODE=chat switches to Chat Completions for older deployments.
 */
export function apiMode(): "chat" | "responses" {
  return first("AZURE_OPENAI_API_MODE") === "chat" ? "chat" : "responses";
}

export function getChatModel(): LanguageModel | null {
  const result = readAzureConfig();
  if (!result.ok) return null;
  const { apiKey, deployment, baseURL, resourceName, apiVersion } = result.config;
  const deploymentUrls = usesDeploymentUrls(apiVersion, baseURL);
  const azure = createAzure({
    apiKey,
    baseURL: baseUrlFor(baseURL, deploymentUrls),
    resourceName,
    apiVersion: deploymentUrls ? apiVersion : undefined,
    useDeploymentBasedUrls: deploymentUrls,
  });
  return apiMode() === "chat" ? azure.chat(deployment) : azure(deployment);
}
