import type { SupabaseClient } from '@supabase/supabase-js'

// Coda dei movimenti inseriti senza rete: la scrittura diretta ha sempre la precedenza.
const K = 'codaMovimenti', S = 'codaScartati'
export type Payload = { data: string; descrizione: string; sottocategoria_id: number; importo: number; tipo: string; straordinaria: boolean }
type Voce = { uid: string; payload: Payload }
const leggi = (k: string): Voce[] => { try { return JSON.parse(localStorage.getItem(k) ?? '[]') } catch { return [] } }
const scrivi = (k: string, v: Voce[]) => { localStorage.setItem(k, JSON.stringify(v)); window.dispatchEvent(new Event('coda')) }

export const inCoda = () => leggi(K).length
export const manca = (e: { message: string } | null) => !!e && (!navigator.onLine || /fetch|network|failed|load failed|timeout/i.test(e.message))
export function accoda(payload: Payload) { scrivi(K, [...leggi(K), { uid: crypto.randomUUID(), payload }]) }

let inCorso = false
export async function invia(supabase: SupabaseClient): Promise<{ inviati: number; scartati: string[] }> {
  if (inCorso) return { inviati: 0, scartati: [] }
  inCorso = true
  let inviati = 0
  const scartati: string[] = []
  try {
    for (const v of leggi(K)) {
      const { error } = await supabase.from('movimenti').insert(v.payload)
      if (error && manca(error)) break
      if (error) { scrivi(S, [...leggi(S), v]); scartati.push(`${v.payload.descrizione} ${v.payload.importo} €: ${error.message}`) } else inviati++
      scrivi(K, leggi(K).filter((x) => x.uid !== v.uid))
    }
  } finally { inCorso = false }
  return { inviati, scartati }
}
