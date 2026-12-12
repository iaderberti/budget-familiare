import { useEffect, useRef, useState } from 'react'
import type { Sub } from '../lib/tipi'

const norm = (t: string) => t.trim().toLowerCase()

// Casella di testo con ricerca (autocompletamento) e menu a tendina completo
export function Combo({ opzioni, valore, onScegli }: { opzioni: Sub[]; valore: string; onScegli: (id: string) => void }) {
  const scelta = opzioni.find((o) => String(o.id) === valore)
  const etichetta = scelta ? `${scelta.cat} › ${scelta.nome}` : ''
  const [testo, setTesto] = useState(etichetta)
  const [aperto, setAperto] = useState(false)
  const [scrive, setScrive] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  useEffect(() => { if (!aperto) { setTesto(etichetta); setScrive(false) } }, [etichetta, aperto])
  const filtrate = scrive && testo.trim() ? opzioni.filter((o) => norm(`${o.nome} ${o.cat}`).includes(norm(testo))) : opzioni
  const gruppi = [...new Set(filtrate.map((o) => o.cat))]
  const scegli = (o: Sub) => { onScegli(String(o.id)); setAperto(false); campo.current?.blur() }
  return (
    <div className="combo">
      <input ref={campo} value={testo} placeholder="Scrivi per cercare o apri l'elenco" autoComplete="off"
        onFocus={(e) => { e.currentTarget.select(); setAperto(true) }}
        onBlur={() => setAperto(false)}
        onChange={(e) => { setTesto(e.target.value); setScrive(true); setAperto(true) }}
        onKeyDown={(e) => { if (e.key === 'Enter' && aperto && filtrate[0]) { e.preventDefault(); scegli(filtrate[0]) } if (e.key === 'Escape') campo.current?.blur() }} />
      <button type="button" className="combo-freccia" aria-label="Apri o chiudi l'elenco" onMouseDown={(e) => e.preventDefault()}
        onClick={() => { if (aperto) campo.current?.blur(); else { setScrive(false); campo.current?.focus() } }}>▾</button>
      {aperto && (
        <ul className="combo-lista" onMouseDown={(e) => e.preventDefault()}>
          {filtrate.length === 0 && <li className="combo-vuoto">Nessuna sottocategoria trovata</li>}
          {gruppi.map((g) => (
            <li key={g}><b className="combo-gruppo">{g}</b>
              {filtrate.filter((o) => o.cat === g).map((o) => <button type="button" key={o.id} className={String(o.id) === valore ? 'on' : ''} onClick={() => scegli(o)}>{o.nome}</button>)}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
