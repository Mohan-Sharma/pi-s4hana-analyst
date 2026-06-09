/**
 * SAP AI Core Provider for Pi SDK
 *
 * Registers SAP AI Core as a custom LLM provider using Pi's built-in
 * OpenAI-compatible streaming. No custom streaming code needed.
 *
 * This provider:
 * - Authenticates via OAuth 2.0 client credentials
 * - Discovers the deployment for the configured model
 * - Registers it with Pi's built-in openai-completions API
 *
 * Supports OpenAI-compatible models (GPT family) deployed on SAP AI Core.
 * For Anthropic (Claude) or Gemini models, a different api type and
 * endpoint format would be needed.
 */

import type { Api } from "@earendil-works/pi-ai";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";

const PROVIDER_ID = "sap-ai-core";

export async function createSapAiCoreProvider(): Promise<{ factory: (pi: ExtensionAPI) => void; deploymentBaseUrl: string }> {
	const required = ["AICORE_CLIENT_ID", "AICORE_CLIENT_SECRET", "AICORE_AUTH_URL", "AICORE_BASE_URL", "AICORE_MODEL"];
	const missing = required.filter((k) => !process.env[k]);
	if (missing.length > 0) {
		throw new Error(`SAP AI Core configuration missing: ${missing.join(", ")}. Check your .env file.`);
	}

	const modelId = process.env.AICORE_MODEL!;
	const baseUrl = process.env.AICORE_BASE_URL!;
	const resourceGroup = process.env.AICORE_RESOURCE_GROUP || "default";

	const token = await fetchAccessToken();
	const deploymentId = await resolveDeploymentId(token, modelId, baseUrl, resourceGroup);
	const deploymentBaseUrl = `${baseUrl}/inference/deployments/${deploymentId}/v1`;

	const factory = (pi: ExtensionAPI) => {
		pi.registerProvider(PROVIDER_ID, {
			baseUrl: deploymentBaseUrl,
			apiKey: token,
			api: "openai-completions" as Api,
			headers: { "AI-Resource-Group": resourceGroup },
			models: [{
				id: modelId,
				name: `${modelId} (SAP AI Core)`,
				reasoning: true,
				input: ["text", "image"] as ("text" | "image")[],
				cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
				contextWindow: 128000,
				maxTokens: 16384,
				compat: { maxTokensField: "max_completion_tokens" as any },
			}],
		});
	};

	return { factory, deploymentBaseUrl };
}

async function fetchAccessToken(): Promise<string> {
	const clientId = process.env.AICORE_CLIENT_ID!;
	const clientSecret = process.env.AICORE_CLIENT_SECRET!;
	const authUrl = process.env.AICORE_AUTH_URL!;
	const tokenUrl = authUrl.includes("/oauth/token") ? authUrl : `${authUrl}/oauth/token`;

	const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
	const response = await fetch(`${tokenUrl}?grant_type=client_credentials`, {
		method: "POST",
		headers: {
			Authorization: `Basic ${credentials}`,
			"Content-Type": "application/x-www-form-urlencoded",
		},
	});

	if (!response.ok) {
		const error = await response.text();
		throw new Error(`OAuth token request failed (${response.status}): ${error}`);
	}

	const data = (await response.json()) as { access_token: string; expires_in: number };
	return data.access_token;
}

async function resolveDeploymentId(
		token: string,
		modelName: string,
		baseUrl: string,
		resourceGroup: string,
): Promise<string> {
	const response = await fetch(`${baseUrl}/lm/deployments?$top=100&status=RUNNING`, {
		headers: {
			Authorization: `Bearer ${token}`,
			"AI-Resource-Group": resourceGroup,
		},
	});

	if (!response.ok) {
		const error = await response.text();
		throw new Error(`Failed to list deployments (${response.status}): ${error}`);
	}

	const data = (await response.json()) as {
		resources: Array<{
			id: string;
			status: string;
			details?: { resources?: { backendDetails?: { model?: { name?: string } } } };
		}>;
	};

	const deployments = data.resources
	.filter((r) => r.status === "RUNNING")
	.map((r) => ({ id: r.id, modelName: r.details?.resources?.backendDetails?.model?.name ?? "" }))
	.filter((d) => d.modelName);

	const found = deployments.find((d) => d.modelName === modelName);
	if (!found) {
		const available = deployments.map((d) => d.modelName).join(", ");
		throw new Error(
				`Model '${modelName}' has no running deployment in your SAP AI Core tenant.\n` +
				`Available models: ${available}\n` +
				`Update AICORE_MODEL in your .env to one of the available models.`
		);
	}

	return found.id;
}
