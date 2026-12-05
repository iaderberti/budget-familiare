import { useEffect, useMemo, useRef, useState } from 'react'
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

type Mov = { id: number; data: string; descrizione: string; importo: number; tipo: Tipo; sottocategorie: { nome: string; categorie: { nome: string } } }

function Ultimi({ versione, onChange }: { versione: number; onChange: () => void }) {
  const [movs, setMovs] = useState<Mov[]>([])
  useEffect(() => {
    supabase.from('movimenti').select('id,data,descrizione,importo,tipo,sottocategorie(nome,categorie(nome))')
      .order('data', { ascending: false }).order('id', { ascending: false }).limit(25)
      .then(({ data }) => setMovs((data ?? []) as unknown as Mov[]))
  }, [versione])
  const elimina = async (m: Mov) => {
    if (!confirm(`Eliminare "${m.descrizione}" del ${m.data} (${eur(m.importo)})?`)) return
    await supabase.from('movimenti').delete().eq('id', m.id)
    onChange()
  }
  return (
    <>
      <h1>Ultimi movimenti</h1>
      {movs.map((m) => (
        <div className="mov" key={m.id}>
          <div>{m.descrizione}<small>{new Date(m.data).toLocaleDateString('it-IT')} · {m.sottocategorie.categorie.nome} › {m.sottocategorie.nome}</small></div>
          <div style={{ textAlign: 'right' }}>
            <b className={m.tipo === 'uscita' ? 'neg' : 'pos'}>{m.tipo === 'uscita' ? '−' : '+'}{eur(m.importo)}</b>
            <button onClick={() => elimina(m)} aria-label="Elimina">✕</button>
          </div>
        </div>
      ))}
    </>
  )
}

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [tab, setTab] = useState<'add' | 'mese' | 'ultimi'>('add')
  const [subs, setSubs] = useState<Sub[]>([])
  const [v, setV] = useState(0)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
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
  return (
    <>
      <main>
        {tab === 'add' && <Aggiungi subs={subs} onSaved={() => setV((x) => x + 1)} />}
        {tab === 'mese' && <Mese versione={v} />}
        {tab === 'ultimi' && <Ultimi versione={v} onChange={() => setV((x) => x + 1)} />}
        <p style={{ textAlign: 'center' }}><button className="sec" onClick={() => supabase.auth.signOut()}>Esci</button></p>
      </main>
      <nav className="nav">
        <button className={tab === 'add' ? 'on' : ''} onClick={() => setTab('add')}>＋ Aggiungi</button>
        <button className={tab === 'mese' ? 'on' : ''} onClick={() => setTab('mese')}>Mese</button>
        <button className={tab === 'ultimi' ? 'on' : ''} onClick={() => setTab('ultimi')}>Movimenti</button>
      </nav>
    </>
  )
}
