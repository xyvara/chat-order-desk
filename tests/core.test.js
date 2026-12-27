import { test } from "node:test";
import assert from "node:assert/strict";
import { parseChat, extractAmounts, extractQty, analyzeChat, toCSV, followUpMessage, SAMPLE_CHAT } from "../src/core.js";

test("parses Android export format", () => {
  const m = parseChat("25/12/26, 10:02 AM - Priya: 2 pcs kurti order");
  assert.equal(m.length, 1); assert.equal(m[0].sender, "Priya");
});
test("parses iOS export format", () => {
  const m = parseChat("[25/12/26, 10:02:11 AM] Priya: hello order");
  assert.equal(m.length, 1); assert.equal(m[0].sender, "Priya");
});
test("multiline message stays one message", () => {
  const m = parseChat("25/12/26, 10:02 AM - Priya: order hai\naddress: MG Road");
  assert.equal(m.length, 1); assert.match(m[0].text, /MG Road/);
});
test("amounts: currency, commas, slash-dash, bare numbers ignored", () => {
  assert.deepEqual(extractAmounts("total ₹1,499").map(a => a.value), [1499]);
  assert.deepEqual(extractAmounts("total 420/-").map(a => a.value), [420]);
  assert.deepEqual(extractAmounts("2 pcs blue kurti").map(a => a.value), []);
  assert.equal(extractAmounts("advance 500 bhej diya")[0].kind, "advance");
});
test("quantity extraction", () => {
  assert.equal(extractQty("2 pcs kurti"), 2);
  assert.equal(extractQty("x3 candles"), 3);
  assert.equal(extractQty("kurti chahiye"), null);
});
test("sample chat: orders, money, statuses", () => {
  const r = analyzeChat(SAMPLE_CHAT);
  assert.equal(r.orders.length, 6);
  assert.equal(r.summary.orderCount, 5); // 1 cancelled excluded
  assert.equal(r.summary.gross, 1499 + 899 + 750 + 240 + 2999);
  assert.equal(r.summary.collected, 500 + 899 + 240 + 1000);
  assert.equal(r.summary.pending, 999 + 750 + 1999);
  const byName = Object.fromEntries(r.orders.map(o => [o.customer, o.status]));
  assert.equal(byName["Priya Sharma"], "Advance");
  assert.equal(byName["Rahul Verma"], "Paid");
  assert.equal(byName["Sneha Patel"], "Pending");
  assert.equal(byName["Amit Gupta"], "Cancelled");
  assert.equal(byName["Kavita Singh"], "Delivered");
});
test("owner reply attaches to latest open order", () => {
  const r = analyzeChat("25/12/26, 10:00 AM - Priya: 1 pcs bag order total ₹800\n25/12/26, 10:05 AM - Shop: Payment received ₹800");
  assert.equal(r.orders[0].status, "Paid");
});
test("CSV + follow-up message", () => {
  const r = analyzeChat(SAMPLE_CHAT);
  assert.match(toCSV(r.orders), /"Priya Sharma"/);
  assert.match(followUpMessage(r.orders[0]), /999/);
});
test("empty / garbage input is safe", () => {
  assert.equal(analyzeChat("").orders.length, 0);
  assert.equal(analyzeChat("random text\nno timestamps").orders.length, 0);
});
