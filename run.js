import { readFileSync } from "node:fs";
import { analyzeChat } from "./src/core.js";
const file = process.argv[2] || new URL("./data/sample-chat.txt", import.meta.url);
const r = analyzeChat(readFileSync(file, "utf8"));
console.log(`Messages: ${r.messages} | Live orders: ${r.summary.orderCount} (of ${r.orders.length} detected) | Customers: ${r.summary.customers}`);
console.log(`Gross: ₹${r.summary.gross} | Collected: ₹${r.summary.collected} | Pending: ₹${r.summary.pending}`);
for (const o of r.orders) console.log(`#${o.id} ${o.customer} — ${o.status} — total ₹${o.total}, paid ₹${o.paid}, pending ₹${o.pending}`);
