/**
 * SAP S/4HANA OData Query Tool
 *
 * Provides Pi's LLM with the ability to query SAP S/4HANA OData APIs.
 * The LLM controls which service, entity, filter, and fields to query.
 * This tool handles HTTP execution and response parsing.
 *
 * We use `servicePath` instead of just a service name because SAP
 * S/4HANA Cloud APIs use different URL structures depending on the
 * OData version: V2 APIs use /sap/opu/odata/sap/{service} while V4
 * APIs use longer paths like /sap/opu/odata4/sap/{id}/srvd_a2x/...
 * The skill routing table provides the correct path for each API.
 */

import { defineTool } from "@earendil-works/pi-coding-agent";
import { Type } from "typebox";

const SAP_SANDBOX_HOST = "https://sandbox.api.sap.com/s4hanacloud";

export const s4hanaQueryTool = defineTool({
	name: "s4hana_query",
	label: "SAP S/4HANA Query",
	description:
			"Query SAP S/4HANA OData APIs. Use this to fetch purchase orders, " +
			"sales orders, business partners, materials, and other ERP data. " +
			"Returns JSON results from the SAP system.",
	parameters: Type.Object({
		servicePath: Type.String({
			description:
					"Full OData service path as provided in the skill routing table, " +
					"e.g. '/sap/opu/odata/sap/API_BUSINESS_PARTNER' (V2) or " +
					"'/sap/opu/odata4/sap/api_purchaseorder_2/srvd_a2x/sap/purchaseorder/0001' (V4)",
		}),
		entity: Type.String({
			description:
					"Entity set name, e.g. 'PurchaseOrder' or 'A_BusinessPartner'",
		}),
		filter: Type.Optional(
				Type.String({
					description: "OData $filter expression, e.g. \"Supplier eq '17300001'\"",
				})
		),
		select: Type.Optional(
				Type.String({
					description:
							"Comma-separated fields to return, e.g. 'PurchaseOrder,Supplier,CreationDate'",
				})
		),
		top: Type.Optional(
				Type.Number({ description: "Max results to return (default: 10)" })
		),
		expand: Type.Optional(
				Type.String({
					description: "Navigation properties to expand, e.g. '_PurchaseOrderItem'",
				})
		),
	}),

	execute: async (_toolCallId, params, signal) => {
		const apiKey = process.env.SAP_API_KEY;
		if (!apiKey) {
			return {
				content: [{ type: "text" as const, text: "Error: SAP_API_KEY environment variable is not set." }],
				details: {},
				isError: true,
			};
		}

		const url = new URL(`${SAP_SANDBOX_HOST}${params.servicePath}/${params.entity}`);
		url.searchParams.set("$format", "json");
		url.searchParams.set("$top", String(params.top ?? 10));
		if (params.filter) url.searchParams.set("$filter", params.filter);
		if (params.select) url.searchParams.set("$select", params.select);
		if (params.expand) url.searchParams.set("$expand", params.expand);

		try {
			const response = await fetch(url.toString(), {
				headers: { APIKey: apiKey, Accept: "application/json" },
				signal,
			});

			if (!response.ok) {
				const errorText = await response.text();
				return {
					content: [{ type: "text" as const, text: `SAP API error (${response.status}): ${errorText.slice(0, 500)}` }],
					details: { status: response.status },
					isError: true,
				};
			}

			const data = await response.json();
			const results = data.d?.results ?? data.d ?? data.value ?? data;
			const count = Array.isArray(results) ? results.length : 1;

			return {
				content: [{ type: "text" as const, text: JSON.stringify(results, null, 2).slice(0, 15000) }],
				details: { count, servicePath: params.servicePath, entity: params.entity },
			};
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			return {
				content: [{ type: "text" as const, text: `Request failed: ${message}` }],
				details: {},
				isError: true,
			};
		}
	},
});
