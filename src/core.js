// ChatOrder Desk core — pure, dependency-free, runs in browser and Node.
// Turns an exported chat (.txt) into an order + payment ledger. No network.

const ANDROID = /^(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:[AaPp][Mm])?)\s*-\s*([^:\n]{1,80}):\s?(.*)$/;
const IOS = /^\[(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?\s*(?:[AaPp][Mm])?)\]\s*([^:\n]{1,80}):\s?(.*)$/;

export function parseChat(text) {
  const messages = [];
  for (const rawLine of String(text || "").replace(/\r\n?/g, "\n").split("\n")) {
    const line = rawLine.replace(/[\u200e\u200f]/g, "");
    const m = line.match(ANDROID) || line.match(IOS);
    if (m) {
      messages.push({ date: m[1], time: m[2].trim(), sender: m[3].trim(), text: m[4].trim() });
    } else if (messages.length && line.trim()) {
      messages[messages.length - 1].text += "\n" + line.trim(); // multiline message
    }
  }
  return messages;
}

const KIND_WORDS = [
  ["advance", /\b(advance|token|booking amount)\b/i],
  ["paid", /\b(paid|payment done|payment received|received|bhej diya|bhej diye|transfer(?:red)?|upi|gpay|google pay|phonepe|paytm)\b/i],
  ["pending", /\b(pending|balance|baki|baaki|due|udhaar|remaining|left)\b/i],
  ["total", /\b(total|amount|price|cost|bill|rate)\b/i],
];

export function extractAmounts(text) {
  const out = [];
  const re = /(?:(₹|Rs\.?|INR|\$|€|£)\s?)?(\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(\s?\/-)?/g;
  let m;
  while ((m = re.exec(String(text || "")))) {
    const [, symbol, num, slash] = m;
    const before = String(text).slice(Math.max(0, m.index - 28), m.index);
    const kindHit = KIND_WORDS.find(([, r]) => r.test(before));
    // A bare number counts as money only with a currency mark, "/-", or a money word nearby.
    if (!symbol && !slash && !kindHit) continue;
    const value = Number(num.replace(/,/g, ""));
    if (!Number.isFinite(value) || value <= 0) continue;
    out.push({ value, currency: symbol || "₹", kind: kindHit ? kindHit[0] : "amount", raw: m[0].trim() });
  }
  return out;
}

const ORDER_WORDS = /\b(order|book(?:ing|ed)?|chahiye|chaiye|quantity|qty|pcs|pieces?|packs?|delivery|deliver|bhej do|bhejdo|mangwa\w*|reserve|confirm kar\w*|lena hai|le lunga|le lungi)\b/i;
const QTY_RE = /(?:^|\s)(?:x\s?(\d{1,3})|(\d{1,3})\s?(?:x|pcs|pieces?|packs?|qty|kg|litres?|liters?|dozen))\b/i;

export function classify(text) {
  const t = String(text || "");
  return {
    isOrder: ORDER_WORDS.test(t) || QTY_RE.test(t),
    cancelled: /\b(cancel(?:led|ed)?|mat bhejo|nahi chahiye|nahin chahiye)\b/i.test(t),
    delivered: /\b(delivered|delivery done|mil gaya|mil gya|received the (?:order|parcel|package)|parcel mil)\b/i.test(t),
    paidWords: /\b(paid|payment done|payment received|full payment|bhej diya|bhej diye)\b/i.test(t),
    advanceWords: /\badvance\b/i.test(t),
    pendingWords: /\b(pending|balance|baki|baaki|due|udhaar)\b/i.test(t),
  };
}

export function extractQty(text) {
  const m = String(text || "").match(QTY_RE);
  return m ? Number(m[1] || m[2]) : null;
}

function refreshStatus(row) {
  row.pending = Math.max(0, (row.total || 0) - (row.paid || 0));
  if (row.explicitPending != null && row.total === 0) row.pending = row.explicitPending;
  if (row.cancelled) row.status = "Cancelled";
  else if (row.delivered && row.pending <= 0) row.status = "Delivered";
  else if (row.total > 0 && row.paid >= row.total) row.status = "Paid";
  else if (row.paid > 0) row.status = "Advance";
  else if (row.pending > 0 || row.pendingWords) row.status = "Pending";
  else row.status = "New";
  return row;
}

export function analyzeChat(text) {
  const messages = parseChat(text);
  const orders = [];
  const latestBySender = new Map();

  for (const msg of messages) {
    const c = classify(msg.text);
    const amounts = extractAmounts(msg.text);
    const totalAmt = amounts.find((a) => a.kind === "total") || amounts.filter((a) => a.kind === "amount").sort((a, b) => b.value - a.value)[0];
    const paidAmt = amounts.filter((a) => a.kind === "paid" || a.kind === "advance").reduce((s, a) => s + a.value, 0);
    const pendingAmt = amounts.find((a) => a.kind === "pending");

    if (c.isOrder && !c.cancelled) {
      const row = {
        id: orders.length + 1, date: msg.date, time: msg.time, customer: msg.sender,
        item: msg.text.replace(/\s+/g, " ").slice(0, 160), qty: extractQty(msg.text),
        total: totalAmt ? totalAmt.value : 0, paid: paidAmt,
        pending: 0, explicitPending: pendingAmt ? pendingAmt.value : null,
        pendingWords: c.pendingWords, cancelled: false, delivered: c.delivered,
        currency: (totalAmt || amounts[0] || {}).currency || "₹",
        evidence: [`${msg.sender}: ${msg.text.replace(/\s+/g, " ").slice(0, 120)}`],
      };
      if (c.paidWords && row.total > 0 && row.paid === 0) row.paid = row.total;
      orders.push(refreshStatus(row));
      latestBySender.set(msg.sender, row);
      continue;
    }

    // Payment / status follow-up: attach to that sender's latest order,
    // or (shop-owner reply) to the most recent open order overall.
    const target = latestBySender.get(msg.sender) || [...orders].reverse().find((o) => o.status !== "Cancelled");
    if (!target) continue;
    let touched = false;
    if (paidAmt > 0) { target.paid += paidAmt; touched = true; }
    if (c.paidWords && target.total > 0 && paidAmt === 0) { target.paid = target.total; touched = true; }
    if (pendingAmt) { target.explicitPending = pendingAmt.value; target.pendingWords = true; touched = true; }
    if (c.pendingWords) { target.pendingWords = true; touched = true; }
    if (c.delivered) { target.delivered = true; touched = true; }
    if (c.cancelled) { target.cancelled = true; touched = true; }
    if (touched) {
      target.evidence.push(`${msg.sender}: ${msg.text.replace(/\s+/g, " ").slice(0, 120)}`);
      refreshStatus(target);
    }
  }

  const live = orders.filter((o) => o.status !== "Cancelled");
  const byCustomer = new Map();
  for (const o of live) {
    const cur = byCustomer.get(o.customer) || { customer: o.customer, orders: 0, total: 0, paid: 0, pending: 0 };
    cur.orders += 1; cur.total += o.total; cur.paid += o.paid; cur.pending += o.pending;
    byCustomer.set(o.customer, cur);
  }
  const byStatus = {};
  for (const o of orders) byStatus[o.status] = (byStatus[o.status] || 0) + 1;

  return {
    messages: messages.length,
    orders,
    summary: {
      orderCount: live.length,
      customers: byCustomer.size,
      gross: live.reduce((s, o) => s + o.total, 0),
      collected: live.reduce((s, o) => s + o.paid, 0),
      pending: live.reduce((s, o) => s + o.pending, 0),
      byStatus,
      topCustomers: [...byCustomer.values()].sort((a, b) => b.pending - a.pending || b.total - a.total),
    },
  };
}

const csvCell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
export function toCSV(orders) {
  const head = ["id", "date", "customer", "item", "qty", "total", "paid", "pending", "status"];
  return [head.join(","), ...orders.map((o) => [o.id, o.date, o.customer, o.item, o.qty ?? "", o.total, o.paid, o.pending, o.status].map(csvCell).join(","))].join("\n");
}

export function followUpMessage(order) {
  const amt = order.pending > 0 ? `${order.currency}${order.pending.toLocaleString("en-IN")}` : "the remaining amount";
  return `Hi ${order.customer}, gentle reminder for your order (${order.item.slice(0, 60)}). ${amt} is still pending. Please share the payment screenshot when done. Thank you!`;
}

export const SAMPLE_CHAT = `25/12/26, 10:02 AM - Priya Sharma: Bhaiya 2 pcs blue kurti order karni hai, total ₹1,499
25/12/26, 10:05 AM - Priya Sharma: Advance ₹500 UPI se bhej diya
25/12/26, 10:20 AM - Rahul Verma: 1 pack dry fruits chahiye, delivery kal, amount Rs 899
25/12/26, 11:01 AM - Rahul Verma: Full payment paid ₹899
25/12/26, 11:40 AM - Sneha Patel: x3 handmade candles book kar do, total ₹750, balance pending hai
25/12/26, 12:15 PM - Amit Gupta: 5 kg atta order, total 420/-
25/12/26, 12:16 PM - Amit Gupta: Cancel kar do, nahi chahiye abhi
25/12/26, 1:02 PM - Kavita Singh: 2 dozen eggs chahiye, total ₹240
25/12/26, 2:30 PM - Kavita Singh: Mil gaya, delivered, payment done ₹240
25/12/26, 3:10 PM - Imran Khan: 1 pcs black jacket order, total ₹2,999, advance 1000 bhej diya`;
