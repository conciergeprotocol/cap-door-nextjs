# CAP Door for Next.js

A [Concierge Agent Protocol](https://conciergeprotocol.org) door that answers AI agents from your website's pages. Deploy to Vercel in one click — no configuration required.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fconciergeprotocol%2Fcap-door-nextjs&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22neon%22%2C%22productSlug%22%3A%22neon%22%2C%22protocol%22%3A%22storage%22%7D%5D)

## What it does

The door reads website pages and answers questions from them. AI agents using the Concierge Agent Protocol can ask questions like "What are your pricing plans?" or "How do I contact support?" and get accurate answers with links to the source pages.

## Deploy (zero config)

1. Click the **Deploy** button above
2. Connect your GitHub account and create the repository
3. Add the **Neon Postgres** integration when prompted
4. Deploy — no environment variables needed!

Out of the box, the door answers questions about its own deployment URL. To point it at your real website, add the `SITE_URL` environment variable after deployment.

## After deployment

1. **Verify the door works** — Open `/agent.txt` on your deployment:
   ```
   https://your-door.vercel.app/agent.txt
   ```

2. **Run the protocol checker**:
   ```sh
   npx cap-check https://your-door.vercel.app
   ```
   Or use [conciergeprotocol.org/check](https://conciergeprotocol.org/check)

3. **Point it at your website** — In Vercel dashboard, add environment variable:
   ```
   SITE_URL=https://yoursite.com
   ```
   Redeploy for the change to take effect.

4. **Connect your website** — Add to your site's `<head>`:
   ```html
   <link rel="agent" href="https://your-door.vercel.app/agent.txt">
   ```

5. **Test end-to-end** — Run the checker with your main site URL.

## Environment variables

All optional — the door works without any configuration.

| Variable | Default | Description |
|----------|---------|-------------|
| `SITE_URL` | Deployment URL | Website the concierge answers about |
| `SITE_NAME` | Domain from SITE_URL | Name shown in agent.txt |
| `DATABASE_URL` | Auto (Neon) | Postgres connection (also reads `POSTGRES_URL`) |
| `AI_GATEWAY_API_KEY` | OIDC on Vercel | Only needed for local development |
| `LLMS_TXT_URL` | — | URL to your llms.txt if the site has one |
| `PUBLIC_URL` | Request host | Override the door's URL in agent.txt |
| `CAP_MODEL` | `nvidia/nemotron-3.5-lightning-free` | Model to use ([free-tier models](https://vercel.com/ai-gateway/models?freeTier=true)) |
| `CAP_DAILY_TOKENS` | 500000 | Model tokens per UTC day |
| `CAP_DAILY_LIMIT` | 50 | Messages per caller per day |

## How authentication works

- **On Vercel**: Uses automatic OIDC authentication via `@vercel/oidc` — no API key needed
- **Local development**: Set `AI_GATEWAY_API_KEY` or run `vercel env pull` to get `VERCEL_OIDC_TOKEN`

## Local development

```sh
cp .env.example .env
# Add AI_GATEWAY_API_KEY, or run: vercel env pull
npm install
npm run dev
npx cap-check http://localhost:3000
```

## Alternative: Cosmic-hosted door

For a fully managed alternative, use a [Cosmic](https://cosmic.sh)-hosted door — no deployment needed.

## Protocol

The Concierge Agent Protocol is documented at [conciergeprotocol.org](https://conciergeprotocol.org).

- `GET /agent.txt` — Protocol card (CAP URL derived from request host)
- `GET /cap/v1` — API help
- `POST /cap/v1/messages` — Ask a question
- `GET /cap/v1/messages/:id` — Get a message

## License

Apache 2.0
