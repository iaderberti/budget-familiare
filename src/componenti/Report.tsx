import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useCarica } from '../lib/dati'
import { Stato } from './Comuni'

type Imp = { frequenza: 'mai' | 'settimanale' | 'mensile'; giorno: number; destinatari: string[]; richiesta_invio: boolean; ultimo_invio: string | null }
const GIORNI = ['Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato', 'Domenica']

// Impostazioni del report periodico via email: frequenza, giorno e indirizzi tra quelli degli utenti
export function Report({ chiudi }: { chiudi: () => void }) {
  const { d, st, riprova } = useCarica(async () => {
    const [s, r] = await Promise.all([
      supabase.from('impostazioni_report').select('frequenza,giorno,destinatari,richiesta_invio,ultimo_invio').eq('id', 1).single(),
      supabase.rpc('destinatari_possibili'),
    ])
    if (s.error || r.error) throw new Error('errore')
    return { s: s.data as Imp, r: r.data as { nome: string; email: string }[] }
  }, null as { s: Imp; r: { nome: string; email: string }[] } | null, [])
  const [f, setF] = useState<Imp['frequenza']>('mai')
  const [g, setG] = useState(1)
  const [dest, setDest] = useState<string[]>([])
  const [msg, setMsg] = useState('')
  useEffect(() => { if (d) { setF(d.s.frequenza); setG(d.s.giorno); setDest(d.s.destinatari) } }, [d])
  const salva = async (prova = false) => {
    if (f !== 'mai' && dest.length === 0) { setMsg('Scegli almeno un indirizzo'); return }
    const { error } = await supabase.from('impostazioni_report').update({ frequenza: f, giorno: g, destinatari: dest, ...(prova ? { richiesta_invio: true } : {}) }).eq('id', 1)
    setMsg(error ? `Errore: ${error.message}` : prova ? 'Impostazioni salvate: il report di prova parte entro un\'ora.' : 'Impostazioni salvate.')
  }
  return (
    <div className="velo" onClick={chiudi}>
      <div className="dialogo foglio" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="line"><h2>Report via email</h2><button className="ico" onClick={chiudi} aria-label="Chiudi">✕</button></div>
        <Stato st={st} riprova={riprova} />
        {d && <>
          <label>Frequenza</label>
          <select value={f} onChange={(e) => { setF(e.target.value as Imp['frequenza']); setG(1) }}>
            <option value="mai">Non inviare</option><option value="settimanale">Ogni settimana</option><option value="mensile">Ogni mese</option>
          </select>
          {f === 'settimanale' && <><label>Giorno della settimana</label><select value={g} onChange={(e) => setG(Number(e.target.value))}>{GIORNI.map((n, i) => <option key={n} value={i + 1}>{n}</option>)}</select></>}
          {f === 'mensile' && <><label>Giorno del mese</label><select value={g} onChange={(e) => setG(Number(e.target.value))}>{Array.from({ length: 28 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</select></>}
          <label>Destinatari</label>
          {d.r.map((x) => (
            <label className="chk" key={x.email} style={{ margin: '6px 0' }}>
              <input type="checkbox" checked={dest.includes(x.email)} onChange={(e) => setDest(e.target.checked ? [...dest, x.email] : dest.filter((y) => y !== x.email))} />{x.nome} · {x.email}
            </label>))}
          <p className="msg mut">L'invio parte la mattina del giorno scelto (il report copre il periodo appena concluso).{d.s.ultimo_invio ? ` Ultimo invio: ${new Date(d.s.ultimo_invio).toLocaleDateString('it-IT')}.` : ''}</p>
          {msg && <p className={'msg' + (msg.startsWith('Errore') || msg.startsWith('Scegli') ? ' err' : '')}>{msg}</p>}
          <div className="row" style={{ marginTop: 12 }}><button className="sec" style={{ margin: 0, width: '100%' }} onClick={() => salva(true)}>Salva e invia una prova</button><button style={{ margin: 0 }} onClick={() => salva()}>Salva</button></div>
        </>}
      </div>
    </div>
  )
}
