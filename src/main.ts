/**
 * SAP S/4HANA AI Analyst - Entry Point
 *
 * Interactive chat loop that sends natural language questions
 * to Pi and streams the agent's responses in real time.
 */

import * as readline from "node:readline";
import { readFileSync } from "node:fs";
import { createAnalystSession } from "./session.js";

loadEnvFile();

async function main(): Promise<void> {
	console.log("\n  SAP S/4HANA Analyst");
	console.log("  Ask natural language questions about your ERP data.");
	console.log("  Type 'quit' to exit.\n");

	const session = await createAnalystSession();

	const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
	const ask = (): Promise<string> => new Promise((resolve) => rl.question("You: ", resolve));

	try {
		while (true) {
			const input = (await ask()).trim();
			if (!input) continue;
			if (["quit", "exit", "q"].includes(input.toLowerCase())) {
				console.log("Goodbye!");
				break;
			}

			console.log();

			const unsub = session.subscribe((event) => {
				switch (event.type) {
					case "message_update":
						if (event.assistantMessageEvent.type === "text_delta") {
							process.stdout.write(event.assistantMessageEvent.delta);
						}
						if (event.assistantMessageEvent.type === "thinking_delta") {
							process.stdout.write(event.assistantMessageEvent.delta);
						}
						break;
					case "tool_execution_start": {
						const args = event.args as Record<string, unknown>;
						if (event.toolName === "read") {
							const path = String(args.path || "").split("/").slice(-2).join("/");
							console.log(`  [reading] ${path}`);
						} else if (event.toolName === "s4hana_query") {
							const entity = args.entity || "?";
							const filter = args.filter ? ` (filter: ${args.filter})` : "";
							const top = args.top ? ` top ${args.top}` : "";
							console.log(`  [querying] ${entity}${top}${filter}`);
						} else {
							console.log(`  [${event.toolName}]`);
						}
						break;
					}
					case "tool_execution_end":
						if (event.isError) {
							console.log(`  [error] ${event.toolName} failed`);
						}
						break;
				}
			});

			await session.prompt(input);
			unsub();
			console.log("\n");
		}
	} finally {
		rl.close();
		session.dispose();
	}
}

function loadEnvFile(): void {
	try {
		const content = readFileSync(".env", "utf-8");
		for (const line of content.split("\n")) {
			const trimmed = line.trim();
			if (!trimmed || trimmed.startsWith("#")) continue;
			const eqIndex = trimmed.indexOf("=");
			if (eqIndex === -1) continue;
			const key = trimmed.slice(0, eqIndex).trim();
			let value = trimmed.slice(eqIndex + 1).trim();
			if ((value.startsWith("'") && value.endsWith("'")) || (value.startsWith('"') && value.endsWith('"'))) {
				value = value.slice(1, -1);
			}
			if (!process.env[key]) process.env[key] = value;
		}
	} catch {
		/* .env is optional */
	}
}

main().catch(console.error);
