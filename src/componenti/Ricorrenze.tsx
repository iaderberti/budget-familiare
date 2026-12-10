import { useState } from 'react'
import { manca } from '../coda'
import { eur } from '../lib/formato'
import { supabase } from '../lib/supabase'

export function Ricorrenze({ lista, candidate, chiudi, fatto }: { lista: { id: number; descrizione: string; giorno: number; importo: number | null }[]; candidate: { nome: string; giorno: number; imp: number }[]; chiudi: () => void; fatto: () => void }) {
  const [d, setD] = useState(''), [g, setG] = useState(''), [i, setI] = useState(''), [err, setErr] = useState('')
  const aggiungi = async (descr: string, giorno: number, imp: number | null) => {
    const { error } = await supabase.from('ricorrenze').insert({ descrizione: descr.trim(), giorno, importo: imp && imp > 0 ? Math.round(imp * 100) / 100 : null })
    if (error) setErr(error.message.includes('duplicate') ? 'Questa voce è già nell\'elenco' : error.message); else { setErr(''); setD(''); setG(''); setI(''); fatto() }
  }
  const manuale = () => { const gg = parseInt(g); if (!d.trim() || !(gg >= 1 && gg <= 31)) { setErr('Indica descrizione e giorno del mese (1-31)'); return } aggiungi(d, gg, parseFloat(i.replace(',', '.')) || null) }
  return (
    <div className="velo" onClick={chiudi}>
      <div className="dialogo foglio" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="line"><h2>Spese ricorrenti</h2><button className="ico" onClick={chiudi} aria-label="Chiudi">✕</button></div>
        <p className="mut">Scegli le voci che si ripetono ogni mese: l'app ti avvisa se una manca.</p>
        {lista.map((r) => <div className="ricl" key={r.id}><span>{r.descrizione}<small>giorno {r.giorno}{r.importo ? ` · ${eur(r.importo)}` : ''}</small></span>
          <button className="ico" aria-label="Rimuovi" onClick={async () => { await supabase.from('ricorrenze').delete().eq('id', r.id); fatto() }}>✕</button></div>)}
        <h2>Aggiungi</h2>
        <input placeholder="Descrizione (es. Mutuo)" value={d} onChange={(e) => setD(e.target.value)} />
        <div className="row filtri"><input placeholder="Giorno" inputMode="numeric" value={g} onChange={(e) => setG(e.target.value)} /><input placeholder="Importo (facoltativo)" inputMode="decimal" value={i} onChange={(e) => setI(e.target.value)} /></div>
        {err && <p className="msg err">{err}</p>}
        <button onClick={manuale}>Aggiungi alle ricorrenti</button>
        {candidate.length > 0 && <><h2>Suggerite dalle abitudini</h2>
          {candidate.map((c) => <div className="ricl" key={c.nome}><span>{c.nome}<small>di solito intorno al {c.giorno} · {eur(c.imp)}</small></span><button className="sec" onClick={() => aggiungi(c.nome, c.giorno, c.imp)}>Aggiungi</button></div>)}</>}
      </div>
    </div>
  )
}
