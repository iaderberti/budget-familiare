# Budget familiare

App web installabile per registrare e analizzare le spese di famiglia (React + TypeScript + Vite, database Supabase).

## Sviluppo (Codespaces)
1. Crea il file `.env.local` partendo da `.env.example` con indirizzo e chiave pubblicabile di Supabase.
2. `npm install` e poi `npm run dev`.

## Pubblicazione
GitHub Pages, tramite il workflow in `.github/workflows/deploy.yml` a ogni push su `main`.
Variabili da impostare nel repository (Settings > Secrets and variables > Actions > Variables):
`VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`.

Non inserire mai nel repository chiavi segrete (`service_role`) né file con le spese.
