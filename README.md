# CAP door template

A Next.js store with a [Concierge Agent Protocol](https://conciergeprotocol.org) door. Postgres holds the catalog, the customers, and the orders.

Harbor Goods is the sample company. The protocol wiring is in `lib/cap.ts`. The company is in `business/`.

See it live: https://demo.conciergeprotocol.org

## Deploy

A new deploy uses its own domain for `agent.txt`, canonical URLs, and `og:url`. Nothing is pinned to the demo host.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fconciergeprotocol%2Fcap-door-nextjs&project-name=cap-door&repository-name=cap-door&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%2C%22protocol%22%3A%22storage%22%7D%5D)

The Vercel button provisions Neon Postgres, which sets `DATABASE_URL`. Model calls use the AI Gateway through OIDC, so no key is needed.

[![Deploy to Netlify](https://www.netlify.com/img/deploy/button.svg)](https://app.netlify.com/start/deploy?repository=https://github.com/conciergeprotocol/cap-door-nextjs)

The Netlify button builds with `bun run build`. `@netlify/database` provisions Postgres and the door reads `NETLIFY_DATABASE_URL` or `NETLIFY_DB_URL`. Model calls use the Netlify AI Gateway variables that the platform injects. `AI_GATEWAY_API_KEY` overrides that when you set one.

## Model

The deploy button starts the site. The model needs a funded gateway after that. Until it has one, the try page says "The model is not set up" and includes what the provider returned.

**Vercel.** Calls use AI Gateway through OIDC, so no key is needed. The free monthly credit does not cover Haiku. Without paid credits the door drops to `google/gemini-2.5-flash`, which allows 5 requests a minute. Add credits under AI Gateway in the team dashboard.

**Netlify.** The team has to be on a credit-based plan (Free, Personal, or Pro), with AI Features on and credits left. The gateway turns on after the first production deploy. Do not set `ANTHROPIC_API_KEY` or `ANTHROPIC_BASE_URL`. If either is set, Netlify will not inject its own, and the call fails. Usage draws from the same credit pool, at 180 credits per $1 of tokens.

## Run it

Postgres has to be reachable before the first request. A local database is enough:

```sh
docker run --name harbor-pg -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=harbor -p 5432:5432 -d postgres:16
```

```sh
bun install
cp .env.example .env.local
# Set DATABASE_URL. AI_GATEWAY_API_KEY is only needed locally.
bun dev
```

`bun run check` confirms the door card. `bun run flow` asks a public question, checks that an account question requires sign-in, signs in as `alex`, and places an order through the confirm page. The flow calls the real model.

## Make it your company

Edit `business/` and leave `lib/cap.ts` alone.

| File | What it controls |
| --- | --- |
| `business/site.ts` | Name, confirm-page hint, and the concierge instructions |
| `business/products.ts` | Sample catalog, seeded on first boot |
| `business/policies.ts` | Shipping, returns, FAQ, and the demo customers |
| `business/intent.ts` | Which questions require a login or a write grant |
| `business/tools.ts` | How the concierge reads and changes the business |
| `components/Footer.tsx` | The public note and the link to this repo |

Demo accounts are `alex` / `alex` and `jordan` / `jordan`. Passwords are stored with scrypt.

The footer says this is a sample Concierge Agent Protocol door and links to the GitHub repo. Change that sentence and the URL when the store is no longer Harbor Goods.

## Replace the backend

`business/tools.ts` is the only file that talks to Postgres. To use an API you already have, keep the tool names and replace the SQL. The string a tool returns is what the model reads. Items pushed onto the `items` array are returned when the caller sends `accept: ["items"]`.

```ts
search_products: tool({
  description: 'Search the catalog.',
  inputSchema: z.object({ query: z.string().optional() }),
  execute: async ({ query: search }) => {
    const res = await fetch(`${process.env.CATALOG_API}/products?q=${encodeURIComponent(search || '')}`)
    const body = await res.json()
    for (const product of body.products) {
      items.push({
        type: 'product',
        id: product.id,
        title: product.name,
        url: `${baseUrl}/products/${product.id}`,
        price: { amount: product.price, currency: 'USD' },
        availability: product.stock > 0 ? 'in_stock' : 'out_of_stock',
      })
    }
    return body.products.map((product) => `${product.name}, $${product.price}`).join('\n')
  },
}),
```

`add_to_cart` changes the cart immediately. `place_order` does not. It records a `held` action, and `lib/cap.ts` returns that as a CAP confirmation. `executeOrder` runs only after the person approves, inside one database transaction.

`business/intent.ts` decides this before the model runs. An account question from a signed-out caller returns `login_required`. A change from a read-only login returns `write_required`.

## Catalog search

The sample catalog is small, so the whole list is written into the concierge prompt in `business/site.ts`, along with the shipping, returns, warranty, and FAQ pages. The model matches "trail running shoes" to "Trail Runner Pro" and answers a policy question without a tool call. `search_products` and `get_product` still read Postgres for the current stock.

The free AI Gateway key allows 5 Gemini requests a minute. The door spaces those calls, and waits out a rate limit once, so a few questions at the same time still get an answer. A paid key does not need that.

That stops being a good idea somewhere around a hundred products, when the prompt gets expensive and slow. Two replacements, both in `search_products`:

- **Postgres full-text search.** Add a generated `tsvector` column and query it with `websearch_to_tsquery`. Stemming handles "shoes" and "shoe". It does not know that a "jacket" is the Rain Shell unless the description says jacket.
- **Semantic search with `pgvector`.** Neon supports the extension. Embed each product at seed time through the AI Gateway, then order results by cosine distance. This is what you want for a large catalog, or for questions like "something for night hikes". Re-embed when the product copy changes. A query costs one embedding call.

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | required | Postgres connection string. Netlify also accepts `NETLIFY_DATABASE_URL` or `NETLIFY_DB_URL` |
| `AI_GATEWAY_API_KEY` | | Local model calls, or an override. On Vercel, OIDC is used and the team needs AI Gateway credits. On Netlify, the injected gateway is used. See [Model](#model) |
| `CAP_MODEL` | `anthropic/claude-haiku-5.5` | Model id on the [AI Gateway](https://vercel.com/docs/ai-gateway). When this is unset and the key is refused, the door uses `google/gemini-2.5-flash` |
| `PUBLIC_URL` | request host | Origin written into `agent.txt` |
| `DASHBOARD_PASSWORD` | | Basic auth password for `/dashboard`. Unset leaves the demo log open |
| `SEED_TOKEN` | | In production, `POST /api/seed` requires this value in `x-seed-token`. The first door request still seeds |
| `CAP_DAILY_LIMIT` | `100` | Messages per caller per day |
| `CAP_DAILY_TOKENS` | `500000` | Token cap for one answer instance |

## Endpoints

| Path | Role |
| --- | --- |
| `/agent.txt` | Door card. The home page also sends `Link: </agent.txt>; rel="agent"` |
| `/cap/v1/messages` | Ask |
| `/oauth` | Device login |
| `/try` | The page a person uses |

`/cap/v1`, `/oauth`, and `/try` run on Node, not the edge, because the door uses the Postgres driver.

An ask waits for the model, then returns the answer in that same response. On Vercel that wait is 4 minutes. On Netlify it stays inside the platform's 60 second limit, and a short reply cap keeps a slow answer from turning into a 202. The try page stops polling after 90 seconds and shows an error instead of leaving the box on "working".

## License

Apache 2.0
