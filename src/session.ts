/**
 * Agent Session Configuration
 *
 * Brings together the SAP AI Core provider, the S/4HANA query tool,
 * and Pi's automatic skill/context discovery into one session.
 */

import type { Api } from "@earendil-works/pi-ai";
import {
	createAgentSessionFromServices,
	createAgentSessionServices,
	SessionManager,
	SettingsManager,
	type AgentSession,
} from "@earendil-works/pi-coding-agent";
import { createSapAiCoreProvider } from "./sap-ai-core-provider.js";
import { s4hanaQueryTool } from "./tools.js";

const PROVIDER_ID = "sap-ai-core";

export async function createAnalystSession(): Promise<AgentSession> {
	const modelId = process.env.AICORE_MODEL!;

	const settingsManager = SettingsManager.inMemory({
		compaction: { enabled: false },
		retry: { enabled: true, maxRetries: 3 },
	});

	const { factory, deploymentBaseUrl } = await createSapAiCoreProvider();

	const services = await createAgentSessionServices({
		cwd: process.cwd(),
		settingsManager,
		resourceLoaderOptions: {
			extensionFactories: [factory],
		},
	});

	const { session } = await createAgentSessionFromServices({
		services,
		sessionManager: SessionManager.inMemory(),
		customTools: [s4hanaQueryTool],
		tools: ["read", "s4hana_query"],
	});

	await session.setModel({
		id: modelId,
		name: `${modelId} (SAP AI Core)`,
		provider: PROVIDER_ID,
		api: "openai-completions" as Api,
		baseUrl: deploymentBaseUrl,
		reasoning: true,
		input: ["text", "image"] as ("text" | "image")[],
		cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		contextWindow: 128000,
		maxTokens: 16384,
	});

	return session;
}
