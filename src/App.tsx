import { useEffect, useState, type ReactNode } from 'react'
import { type Session } from '@supabase/supabase-js'
import { inCoda, invia } from './coda'
import { Budget } from './componenti/Budget'
import { Categorie } from './componenti/Categorie'
import { Dialogo } from './componenti/Comuni'
import { Menu } from './componenti/Menu'
import { Report } from './componenti/Report'
import { ModificaId } from './componenti/Modifica'
import { oggi } from './lib/formato'
import { supabase } from './lib/supabase'
import { leggiTema, luce } from './lib/tema'
import type { Conferma, Sub, Tab, Tema } from './lib/tipi'
import { Aggiungi } from './pagine/Aggiungi'
import { Analisi } from './pagine/Analisi'
import { Home } from './pagine/Home'
import { Login } from './pagine/Login'
import { Mese } from './pagine/Mese'
import { Ultimi } from './pagine/Movimenti'

export const TABS: [Tab, string, string][] = [
  ['home', 'Home', 'M3 11l9-8 9 8v10h-6v-6H9v6H3z'], ['nuovo', 'Nuovo', 'M12 5v14M5 12h14'],
  ['mese', 'Mese', 'M4 20V10m6 10V4m6 16v-7m4 7H2'], ['analisi', 'Analisi', 'M3 17l6-6 4 4 8-8'], ['movimenti', 'Movimenti', 'M4 6h16M4 12h16M4 18h10'],
]

export const leggi = (): Tab => { const h = location.hash.replace('#/', '') as Tab; return TABS.some((t) => t[0] === h) ? h : 'home' }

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
  const [reportAperto, setReportAperto] = useState(false)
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
        {tab === 'analisi' && <Analisi versione={v} auto={auto} apri={setModId} />}
        {tab === 'movimenti' && <Ultimi versione={v} onChange={agg} subs={subs} />}
      </main>
      {menu && <Menu tema={tema} setTema={setTema} chiudi={() => setMenu(false)} esci={chiediEsci} budget={() => { setMenu(false); setBudget(true) }} categorie={() => { setMenu(false); setCatAperta(true) }} report={() => { setMenu(false); setReportAperto(true) }} auto={auto} setAuto={setAuto} />}
      {modId !== null && <ModificaId id={modId} subs={subs} chiudi={() => setModId(null)} fatto={() => { setModId(null); agg() }} />}
      {reportAperto && <Report chiudi={() => setReportAperto(false)} />}
      {catAperta && <Categorie chiudi={() => setCatAperta(false)} fatto={agg} />}
      {budget && <Budget subs={subs} chiudi={() => setBudget(false)} fatto={() => { setBudget(false); agg() }} />}
      <Dialogo c={conf} chiudi={() => setConf(null)} />
    </div>
  )
}
