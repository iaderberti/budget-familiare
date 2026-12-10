import { useEffect, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Stato } from '../componenti/Comuni'
import { Cumulata } from '../componenti/Cumulata'
import { useBudget, useRighe } from '../lib/dati'
import { breve, colorCat, eur, netto, nomeMese, oggi, somma, sposta } from '../lib/formato'
import { assi } from '../lib/grafici'
import type { Tab } from '../lib/tipi'

export function Home({ versione, auto, m, setM, vai, apri }: { versione: number; auto: boolean; m: string; setM: (m: string) => void; vai: (t: Tab) => void; apri: (id: number) => void }) {
  const [via, setVia] = useState(false)
  const on = auto || via
  const [giorno, setGiorno] = useState(oggi())
  const [anno, setAnno] = useState(oggi().slice(0, 4))
  const [foglio, setFoglio] = useState<string | null>(null)
  const cm = useRighe(m.slice(0, 4), versione, on)
  const ca = useRighe(anno, versione, on)
  const cp = useRighe(String(Number(m.slice(0, 4)) - 1), versione, on)
  const bud = useBudget(versione)
  const rm = cm.d, ra = ca.d
  const [catSel, setCatSel] = useState<string | null>(null)
  useEffect(() => { setCatSel(null); setFoglio(null) }, [m])
  const mr = useMemo(() => rm.filter((r) => r.data.startsWith(m)), [rm, m])
  const okm = mr.filter((r) => !r.straordinaria)
  const uscite = somma(okm)
  const entrate = okm.filter((r) => r.tipo === 'entrata').reduce((a, r) => a + r.importo, 0)
  const [y, mo] = m.split('-').map(Number)
  const nG = new Date(y, mo, 0).getDate()
  const trascorsi = m === oggi().slice(0, 7) ? Number(oggi().slice(8)) : m > oggi().slice(0, 7) ? 0 : nG
  const perGiorno = Array.from({ length: nG }, (_, i) => ({ g: i + 1, v: somma(okm.filter((r) => Number(r.data.slice(8)) === i + 1)) }))
  const media = trascorsi > 0 ? uscite / trascorsi : 0
  const perMese = Array.from({ length: 12 }, (_, i) => {
    const k = `${anno}-${String(i + 1).padStart(2, '0')}`
    const x = ra.filter((r) => !r.straordinaria && r.data.startsWith(k))
    return { k, nome: new Date(2000, i, 1).toLocaleDateString('it-IT', { month: 'short' }), Uscite: somma(x), Entrate: x.filter((r) => r.tipo === 'entrata').reduce((a, r) => a + r.importo, 0) }
  })
  const pm = sposta(m, -1)
  const prevMese = [...cp.d, ...rm].filter((r) => !r.straordinaria && r.data.startsWith(pm))
  const cats = useMemo(() => {
    const c = new Map<string, number>()
    okm.filter((r) => r.tipo !== 'entrata').forEach((r) => c.set(r.categoria, (c.get(r.categoria) ?? 0) + netto(r)))
    return [...c.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([nome, v]) => ({ nome, v: Math.round(v * 100) / 100 }))
  }, [okm])
  const totCat = cats.reduce((a, c) => a + c.v, 0)
  const offset = (new Date(y, mo - 1, 1).getDay() + 6) % 7
  const conMov = new Set(mr.map((r) => r.data))
  const sel = (d: number) => `${m}-${String(d).padStart(2, '0')}`
  const giornoLungo = (d: string) => new Date(d).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })

  if (!on) return <section className="card"><h2>Caricamento automatico disattivato</h2><p className="msg mut">Puoi riattivarlo dal menu. Intanto puoi caricare i dati solo ora.</p><button onClick={() => setVia(true)}>Carica i dati</button></section>
  const avvisi = [...okm.filter((r) => r.tipo !== 'entrata').reduce((c, r) => c.set(`${r.categoria}|${r.sottocategoria}`, (c.get(`${r.categoria}|${r.sottocategoria}`) ?? 0) + netto(r)), new Map<string, number>()).entries()]
    .map(([k, tot]) => ({ k, nome: k.split('|')[1], tot, b: bud.d.get(k) ?? 0 })).filter((x) => x.b > 0 && x.tot >= 0.8 * x.b).sort((p, q) => q.tot / q.b - p.tot / p.b)
  return (
    <>
      <div className="sel-mese">
        <button className="ico" onClick={() => setM(sposta(m, -12))} aria-label="Anno precedente">«</button>
        <button className="ico" onClick={() => setM(sposta(m, -1))} aria-label="Mese precedente">‹</button>
        <b>{nomeMese(m)}</b>
        <button className="ico" onClick={() => setM(sposta(m, 1))} aria-label="Mese successivo">›</button>
        <button className="ico" onClick={() => setM(sposta(m, 12))} aria-label="Anno successivo">»</button>
      </div>
      <Stato st={cm.st === 'errore' ? 'errore' : ca.st === 'errore' ? 'errore' : cm.st} riprova={() => { cm.riprova(); ca.riprova() }} />
      <div className="kpi">
        <button onClick={() => vai('mese')}><small>Uscite</small><b className="neg">{eur(uscite)}</b></button>
        <button onClick={() => vai('mese')}><small>Entrate</small><b className="pos">{eur(entrate)}</b></button>
        <button onClick={() => vai('mese')}><small>Saldo</small><b className={entrate - uscite >= 0 ? 'pos' : 'neg'}>{eur(entrate - uscite)}</b></button>
      </div>
      {avvisi.length > 0 && <section className="card"><h2>Budget da tenere d'occhio</h2>
        {avvisi.map((x) => <div key={x.k} style={{ marginBottom: 8 }}><div className="line"><span>{x.nome}</span><b className={x.tot > x.b ? 'neg' : ''}>{eur(x.tot)} / {eur(x.b)} · {x.tot > x.b ? 'superato' : `${Math.round((x.tot / x.b) * 100)}%`}</b></div>
          <div className="pb"><i style={{ width: `${Math.min(100, (x.tot / x.b) * 100)}%`, background: x.tot > x.b ? 'var(--neg)' : '#ca8a04' }} /></div></div>)}</section>}
      <div className="griglia">
        <section className="card">
          <div className="sel-mese">
            <button className="ico" onClick={() => setM(sposta(m, -12))} aria-label="Anno precedente">«</button>
            <button className="ico" onClick={() => setM(sposta(m, -1))} aria-label="Mese precedente">‹</button>
            <b>{nomeMese(m)}</b>
            <button className="ico" onClick={() => setM(sposta(m, 1))} aria-label="Mese successivo">›</button>
            <button className="ico" onClick={() => setM(sposta(m, 12))} aria-label="Anno successivo">»</button>
          </div>
          <div className="cal">
            {['L', 'M', 'M', 'G', 'V', 'S', 'D'].map((d, i) => <span key={i} className="dn">{d}</span>)}
            {Array.from({ length: offset }, (_, i) => <span key={'v' + i} />)}
            {Array.from({ length: nG }, (_, i) => (
              <button key={i} className={'g' + (sel(i + 1) === giorno ? ' sel' : '') + (sel(i + 1) === oggi() ? ' oggi' : '')} onClick={() => setGiorno(sel(i + 1))}>
                {i + 1}{conMov.has(sel(i + 1)) && <i />}
              </button>
            ))}
          </div>
          <h2>{giornoLungo(giorno)}</h2>
          {mr.filter((r) => r.data === giorno).length === 0 && <p className="msg">Nessun movimento.</p>}
          {mr.filter((r) => r.data === giorno).map((r) => (
            <div className="mov tap" key={r.id} onClick={() => apri(r.id)}><div>{r.descrizione}<small>{r.categoria} › {r.sottocategoria}</small></div>
              <b className={r.tipo === 'uscita' ? 'neg' : 'pos'}>{r.tipo === 'uscita' ? '−' : '+'}{eur(r.importo)}</b></div>
          ))}
          {mr.some((r) => r.data === giorno) && (
            <p className="totgiorno">Totale uscite: <b className="neg">{eur(somma(mr.filter((r) => r.data === giorno)))}</b>
              {mr.some((r) => r.data === giorno && r.tipo === 'entrata') && <> · Entrate: <b className="pos">{eur(mr.filter((r) => r.data === giorno && r.tipo === 'entrata').reduce((a, r) => a + r.importo, 0))}</b></>}</p>
          )}
        </section>
        <div>
          <section className="card"><h2>Spese per categoria · {nomeMese(m)}</h2>
            {cats.length === 0 ? <p className="msg">Nessuna spesa in questo mese.</p> : (
              <div className="torta">
                <div className="ciambella"><ResponsiveContainer width="100%" height="100%"><PieChart>
                  <Pie data={cats} dataKey="v" nameKey="nome" innerRadius="58%" outerRadius="95%" paddingAngle={1} stroke="none" cursor="pointer" onClick={(_, i) => setCatSel(cats[i].nome)}>
                    {cats.map((c, i) => <Cell key={c.nome} fill={colorCat(i)} opacity={catSel && catSel !== c.nome ? 0.35 : 1} />)}</Pie>
                  <Tooltip formatter={(v) => eur(Number(v))} /></PieChart></ResponsiveContainer></div>
                <ul className="legenda">{cats.map((c, i) => (
                  <li key={c.nome} className="clic" onClick={() => setCatSel(c.nome)}><i style={{ background: colorCat(i) }} /><span>{c.nome}</span><b>{((c.v / totCat) * 100).toFixed(1).replace('.', ',')}%</b><span className="mut">{eur(c.v)}</span></li>))}</ul>
              </div>)}
          
            {catSel && (
              <div className="dett">
                <div className="line"><h2>{catSel} · {eur(cats.find((c) => c.nome === catSel)?.v ?? 0)}</h2><button className="ico" onClick={() => setCatSel(null)} aria-label="Chiudi dettaglio">✕</button></div>
                {okm.filter((r) => r.categoria === catSel && r.tipo !== 'entrata').sort((p, q) => q.data.localeCompare(p.data) || q.id - p.id).map((r) => (
                  <div className="mov tap" key={r.id} onClick={() => apri(r.id)}><div>{r.descrizione}<small>{new Date(r.data).toLocaleDateString('it-IT')} · {r.sottocategoria}</small></div>
                    <b className={r.tipo === 'rimborso' ? 'pos' : ''}>{r.tipo === 'rimborso' ? '+' : ''}{eur(r.importo)}</b></div>
                ))}
              </div>
            )}
          </section>
          <section className="card"><h2>Uscite per giorno · {nomeMese(m)}</h2>
            <div className="chart"><ResponsiveContainer width="100%" height="100%">
              <BarChart data={perGiorno} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--br)" />
                <XAxis dataKey="g" interval={0} tickFormatter={(g) => (g === 1 || g % 5 === 0 ? String(g) : '')} {...assi} />
                <YAxis tickFormatter={(v) => `${breve(v)} €`} width={48} {...assi} />
                {media > 0 && <ReferenceLine y={media} stroke="var(--neg)" strokeDasharray="5 4" label={{ value: `media ${eur(media)}`, position: 'insideTopRight', fontSize: 10, fill: 'var(--neg)' }} />}
                <Bar dataKey="v" radius={[3, 3, 0, 0]} cursor="pointer" onClick={(_, i) => { setGiorno(sel(i + 1)); setFoglio(sel(i + 1)) }}>
                  {perGiorno.map((d) => <Cell key={d.g} fill="var(--pri)" opacity={foglio && foglio !== sel(d.g) ? 0.4 : 1} />)}
                </Bar>
              </BarChart></ResponsiveContainer></div>
            {foglio && (
              <div className="dett">
                <div className="line"><h2>{giornoLungo(foglio)} · {eur(somma(mr.filter((r) => r.data === foglio && !r.straordinaria)))}</h2><button className="ico" onClick={() => setFoglio(null)} aria-label="Chiudi dettaglio">✕</button></div>
                {mr.filter((r) => r.data === foglio).length === 0 && <p className="msg">Nessun movimento.</p>}
                {mr.filter((r) => r.data === foglio).map((r) => (
                  <div className="mov tap" key={r.id} onClick={() => apri(r.id)}><div>{r.descrizione}<small>{r.categoria} › {r.sottocategoria}</small></div>
                    <b className={r.tipo === 'uscita' ? 'neg' : 'pos'}>{r.tipo === 'uscita' ? '−' : '+'}{eur(r.importo)}</b></div>
                ))}
              </div>
            )}
            <p className="msg mut">Tocca una barra per vedere i movimenti del giorno. Escluse le operazioni straordinarie.</p></section>
          <Cumulata cur={okm} prev={prevMese} m={m} />
          <section className="card">
            <div className="sel-mese"><button className="ico" onClick={() => setAnno(String(Number(anno) - 1))} aria-label="Anno precedente">‹</button><b>Anno {anno}</b>
              <button className="ico" onClick={() => setAnno(String(Number(anno) + 1))} aria-label="Anno successivo">›</button></div>
            <div className="chart"><ResponsiveContainer width="100%" height="100%">
              <BarChart data={perMese} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--br)" />
                <XAxis dataKey="nome" {...assi} /><YAxis tickFormatter={(v) => `${breve(v)} €`} width={48} {...assi} />
                <Tooltip formatter={(v) => eur(Number(v))} />
                <Bar dataKey="Uscite" fill="var(--neg)" radius={[3, 3, 0, 0]} cursor="pointer" onClick={(_, i) => setM(perMese[i].k)} />
                <Bar dataKey="Entrate" fill="var(--pos)" radius={[3, 3, 0, 0]} cursor="pointer" onClick={(_, i) => setM(perMese[i].k)} />
              </BarChart></ResponsiveContainer></div>
            <p className="msg mut">Tocca un mese per aprirlo qui sopra. Escluse le operazioni straordinarie.</p></section>
        </div>
      </div>
    </>
  )
}
