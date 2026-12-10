import { useEffect, useState } from 'react'
import { Stato } from '../componenti/Comuni'
import { Modifica } from '../componenti/Modifica'
import { useCarica } from '../lib/dati'
import { eur } from '../lib/formato'
import { supabase } from '../lib/supabase'
import type { Mov, Sub, Tipo } from '../lib/tipi'

export function Ultimi({ versione, onChange, subs }: { versione: number; onChange: () => void; subs: Sub[] }) {
  const [q, setQ] = useState(''), [qd, setQd] = useState('')
  const [da, setDa] = useState(''), [a, setA] = useState(''), [cat, setCat] = useState(''), [tp, setTp] = useState(''), [sf, setSf] = useState('')
  const [mod, setMod] = useState<Mov | null>(null)
  useEffect(() => { const t = setTimeout(() => setQd(q), 300); return () => clearTimeout(t) }, [q])
  const { d: movs, st, riprova } = useCarica<Mov[]>(async () => {
    let r = supabase.from('movimenti').select('id,data,descrizione,importo,tipo,straordinaria,sottocategoria_id,sottocategorie(nome,categorie(nome))')
      .order('data', { ascending: false }).order('id', { ascending: false }).limit(100)
    if (qd.trim()) r = r.ilike('descrizione', `%${qd.trim()}%`)
    if (da) r = r.gte('data', da)
    if (a) r = r.lte('data', a)
    if (tp) r = r.eq('tipo', tp)
    if (sf) r = r.eq('sottocategoria_id', Number(sf))
    else if (cat) r = r.in('sottocategoria_id', subs.filter((x) => x.cat === cat).map((x) => x.id))
    const { data, error } = await r
    if (error) throw error
    return (data ?? []) as unknown as Mov[]
  }, [], [versione, qd, da, a, cat, tp, sf, subs.length])
  return (
    <section className="card">
      <h1>Movimenti</h1>
      <input type="search" placeholder="Cerca per descrizione…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="row filtri">
        <input type="date" value={da} onChange={(e) => setDa(e.target.value)} aria-label="Dal" />
        <input type="date" value={a} onChange={(e) => setA(e.target.value)} aria-label="Al" />
      </div>
      <div className="row filtri">
        <select value={cat} onChange={(e) => { setCat(e.target.value); setSf('') }} aria-label="Categoria"><option value="">Tutte le categorie</option>{[...new Set(subs.map((x) => x.cat))].map((c) => <option key={c}>{c}</option>)}</select>
        <select value={sf} onChange={(e) => setSf(e.target.value)} aria-label="Sottocategoria"><option value="">Tutte le sottocategorie</option>
          {[...new Set(subs.filter((x) => !cat || x.cat === cat).map((x) => x.cat))].map((c) => <optgroup key={c} label={c}>{subs.filter((x) => x.cat === c).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</optgroup>)}</select>
      </div>
      <div className="row filtri">
        <select value={tp} onChange={(e) => setTp(e.target.value)} aria-label="Tipo"><option value="">Tutti i tipi</option><option value="uscita">Uscite</option><option value="entrata">Entrate</option><option value="rimborso">Rimborsi</option></select>
      </div>
      <Stato st={st} riprova={riprova} />
      {st === 'ok' && movs.length === 0 && <p className="msg">Nessun movimento trovato.</p>}
      {movs.map((m) => (
        <div className="mov tap" key={m.id} onClick={() => setMod(m)}>
          <div>{m.descrizione}<small>{new Date(m.data).toLocaleDateString('it-IT')} · {m.sottocategorie.categorie.nome} › {m.sottocategorie.nome}</small></div>
          <b className={m.tipo === 'uscita' ? 'neg' : 'pos'}>{m.tipo === 'uscita' ? '−' : '+'}{eur(m.importo)}</b>
        </div>
      ))}
      {movs.length === 100 && <p className="msg mut">Mostrati i primi 100: usa i filtri per restringere.</p>}
      {mod && <Modifica m={mod} subs={subs} chiudi={() => setMod(null)} fatto={() => { setMod(null); onChange() }} />}
    </section>
  )
}
