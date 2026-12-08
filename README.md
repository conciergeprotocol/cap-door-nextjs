# Harbor Goods - CAP Door Demo

A complete demo of the [Concierge Agent Protocol](https://conciergeprotocol.org) showing all three pillars: **Ask**, **Sign In**, and **Act**.

Harbor Goods is a fictional outdoor gear store that demonstrates how CAP lets AI agents do business with your company—searching products, managing orders, and placing purchases with confirmation.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fconciergeprotocol%2Fcap-door-nextjs&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%2C%22protocol%22%3A%22storage%22%7D%5D&project-name=harbor-goods-cap&repository-name=harbor-goods-cap)

## Features

### Three Pillars of CAP

| Pillar | Description | Example |
|--------|-------------|---------|
| **Ask** | Agents search products, check prices/stock, and read policies | "Trail shoe in size 10, in stock, under $150" |
| **Sign In** | OAuth login for account access with data isolation | "Where is my order?" |
| **Act** | Add to cart and place orders with human confirmation | "Add Trail Runner Pro to my cart, then checkout" |

### Demo Store

- **16 products** across footwear, apparel, accessories, and gear
- **Variants** with sizes, prices, and live stock counts
- **Policies** for shipping, returns, warranty, and FAQ
- **Demo customers** (alex/alex, jordan/jordan) with order history

### Pages

- `/` - Landing page with CAP overview
- `/products` - Product catalog with filters
- `/products/[id]` - Product detail with size selector
- `/policies/[slug]` - Store policies
- `/try` - Interactive CAP demo with sample questions
- `/dashboard` - Conversation logs (protected)

## Quick Start

### Deploy to Vercel (Recommended)

Click the Deploy button above. It provisions a Neon Postgres database automatically.

### Local Development

```bash
# Clone the repo
git clone https://github.com/conciergeprotocol/cap-door-nextjs
cd cap-door-nextjs

# Install dependencies
bun install

# Set up environment
cp .env.example .env.local
# Edit .env.local with your DATABASE_URL and AI_GATEWAY_API_KEY

# Seed the database (happens automatically on first request)
# Or manually: curl http://localhost:3000/api/seed

# Start development server
bun dev
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `DATABASE_URL` | (required) | Postgres connection string |
| `CAP_MODEL` | `nvidia/nemotron-3.5-lightning-free` | AI model ([free-tier models](https://vercel.com/ai-gateway/models?freeTier=true)) |
| `AI_GATEWAY_API_KEY` | - | For local dev (Vercel uses OIDC automatically) |
| `PUBLIC_URL` | (auto-detected) | Override the public URL |
| `DASHBOARD_PASSWORD` | - | Protect the dashboard (unset = preview/dev only) |
| `CAP_DAILY_LIMIT` | `100` | Max messages per day |
| `CAP_DAILY_TOKENS` | `500000` | Max tokens per day |

## Make It Yours

All business data is in the `/business` folder:

```
business/
├── products.ts    # Product catalog with variants
├── policies.ts    # Shipping, returns, FAQ content
└── tools.ts       # CAP tools for search, cart, orders
```

### Customize the Store

1. Edit `business/products.ts` to change products
2. Edit `business/policies.ts` to change policies and FAQ
3. Edit `business/tools.ts` to add custom tools

### Add to an Existing Site

Add `<link rel="agent" href="/agent.txt">` to your site's `<head>`:

```html
<link rel="agent" href="https://yoursite.com/agent.txt">
```

The CAP door will answer questions using tools you define.

## CAP Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/agent.txt` | GET | Door card with CAP URL and OAuth |
| `/cap/v1` | GET | Help text for agents |
| `/cap/v1/messages` | POST | Send a message |
| `/cap/v1/messages/[id]` | GET | Poll for response |
| `/cap/v1/confirmations/[id]` | GET | Poll order confirmation |
| `/oauth/*` | * | OAuth device flow |

## Testing

```bash
# Check the door
npx cap-check http://localhost:3000

# Run the test suite
bun test
```

## Architecture

```
┌────────────────┐     ┌───────────────┐     ┌────────────────┐
│   AI Agent     │────▶│   CAP Door    │────▶│    Postgres    │
│  (any client)  │     │  (Next.js)    │     │    (Neon)      │
└────────────────┘     └───────────────┘     └────────────────┘
                              │
                              ▼
                       ┌───────────────┐
                       │  AI Gateway   │
                       │  (Vercel)     │
                       └───────────────┘
```

- **CAP Door**: Handles protocol, OAuth, confirmations
- **AI Gateway**: Authenticates via OIDC, routes to model
- **Postgres**: Products, customers, orders, conversations

## Benchmark Reference

CAP showed 78% lower cost than fetching the site and 85% lower than browsing in benchmarks. The `/try` page measures live requests—it is not the benchmark.

> "50 tasks run three times on one synthetic store"

## Learn More

- [CAP Specification](https://conciergeprotocol.org/docs/spec)
- [CAP Usage Guide](https://conciergeprotocol.org/cap.txt)
- [Vercel AI Gateway](https://vercel.com/docs/ai-gateway)

## License

Apache 2.0
