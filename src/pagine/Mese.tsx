import { useEffect, useMemo, useState } from 'react'
import { Stato } from '../componenti/Comuni'
import { useCarica } from '../lib/dati'
import { eur, nomeMese, sposta } from '../lib/formato'
import { supabase } from '../lib/supabase'
import type { Riga } from '../lib/tipi'

export function Mese({ versione, onBudget, mese, setMese, apri }: { versione: number; onBudget: () => void; mese: string; setMese: (m: string) => void; apri: (id: number) => void }) {
  const [righe, setRighe] = useState<Riga[]>([])
  const [prec, setPrec] = useState<Riga[]>([])
  const [straord, setStraord] = useState(false)
  const carica = async (m: string) => {
    const { data, error } = await supabase.from('v_movimenti')
      .select('id,data,descrizione,categoria,sottocategoria,importo,tipo,straordinaria')
      .gte('data', `${m}-01`).lt('data', `${sposta(m, 1)}-01`).limit(2000)
    if (error) throw error
    return (data ?? []) as Riga[]
  }
  const caric = useCarica(async () => [await carica(mese), await carica(sposta(mese, -1))], [[], []] as Riga[][], [mese, versione])
  useEffect(() => { setRighe(caric.d[0]); setPrec(caric.d[1]) }, [caric.d])
  const bud = useCarica(async () => {
    const { data } = await supabase.from('sottocategorie').select('nome,budget_mensile,categorie(nome)').not('budget_mensile', 'is', null)
    return new Map(((data ?? []) as unknown as { nome: string; budget_mensile: number; categorie: { nome: string } }[]).map((x) => [`${x.categorie.nome}|${x.nome}`, Number(x.budget_mensile)]))
  }, new Map<string, number>(), [versione])

  const calcola = (r: Riga[]) => {
    const ok = r.filter((x) => straord || !x.straordinaria)
    const uscite = ok.reduce((a, x) => a + (x.tipo === 'uscita' ? x.importo : x.tipo === 'rimborso' ? -x.importo : 0), 0)
    const entrate = ok.filter((x) => x.tipo === 'entrata').reduce((a, x) => a + x.importo, 0)
    const cat = new Map<string, { tot: number; subs: Map<string, { tot: number; items: Riga[] }> }>()
    ok.filter((x) => x.tipo !== 'entrata').forEach((x) => {
      const v = x.tipo === 'rimborso' ? -x.importo : x.importo
      const c = cat.get(x.categoria) ?? { tot: 0, subs: new Map() }
      const s = c.subs.get(x.sottocategoria) ?? { tot: 0, items: [] }
      c.tot += v; s.tot += v; s.items.push(x); c.subs.set(x.sottocategoria, s); cat.set(x.categoria, c)
    })
    const ent = new Map<string, { tot: number; subs: Map<string, { tot: number; items: Riga[] }> }>()
    ok.filter((x) => x.tipo === 'entrata').forEach((x) => {
      const c = ent.get(x.categoria) ?? { tot: 0, subs: new Map() }, sx = c.subs.get(x.sottocategoria) ?? { tot: 0, items: [] }
      c.tot += x.importo; sx.tot += x.importo; sx.items.push(x); c.subs.set(x.sottocategoria, sx); ent.set(x.categoria, c)
    })
    return { uscite, entrate, cat: [...cat.entries()].sort((a, b) => b[1].tot - a[1].tot), ent: [...ent.entries()].sort((a, b) => b[1].tot - a[1].tot) }
  }
  const T = useMemo(() => calcola(righe), [righe, straord])
  const P = useMemo(() => calcola(prec), [prec, straord])
  const max = Math.max(1, ...T.cat.map(([, c]) => c.tot))
  const maxE = Math.max(1, ...T.ent.map(([, c]) => c.tot))
  const albero = (lista: typeof T.cat, mx: number, conBudget: boolean) => (
    <>
        {lista.map(([nome, c]) => (
          <details key={nome}>
            <summary><div className="line"><span>{nome}</span><b>{eur(c.tot)}</b></div><div className="bar" style={{ width: `${Math.max(2, (c.tot / mx) * 100)}%` }} /></summary>
            {[...c.subs.entries()].sort((a, b) => b[1].tot - a[1].tot).map(([sn, x]) => (
              <details className="sd" key={sn}>
                <summary><div className="sub"><span>{sn}</span><span>{eur(x.tot)}{(conBudget ? bud.d.get(`${nome}|${sn}`) : undefined) ? ` / ${eur((conBudget ? bud.d.get(`${nome}|${sn}`) : undefined)!)}` : ''}</span></div>
                  {(conBudget ? bud.d.get(`${nome}|${sn}`) : undefined) && <div className="pb"><i style={{ width: `${Math.min(100, (x.tot / (conBudget ? bud.d.get(`${nome}|${sn}`) : undefined)!) * 100)}%`, background: x.tot > (conBudget ? bud.d.get(`${nome}|${sn}`) : undefined)! ? 'var(--neg)' : x.tot > 0.9 * (conBudget ? bud.d.get(`${nome}|${sn}`) : undefined)! ? '#ca8a04' : 'var(--pos)' }} /></div>}</summary>
                {[...x.items].sort((a, b) => b.data.localeCompare(a.data)).map((r, i) => (
                  <div className="it tap" key={i} onClick={() => apri(r.id)}><span>{r.descrizione}<small>{new Date(r.data).toLocaleDateString('it-IT')}</small></span>
                    <span className={r.tipo === 'rimborso' ? 'pos' : ''}>{r.tipo === 'rimborso' ? '+' : ''}{eur(r.importo)}</span></div>
                ))}
              </details>
            ))}
          </details>
        ))}
    </>
  )

  const delta = P.uscite > 0 ? ((T.uscite - P.uscite) / P.uscite) * 100 : null

  return (
    <>
      <div className="sel-mese">
        <button className="ico" onClick={() => setMese(sposta(mese, -1))} aria-label="Mese precedente">‹</button>
        <b>{nomeMese(mese)}</b>
        <button className="ico" onClick={() => setMese(sposta(mese, 1))} aria-label="Mese successivo">›</button>
      </div>
      <div className="kpi">
        <div><small>Uscite</small><b className="neg">{eur(T.uscite)}</b></div>
        <div><small>Entrate</small><b className="pos">{eur(T.entrate)}</b></div>
        <div><small>Saldo</small><b className={T.entrate - T.uscite >= 0 ? 'pos' : 'neg'}>{eur(T.entrate - T.uscite)}</b></div>
      </div>
      {delta !== null && <p className="msg" style={{ color: 'var(--mut)' }}>Uscite {delta >= 0 ? '+' : ''}{delta.toFixed(0)}% rispetto al mese precedente ({eur(P.uscite)})</p>}
      <label className="chk"><input type="checkbox" checked={straord} onChange={(e) => setStraord(e.target.checked)} />Includi le operazioni straordinarie</label>
      <Stato st={caric.st} riprova={caric.riprova} />
      <section className="card">
        <div className="line"><h2>Spese per categoria</h2><button className="sec" onClick={onBudget}>Budget</button></div>
        {T.cat.length === 0 && <p className="msg">Nessun movimento in questo mese.</p>}
        {albero(T.cat, max, true)}
      </section>
      <section className="card">
        <h2>Entrate per categoria</h2>
        {T.ent.length === 0 && <p className="msg">Nessuna entrata in questo mese.</p>}
        {albero(T.ent, maxE, false)}
      </section>
    </>
  )
}
