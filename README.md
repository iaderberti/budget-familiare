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

## Struttura del codice (`src/`)
- `App.tsx` – barra di navigazione, menu e passaggio tra le pagine
- `pagine/` – una schermata per file: Home, Mese, Analisi, Nuovo movimento (Aggiungi), Movimenti, Login
- `componenti/` – parti riutilizzabili: finestre (Modifica, Budget, Categorie, Ricorrenze, Voci fisse), menu, grafico cumulata
- `lib/` – dati e utilità: client Supabase, caricamento dati, formati, tipi, tema, opzioni dei grafici
- `coda.ts` – coda dei movimenti inseriti senza rete
