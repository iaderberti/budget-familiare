import type { Conferma } from '../lib/tipi'

export function Stato({ st, riprova }: { st: string; riprova: () => void }) {
  if (st === 'carico') return <p className="msg mut">Caricamento…</p>
  if (st === 'errore') return <p className="msg err">Impossibile caricare i dati. <button className="sec" onClick={riprova}>Riprova</button></p>
  return null
}

export function Dialogo({ c, chiudi }: { c: Conferma | null; chiudi: () => void }) {
  if (!c) return null
  return (
    <div className="velo" onClick={(e) => { e.stopPropagation(); chiudi() }}>
      <div className="dialogo" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h2>{c.titolo}</h2><p>{c.testo}</p>
        <div className="row"><button className="sec" onClick={chiudi}>Annulla</button><button className="pericolo" onClick={() => { c.azione(); chiudi() }}>{c.ok}</button></div>
      </div>
    </div>
  )
}
