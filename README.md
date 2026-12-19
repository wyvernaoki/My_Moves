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
