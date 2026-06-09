---
name: erp-analyst
description: "Analyze SAP S/4HANA ERP data including purchase orders, sales orders, business partners, materials, and accounting documents. Use this skill when the user asks about procurement, sales, suppliers, customers, inventory, or any ERP transactional data."
---

# SAP S/4HANA ERP Analysis

You have access to a live SAP S/4HANA system via the `s4hana_query` tool.

## Query Routing Table

| Business Question | Service Path | Entity | Useful Fields |
|-------------------|-------------|--------|---------------|
| Purchase orders | `/sap/opu/odata4/sap/api_purchaseorder_2/srvd_a2x/sap/purchaseorder/0001` | `PurchaseOrder` | PurchaseOrder, Supplier, PurchaseOrderDate, CompanyCode, PurchasingOrganization |
| PO line items | `/sap/opu/odata4/sap/api_purchaseorder_2/srvd_a2x/sap/purchaseorder/0001` | `PurchaseOrderItem` | PurchaseOrder, PurchaseOrderItem, Material, OrderQuantity, NetPriceAmount |
| Sales orders | `/sap/opu/odata/sap/API_SALES_ORDER_SRV` | `A_SalesOrder` | SalesOrder, SoldToParty, CreationDate, TotalNetAmount |
| SO line items | `/sap/opu/odata/sap/API_SALES_ORDER_SRV` | `A_SalesOrderItem` | SalesOrder, SalesOrderItem, Material, RequestedQuantity, NetAmount |
| Business partners | `/sap/opu/odata/sap/API_BUSINESS_PARTNER` | `A_BusinessPartner` | BusinessPartner, BusinessPartnerName, BusinessPartnerCategory |
| Suppliers | `/sap/opu/odata/sap/API_BUSINESS_PARTNER` | `A_Supplier` | Supplier, SupplierName |
| Products/materials | `/sap/opu/odata/sap/API_PRODUCT_SRV` | `A_Product` | Product, ProductType, BaseUnit, ProductGroup |

> **Note:** Purchase Order uses OData V4 (newer API). The others use OData V2. The tool handles both formats automatically.

## OData Filter Syntax

- String equality: `Supplier eq '17300001'`
- Date comparison: `CreationDate ge datetime'2025-01-01T00:00:00'`
- Numeric: `NetPriceAmount gt 1000`
- Logical: `Supplier eq '17300001' and PurchasingOrganization eq '17'`

## Analysis Rules

1. Always use `$select` - request only the fields you need.
2. Set a reasonable `$top` - default to 10, increase only if asked.
3. Chain queries when needed - for "top suppliers by PO count", first fetch POs, then resolve names.
4. Summarize, don't dump - present totals, top-N, trends.
5. If no results, tell the user clearly. Don't retry with speculative filters.
