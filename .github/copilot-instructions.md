# Contesto del progetto
App web installabile "Budget familiare" per due utenti (famiglia). React + TypeScript + Vite, dati su Supabase (PostgreSQL), pubblicata con GitHub Pages. Lingua dell'interfaccia: italiano.

## Dati (Supabase)
- Tabelle: `categorie`, `sottocategorie`, `movimenti`, `membri`. Vista `v_movimenti` (movimento + categoria + sottocategoria).
- `movimenti`: data (solo giorno), descrizione libera, sottocategoria_id, importo SEMPRE positivo, tipo = uscita | entrata | rimborso, straordinaria (esclusa da grafici e medie).
- Un rimborso riduce la spesa della sua categoria. Uscite nette = uscite - rimborsi.
- Funzione `suggerisci_sottocategoria(descrizione, tipo)`: usa l'ultimo movimento con la stessa descrizione. Ogni descrizione deve stare sempre nella stessa sottocategoria.
- Sicurezza: Row Level Security attiva; possono accedere solo gli utenti presenti in `membri`.

## Regole
- Mai scrivere chiavi segrete (service_role) o dati di spesa nel codice o nel repository: è pubblico.
- Nell'app solo URL e chiave "publishable" di Supabase, da variabili d'ambiente VITE_*.
- Interfaccia pensata prima per smartphone, poi adattata a PC. Niente finestre del browser (confirm/alert): usare finestre di dialogo proprie.
- Modifiche piccole e mirate; non cambiare la struttura del database senza chiedere.

## Struttura
`src/pagine` (una schermata per file), `src/componenti` (finestre e parti riutilizzabili), `src/lib` (Supabase, caricamento dati, formati, tipi, tema), `src/coda.ts` (inserimenti senza rete). Una nuova schermata va in un nuovo file in `pagine/`, senza allungare `App.tsx`.
