import { useState } from 'react'
import { Dialogo, Stato } from './Comuni'
import { useCarica } from '../lib/dati'
import { supabase } from '../lib/supabase'
import type { CatDb, Conferma, SubDb } from '../lib/tipi'

export function Categorie({ chiudi, fatto }: { chiudi: () => void; fatto: () => void }) {
  const [n, setN] = useState(0)
  const { d, st, riprova } = useCarica(async () => {
    const [c, x] = await Promise.all([supabase.from('categorie').select('id,nome,tipo,attiva,ordine').order('ordine'), supabase.from('sottocategorie').select('id,categoria_id,nome,attiva,ordine').order('ordine')])
    if (c.error || x.error) throw new Error('errore')
    return { c: c.data as CatDb[], s: x.data as SubDb[] }
  }, { c: [] as CatDb[], s: [] as SubDb[] }, [n])
  const [edit, setEdit] = useState<{ k: 'categorie' | 'sottocategorie'; id: number; nome: string } | null>(null)
  const [nuova, setNuova] = useState<{ cat: number | null; nome: string; tipo: 'uscita' | 'entrata' } | null>(null)
  const [conf, setConf] = useState<Conferma | null>(null)
  const [msg, setMsg] = useState('')
  const ok = () => { setN((x) => x + 1); fatto() }
  const errore = (e: { message: string } | null) => { if (e) setMsg(e.message.includes('duplicate') ? 'Esiste già una voce con questo nome' : e.message); return !!e }
  const salvaNome = async () => { if (!edit || !edit.nome.trim()) return; const { error } = await supabase.from(edit.k).update({ nome: edit.nome.trim() }).eq('id', edit.id); if (!errore(error)) { setMsg(''); setEdit(null); ok() } }
  const aggiungi = async () => {
    if (!nuova || !nuova.nome.trim()) return
    const { error } = nuova.cat === null
      ? await supabase.from('categorie').insert({ nome: nuova.nome.trim(), tipo: nuova.tipo, ordine: Math.max(0, ...d.c.map((x) => x.ordine)) + 1 })
      : await supabase.from('sottocategorie').insert({ categoria_id: nuova.cat, nome: nuova.nome.trim(), ordine: Math.max(0, ...d.s.filter((x) => x.categoria_id === nuova.cat).map((x) => x.ordine)) + 1 })
    if (!errore(error)) { setMsg(''); setNuova(null); ok() }
  }
  const attiva = async (k: 'categorie' | 'sottocategorie', id: number, v: boolean) => { await supabase.from(k).update({ attiva: v }).eq('id', id); ok() }
  const eliminaCat = (c: CatDb) => {
    if (d.s.some((x) => x.categoria_id === c.id)) { setMsg(`"${c.nome}" contiene sottocategorie: eliminale o spostale prima.`); return }
    setConf({ titolo: 'Eliminare la categoria?', testo: c.nome, ok: 'Elimina', azione: async () => { const { error } = await supabase.from('categorie').delete().eq('id', c.id); if (!errore(error)) { setMsg(''); ok() } } })
  }
  const eliminaSub = async (x: SubDb) => {
    const { count } = await supabase.from('movimenti').select('id', { count: 'exact', head: true }).eq('sottocategoria_id', x.id)
    if ((count ?? 0) > 0) setConf({ titolo: 'Non si può eliminare', testo: `"${x.nome}" ha ${count} movimenti. Puoi disattivarla: resta nello storico ma non compare più nei nuovi inserimenti.`, ok: 'Disattiva', azione: () => attiva('sottocategorie', x.id, false) })
    else setConf({ titolo: 'Eliminare la sottocategoria?', testo: x.nome, ok: 'Elimina', azione: async () => { const { error } = await supabase.from('sottocategorie').delete().eq('id', x.id); if (!errore(error)) { setMsg(''); ok() } } })
  }
  const riga = (k: 'categorie' | 'sottocategorie', id: number, nome: string, att: boolean, elimina: () => void) => (
    <div className="gest" key={k + id}>
      {edit && edit.k === k && edit.id === id
        ? <><input value={edit.nome} autoFocus onChange={(e) => setEdit({ ...edit, nome: e.target.value })} /><button className="sec" onClick={salvaNome}>OK</button><button className="ico" onClick={() => setEdit(null)} aria-label="Annulla">✕</button></>
        : <><span className={att ? '' : 'mut off'}>{nome}{!att && ' (disattivata)'}</span>
          <button className="ico" onClick={() => setEdit({ k, id, nome })} aria-label="Rinomina">✎</button>
          <button className="ico" onClick={() => attiva(k, id, !att)} aria-label={att ? 'Disattiva' : 'Attiva'}>{att ? '⏸' : '▶'}</button>
          <button className="ico" onClick={elimina} aria-label="Elimina">🗑</button></>}
    </div>
  )
  return (
    <div className="velo" onClick={chiudi}>
      <div className="dialogo foglio" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="line"><h2>Categorie e sottocategorie</h2><button className="ico" onClick={chiudi} aria-label="Chiudi">✕</button></div>
        <p className="mut">✎ rinomina · ⏸ disattiva (resta nello storico) · 🗑 elimina.</p>
        {msg && <p className="msg err">{msg}</p>}
        <Stato st={st} riprova={riprova} />
        {d.c.map((c) => (
          <div className="gcat" key={c.id}>
            {riga('categorie', c.id, `${c.nome} (${c.tipo === 'uscita' ? 'uscite' : 'entrate'})`, c.attiva, () => eliminaCat(c))}
            {d.s.filter((x) => x.categoria_id === c.id).map((x) => <div className="gsub" key={x.id}>{riga('sottocategorie', x.id, x.nome, x.attiva, () => eliminaSub(x))}</div>)}
            {nuova && nuova.cat === c.id
              ? <div className="gest gsub"><input placeholder="Nome sottocategoria" autoFocus value={nuova.nome} onChange={(e) => setNuova({ ...nuova, nome: e.target.value })} /><button className="sec" onClick={aggiungi}>Aggiungi</button><button className="ico" onClick={() => setNuova(null)} aria-label="Annulla">✕</button></div>
              : <button className="sec gsub" onClick={() => setNuova({ cat: c.id, nome: '', tipo: c.tipo })}>＋ Sottocategoria</button>}
          </div>
        ))}
        {nuova && nuova.cat === null
          ? <div className="gest"><input placeholder="Nome categoria" autoFocus value={nuova.nome} onChange={(e) => setNuova({ ...nuova, nome: e.target.value })} />
            <select value={nuova.tipo} onChange={(e) => setNuova({ ...nuova, tipo: e.target.value as 'uscita' | 'entrata' })}><option value="uscita">Uscite</option><option value="entrata">Entrate</option></select>
            <button className="sec" onClick={aggiungi}>Aggiungi</button><button className="ico" onClick={() => setNuova(null)} aria-label="Annulla">✕</button></div>
          : <button onClick={() => setNuova({ cat: null, nome: '', tipo: 'uscita' })}>＋ Nuova categoria</button>}
        <Dialogo c={conf} chiudi={() => setConf(null)} />
      </div>
    </div>
  )
}
