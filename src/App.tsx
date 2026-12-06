import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createClient, type Session } from '@supabase/supabase-js'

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
  const manuale = useRef(false)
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

  const salva = async (e: React.FormEvent) => {
    e.preventDefault()
    setMsg('')
    const n = parseFloat(imp.replace(',', '.'))
    const s = subs.find((x) => x.id === Number(sub) && x.tipo === classe)
    if (!desc.trim() || !(n > 0) || !s) { setMsg('Compila descrizione, importo e sottocategoria'); return }
    setBusy(true)
    const { error } = await supabase.from('movimenti').insert({
      data, descrizione: desc.trim(), sottocategoria_id: s.id, importo: Math.round(n * 100) / 100, tipo, straordinaria: straord,
    })
    setBusy(false)
    if (error) { setMsg('Errore: ' + error.message); return }
    setMsg(`Salvato: ${desc.trim()} ${eur(n)} · ${s.cat} › ${s.nome}`)
    setDesc(''); setImp(''); setSub(''); setHint(''); setStraord(false); manuale.current = false
    onSaved()
  }

  return (
    <form className="card" onSubmit={salva}>
      <h1>Nuovo movimento</h1>
      <label>Descrizione</label>
      <input value={desc} onChange={(e) => { setDesc(e.target.value); manuale.current = false }} placeholder="Es. Conad" autoCapitalize="sentences" />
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
      {msg && <p className={'msg' + (msg.startsWith('Errore') || msg.startsWith('Compila') ? ' err' : '')}>{msg}</p>}
    </form>
  )
}

function Mese({ versione }: { versione: number }) {
  const [mese, setMese] = useState(oggi().slice(0, 7))
  const [righe, setRighe] = useState<Riga[]>([])
  const [prec, setPrec] = useState<Riga[]>([])
  const [straord, setStraord] = useState(false)
  useEffect(() => {
    const carica = async (m: string) => {
      const { data } = await supabase.from('v_movimenti')
        .select('data,descrizione,categoria,sottocategoria,importo,tipo,straordinaria')
        .gte('data', `${m}-01`).lt('data', `${sposta(m, 1)}-01`).limit(2000)
      return (data ?? []) as Riga[]
    }
    carica(mese).then(setRighe)
    carica(sposta(mese, -1)).then(setPrec)
  }, [mese, versione])

  const calcola = (r: Riga[]) => {
    const ok = r.filter((x) => straord || !x.straordinaria)
    const uscite = ok.reduce((a, x) => a + (x.tipo === 'uscita' ? x.importo : x.tipo === 'rimborso' ? -x.importo : 0), 0)
    const entrate = ok.filter((x) => x.tipo === 'entrata').reduce((a, x) => a + x.importo, 0)
    const cat = new Map<string, { tot: number; subs: Map<string, number> }>()
    ok.filter((x) => x.tipo !== 'entrata').forEach((x) => {
      const v = x.tipo === 'rimborso' ? -x.importo : x.importo
      const c = cat.get(x.categoria) ?? { tot: 0, subs: new Map() }
      c.tot += v; c.subs.set(x.sottocategoria, (c.subs.get(x.sottocategoria) ?? 0) + v); cat.set(x.categoria, c)
    })
    return { uscite, entrate, cat: [...cat.entries()].sort((a, b) => b[1].tot - a[1].tot) }
  }
  const T = useMemo(() => calcola(righe), [righe, straord])
  const P = useMemo(() => calcola(prec), [prec, straord])
  const max = Math.max(1, ...T.cat.map(([, c]) => c.tot))
  const delta = P.uscite > 0 ? ((T.uscite - P.uscite) / P.uscite) * 100 : null

  return (
    <>
      <div className="row" style={{ marginBottom: 12 }}>
        <button className="sec" onClick={() => setMese(sposta(mese, -1))}>‹</button>
        <h1 style={{ textAlign: 'center', margin: 0, textTransform: 'capitalize' }}>{nomeMese(mese)}</h1>
        <button className="sec" onClick={() => setMese(sposta(mese, 1))}>›</button>
      </div>
      <div className="kpi">
        <div><small>Uscite</small><b className="neg">{eur(T.uscite)}</b></div>
        <div><small>Entrate</small><b className="pos">{eur(T.entrate)}</b></div>
        <div><small>Saldo</small><b className={T.entrate - T.uscite >= 0 ? 'pos' : 'neg'}>{eur(T.entrate - T.uscite)}</b></div>
      </div>
      {delta !== null && <p className="msg" style={{ color: 'var(--mut)' }}>Uscite {delta >= 0 ? '+' : ''}{delta.toFixed(0)}% rispetto al mese precedente ({eur(P.uscite)})</p>}
      <label className="chk"><input type="checkbox" checked={straord} onChange={(e) => setStraord(e.target.checked)} />Includi le operazioni straordinarie</label>
      <h2>Spese per categoria</h2>
      {T.cat.length === 0 && <p className="msg">Nessun movimento in questo mese.</p>}
      {T.cat.map(([nome, c]) => (
        <details key={nome}>
          <summary><div className="line"><span>{nome}</span><b>{eur(c.tot)}</b></div><div className="bar" style={{ width: `${Math.max(2, (c.tot / max) * 100)}%` }} /></summary>
          {[...c.subs.entries()].sort((a, b) => b[1] - a[1]).map(([s, v]) => <div className="sub" key={s}><span>{s}</span><span>{eur(v)}</span></div>)}
        </details>
      ))}
    </>
  )
}

type Tab = 'home' | 'nuovo' | 'mese' | 'movimenti'
type Mov = { id: number; data: string; descrizione: string; importo: number; tipo: Tipo; sottocategorie: { nome: string; categorie: { nome: string } } }
type R = { id: number; data: string; descrizione: string; categoria: string; sottocategoria: string; importo: number; tipo: Tipo; straordinaria: boolean }
type Conferma = { titolo: string; testo: string; ok: string; azione: () => void }

function Dialogo({ c, chiudi }: { c: Conferma | null; chiudi: () => void }) {
  if (!c) return null
  return (
    <div className="velo" onClick={chiudi}>
      <div className="dialogo" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h2>{c.titolo}</h2><p>{c.testo}</p>
        <div className="row"><button className="sec" onClick={chiudi}>Annulla</button><button className="pericolo" onClick={() => { c.azione(); chiudi() }}>{c.ok}</button></div>
      </div>
    </div>
  )
}

function Ultimi({ versione, onChange }: { versione: number; onChange: () => void }) {
  const [movs, setMovs] = useState<Mov[]>([])
  const [conf, setConf] = useState<Conferma | null>(null)
  useEffect(() => {
    supabase.from('movimenti').select('id,data,descrizione,importo,tipo,sottocategorie(nome,categorie(nome))')
      .order('data', { ascending: false }).order('id', { ascending: false }).limit(30)
      .then(({ data }) => setMovs((data ?? []) as unknown as Mov[]))
  }, [versione])
  const chiedi = (m: Mov) => setConf({
    titolo: 'Eliminare il movimento?', ok: 'Elimina',
    testo: `${m.descrizione} · ${eur(m.importo)} del ${new Date(m.data).toLocaleDateString('it-IT')}`,
    azione: async () => { await supabase.from('movimenti').delete().eq('id', m.id); onChange() },
  })
  return (
    <section className="card">
      <h1>Ultimi movimenti</h1>
      {movs.map((m) => (
        <div className="mov" key={m.id}>
          <div>{m.descrizione}<small>{new Date(m.data).toLocaleDateString('it-IT')} · {m.sottocategorie.categorie.nome} › {m.sottocategorie.nome}</small></div>
          <div className="dx"><b className={m.tipo === 'uscita' ? 'neg' : 'pos'}>{m.tipo === 'uscita' ? '−' : '+'}{eur(m.importo)}</b>
            <button className="ico" onClick={() => chiedi(m)} aria-label="Elimina movimento">✕</button></div>
        </div>
      ))}
      <Dialogo c={conf} chiudi={() => setConf(null)} />
    </section>
  )
}

const netto = (r: { importo: number; tipo: Tipo }) => (r.tipo === 'uscita' ? r.importo : r.tipo === 'rimborso' ? -r.importo : 0)

async function righeAnno(anno: string) {
  const out: R[] = []
  for (let p = 0; ; p++) {
    const { data } = await supabase.from('v_movimenti').select('id,data,descrizione,categoria,sottocategoria,importo,tipo,straordinaria')
      .gte('data', `${anno}-01-01`).lt('data', `${Number(anno) + 1}-01-01`).order('data').order('id').range(p * 1000, p * 1000 + 999)
    out.push(...((data ?? []) as R[]))
    if ((data?.length ?? 0) < 1000) break
  }
  return out
}

function Home({ versione, vai }: { versione: number; vai: (t: Tab) => void }) {
  const [m, setM] = useState(oggi().slice(0, 7))
  const [giorno, setGiorno] = useState(oggi())
  const [ar, setAr] = useState<R[]>([])
  const anno = m.slice(0, 4)
  useEffect(() => { righeAnno(anno).then(setAr) }, [anno, versione])
  const ok = useMemo(() => ar.filter((r) => !r.straordinaria), [ar])
  const mr = useMemo(() => ar.filter((r) => r.data.startsWith(m)), [ar, m])
  const okm = ok.filter((r) => r.data.startsWith(m))
  const uscite = okm.reduce((a, r) => a + netto(r), 0)
  const entrate = okm.filter((r) => r.tipo === 'entrata').reduce((a, r) => a + r.importo, 0)
  const [y, mo] = m.split('-').map(Number)
  const nG = new Date(y, mo, 0).getDate()
  const perGiorno = Array.from({ length: nG }, (_, i) => okm.filter((r) => Number(r.data.slice(8)) === i + 1).reduce((a, r) => a + netto(r), 0))
  const perMese = Array.from({ length: 12 }, (_, i) => {
    const k = `${anno}-${String(i + 1).padStart(2, '0')}`; const x = ok.filter((r) => r.data.startsWith(k))
    return { u: x.reduce((a, r) => a + netto(r), 0), e: x.filter((r) => r.tipo === 'entrata').reduce((a, r) => a + r.importo, 0) }
  })
  const maxG = Math.max(1, ...perGiorno), maxA = Math.max(1, ...perMese.flatMap((x) => [x.u, x.e]))
  const offset = (new Date(y, mo - 1, 1).getDay() + 6) % 7
  const conMov = new Set(mr.map((r) => r.data))
  const delGiorno = mr.filter((r) => r.data === giorno)
  const sel = (d: number) => `${m}-${String(d).padStart(2, '0')}`
  const tile = (t: Tab, titolo: string, sub: string) => <button className="tile" onClick={() => vai(t)}><b>{titolo}</b><small>{sub}</small></button>

  return (
    <>
      <div className="tiles">{tile('nuovo', '＋ Nuovo movimento', 'Registra una spesa')}{tile('mese', 'Riepilogo mese', 'Per categoria')}{tile('movimenti', 'Movimenti', 'Ultimi inseriti e modifiche')}</div>
      <div className="griglia">
        <section className="card">
          <div className="cal-h">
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
          <h2>{new Date(giorno).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
          {delGiorno.length === 0 && <p className="msg">Nessun movimento.</p>}
          {delGiorno.map((r) => (
            <div className="mov" key={r.id}><div>{r.descrizione}<small>{r.categoria} › {r.sottocategoria}</small></div>
              <b className={r.tipo === 'uscita' ? 'neg' : 'pos'}>{r.tipo === 'uscita' ? '−' : '+'}{eur(r.importo)}</b></div>
          ))}
        </section>
        <div>
          <div className="kpi">
            <div><small>Uscite</small><b className="neg">{eur(uscite)}</b></div>
            <div><small>Entrate</small><b className="pos">{eur(entrate)}</b></div>
            <div><small>Saldo</small><b className={entrate - uscite >= 0 ? 'pos' : 'neg'}>{eur(entrate - uscite)}</b></div>
          </div>
          <section className="card"><h2>Uscite per giorno · {nomeMese(m)}</h2>
            <div className="graf">{perGiorno.map((v, i) => <div className="col" key={i}><i style={{ height: `${(v / maxG) * 100}%` }} /><span>{(i + 1) % 5 === 0 || i === 0 ? i + 1 : ''}</span></div>)}</div></section>
          <section className="card"><h2>Anno {anno} · uscite <span className="neg">■</span> ed entrate <span className="pos">■</span></h2>
            <div className="graf">{perMese.map((x, i) => (
              <div className="col" key={i}><div className="due"><i className="u" style={{ height: `${(x.u / maxA) * 100}%` }} /><i className="e" style={{ height: `${(x.e / maxA) * 100}%` }} /></div>
                <span>{new Date(2000, i, 1).toLocaleDateString('it-IT', { month: 'narrow' })}</span></div>))}</div>
            <p className="msg" style={{ color: 'var(--mut)' }}>Escluse le operazioni straordinarie.</p></section>
        </div>
      </div>
    </>
  )
}

const TABS: [Tab, string, string][] = [
  ['home', 'Home', 'M3 11l9-8 9 8v10h-6v-6H9v6H3z'], ['nuovo', 'Nuovo', 'M12 5v14M5 12h14'],
  ['mese', 'Mese', 'M4 20V10m6 10V4m6 16v-7m4 7H2'], ['movimenti', 'Movimenti', 'M4 6h16M4 12h16M4 18h10'],
]
const leggi = (): Tab => { const h = location.hash.replace('#/', '') as Tab; return TABS.some((t) => t[0] === h) ? h : 'home' }

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [tab, setTab] = useState<Tab>(leggi())
  const [subs, setSubs] = useState<Sub[]>([])
  const [v, setV] = useState(0)
  const vai = (t: Tab) => { location.hash = '/' + t }
  const icona = (d: string): ReactNode => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>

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
  return (
    <div className="app">
      <header className="top">
        <b className="logo">€ Budget familiare</b>
        <nav className="nav" aria-label="Navigazione principale">
          {TABS.map(([t, nome, d]) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => vai(t)} aria-current={tab === t ? 'page' : undefined}>{icona(d)}<span>{nome}</span></button>)}
        </nav>
        <button className="sec esci" onClick={() => supabase.auth.signOut()}>Esci</button>
      </header>
      <main>
        {tab === 'home' && <Home versione={v} vai={vai} />}
        {tab === 'nuovo' && <Aggiungi subs={subs} onSaved={agg} />}
        {tab === 'mese' && <Mese versione={v} />}
        {tab === 'movimenti' && <Ultimi versione={v} onChange={agg} />}
      </main>
    </div>
  )
}
