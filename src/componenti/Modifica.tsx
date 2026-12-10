import { useState } from 'react'
import { Dialogo, Stato } from './Comuni'
import { gruppiDi, useCarica } from '../lib/dati'
import { eur } from '../lib/formato'
import { supabase } from '../lib/supabase'
import type { Conferma, Mov, Sub, Tipo } from '../lib/tipi'

export function Modifica({ m, subs, chiudi, fatto }: { m: Mov; subs: Sub[]; chiudi: () => void; fatto: () => void }) {
  const [d, setD] = useState(m.descrizione)
  const [imp, setImp] = useState(String(m.importo).replace('.', ','))
  const [data, setData] = useState(m.data)
  const [tipo, setTipo] = useState<Tipo>(m.tipo)
  const [sub, setSub] = useState(String(m.sottocategoria_id))
  const [st, setSt] = useState(m.straordinaria)
  const [err, setErr] = useState('')
  const [conf, setConf] = useState<Conferma | null>(null)
  const classe = tipo === 'entrata' ? 'entrata' : 'uscita'
  const salva = async () => {
    const n = parseFloat(imp.replace(',', '.')), s = subs.find((x) => x.id === Number(sub) && x.tipo === classe)
    if (!d.trim() || !(n > 0) || !s) { setErr('Controlla descrizione, importo e sottocategoria'); return }
    const { error } = await supabase.from('movimenti').update({ data, descrizione: d.trim(), sottocategoria_id: s.id, importo: Math.round(n * 100) / 100, tipo, straordinaria: st }).eq('id', m.id)
    if (error) setErr(error.message); else fatto()
  }
  return (
    <div className="velo" onClick={chiudi}>
      <div className="dialogo foglio" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="line"><h2>Modifica movimento</h2><button className="ico" onClick={chiudi} aria-label="Chiudi">✕</button></div>
        <label>Descrizione</label><input value={d} onChange={(e) => setD(e.target.value)} />
        <div className="row"><div><label>Importo (€)</label><input value={imp} inputMode="decimal" onChange={(e) => setImp(e.target.value)} /></div>
          <div><label>Data</label><input type="date" value={data} onChange={(e) => setData(e.target.value)} /></div></div>
        <label>Tipo</label>
        <select value={tipo} onChange={(e) => { setTipo(e.target.value as Tipo); setSub('') }}><option value="uscita">Uscita</option><option value="entrata">Entrata</option><option value="rimborso">Rimborso</option></select>
        <label>Categoria › sottocategoria</label>
        <select value={sub} onChange={(e) => setSub(e.target.value)}><option value="">Scegli…</option>
          {gruppiDi(subs, classe).map(([c, ss]) => <optgroup key={c} label={c}>{ss.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</optgroup>)}</select>
        <label className="chk"><input type="checkbox" checked={st} onChange={(e) => setSt(e.target.checked)} />Straordinaria</label>
        {err && <p className="msg err">{err}</p>}
        <div className="row" style={{ marginTop: 14 }}>
          <button className="pericolo" style={{ margin: 0 }} onClick={() => setConf({ titolo: 'Eliminare il movimento?', testo: `${m.descrizione} · ${eur(m.importo)}`, ok: 'Elimina', azione: async () => { await supabase.from('movimenti').delete().eq('id', m.id); fatto() } })}>Elimina</button>
          <button style={{ margin: 0 }} onClick={salva}>Salva</button>
        </div>
        <Dialogo c={conf} chiudi={() => setConf(null)} />
      </div>
    </div>
  )
}

export function ModificaId({ id, subs, chiudi, fatto }: { id: number; subs: Sub[]; chiudi: () => void; fatto: () => void }) {
  const { d, st, riprova } = useCarica<Mov | null>(async () => {
    const { data, error } = await supabase.from('movimenti').select('id,data,descrizione,importo,tipo,straordinaria,sottocategoria_id,sottocategorie(nome,categorie(nome))').eq('id', id).single()
    if (error) throw error
    return data as unknown as Mov
  }, null, [id])
  if (d) return <Modifica m={d} subs={subs} chiudi={chiudi} fatto={fatto} />
  return <div className="velo" onClick={chiudi}><div className="dialogo" onClick={(e) => e.stopPropagation()}><Stato st={st} riprova={riprova} /></div></div>
}
