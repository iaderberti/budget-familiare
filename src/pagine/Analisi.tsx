import { useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Stato } from '../componenti/Comuni'
import { Cumulata } from '../componenti/Cumulata'
import { Ricorrenze } from '../componenti/Ricorrenze'
import { useCarica, useRighe } from '../lib/dati'
import { breve, eur, med, netto, nomeBreve, nomeMese, oggi, somma, sposta, ym } from '../lib/formato'
import { assi } from '../lib/grafici'
import { supabase } from '../lib/supabase'
import type { R } from '../lib/tipi'

export function Analisi({ versione, auto, apri }: { versione: number; auto: boolean; apri: (id: number) => void }) {
  const [aperta, setAperta] = useState<string | null>(null)
  const [apertaSub, setApertaSub] = useState<string | null>(null)
  const [via, setVia] = useState(false)
  const on = auto || via
  const [gestRic, setGestRic] = useState(false)
  const [nr, setNr] = useState(0)
  const [m, setM] = useState(oggi().slice(0, 7))
  const y = m.slice(0, 4)
  const c1 = useRighe(y, versione, on), c2 = useRighe(String(Number(y) - 1), versione, on)
  const rc = useCarica(async () => { const { data, error } = await supabase.from('ricorrenze').select('id,descrizione,giorno,importo').eq('attiva', true).order('giorno'); if (error) throw error; return (data ?? []) as { id: number; descrizione: string; giorno: number; importo: number | null }[] }, [], [nr, versione])
  const tutte = useMemo(() => [...c2.d, ...c1.d].filter((r) => !r.straordinaria), [c1.d, c2.d])
  const mese = (k: string) => tutte.filter((r) => ym(r.data) === k)
  const cur = mese(m), prev = mese(sposta(m, -1))
  const adesso = oggi()
  const corrente = m === adesso.slice(0, 7)

  const top = (() => {
    const c = new Map<string, number>()
    cur.filter((r) => r.tipo !== 'entrata').forEach((r) => c.set(r.sottocategoria, (c.get(r.sottocategoria) ?? 0) + netto(r)))
    return [...c.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([nome, v]) => ({ nome, v: Math.round(v) }))
  })()

  const serie = Array.from({ length: 12 }, (_, i) => {
    const k = sposta(m, i - 11), x = mese(k)
    const u = somma(x), e = x.filter((r) => r.tipo === 'entrata').reduce((a, r) => a + r.importo, 0)
    return { nome: nomeBreve(k), Uscite: Math.round(u), Entrate: Math.round(e), Tasso: e > 0 ? Math.round(((e - u) / e) * 100) : null }
  })
  const dati12 = serie.map((x, i) => ({ ...x, Media: Math.round(serie.slice(Math.max(0, i - 2), i + 1).reduce((a, z) => a + z.Uscite, 0) / Math.min(3, i + 1)) }))
  const e12 = serie.reduce((a, x) => a + x.Entrate, 0), u12 = serie.reduce((a, x) => a + x.Uscite, 0)

  const perCat = (x: R[]) => { const c = new Map<string, number>(); x.filter((r) => r.tipo !== 'entrata').forEach((r) => c.set(r.categoria, (c.get(r.categoria) ?? 0) + netto(r))); return c }
  const a = perCat(cur), b = perCat(prev)
  const conf = [...new Set([...a.keys(), ...b.keys()])].map((n) => ({ n, a: a.get(n) ?? 0, b: b.get(n) ?? 0 })).sort((p, q) => Math.abs(q.a - q.b) - Math.abs(p.a - p.b))


  const candidate = (() => {
    const gruppi = new Map<string, R[]>()
    for (let i = 1; i <= 12; i++) mese(sposta(m, -i)).filter((r) => r.tipo === 'uscita').forEach((r) => { const k = r.descrizione.trim().toLowerCase(); gruppi.set(k, [...(gruppi.get(k) ?? []), r]) })
    return [...gruppi.entries()].map(([k, rr]) => ({ k, rr, mesi: new Set(rr.map((r) => ym(r.data))).size }))
      .filter((g) => g.mesi >= 9 && g.rr.length / g.mesi <= 2.5)
      .map((g) => {
        const giorno = Math.round(med(g.rr.map((r) => +r.data.slice(8)))), imp = med(g.rr.map((r) => r.importo))
        const presente = cur.some((r) => r.tipo === 'uscita' && r.descrizione.trim().toLowerCase() === g.k)
        return { nome: g.rr[0].descrizione.trim(), giorno, imp, presente, ritardo: corrente && +adesso.slice(8) > giorno + 3 }
      }).sort((p, q) => p.giorno - q.giorno)
  })()
  const norm = (t: string) => t.trim().toLowerCase()
  const ric = rc.d.map((r) => {
    const presente = cur.some((x) => x.tipo === 'uscita' && norm(x.descrizione) === norm(r.descrizione))
    return { ...r, presente, ritardo: corrente && +adesso.slice(8) > r.giorno + 3 }
  })
  const mancano = ric.filter((r) => !r.presente && (!corrente || r.ritardo)), attese = ric.filter((r) => !r.presente && corrente && !r.ritardo)
  const nuoveCand = candidate.filter((c) => !rc.d.some((r) => norm(r.descrizione) === norm(c.nome)))
  if (!on) return <section className="card"><h2>Caricamento automatico disattivato</h2><p className="msg mut">Puoi riattivarlo dal menu.</p><button onClick={() => setVia(true)}>Carica i dati</button></section>
  return (
    <>
      <div className="sel-mese">
        <button className="ico" onClick={() => setM(sposta(m, -1))} aria-label="Mese precedente">‹</button><b>{nomeMese(m)}</b>
        <button className="ico" onClick={() => setM(sposta(m, 1))} aria-label="Mese successivo">›</button>
      </div>
      <Stato st={c1.st === 'errore' || c2.st === 'errore' ? 'errore' : c1.st} riprova={() => { c1.riprova(); c2.riprova() }} />
      <section className="card"><h2>Prime 10 voci · {nomeMese(m)}</h2>
        <div className="chart" style={{ height: Math.max(150, top.length * 30 + 16) }}><ResponsiveContainer width="100%" height="100%">
          <BarChart data={top} layout="vertical" margin={{ top: 0, right: 34, left: 0, bottom: 0 }}>
            <XAxis type="number" hide /><YAxis type="category" dataKey="nome" width={112} {...assi} /><Tooltip formatter={(v) => eur(Number(v))} />
            <Bar dataKey="v" fill="var(--pri)" radius={[0, 4, 4, 0]} label={{ position: 'right', fontSize: 10, fill: 'var(--mut)' }} /></BarChart></ResponsiveContainer></div></section>
      <section className="card"><h2>Ultimi 12 mesi</h2>
        <div className="chart" style={{ height: 250 }}><ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={dati12} margin={{ top: 8, right: 0, left: -8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--br)" /><XAxis dataKey="nome" {...assi} />
            <YAxis tickFormatter={(v) => `${breve(v)} €`} width={46} {...assi} /><YAxis yAxisId="p" orientation="right" tickFormatter={(v) => `${v}%`} width={38} {...assi} />
            <Tooltip /><Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey="Uscite" fill="var(--neg)" radius={[3, 3, 0, 0]} /><Bar dataKey="Entrate" fill="var(--pos)" radius={[3, 3, 0, 0]} />
            <Line dataKey="Media" name="Media mobile uscite" stroke="var(--tx)" strokeDasharray="4 3" dot={false} />
            <Line yAxisId="p" dataKey="Tasso" name="Risparmio %" stroke="var(--pri)" strokeWidth={2} connectNulls /></ComposedChart></ResponsiveContainer></div>
        <p className="msg">Tasso di risparmio sui 12 mesi: <b>{e12 > 0 ? `${Math.round(((e12 - u12) / e12) * 100)}%` : '—'}</b> <span className="mut">({eur(e12 - u12)} messi da parte). Escluse le operazioni straordinarie.</span></p></section>
      <Cumulata cur={cur} prev={prev} m={m} />
      <section className="card"><h2>Categorie rispetto al mese scorso</h2>
        {conf.map((c) => {
          const d = c.a - c.b, ap = aperta === c.n
          const perSub = (x: R[]) => { const mp = new Map<string, { tot: number; items: R[] }>(); x.filter((r) => r.categoria === c.n && r.tipo !== 'entrata').forEach((r) => { const e = mp.get(r.sottocategoria) ?? { tot: 0, items: [] }; e.tot += netto(r); e.items.push(r); mp.set(r.sottocategoria, e) }); return mp }
          const A = perSub(cur), B = perSub(prev)
          const nomiSub = [...new Set([...A.keys(), ...B.keys()])].sort((p, q) => ((B.get(q)?.tot ?? 0) + (A.get(q)?.tot ?? 0)) - ((B.get(p)?.tot ?? 0) + (A.get(p)?.tot ?? 0)))
          const colonna = (items: R[] | undefined) => (
            <div className="colm">
              {(!items || items.length === 0) && <p className="msg mut">Nessuna spesa.</p>}
              {(items ?? []).slice().sort((p, q) => q.data.localeCompare(p.data) || q.id - p.id).map((r) => (
                <div className="rg tap" key={r.id} onClick={() => apri(r.id)}>
                  <div className="rg-d"><span>{r.descrizione}</span><small>{new Date(r.data).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}</small></div>
                  <span className={r.tipo === 'rimborso' ? 'pos' : ''}>{r.tipo === 'rimborso' ? '+' : ''}{eur(r.importo)}</span>
                </div>))}
            </div>)
          return (
            <div key={c.n}>
              <div className="ricl lv1 tap" onClick={() => { setAperta(ap ? null : c.n); setApertaSub(null) }}><span>{ap ? '▾' : '▸'} {c.n}<small>{eur(c.a)} contro {eur(c.b)}</small></span>
                <b className={d > 0 ? 'neg' : 'pos'}>{d > 0 ? '+' : '−'}{eur(Math.abs(d))}</b></div>
              {ap && (
                <div className="dett">
                  <div className="due-col">
                    <div className="colm-t"><span>{nomeMese(m)}</span><b>{eur(c.a)}</b></div>
                    <div className="colm-t"><span>{nomeMese(sposta(m, -1))}</span><b>{eur(c.b)}</b></div>
                  </div>
                  {nomiSub.map((n) => {
                    const k = `${c.n}|${n}`, aS = apertaSub === k
                    return (
                      <div className="sub2" key={n}>
                        <div className="tap" onClick={() => setApertaSub(aS ? null : k)}>
                          <div className="sub2-h">{aS ? '▾' : '▸'} {n}</div>
                          <div className="due-col sub2-t"><b>{eur(A.get(n)?.tot ?? 0)}</b><b>{eur(B.get(n)?.tot ?? 0)}</b></div>
                        </div>
                        {aS && <div className="due-col sub2-m">{colonna(A.get(n)?.items)}{colonna(B.get(n)?.items)}</div>}
                      </div>)
                  })}
                </div>)}
            </div>) })}</section>
      <section className="card"><div className="line"><h2>Spese ricorrenti · {ric.length - mancano.length - attese.length} su {ric.length} registrate</h2><button className="sec" onClick={() => setGestRic(true)}>Gestisci</button></div>
        <Stato st={rc.st} riprova={rc.riprova} />
        {rc.st === 'ok' && ric.length === 0 && <p className="msg">Nessuna ricorrenza impostata: tocca Gestisci per sceglierle.</p>}
        {mancano.length === 0 && ric.length > 0 && attese.length === 0 && <p className="msg">Tutte le voci previste sono registrate.</p>}
        {mancano.map((r) => <div className="ricl" key={r.id}><span><b className="neg">Manca</b> · {r.descrizione}<small>prevista intorno al {r.giorno} del mese</small></span><span>{r.importo ? eur(r.importo) : ''}</span></div>)}
        {attese.length > 0 && <details><summary className="mut">In arrivo nei prossimi giorni ({attese.length})</summary>
          {attese.map((r) => <div className="ricl" key={r.id}><span>{r.descrizione}<small>attesa intorno al {r.giorno}</small></span><span>{r.importo ? eur(r.importo) : ''}</span></div>)}</details>}</section>
      {gestRic && <Ricorrenze lista={rc.d} candidate={nuoveCand} chiudi={() => setGestRic(false)} fatto={() => setNr((x) => x + 1)} />}
    </>
  )
}
