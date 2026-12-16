import { useState } from 'react'
import { esportaCsv } from '../lib/dati'
import { COLORI } from '../lib/tema'
import type { Tema } from '../lib/tipi'

export function Menu({ tema, setTema, chiudi, esci, budget, categorie, report, auto, setAuto }: { tema: Tema; setTema: (t: Tema) => void; chiudi: () => void; esci: () => void; budget: () => void; categorie: () => void; report: () => void; auto: boolean; setAuto: (b: boolean) => void }) {
  const [exp, setExp] = useState('')
  return (
    <div className="velo trasp" onClick={chiudi}>
      <div className="menu" role="dialog" aria-label="Menu" onClick={(e) => e.stopPropagation()}>
        <h2>Colore dell'app</h2>
        <div className="sws">
          {COLORI.map((c) => <button key={c} className={'sw' + (tema.colore === c ? ' on' : '')} style={{ background: c }} aria-label={`Colore ${c}`} onClick={() => setTema({ ...tema, colore: c })} />)}
          <input type="color" value={tema.colore} onChange={(e) => setTema({ ...tema, colore: e.target.value })} aria-label="Colore personalizzato" />
        </div>
        <h2>Aspetto</h2>
        <div className="seg">
          {(['auto', 'chiaro', 'scuro'] as const).map((x) => <button key={x} className={tema.modo === x ? 'on' : ''} onClick={() => setTema({ ...tema, modo: x })}>{x === 'auto' ? 'Automatico' : x === 'chiaro' ? 'Chiaro' : 'Scuro'}</button>)}
        </div>
        <h2>Dati</h2>
        <button className="sec esci" style={{ marginTop: 0 }} onClick={categorie}>Categorie e sottocategorie…</button>
        <label className="chk" style={{ margin: '12px 0 0' }}><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />Carica i grafici in automatico (su questo dispositivo)</label>
        <button className="sec esci" onClick={budget}>Budget mensile…</button>
        <button className="sec esci" onClick={report}>Report via email…</button>
        <button className="sec esci" onClick={async () => { setExp('Preparo il file…'); try { setExp(`Scaricati ${await esportaCsv()} movimenti`) } catch { setExp('Esportazione non riuscita') } }}>Esporta movimenti (CSV)</button>
        {exp && <p className="msg mut">{exp}</p>}
        <button className="sec esci" onClick={esci}>Esci dall'account…</button>
      </div>
    </div>
  )
}
