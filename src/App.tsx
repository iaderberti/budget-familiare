import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createClient, type Session } from '@supabase/supabase-js'
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL as string,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string,
)

type Tipo = 'uscita' | 'entrata' | 'rimborso'
type Sub = { id: number; nome: string; cat: string; tipo: 'uscita' | 'entrata'; ordC: number; ordS: number }
type Riga = { data: string; descrizione: string; categoria: string; sottocategoria: string; importo: number; tipo: Tipo; straordinaria: boolean }

const eur = (n: number) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(n)
const oggi = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
const sposta = (m: string, d: number) => {
  const [y, mo] = m.split('-').map(Number)
  const dt = new Date(y, mo - 1 + d, 1)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`
}
const nomeMese = (m: string) => {
  const [y, mo] = m.split('-').map(Number)
  return new Date(y, mo - 1, 1).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })
}

function useCarica<T>(fn: () => Promise<T>, init: T, dep: unknown[]) {
  const [d, setD] = useState<T>(init)
  const [st, setSt] = useState<'carico' | 'ok' | 'errore'>('carico')
  const [n, setN] = useState(0)
  useEffect(() => {
    let vivo = true
    setSt('carico')
    fn().then((x) => { if (vivo) { setD(x); setSt('ok') } }).catch(() => { if (vivo) setSt('errore') })
    return () => { vivo = false }
  }, [...dep, n])
  return { d, st, riprova: () => setN((x) => x + 1) }
}
function Stato({ st, riprova }: { st: string; riprova: () => void }) {
  if (st === 'carico') return <p className="msg mut">Caricamento…</p>
  if (st === 'errore') return <p className="msg err">Impossibile caricare i dati. <button className="sec" onClick={riprova}>Riprova</button></p>
  return null
}

function Login() {
  const [email, setEmail] = useState('')
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const entra = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr('')
    const { error } = await supabase.auth.signInWithPassword({ email, password: pw })
    if (error) setErr('Email o password non corrette')
  }
  return (
    <form className="card login" onSubmit={entra}>
      <h1>Budget familiare</h1>
      <label>Email</label>
      <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
      <label>Password</label>
      <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" required />
      <button>Entra</button>
      {err && <p className="msg err">{err}</p>}
    </form>
  )
}

function Aggiungi({ subs, onSaved }: { subs: Sub[]; onSaved: () => void }) {
  const [desc, setDesc] = useState('')
  const [imp, setImp] = useState('')
  const [data, setData] = useState(oggi())
  const [tipo, setTipo] = useState<Tipo>('uscita')
  const [sub, setSub] = useState('')
  const [straord, setStraord] = useState(false)
  const [hint, setHint] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [forza, setForza] = useState(false)
  const [ultimo, setUltimo] = useState<number | null>(null)
  useEffect(() => setForza(false), [desc, imp, data])
  const manuale = useRef(false)
  const [freq, setFreq] = useState<string[]>([])
  useEffect(() => {
    supabase.from('movimenti').select('descrizione').order('data', { ascending: false }).limit(500).then(({ data }) => {
      const c = new Map<string, { n: string; k: number }>()
      ;(data ?? []).forEach((r: { descrizione: string }) => { const k = r.descrizione.trim().toLowerCase(); const x = c.get(k) ?? { n: r.descrizione.trim(), k: 0 }; x.k++; c.set(k, x) })
      setFreq([...c.values()].sort((a, b) => b.k - a.k).slice(0, 8).map((x) => x.n))
    })
  }, [])
  const classe = tipo === 'entrata' ? 'entrata' : 'uscita'
  const gruppi = useMemo(() => {
    const m = new Map<string, Sub[]>()
    subs.filter((s) => s.tipo === classe).forEach((s) => m.set(s.cat, [...(m.get(s.cat) ?? []), s]))
    return [...m.entries()]
  }, [subs, classe])

  // Suggerisce la sottocategoria dall'ultimo movimento con la stessa descrizione
  useEffect(() => {
    if (!desc.trim()) { setHint(''); return }
    const t = setTimeout(async () => {
      const { data: r } = await supabase.rpc('suggerisci_sottocategoria', { p_descrizione: desc, p_tipo: classe })
      const x = r?.[0]
      if (x) {
        setHint(`Di solito: ${x.categoria} › ${x.sottocategoria}`)
        if (!manuale.current) setSub(String(x.sottocategoria_id))
      } else {
        setHint('Descrizione nuova: scegli la sottocategoria')
        if (!manuale.current) setSub('')
      }
    }, 350)
    return () => clearTimeout(t)
  }, [desc, classe])

  const annulla = async () => {
    await supabase.from('movimenti').delete().eq('id', ultimo)
    setUltimo(null); setMsg('Inserimento annullato'); onSaved()
  }
  const salva = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg('')
    const n = parseFloat(imp.replace(',', '.'))
    const s = subs.find((x) => x.id === Number(sub) && x.tipo === classe)
    if (!desc.trim() || !(n > 0) || !s) { setMsg('Compila descrizione, importo e sottocategoria'); return }
    setBusy(true); setUltimo(null)
    const importo = Math.round(n * 100) / 100
    if (!forza) {
      const { count } = await supabase.from('movimenti').select('id', { count: 'exact', head: true }).eq('data', data).eq('importo', importo).eq('descrizione', desc.trim())
      if ((count ?? 0) > 0) { setBusy(false); setForza(true); setMsg('Attenzione: esiste già un movimento identico in questa data. Tocca Salva di nuovo per confermare.'); return }
    }
    const { data: ins, error } = await supabase.from('movimenti').insert({
      data, descrizione: desc.trim(), sottocategoria_id: s.id, importo, tipo, straordinaria: straord,
    }).select('id').single()
    setBusy(false)
    if (error) { setMsg('Errore: ' + error.message); return }
    setUltimo(ins.id)
    setMsg(`Salvato: ${desc.trim()} ${eur(n)} · ${s.cat} › ${s.nome}`)
    setDesc(''); setImp(''); setSub(''); setHint(''); setStraord(false); manuale.current = false
    onSaved()
  }

  return (
    <form className="card" onSubmit={salva}>
      <h1>Nuovo movimento</h1>
      <label>Descrizione</label>
      <input value={desc} onChange={(e) => { setDesc(e.target.value); manuale.current = false }} placeholder="Es. Conad" autoCapitalize="sentences" />
      {!desc && freq.length > 0 && <div className="chips">{freq.map((f) => <button type="button" className="chip" key={f} onClick={() => { setDesc(f); manuale.current = false }}>{f}</button>)}</div>}
      {hint && <div className="hint">{hint}</div>}
      <div className="row">
        <div><label>Importo (€)</label><input value={imp} onChange={(e) => setImp(e.target.value)} inputMode="decimal" placeholder="0,00" /></div>
        <div><label>Data</label><input type="date" value={data} onChange={(e) => setData(e.target.value)} /></div>
      </div>
      <label>Tipo</label>
      <select value={tipo} onChange={(e) => { setTipo(e.target.value as Tipo); manuale.current = false; setSub('') }}>
        <option value="uscita">Uscita</option><option value="entrata">Entrata</option><option value="rimborso">Rimborso</option>
      </select>
      <label>Categoria › sottocategoria</label>
      <select value={sub} onChange={(e) => { setSub(e.target.value); manuale.current = true }}>
        <option value="">Scegli…</option>
        {gruppi.map(([cat, ss]) => (
          <optgroup key={cat} label={cat}>{ss.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</optgroup>
        ))}
      </select>
      <label className="chk"><input type="checkbox" checked={straord} onChange={(e) => setStraord(e.target.checked)} />Straordinaria (esclusa da grafici e medie)</label>
      <button disabled={busy}>{busy ? 'Salvo…' : 'Salva'}</button>
      {msg && <p className={'msg' + (/^(Errore|Compila|Attenzione)/.test(msg) ? ' err' : '')}>{msg}{ultimo && <button type="button" className="sec" style={{ marginLeft: 10 }} onClick={annulla}>Annulla</button>}</p>}
    </form>
  )
}

function Mese({ versione, onBudget }: { versione: number; onBudget: () => void }) {
  const [mese, setMese] = useState(oggi().slice(0, 7))
  const [righe, setRighe] = useState<Riga[]>([])
  const [prec, setPrec] = useState<Riga[]>([])
  const [straord, setStraord] = useState(false)
  const carica = async (m: string) => {
    const { data, error } = await supabase.from('v_movimenti')
      .select('data,descrizione,categoria,sottocategoria,importo,tipo,straordinaria')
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
    return { uscite, entrate, cat: [...cat.entries()].sort((a, b) => b[1].tot - a[1].tot) }
  }
  const T = useMemo(() => calcola(righe), [righe, straord])
  const P = useMemo(() => calcola(prec), [prec, straord])
  const max = Math.max(1, ...T.cat.map(([, c]) => c.tot))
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
        {T.cat.map(([nome, c]) => (
          <details key={nome}>
            <summary><div className="line"><span>{nome}</span><b>{eur(c.tot)}</b></div><div className="bar" style={{ width: `${Math.max(2, (c.tot / max) * 100)}%` }} /></summary>
            {[...c.subs.entries()].sort((a, b) => b[1].tot - a[1].tot).map(([sn, x]) => (
              <details className="sd" key={sn}>
                <summary><div className="sub"><span>{sn}</span><span>{eur(x.tot)}{bud.d.get(`${nome}|${sn}`) ? ` / ${eur(bud.d.get(`${nome}|${sn}`)!)}` : ''}</span></div>
                  {bud.d.get(`${nome}|${sn}`) && <div className="pb"><i style={{ width: `${Math.min(100, (x.tot / bud.d.get(`${nome}|${sn}`)!) * 100)}%`, background: x.tot > bud.d.get(`${nome}|${sn}`)! ? 'var(--neg)' : x.tot > 0.9 * bud.d.get(`${nome}|${sn}`)! ? '#ca8a04' : 'var(--pos)' }} /></div>}</summary>
                {[...x.items].sort((a, b) => b.data.localeCompare(a.data)).map((r, i) => (
                  <div className="it" key={i}><span>{r.descrizione}<small>{new Date(r.data).toLocaleDateString('it-IT')}</small></span>
                    <span className={r.tipo === 'rimborso' ? 'pos' : ''}>{r.tipo === 'rimborso' ? '+' : ''}{eur(r.importo)}</span></div>
                ))}
              </details>
            ))}
          </details>
        ))}
      </section>
    </>
  )
}

type Tab = 'home' | 'nuovo' | 'mese' | 'analisi' | 'movimenti'
type Mov = { id: number; data: string; descrizione: string; importo: number; tipo: Tipo; straordinaria: boolean; sottocategoria_id: number; sottocategorie: { nome: string; categorie: { nome: string } } }
type R = { id: number; data: string; descrizione: string; categoria: string; sottocategoria: string; importo: number; tipo: Tipo; straordinaria: boolean }
type Conferma = { titolo: string; testo: string; ok: string; azione: () => void }

function Dialogo({ c, chiudi }: { c: Conferma | null; chiudi: () => void }) {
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

const gruppiDi = (subs: Sub[], classe: string) => {
  const m = new Map<string, Sub[]>()
  subs.filter((x) => x.tipo === classe).forEach((x) => m.set(x.cat, [...(m.get(x.cat) ?? []), x]))
  return [...m.entries()]
}

function Modifica({ m, subs, chiudi, fatto }: { m: Mov; subs: Sub[]; chiudi: () => void; fatto: () => void }) {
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
        <h2>Modifica movimento</h2>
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

function Ultimi({ versione, onChange, subs }: { versione: number; onChange: () => void; subs: Sub[] }) {
  const [q, setQ] = useState(''), [qd, setQd] = useState('')
  const [da, setDa] = useState(''), [a, setA] = useState(''), [cat, setCat] = useState(''), [tp, setTp] = useState('')
  const [mod, setMod] = useState<Mov | null>(null)
  useEffect(() => { const t = setTimeout(() => setQd(q), 300); return () => clearTimeout(t) }, [q])
  const { d: movs, st, riprova } = useCarica<Mov[]>(async () => {
    let r = supabase.from('movimenti').select('id,data,descrizione,importo,tipo,straordinaria,sottocategoria_id,sottocategorie(nome,categorie(nome))')
      .order('data', { ascending: false }).order('id', { ascending: false }).limit(100)
    if (qd.trim()) r = r.ilike('descrizione', `%${qd.trim()}%`)
    if (da) r = r.gte('data', da)
    if (a) r = r.lte('data', a)
    if (tp) r = r.eq('tipo', tp)
    if (cat) r = r.in('sottocategoria_id', subs.filter((x) => x.cat === cat).map((x) => x.id))
    const { data, error } = await r
    if (error) throw error
    return (data ?? []) as unknown as Mov[]
  }, [], [versione, qd, da, a, cat, tp, subs.length])
  return (
    <section className="card">
      <h1>Movimenti</h1>
      <input type="search" placeholder="Cerca per descrizione…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="row filtri">
        <input type="date" value={da} onChange={(e) => setDa(e.target.value)} aria-label="Dal" />
        <input type="date" value={a} onChange={(e) => setA(e.target.value)} aria-label="Al" />
      </div>
      <div className="row filtri">
        <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoria"><option value="">Tutte le categorie</option>{[...new Set(subs.map((x) => x.cat))].map((c) => <option key={c}>{c}</option>)}</select>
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

function Budget({ subs, chiudi, fatto }: { subs: Sub[]; chiudi: () => void; fatto: () => void }) {
  const { d, st, riprova } = useCarica(async () => {
    const [b, m] = await Promise.all([supabase.from('sottocategorie').select('id,budget_mensile'), supabase.rpc('media_mensile_sottocategorie')])
    if (b.error || m.error) throw new Error('errore')
    return { b: new Map((b.data as { id: number; budget_mensile: number | null }[]).map((x) => [x.id, x.budget_mensile])), m: new Map((m.data as { sottocategoria_id: number; media: number }[]).map((x) => [x.sottocategoria_id, Number(x.media)])) }
  }, { b: new Map<number, number | null>(), m: new Map<number, number>() }, [])
  const [val, setVal] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState(false)
  const salva = async () => {
    setBusy(true)
    await Promise.all(Object.entries(val).map(([id, v]) => supabase.from('sottocategorie').update({ budget_mensile: v.trim() === '' ? null : parseFloat(v.replace(',', '.')) }).eq('id', Number(id))))
    setBusy(false); fatto()
  }
  return (
    <div className="velo" onClick={chiudi}>
      <div className="dialogo foglio" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="line"><h2>Budget mensile</h2><button className="ico" onClick={chiudi} aria-label="Chiudi">✕</button></div>
        <p className="mut">Lascia vuoto dove non vuoi un budget. In grigio la media mensile degli ultimi 12 mesi, come suggerimento.</p>
        <Stato st={st} riprova={riprova} />
        {st === 'ok' && gruppiDi(subs, 'uscita').map(([c, ss]) => (
          <div key={c}><h2>{c}</h2>{ss.map((x) => (
            <div className="bud" key={x.id}><span>{x.nome}</span>
              <input inputMode="decimal" placeholder={d.m.get(x.id) ? String(d.m.get(x.id)) : '—'} defaultValue={d.b.get(x.id) ?? ''} onChange={(e) => setVal({ ...val, [x.id]: e.target.value })} aria-label={`Budget ${x.nome}`} /></div>))}</div>))}
        <button disabled={busy || Object.keys(val).length === 0} onClick={salva}>{busy ? 'Salvo…' : 'Salva budget'}</button>
      </div>
    </div>
  )
}

async function esportaCsv() {
  const out: Record<string, unknown>[] = []
  for (let p = 0; ; p++) {
    const { data, error } = await supabase.from('v_movimenti').select('data,descrizione,categoria,sottocategoria,importo,tipo,straordinaria').order('data').order('id').range(p * 1000, p * 1000 + 999)
    if (error) throw error
    out.push(...(data as Record<string, unknown>[]))
    if (data.length < 1000) break
  }
  const q = (x: unknown) => `"${String(x).replace(/"/g, '""')}"`
  const righe = ['data;descrizione;categoria;sottocategoria;importo;tipo;straordinaria', ...out.map((r) => [r.data, q(r.descrizione), q(r.categoria), q(r.sottocategoria), String(r.importo).replace('.', ','), r.tipo, r.straordinaria].join(';'))]
  const u = URL.createObjectURL(new Blob(['\ufeff' + righe.join('\n')], { type: 'text/csv;charset=utf-8' }))
  const l = document.createElement('a'); l.href = u; l.download = `movimenti-${oggi()}.csv`; l.click(); URL.revokeObjectURL(u)
  return out.length
}

const netto = (r: { importo: number; tipo: Tipo }) => (r.tipo === 'uscita' ? r.importo : r.tipo === 'rimborso' ? -r.importo : 0)
const somma = (x: R[]) => Math.round(x.reduce((a, r) => a + netto(r), 0) * 100) / 100
const breve = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace('.', ',').replace(',0', '')}k` : String(Math.round(n)))
const colorCat = (i: number) => `hsl(${(i * 137.5) % 360} 58% 50%)`
const assi = { tick: { fontSize: 11, fill: 'var(--mut)' }, axisLine: false, tickLine: false } as const

async function righeAnno(anno: string) {
  const out: R[] = []
  for (let p = 0; ; p++) {
    const { data, error } = await supabase.from('v_movimenti').select('id,data,descrizione,categoria,sottocategoria,importo,tipo,straordinaria')
      .gte('data', `${anno}-01-01`).lt('data', `${Number(anno) + 1}-01-01`).order('data').order('id').range(p * 1000, p * 1000 + 999)
    if (error) throw error
    out.push(...((data ?? []) as R[]))
    if ((data?.length ?? 0) < 1000) break
  }
  return out
}
function useRighe(anno: string, v: number) { return useCarica<R[]>(() => righeAnno(anno), [], [anno, v]) }

function Foglio({ titolo, righe, chiudi }: { titolo: string; righe: R[]; chiudi: () => void }) {
  return (
    <div className="velo" onClick={chiudi}>
      <div className="dialogo foglio" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="line"><h2>{titolo}</h2><button className="ico" onClick={chiudi} aria-label="Chiudi">✕</button></div>
        <p><b>Totale uscite nette: {eur(somma(righe))}</b></p>
        {righe.length === 0 && <p>Nessun movimento.</p>}
        {righe.map((r) => (
          <div className="mov" key={r.id}><div>{r.descrizione}<small>{r.categoria} › {r.sottocategoria}</small></div>
            <b className={r.tipo === 'uscita' ? 'neg' : 'pos'}>{r.tipo === 'uscita' ? '−' : '+'}{eur(r.importo)}</b></div>
        ))}
      </div>
    </div>
  )
}

function Home({ versione }: { versione: number }) {
  const [m, setM] = useState(oggi().slice(0, 7))
  const [giorno, setGiorno] = useState(oggi())
  const [anno, setAnno] = useState(oggi().slice(0, 4))
  const [foglio, setFoglio] = useState<string | null>(null)
  const cm = useRighe(m.slice(0, 4), versione)
  const ca = useRighe(anno, versione)
  const rm = cm.d, ra = ca.d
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
        <div><small>Uscite</small><b className="neg">{eur(uscite)}</b></div>
        <div><small>Entrate</small><b className="pos">{eur(entrate)}</b></div>
        <div><small>Saldo</small><b className={entrate - uscite >= 0 ? 'pos' : 'neg'}>{eur(entrate - uscite)}</b></div>
      </div>
      <div className="griglia">
        <section className="card">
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
            <div className="mov" key={r.id}><div>{r.descrizione}<small>{r.categoria} › {r.sottocategoria}</small></div>
              <b className={r.tipo === 'uscita' ? 'neg' : 'pos'}>{r.tipo === 'uscita' ? '−' : '+'}{eur(r.importo)}</b></div>
          ))}
        </section>
        <div>
          <section className="card"><h2>Uscite per giorno · {nomeMese(m)}</h2>
            <div className="chart"><ResponsiveContainer width="100%" height="100%">
              <BarChart data={perGiorno} margin={{ top: 8, right: 4, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--br)" />
                <XAxis dataKey="g" interval={0} tickFormatter={(g) => (g === 1 || g % 5 === 0 ? String(g) : '')} {...assi} />
                <YAxis tickFormatter={(v) => `${breve(v)} €`} width={48} {...assi} />
                {media > 0 && <ReferenceLine y={media} stroke="var(--neg)" strokeDasharray="5 4" label={{ value: `media ${eur(media)}`, position: 'insideTopRight', fontSize: 10, fill: 'var(--neg)' }} />}
                <Bar dataKey="v" radius={[3, 3, 0, 0]} cursor="pointer" onClick={(_, i) => { setGiorno(sel(i + 1)); setFoglio(sel(i + 1)) }}>
                  {perGiorno.map((d) => <Cell key={d.g} fill="var(--pri)" />)}
                </Bar>
              </BarChart></ResponsiveContainer></div>
            <p className="msg mut">Tocca una barra per vedere i movimenti del giorno. Escluse le operazioni straordinarie.</p></section>
          <section className="card"><h2>Spese per categoria · {nomeMese(m)}</h2>
            {cats.length === 0 ? <p className="msg">Nessuna spesa in questo mese.</p> : (
              <div className="torta">
                <div className="ciambella"><ResponsiveContainer width="100%" height="100%"><PieChart>
                  <Pie data={cats} dataKey="v" nameKey="nome" innerRadius="58%" outerRadius="95%" paddingAngle={1} stroke="none">
                    {cats.map((c, i) => <Cell key={c.nome} fill={colorCat(i)} />)}</Pie>
                  <Tooltip formatter={(v) => eur(Number(v))} /></PieChart></ResponsiveContainer></div>
                <ul className="legenda">{cats.map((c, i) => (
                  <li key={c.nome}><i style={{ background: colorCat(i) }} /><span>{c.nome}</span><b>{((c.v / totCat) * 100).toFixed(1).replace('.', ',')}%</b><span className="mut">{eur(c.v)}</span></li>))}</ul>
              </div>)}
          </section>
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
      {foglio && <Foglio titolo={giornoLungo(foglio)} righe={mr.filter((r) => r.data === foglio)} chiudi={() => setFoglio(null)} />}
    </>
  )
}

const ym = (d: string) => d.slice(0, 7)
const med = (a: number[]) => { const x = [...a].sort((p, q) => p - q); return x.length ? x[Math.floor(x.length / 2)] : 0 }
const nomeBreve = (k: string) => new Date(+k.slice(0, 4), +k.slice(5) - 1, 1).toLocaleDateString('it-IT', { month: 'short' })

function Analisi({ versione }: { versione: number }) {
  const [m, setM] = useState(oggi().slice(0, 7))
  const y = m.slice(0, 4)
  const c1 = useRighe(y, versione), c2 = useRighe(String(Number(y) - 1), versione)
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

  const nG = new Date(+y, +m.slice(5), 0).getDate(), nP = new Date(+sposta(m, -1).slice(0, 4), +sposta(m, -1).slice(5), 0).getDate()
  const cum = (x: R[], n: number, fino: number) => { let t = 0; return Array.from({ length: n }, (_, i) => { t += somma(x.filter((r) => +r.data.slice(8) === i + 1)); return i + 1 > fino ? null : Math.round(t) }) }
  const cA = cum(cur, 31, corrente ? +adesso.slice(8) : nG), cB = cum(prev, 31, nP)
  const dCum = Array.from({ length: Math.max(nG, nP) }, (_, i) => ({ g: i + 1, 'Questo mese': cA[i], 'Mese scorso': cB[i] }))

  const ric = (() => {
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
  const mancano = ric.filter((r) => !r.presente && (!corrente || r.ritardo)), attese = ric.filter((r) => !r.presente && corrente && !r.ritardo)

  return (
    <>
      <div className="sel-mese">
        <button className="ico" onClick={() => setM(sposta(m, -1))} aria-label="Mese precedente">‹</button><b>{nomeMese(m)}</b>
        <button className="ico" onClick={() => setM(sposta(m, 1))} aria-label="Mese successivo">›</button>
      </div>
      <Stato st={c1.st === 'errore' || c2.st === 'errore' ? 'errore' : c1.st} riprova={() => { c1.riprova(); c2.riprova() }} />
      <section className="card"><h2>Spese ricorrenti · {ric.length - mancano.length - attese.length} su {ric.length} registrate</h2>
        {mancano.length === 0 && attese.length === 0 && <p className="msg">Tutte le voci abituali sono registrate.</p>}
        {mancano.map((r) => <div className="ricl" key={r.nome}><span><b className="neg">Manca</b> · {r.nome}<small>di solito intorno al {r.giorno} del mese</small></span><span>{eur(r.imp)}</span></div>)}
        {attese.length > 0 && <details><summary className="mut">In arrivo nei prossimi giorni ({attese.length})</summary>
          {attese.map((r) => <div className="ricl" key={r.nome}><span>{r.nome}<small>atteso intorno al {r.giorno}</small></span><span>{eur(r.imp)}</span></div>)}</details>}
        <p className="msg mut">Voci presenti quasi ogni mese negli ultimi 12 mesi (stima basata sulle abitudini passate).</p></section>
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
      <section className="card"><h2>Categorie rispetto al mese scorso</h2>
        {conf.map((c) => { const d = c.a - c.b; return (
          <div className="ricl" key={c.n}><span>{c.n}<small>{eur(c.a)} contro {eur(c.b)}</small></span>
            <b className={d > 0 ? 'neg' : 'pos'}>{d > 0 ? '+' : '−'}{eur(Math.abs(d))}</b></div>) })}</section>
      <section className="card"><h2>Spesa cumulata: questo mese e il precedente</h2>
        <div className="chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={dCum} margin={{ top: 8, right: 6, left: -8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--br)" /><XAxis dataKey="g" interval={4} {...assi} />
          <YAxis tickFormatter={(v) => `${breve(v)} €`} width={46} {...assi} /><Tooltip /><Legend wrapperStyle={{ fontSize: 11 }} />
          <Line dataKey="Questo mese" stroke="var(--pri)" strokeWidth={2.5} dot={false} /><Line dataKey="Mese scorso" stroke="var(--mut)" strokeDasharray="4 3" dot={false} /></LineChart></ResponsiveContainer></div></section>
    </>
  )
}

type Tema = { colore: string; modo: 'auto' | 'chiaro' | 'scuro' }
const COLORI = ['#0f766e', '#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#16a34a']
const luce = (h: string) => {
  const n = parseInt(h.slice(1), 16), f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255)
}
function leggiTema(): Tema {
  try { return { colore: '#0f766e', modo: 'auto', ...JSON.parse(localStorage.getItem('tema') ?? '{}') } } catch { return { colore: '#0f766e', modo: 'auto' } }
}

function Menu({ tema, setTema, chiudi, esci, budget }: { tema: Tema; setTema: (t: Tema) => void; chiudi: () => void; esci: () => void; budget: () => void }) {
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
        <button className="sec esci" style={{ marginTop: 0 }} onClick={budget}>Budget mensile…</button>
        <button className="sec esci" onClick={async () => { setExp('Preparo il file…'); try { setExp(`Scaricati ${await esportaCsv()} movimenti`) } catch { setExp('Esportazione non riuscita') } }}>Esporta movimenti (CSV)</button>
        {exp && <p className="msg mut">{exp}</p>}
        <button className="sec esci" onClick={esci}>Esci dall'account…</button>
      </div>
    </div>
  )
}

const TABS: [Tab, string, string][] = [
  ['home', 'Home', 'M3 11l9-8 9 8v10h-6v-6H9v6H3z'], ['nuovo', 'Nuovo', 'M12 5v14M5 12h14'],
  ['mese', 'Mese', 'M4 20V10m6 10V4m6 16v-7m4 7H2'], ['analisi', 'Analisi', 'M3 17l6-6 4 4 8-8'], ['movimenti', 'Movimenti', 'M4 6h16M4 12h16M4 18h10'],
]
const leggi = (): Tab => { const h = location.hash.replace('#/', '') as Tab; return TABS.some((t) => t[0] === h) ? h : 'home' }

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [tab, setTab] = useState<Tab>(leggi())
  const [subs, setSubs] = useState<Sub[]>([])
  const [v, setV] = useState(0)
  const [tema, setTema] = useState<Tema>(leggiTema)
  const [menu, setMenu] = useState(false)
  const [conf, setConf] = useState<Conferma | null>(null)
  const [budget, setBudget] = useState(false)
  const vai = (t: Tab) => { location.hash = '/' + t }
  const icona = (d: string): ReactNode => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>

  useEffect(() => {
    const r = document.documentElement
    r.style.setProperty('--pri', tema.colore)
    r.style.setProperty('--on', luce(tema.colore) > 0.35 ? '#10201d' : '#ffffff')
    if (tema.modo === 'auto') r.removeAttribute('data-tema'); else r.setAttribute('data-tema', tema.modo)
    localStorage.setItem('tema', JSON.stringify(tema))
  }, [tema])

  useEffect(() => {
    const h = () => setTab(leggi())
    window.addEventListener('hashchange', h)
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => { window.removeEventListener('hashchange', h); data.subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    if (!session) return
    supabase.from('sottocategorie').select('id,nome,ordine,categorie(nome,tipo,ordine)').eq('attiva', true)
      .then(({ data }) => {
        const rows = (data ?? []) as unknown as { id: number; nome: string; ordine: number; categorie: { nome: string; tipo: 'uscita' | 'entrata'; ordine: number } }[]
        setSubs(rows.map((r) => ({ id: r.id, nome: r.nome, cat: r.categorie.nome, tipo: r.categorie.tipo, ordC: r.categorie.ordine, ordS: r.ordine }))
          .sort((a, b) => a.ordC - b.ordC || a.ordS - b.ordS))
      })
  }, [session])

  if (session === undefined) return <main />
  if (!session) return <main><Login /></main>
  const agg = () => setV((x) => x + 1)
  const chiediEsci = () => { setMenu(false); setConf({ titolo: 'Uscire dall\'account?', testo: 'Dovrai rifare l\'accesso con email e password.', ok: 'Esci', azione: () => { supabase.auth.signOut() } }) }
  return (
    <div className="app">
      <header className="top">
        <b className="logo">€ Budget familiare</b>
        <nav className="nav" aria-label="Navigazione principale">
          {TABS.map(([t, nome, d]) => <button key={t} className={(tab === t ? 'on' : '') + (t === 'nuovo' ? ' cta' : '')} onClick={() => vai(t)} aria-current={tab === t ? 'page' : undefined}>{icona(d)}<span>{nome}</span></button>)}
        </nav>
        <button className="ico burger" onClick={() => setMenu(true)} aria-label="Apri il menu">{icona('M4 6h16M4 12h16M4 18h16')}</button>
      </header>
      <main>
        {tab === 'home' && <Home versione={v} />}
        {tab === 'nuovo' && <Aggiungi subs={subs} onSaved={agg} />}
        {tab === 'mese' && <Mese versione={v} onBudget={() => setBudget(true)} />}
        {tab === 'analisi' && <Analisi versione={v} />}
        {tab === 'movimenti' && <Ultimi versione={v} onChange={agg} subs={subs} />}
      </main>
      {menu && <Menu tema={tema} setTema={setTema} chiudi={() => setMenu(false)} esci={chiediEsci} budget={() => { setMenu(false); setBudget(true) }} />}
      {budget && <Budget subs={subs} chiudi={() => setBudget(false)} fatto={() => { setBudget(false); agg() }} />}
      <Dialogo c={conf} chiudi={() => setConf(null)} />
    </div>
  )
}
