import { useState } from 'react'

export function Preferite({ pref, setPref, note, chiudi }: { pref: string[]; setPref: (p: string[]) => void; note: { descrizione: string; n: number }[]; chiudi: () => void }) {
  const [t, setT] = useState('')
  const k = (x: string) => x.trim().toLowerCase()
  const prop = t.trim() ? note.filter((n) => k(n.descrizione).includes(k(t)) && !pref.some((p) => k(p) === k(n.descrizione))).sort((a, b) => b.n - a.n).slice(0, 6) : []
  const aggiungi = (x: string) => { if (x.trim() && !pref.some((p) => k(p) === k(x))) setPref([...pref, x.trim()]); setT('') }
  return (
    <div className="velo" onClick={chiudi}>
      <div className="dialogo foglio" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="line"><h2>Voci fisse</h2><button className="ico" onClick={chiudi} aria-label="Chiudi">✕</button></div>
        <p className="mut">Queste descrizioni restano sempre tra i pulsanti rapidi di Nuovo movimento (su questo dispositivo).</p>
        {pref.map((p) => <div className="ricl" key={p}><span>★ {p}</span><button className="ico" aria-label={`Rimuovi ${p}`} onClick={() => setPref(pref.filter((x) => x !== p))}>✕</button></div>)}
        <input placeholder="Cerca una descrizione da aggiungere…" value={t} onChange={(e) => setT(e.target.value)} />
        {prop.length > 0 && <ul className="auto">{prop.map((n) => <li key={n.descrizione}><button type="button" onClick={() => aggiungi(n.descrizione)}><b>{n.descrizione}</b></button></li>)}</ul>}
      </div>
    </div>
  )
}
