# My_Moves

A static romantic webpage with a shared, persistent letters backend.

## Run locally

```bash
npm start
```

Open http://localhost:3000. The server serves `index.html` and exposes:

- `GET /api/letters` to list posted letters
- `POST /api/letters` with `{ "author", "title", "body" }` to add a letter

Letters are stored in `data/letters.json`.

## Deploy to Vercel

Import this GitHub repository into Vercel and deploy it using the **Other** framework preset. In the Vercel project, add the **Upstash Redis** integration, connect a database, and redeploy. The integration should provide `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_URL` and `KV_REST_API_TOKEN`). The `/api/letters` function uses Redis for persistent shared storage; the local Node server continues to use `data/letters.json`.

Use the Vercel deployment URL to open the site. The separate GitHub Pages URL cannot run the API function.
