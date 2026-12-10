import { useState } from 'react'
import { Stato } from './Comuni'
import { gruppiDi, useCarica } from '../lib/dati'
import { supabase } from '../lib/supabase'
import type { Sub } from '../lib/tipi'

export function Budget({ subs, chiudi, fatto }: { subs: Sub[]; chiudi: () => void; fatto: () => void }) {
  const { d, st, riprova } = useCarica(async () => {
    const [b, m] = await Promise.all([supabase.from('sottocategorie').select('id,budget_mensile'), supabase.rpc('media_mensile_sottocategorie')])
    if (b.error || m.error) throw new Error('errore')
    return { b: new Map((b.data as { id: number; budget_mensile: number | null }[]).map((x) => [x.id, x.budget_mensile])), m: new Map((m.data as { sottocategoria_id: number; media: number }[]).map((x) => [x.sottocategoria_id, Number(x.media)])) }
  }, { b: new Map<number, number | null>(), m: new Map<number, number>() }, [])
  const [val, setVal] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState(false)
  const salva = async () => {
    setBusy(true)
    await Promise.all(Object.entries(val).map(([id, v]) => supabase.from('sottocategorie').update({ budget_mensile: v.trim() === '' ? null : parseFloat(v.replace(',', '.')) }).eq('id', Number(id))))
    setBusy(false); fatto()
  }
  return (
    <div className="velo" onClick={chiudi}>
      <div className="dialogo foglio" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="line"><h2>Budget mensile</h2><button className="ico" onClick={chiudi} aria-label="Chiudi">✕</button></div>
        <p className="mut">Lascia vuoto dove non vuoi un budget. In grigio la media mensile degli ultimi 12 mesi, come suggerimento.</p>
        <Stato st={st} riprova={riprova} />
        {st === 'ok' && gruppiDi(subs, 'uscita').map(([c, ss]) => (
          <div key={c}><h2>{c}</h2>{ss.map((x) => (
            <div className="bud" key={x.id}><span>{x.nome}</span>
              <input inputMode="decimal" placeholder={d.m.get(x.id) ? String(d.m.get(x.id)) : '—'} defaultValue={d.b.get(x.id) ?? ''} onChange={(e) => setVal({ ...val, [x.id]: e.target.value })} aria-label={`Budget ${x.nome}`} /></div>))}</div>))}
        <button disabled={busy || Object.keys(val).length === 0} onClick={salva}>{busy ? 'Salvo…' : 'Salva budget'}</button>
      </div>
    </div>
  )
}
