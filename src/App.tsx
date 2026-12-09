import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createClient, type Session } from '@supabase/supabase-js'
import { accoda, inCoda, invia, manca } from './coda'
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Legend, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL as string,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string,
)

type Tipo = 'uscita' | 'entrata' | 'rimborso'
type Sub = { id: number; nome: string; cat: string; tipo: 'uscita' | 'entrata'; ordC: number; ordS: number }
type Riga = { id: number; data: string; descrizione: string; categoria: string; sottocategoria: string; importo: number; tipo: Tipo; straordinaria: boolean }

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

function Preferite({ pref, setPref, note, chiudi }: { pref: string[]; setPref: (p: string[]) => void; note: { descrizione: string; n: number }[]; chiudi: () => void }) {
  const [t, setT] = useState('')
  const k = (x: string) => x.trim().toLowerCase()
  const prop = t.trim() ? note.filter((n) => k(n.descrizione).includes(k(t)) && !pref.some((p) => k(p) === k(n.descrizione))).sort((a, b) => b.n - a.n).slice(0, 6) : []
  const aggiungi = (x: string) => { if (x.trim() && !pref.some((p) => k(p) === k(x))) setPref([...pref, x.trim()]); setT('') }
  return (
    <div className="velo" onClick={chiudi}>
      <div className="dialogo foglio" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="line"><h2>Voci fisse</h2><button className="ico" onClick={chiudi} aria-label="Chiudi">✕</button></div>
        <p className="mut">Queste descrizioni restano sempre tra i pulsanti rapidi di Nuovo movimento (su questo dispositivo).</p>
        {pref.map((p) => <div className="ricl" key={p}><span>★ {p}</span><button className="ico" aria-label={`Rimuovi ${p}`} onClick={() => setPref(pref.filter((x) => x !== p))}>✕</button></div>)}
        <input placeholder="Cerca una descrizione da aggiungere…" value={t} onChange={(e) => setT(e.target.value)} />
        {prop.length > 0 && <ul className="auto">{prop.map((n) => <li key={n.descrizione}><button type="button" onClick={() => aggiungi(n.descrizione)}><b>{n.descrizione}</b></button></li>)}</ul>}
      </div>
    </div>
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
  const [sug, setSug] = useState<number | null>(null)
  const [confDesc, setConfDesc] = useState(false)
  useEffect(() => setConfDesc(false), [desc, sub, tipo])
  const [ultimo, setUltimo] = useState<number | null>(null)
  useEffect(() => setForza(false), [desc, imp, data])
  const manuale = useRef(false)
  type Nota = { descrizione: string; entrata: boolean; n: number; sottocategoria_id: number; categoria: string; sottocategoria: string }
  const norm = (t: string) => t.trim().toLowerCase()
  const [note, setNote] = useState<Nota[]>(() => { try { return JSON.parse(localStorage.getItem('noteCache') ?? '[]') } catch { return [] } })
  const [pref, setPref] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('preferite') ?? '[]') } catch { return [] } })
  const [gestPref, setGestPref] = useState(false)
  useEffect(() => { localStorage.setItem('preferite', JSON.stringify(pref)) }, [pref])
  const caricaNote = () => supabase.rpc('descrizioni_note').then(({ data }) => { if (data) { setNote(data as Nota[]); localStorage.setItem('noteCache', JSON.stringify(data)) } })
  useEffect(() => { caricaNote() }, [])
  const classe = tipo === 'entrata' ? 'entrata' : 'uscita'
  const gruppi = useMemo(() => {
    const m = new Map<string, Sub[]>()
    subs.filter((s) => s.tipo === classe).forEach((s) => m.set(s.cat, [...(m.get(s.cat) ?? []), s]))
    return [...m.entries()]
  }, [subs, classe])

  // Suggerisce la sottocategoria dall'ultimo movimento con la stessa descrizione (ricerca locale: funziona anche senza rete)
  useEffect(() => {
    if (!desc.trim()) { setHint(''); setSug(null); return }
    const x = note.find((n) => norm(n.descrizione) === norm(desc) && n.entrata === (classe === 'entrata'))
    if (x) {
      setSug(x.sottocategoria_id); setHint(`Di solito: ${x.categoria} › ${x.sottocategoria}`)
      if (!manuale.current) setSub(String(x.sottocategoria_id))
    } else {
      setSug(null); setHint('Descrizione nuova: scegli la sottocategoria')
      if (!manuale.current) setSub('')
    }
  }, [desc, classe, note])
  const proposte = desc.trim() ? note.filter((n) => n.entrata === (classe === 'entrata') && norm(n.descrizione).includes(norm(desc)) && norm(n.descrizione) !== norm(desc))
    .sort((p, q) => Number(norm(q.descrizione).startsWith(norm(desc))) - Number(norm(p.descrizione).startsWith(norm(desc))) || q.n - p.n).slice(0, 6) : []
  const chips = [...pref, ...note.filter((n) => !n.entrata && !pref.some((p) => norm(p) === norm(n.descrizione))).sort((p, q) => q.n - p.n).map((n) => n.descrizione)].slice(0, Math.max(8, pref.length))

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
    if (sug && sug !== s.id && !confDesc) { setConfDesc(true); setMsg(`Attenzione: "${desc.trim()}" di solito è in ${hint.replace('Di solito: ', '')}. Tocca Salva di nuovo per confermare.`); return }
    setBusy(true); setUltimo(null)
    const importo = Math.round(n * 100) / 100
    if (!forza) {
      const { count, error: ed } = await supabase.from('movimenti').select('id', { count: 'exact', head: true }).eq('data', data).eq('importo', importo).eq('descrizione', desc.trim())
      if (!ed && (count ?? 0) > 0) { setBusy(false); setForza(true); setMsg('Attenzione: esiste già un movimento identico in questa data. Tocca Salva di nuovo per confermare.'); return }
    }
    const payload = { data, descrizione: desc.trim(), sottocategoria_id: s.id, importo, tipo, straordinaria: straord }
    const { data: ins, error } = await supabase.from('movimenti').insert(payload).select('id').single()
    setBusy(false)
    if (error && manca(error)) {
      accoda(payload)
      setMsg(`Senza rete: ${desc.trim()} ${eur(n)} messo in coda, verrà inviato appena possibile`)
      setDesc(''); setImp(''); setSub(''); setHint(''); setStraord(false); manuale.current = false
      return
    }
    if (error) { setMsg('Errore: ' + error.message); return }
    setUltimo(ins.id); caricaNote()
    setMsg(`Salvato: ${desc.trim()} ${eur(n)} · ${s.cat} › ${s.nome}`)
    setDesc(''); setImp(''); setSub(''); setHint(''); setStraord(false); manuale.current = false
    onSaved()
  }

  return (
    <form className="card" onSubmit={salva}>
      <h1>Nuovo movimento</h1>
      <label>Descrizione</label>
      <input value={desc} onChange={(e) => { setDesc(e.target.value); manuale.current = false }} placeholder="Es. Conad" autoCapitalize="sentences" />
      {proposte.length > 0 && <ul className="auto">{proposte.map((n) => <li key={n.descrizione}><button type="button" onClick={() => { setDesc(n.descrizione); manuale.current = false }}><b>{n.descrizione}</b><small>{n.categoria} › {n.sottocategoria}</small></button></li>)}</ul>}
      {!desc && <div className="chips">{chips.map((f) => <button type="button" className="chip" key={f} onClick={() => { setDesc(f); manuale.current = false }}>{pref.some((p) => norm(p) === norm(f)) ? '★ ' : ''}{f}</button>)}<button type="button" className="chip piu" onClick={() => setGestPref(true)}>★ Scegli</button></div>}
      {gestPref && <Preferite pref={pref} setPref={setPref} note={note.filter((n) => !n.entrata)} chiudi={() => setGestPref(false)} />}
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

function useBudget(v: number) {
  return useCarica(async () => {
    const { data } = await supabase.from('sottocategorie').select('nome,budget_mensile,categorie(nome)').not('budget_mensile', 'is', null)
    return new Map(((data ?? []) as unknown as { nome: string; budget_mensile: number; categorie: { nome: string } }[]).map((x) => [`${x.categorie.nome}|${x.nome}`, Number(x.budget_mensile)]))
  }, new Map<string, number>(), [v])
}

function Mese({ versione, onBudget, mese, setMese, apri }: { versione: number; onBudget: () => void; mese: string; setMese: (m: string) => void; apri: (id: number) => void }) {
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

function Ultimi({ versione, onChange, subs }: { versione: number; onChange: () => void; subs: Sub[] }) {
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

function ModificaId({ id, subs, chiudi, fatto }: { id: number; subs: Sub[]; chiudi: () => void; fatto: () => void }) {
  const { d, st, riprova } = useCarica<Mov | null>(async () => {
    const { data, error } = await supabase.from('movimenti').select('id,data,descrizione,importo,tipo,straordinaria,sottocategoria_id,sottocategorie(nome,categorie(nome))').eq('id', id).single()
    if (error) throw error
    return data as unknown as Mov
  }, null, [id])
  if (d) return <Modifica m={d} subs={subs} chiudi={chiudi} fatto={fatto} />
  return <div className="velo" onClick={chiudi}><div className="dialogo" onClick={(e) => e.stopPropagation()}><Stato st={st} riprova={riprova} /></div></div>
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

type CatDb = { id: number; nome: string; tipo: 'uscita' | 'entrata'; attiva: boolean; ordine: number }
type SubDb = { id: number; categoria_id: number; nome: string; attiva: boolean; ordine: number }
function Categorie({ chiudi, fatto }: { chiudi: () => void; fatto: () => void }) {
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
function useRighe(anno: string, v: number, on = true) { return useCarica<R[]>(() => (on ? righeAnno(anno) : Promise.resolve([])), [], [anno, v, on]) }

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

function Home({ versione, auto, m, setM, vai, apri }: { versione: number; auto: boolean; m: string; setM: (m: string) => void; vai: (t: Tab) => void; apri: (id: number) => void }) {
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

function Cumulata({ cur, prev, m }: { cur: R[]; prev: R[]; m: string }) {
  const adesso = oggi(), pm = sposta(m, -1)
  const nG = new Date(+m.slice(0, 4), +m.slice(5), 0).getDate(), nP = new Date(+pm.slice(0, 4), +pm.slice(5), 0).getDate()
  const cum = (x: R[], fino: number) => { let t = 0; return Array.from({ length: 31 }, (_, i) => { t += somma(x.filter((r) => +r.data.slice(8) === i + 1)); return i + 1 > fino ? null : Math.round(t) }) }
  const A = cum(cur, m === adesso.slice(0, 7) ? +adesso.slice(8) : nG), B = cum(prev, nP)
  const dati = Array.from({ length: Math.max(nG, nP) }, (_, i) => ({ g: i + 1, a: A[i], b: B[i] }))
  return (
    <section className="card"><h2>Spesa cumulata · {nomeMese(m)} e mese precedente</h2>
      <div className="chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={dati} margin={{ top: 8, right: 6, left: -8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--br)" /><XAxis dataKey="g" interval={4} {...assi} />
        <YAxis tickFormatter={(v) => `${breve(v)} €`} width={46} {...assi} /><Tooltip formatter={(v) => eur(Number(v))} labelFormatter={(g) => `Giorno ${g}`} /><Legend wrapperStyle={{ fontSize: 11 }} />
        <Line dataKey="a" name={nomeMese(m)} stroke="var(--pri)" strokeWidth={2.5} dot={false} />
        <Line dataKey="b" name={nomeMese(pm)} stroke="var(--mut)" strokeDasharray="4 3" dot={false} /></LineChart></ResponsiveContainer></div>
      <p className="msg mut">Escluse le operazioni straordinarie.</p></section>
  )
}

const ym = (d: string) => d.slice(0, 7)
const med = (a: number[]) => { const x = [...a].sort((p, q) => p - q); return x.length ? x[Math.floor(x.length / 2)] : 0 }
const nomeBreve = (k: string) => new Date(+k.slice(0, 4), +k.slice(5) - 1, 1).toLocaleDateString('it-IT', { month: 'short' })

function Ricorrenze({ lista, candidate, chiudi, fatto }: { lista: { id: number; descrizione: string; giorno: number; importo: number | null }[]; candidate: { nome: string; giorno: number; imp: number }[]; chiudi: () => void; fatto: () => void }) {
  const [d, setD] = useState(''), [g, setG] = useState(''), [i, setI] = useState(''), [err, setErr] = useState('')
  const aggiungi = async (descr: string, giorno: number, imp: number | null) => {
    const { error } = await supabase.from('ricorrenze').insert({ descrizione: descr.trim(), giorno, importo: imp && imp > 0 ? Math.round(imp * 100) / 100 : null })
    if (error) setErr(error.message.includes('duplicate') ? 'Questa voce è già nell\'elenco' : error.message); else { setErr(''); setD(''); setG(''); setI(''); fatto() }
  }
  const manuale = () => { const gg = parseInt(g); if (!d.trim() || !(gg >= 1 && gg <= 31)) { setErr('Indica descrizione e giorno del mese (1-31)'); return } aggiungi(d, gg, parseFloat(i.replace(',', '.')) || null) }
  return (
    <div className="velo" onClick={chiudi}>
      <div className="dialogo foglio" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="line"><h2>Spese ricorrenti</h2><button className="ico" onClick={chiudi} aria-label="Chiudi">✕</button></div>
        <p className="mut">Scegli le voci che si ripetono ogni mese: l'app ti avvisa se una manca.</p>
        {lista.map((r) => <div className="ricl" key={r.id}><span>{r.descrizione}<small>giorno {r.giorno}{r.importo ? ` · ${eur(r.importo)}` : ''}</small></span>
          <button className="ico" aria-label="Rimuovi" onClick={async () => { await supabase.from('ricorrenze').delete().eq('id', r.id); fatto() }}>✕</button></div>)}
        <h2>Aggiungi</h2>
        <input placeholder="Descrizione (es. Mutuo)" value={d} onChange={(e) => setD(e.target.value)} />
        <div className="row filtri"><input placeholder="Giorno" inputMode="numeric" value={g} onChange={(e) => setG(e.target.value)} /><input placeholder="Importo (facoltativo)" inputMode="decimal" value={i} onChange={(e) => setI(e.target.value)} /></div>
        {err && <p className="msg err">{err}</p>}
        <button onClick={manuale}>Aggiungi alle ricorrenti</button>
        {candidate.length > 0 && <><h2>Suggerite dalle abitudini</h2>
          {candidate.map((c) => <div className="ricl" key={c.nome}><span>{c.nome}<small>di solito intorno al {c.giorno} · {eur(c.imp)}</small></span><button className="sec" onClick={() => aggiungi(c.nome, c.giorno, c.imp)}>Aggiungi</button></div>)}</>}
      </div>
    </div>
  )
}

function Analisi({ versione, auto }: { versione: number; auto: boolean }) {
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
        {conf.map((c) => { const d = c.a - c.b; return (
          <div className="ricl" key={c.n}><span>{c.n}<small>{eur(c.a)} contro {eur(c.b)}</small></span>
            <b className={d > 0 ? 'neg' : 'pos'}>{d > 0 ? '+' : '−'}{eur(Math.abs(d))}</b></div>) })}</section>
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

type Tema = { colore: string; modo: 'auto' | 'chiaro' | 'scuro' }
const COLORI = ['#0f766e', '#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#16a34a']
const luce = (h: string) => {
  const n = parseInt(h.slice(1), 16), f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255)
}
function leggiTema(): Tema {
  try { return { colore: '#0f766e', modo: 'auto', ...JSON.parse(localStorage.getItem('tema') ?? '{}') } } catch { return { colore: '#0f766e', modo: 'auto' } }
}

function Menu({ tema, setTema, chiudi, esci, budget, categorie, auto, setAuto }: { tema: Tema; setTema: (t: Tema) => void; chiudi: () => void; esci: () => void; budget: () => void; categorie: () => void; auto: boolean; setAuto: (b: boolean) => void }) {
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
  const [subs, setSubs] = useState<Sub[]>(() => { try { return JSON.parse(localStorage.getItem('subsCache') ?? '[]') } catch { return [] } })
  const [mese, setMese] = useState(oggi().slice(0, 7))
  const [coda, setCoda] = useState(inCoda())
  const [avvisoCoda, setAvvisoCoda] = useState('')
  const [v, setV] = useState(0)
  const [tema, setTema] = useState<Tema>(leggiTema)
  const [menu, setMenu] = useState(false)
  const [conf, setConf] = useState<Conferma | null>(null)
  const [budget, setBudget] = useState(false)
  const [catAperta, setCatAperta] = useState(false)
  const [modId, setModId] = useState<number | null>(null)
  const [auto, setAutoS] = useState(() => localStorage.getItem('autoCarica') !== 'no')
  const setAuto = (b: boolean) => { localStorage.setItem('autoCarica', b ? 'si' : 'no'); setAutoS(b) }
  const vai = (t: Tab) => { location.hash = '/' + t }
  const icona = (d: string): ReactNode => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>

  useEffect(() => {
    const r = document.documentElement
    r.style.setProperty('--pri', tema.colore)
    r.style.setProperty('--on', luce(tema.colore) > 0.35 ? '#10201d' : '#ffffff')
    if (tema.modo === 'auto') r.removeAttribute('data-tema'); else r.setAttribute('data-tema', tema.modo)
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', tema.colore)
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
    supabase.from('sottocategorie').select('id,nome,ordine,categorie(nome,tipo,ordine,attiva)').eq('attiva', true)
      .then(({ data }) => {
        const rows = (data ?? []) as unknown as { id: number; nome: string; ordine: number; categorie: { nome: string; tipo: 'uscita' | 'entrata'; ordine: number; attiva: boolean } }[]
        const nuove = rows.filter((r) => r.categorie.attiva).map((r) => ({ id: r.id, nome: r.nome, cat: r.categorie.nome, tipo: r.categorie.tipo, ordC: r.categorie.ordine, ordS: r.ordine }))
          .sort((a, b) => a.ordC - b.ordC || a.ordS - b.ordS)
        if (nuove.length) { setSubs(nuove); localStorage.setItem('subsCache', JSON.stringify(nuove)) }
      })
  }, [session, v])

  const provaInvio = async () => {
    if (!inCoda()) return
    const r = await invia(supabase)
    if (r.scartati.length) setAvvisoCoda(`Non accettato dal database: ${r.scartati.join('; ')}`)
    if (r.inviati) setV((x) => x + 1)
  }
  useEffect(() => {
    const aggiorna = () => setCoda(inCoda())
    const online = () => { provaInvio() }
    window.addEventListener('coda', aggiorna); window.addEventListener('online', online)
    const t = setInterval(() => { if (navigator.onLine) provaInvio() }, 20000)
    if (session) provaInvio()
    return () => { window.removeEventListener('coda', aggiorna); window.removeEventListener('online', online); clearInterval(t) }
  }, [session])

  if (session === undefined) return <main />
  if (!session) return <main><Login /></main>
  const agg = () => setV((x) => x + 1)
  const chiediEsci = () => { setMenu(false); setConf({ titolo: 'Uscire dall\'account?', testo: 'Dovrai rifare l\'accesso con email e password.', ok: 'Esci', azione: () => { supabase.auth.signOut() } }) }
  return (
    <div className="app">
      <header className="top">
        <b className="logo">Budget familiare</b>
        <nav className="nav" aria-label="Navigazione principale">
          {TABS.map(([t, nome, d]) => <button key={t} className={(tab === t ? 'on' : '') + (t === 'nuovo' ? ' cta' : '')} onClick={() => vai(t)} aria-current={tab === t ? 'page' : undefined}>{icona(d)}<span>{nome}</span></button>)}
        </nav>
        <button className="ico burger" onClick={() => setMenu(true)} aria-label="Apri il menu">{icona('M4 6h16M4 12h16M4 18h16')}</button>
      </header>
      {(coda > 0 || avvisoCoda) && (
        <div className="banner">
          <span>{coda > 0 ? `${coda} moviment${coda === 1 ? 'o' : 'i'} in attesa di invio (senza rete). ` : ''}{avvisoCoda}</span>
          {coda > 0 ? <button onClick={provaInvio}>Invia ora</button> : <button onClick={() => setAvvisoCoda('')}>Chiudi</button>}
        </div>
      )}
      <main>
        {tab === 'home' && <Home versione={v} auto={auto} m={mese} setM={setMese} vai={vai} apri={setModId} />}
        {tab === 'nuovo' && <Aggiungi subs={subs} onSaved={agg} />}
        {tab === 'mese' && <Mese versione={v} onBudget={() => setBudget(true)} mese={mese} setMese={setMese} apri={setModId} />}
        {tab === 'analisi' && <Analisi versione={v} auto={auto} />}
        {tab === 'movimenti' && <Ultimi versione={v} onChange={agg} subs={subs} />}
      </main>
      {menu && <Menu tema={tema} setTema={setTema} chiudi={() => setMenu(false)} esci={chiediEsci} budget={() => { setMenu(false); setBudget(true) }} categorie={() => { setMenu(false); setCatAperta(true) }} auto={auto} setAuto={setAuto} />}
      {modId !== null && <ModificaId id={modId} subs={subs} chiudi={() => setModId(null)} fatto={() => { setModId(null); agg() }} />}
      {catAperta && <Categorie chiudi={() => setCatAperta(false)} fatto={agg} />}
      {budget && <Budget subs={subs} chiudi={() => setBudget(false)} fatto={() => { setBudget(false); agg() }} />}
      <Dialogo c={conf} chiudi={() => setConf(null)} />
    </div>
  )
}
