![JavaScript](https://img.shields.io/badge/JavaScript-ES%20Modules-f7df1e) ![Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen) ![Tests](https://img.shields.io/badge/tests-9%2F9%20passing-brightgreen) ![License](https://img.shields.io/badge/license-MIT-blue)

# CHATORDER DESK

### Turn an exported WhatsApp chat into an order + payment ledger — free, private, in your browser

**⭐ Star this repo if it helps your shop — it tells us to keep building free tools like this, and helps other sellers find it.**

*India has ~535 million WhatsApp users and millions of small shops already take orders in chat, yet the tools that organise those orders charge ₹1,500–₹3,000/month. ChatOrder Desk reads the chat export you already have and builds the order book — totals, advance, pending balance, follow-ups — in seconds, for ₹0, with your chat never leaving the browser tab.*

## The Problem We're Solving

Small sellers — boutique owners, home bakers, kirana and clothing shops, Instagram sellers — run their whole business inside WhatsApp chats. The order, the advance, the "baki kab bhejoge?" and the delivery confirmation all live as scattered messages. At month-end nobody knows exactly who owes what.

The numbers behind the problem:

| Fact | Figure | Source |
|---|---|---|
| WhatsApp users in India | ~535 million, world's largest market | DataReportal Digital 2025, via [businessideas.live](https://businessideas.live/blog/whatsapp-marketing-playbook-india-small-business) |
| Indian businesses on WhatsApp | commonly cited ~15 million (2024 report; no current official count) | [voodlee.com](http://voodlee.com/blog/whatsapp-business-india-statistics/) |
| Small businesses in India | 65 million+, only ~5 million sell online | [instacode.in](https://www.instacode.in/blog/why-whatsapp-business-api-india-2026) |
| Paid WhatsApp platforms, entry plan | AiSensy ₹1,500/mo · Interakt ₹2,799/mo · Wati ₹2,999/mo · DoubleTick ₹3,000/mo (+ per-message charges, Dec 2026) | [messageone.in](https://messageone.in/blog/best-whatsapp-api-provider-india/) · [reachlee.co](https://www.reachlee.co/best/whatsapp-automation-tools-india/) |

Why the current way fails:

- **Paid platforms need the WhatsApp Business API** — a new number setup, monthly plan, per-message fees and GST. For a seller doing 30 orders a month, ₹2,999/month is the profit on several orders.
- **Notebooks and memory** lose pending balances. One forgotten ₹999 balance a week is ~₹52,000 a year.
- **Scrolling chat** to answer "kitna baki hai?" takes minutes per customer and still misses the advance message buried three days up.

## Why Export-First, Not API-First

> Your order book already exists — it's just trapped inside your chat. Read the export, don't rent a platform.

Every paid tool asks you to move your business onto their API first. ChatOrder Desk flips it: WhatsApp already lets anyone export a chat as a `.txt` file for free. That file contains the order, the amount, the advance and the delivery note. A small, honest rule engine can turn it into a ledger — no API, no new number, no monthly fee, and because it runs 100% in the browser, customer chats are never uploaded anywhere.

**GitHub gap (checked 27 Dec 2026):** searching GitHub for `whatsapp exported chat analyzer orders` returns **0 repositories**. The nearest neighbours — `whatsapp order ledger` (20 repos, top result 0 stars) and `whatsapp chat order management` (26 repos, top result 2 stars) — are API bots and full-stack dashboards that need servers, keys and setup. A zero-setup, private, Hinglish-aware export-to-ledger tool did not exist there. This is that tool.

## Demo / Live Link

**▶ Live demo: https://chat-order-desk.vercel.app**

The demo opens with a sample shop already loaded, so you see a real ledger instantly:

- 5 live orders from 5 customers, ₹6,387 gross, ₹2,639 collected, **₹3,748 still pending**
- Status pills per order: Advance / Paid / Pending / Delivered / Cancelled
- Filter by status, download the ledger as CSV, copy a polite payment-reminder message per customer
- Paste or upload your own exported `.txt` — Android and iOS formats, English + Hinglish ("chahiye", "bhej diya", "baki")

## System Architecture

```mermaid
graph LR
    A[Exported chat .txt] --> B[Parser<br/>Android + iOS formats]
    B --> C[Classifier<br/>order / paid / advance / pending / cancel / delivered]
    C --> D[Amount engine<br/>₹ Rs $ € £, commas, 420/-]
    D --> E[Ledger builder<br/>attach follow-ups to orders]
    E --> F[Summary<br/>gross · collected · pending]
    E --> G[CSV export]
    E --> H[Reminder message]
    style A fill:#14532d,color:#fff
    style E fill:#25d366,color:#06280f
    style F fill:#122019,color:#e8f2ec
```

## Data Flow: What Happens to a Single Message

```mermaid
sequenceDiagram
    participant U as Seller
    participant P as parseChat()
    participant C as classify() + extractAmounts()
    participant L as analyzeChat()
    U->>P: paste / upload exported .txt
    P->>C: timestamped messages (multiline kept together)
    C->>L: "2 pcs kurti order, total ₹1,499" → order, qty 2, total 1499
    C->>L: "Advance ₹500 bhej diya" → attaches to Priya's order
    L->>U: ledger row: Advance · paid ₹500 · pending ₹999
```

## Pipeline / How It Works Deep Dive

Everything lives in one dependency-free module, `src/core.js`, which runs identically in the browser and in Node (that's what the tests import).

| Stage | Function | What it does | Key output |
|---|---|---|---|
| Parse | `parseChat(text)` | Android (`25/12/26, 10:02 AM - Name: …`) and iOS (`[25/12/26, 10:02:11 AM] Name: …`) exports; strips invisible LRM/RLM marks; multiline messages stay one message | `[{date, time, sender, text}]` |
| Classify | `classify(text)` | English + Hinglish keyword rules | `isOrder / cancelled / delivered / paidWords / advanceWords / pendingWords` |
| Money | `extractAmounts(text)` | Currency symbols, Indian comma grouping, `420/-` style; a bare number counts as money only with a currency mark, `/-`, or a money word nearby (so "2 pcs" is never ₹2) | `[{value, currency, kind}]` |
| Quantity | `extractQty(text)` | `2 pcs`, `x3`, `5 kg`, `2 dozen` | number or `null` |
| Ledger | `analyzeChat(text)` | Creates an order row per order message; later paid/advance/delivered/cancel messages attach to that sender's latest order (shop-owner replies attach to the most recent open order) | `{messages, orders, summary}` |
| Export | `toCSV(orders)` | Quoted, spreadsheet-safe CSV | `.csv` download |
| Follow-up | `followUpMessage(order)` | Polite reminder naming the exact pending amount | copy-paste text |

### Status rules

| Status | Rule |
|---|---|
| Cancelled | a cancel message attached to the order (excluded from money totals) |
| Delivered | delivered words **and** pending = 0 |
| Paid | paid ≥ total |
| Advance | some money paid, balance remains |
| Pending | balance > 0 or pending words ("baki", "udhaar", "due") |
| New | order detected, no money information yet |

## Data / Corpus / Inputs

- **Your input:** any WhatsApp chat exported *without media* (chat → ⋮ → More → Export chat). Nothing is uploaded; parsing happens in the tab.
- **Sample corpus:** `data/sample-chat.txt` — a synthetic 10-message shop day (6 orders incl. 1 cancelled) used by the demo, the CLI and the tests. No real customer data anywhere in this repo.

## Test Scenarios

`npm test` — 9 tests, all passing, zero dependencies (Node's built-in test runner), also run in CI on every push:

| # | Scenario | Verifies |
|---|---|---|
| 1 | Android export line | sender + text parsed |
| 2 | iOS export line | bracket format parsed |
| 3 | Multiline message | address line stays attached |
| 4 | Amounts | `₹1,499`, `420/-`, bare `2 pcs` ignored, advance kind |
| 5 | Quantity | `2 pcs` → 2, `x3` → 3, none → null |
| 6 | Full sample chat | 6 orders, 5 live, gross/collected/pending exact, all 5 statuses |
| 7 | Owner reply | "Payment received ₹800" from the shop marks the order Paid |
| 8 | CSV + reminder | quoting + exact pending amount in message |
| 9 | Empty / garbage input | safe, zero orders, no crash |

## Tech Stack

| Layer | Choice | Why |
|---|---|---|
| Language | Vanilla JavaScript (ES modules) | runs in browser + Node with no build step |
| Core | `src/core.js`, 0 dependencies | auditable privacy: read the whole engine in one file |
| UI | Single `index.html`, inline CSS | one file to host anywhere |
| Tests | `node --test` | no test-framework install |
| Hosting | Vercel (static) | free, instant |
| License | MIT | use it, fork it, sell with it |

## Project Structure

```
chat-order-desk/
├── index.html              # the whole web app (UI + wiring)
├── src/
│   └── core.js             # parser, classifier, amount engine, ledger, CSV
├── data/
│   └── sample-chat.txt     # synthetic sample shop day
├── tests/
│   └── core.test.js        # 9 tests, node --test
├── run.js                  # CLI: node run.js [chat.txt]
├── sample-output.txt       # real CLI output on the sample
├── package.json            # npm test / npm run demo
└── .github/workflows/test.yml
```

## Getting Started

**Just use it:** open https://chat-order-desk.vercel.app — no install, no signup.

**Run locally:**

```bash
git clone https://github.com/xyvara/chat-order-desk.git
cd chat-order-desk
npm test          # 9/9
npm run demo      # ledger for the sample chat
node run.js path/to/your-exported-chat.txt
# or serve the folder with any static server and open index.html
```

No configuration, no API keys, no environment variables.

## Sample Output

Real output of `node run.js` on `data/sample-chat.txt` (also in `sample-output.txt`):

```
Messages: 10 | Live orders: 5 (of 6 detected) | Customers: 5
Gross: ₹6387 | Collected: ₹2639 | Pending: ₹3748
#1 Priya Sharma — Advance — total ₹1499, paid ₹500, pending ₹999
#2 Rahul Verma — Paid — total ₹899, paid ₹899, pending ₹0
#3 Sneha Patel — Pending — total ₹750, paid ₹0, pending ₹750
#4 Amit Gupta — Cancelled — total ₹420, paid ₹0, pending ₹420
#5 Kavita Singh — Delivered — total ₹240, paid ₹240, pending ₹0
#6 Imran Khan — Advance — total ₹2999, paid ₹1000, pending ₹1999
```

## What Makes ChatOrder Desk Different

| | Paid WhatsApp platforms | GitHub API bots / dashboards | ChatOrder Desk |
|---|---|---|---|
| Cost | ₹1,500–₹3,000/month + per-message | free code, paid server/API | **₹0** |
| Setup | Business API, new number, verification | keys, hosting, database | **open a link** |
| Your chat data | on their servers | on your server | **never leaves the tab** |
| Works on past chats | no, only new API messages | no | **yes — any export, any date** |
| Hinglish orders | partial | rare | **built in** ("chahiye", "baki", "bhej diya") |

Honest limits: detection is rule-based, not AI. Unusual phrasing can be missed or misread — always glance at the ledger before sending a reminder. It reads exports; it does not send messages or connect to WhatsApp.

## Roadmap

- [ ] Merge multiple customer chats into one shop ledger (multi-file upload)
- [ ] Date-range filter + "pending older than 7 days" view
- [ ] More languages: Urdu/Hindi script keywords, Bengali, Tamil, Telugu
- [ ] Per-customer page: full order history + total udhaar
- [ ] One-tap `wa.me` reminder link next to each pending order

## Team / Acknowledgments

Built by **Xyvara Labs** ([@xyvara](https://github.com/xyvara)) — free tools for people who sell from their phone. Not affiliated with WhatsApp or Meta. Issues and pull requests welcome: if your shop's phrasing isn't detected, open an issue with a (names-removed) example line and it becomes a test.
