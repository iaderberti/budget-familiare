import { useEffect, useMemo, useRef, useState } from 'react'
import { accoda, manca } from '../coda'
import { Combo } from '../componenti/Combo'
import { Preferite } from '../componenti/Preferite'
import { eur, oggi } from '../lib/formato'
import { supabase } from '../lib/supabase'
import type { Sub, Tipo } from '../lib/tipi'
import { useTastiera } from '../lib/tastiera'

export function Aggiungi({ subs, onSaved }: { subs: Sub[]; onSaved: () => void }) {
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
  type Nota = { descrizione: string; entrata: boolean; n: number; sottocategoria_id: number; categoria: string; sottocategoria: string; importo?: number }
  const norm = (t: string) => t.trim().toLowerCase()
  const [ricorr, setRicorr] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('ricorrCache') ?? '[]') } catch { return [] } })
  useEffect(() => { supabase.from('ricorrenze').select('descrizione').eq('attiva', true).then(({ data }) => { if (data) { const l = data.map((r: { descrizione: string }) => r.descrizione); setRicorr(l); localStorage.setItem('ricorrCache', JSON.stringify(l)) } }) }, [])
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

  // Suggerisce tipo e sottocategoria dall'ultimo movimento con la stessa descrizione (ricerca locale: funziona anche senza rete)
  const kb = useTastiera()
  const impRef = useRef<HTMLInputElement>(null)
  const tipoManuale = useRef(false)
  const impAuto = useRef(false)
  useEffect(() => { if (!desc.trim()) tipoManuale.current = false }, [desc])
  useEffect(() => {
    if (!desc.trim()) { setHint(''); setSug(null); return }
    const cand = note.filter((n) => norm(n.descrizione) === norm(desc)).sort((p, q) => q.n - p.n)
    const x = cand.find((n) => n.entrata === (classe === 'entrata')) ?? (tipoManuale.current ? undefined : cand[0])
    if (x) {
      if (x.entrata !== (classe === 'entrata')) { setTipo(x.entrata ? 'entrata' : 'uscita'); return }
      const ricorrente = ricorr.some((r) => norm(r) === norm(desc))
      const ult = ricorrente && x.importo ? Number(x.importo).toFixed(2).replace('.', ',') : ''
      setSug(x.sottocategoria_id); setHint(`Di solito: ${x.categoria} › ${x.sottocategoria}${ult ? ` · spesa ricorrente: ultimo importo ${ult} €` : ''}`)
      if (!manuale.current) setSub(String(x.sottocategoria_id))
      if (ult && (imp === '' || impAuto.current)) { setImp(ult); impAuto.current = true }
    } else {
      setSug(null); setHint('Descrizione nuova: scegli la sottocategoria')
      if (!manuale.current) setSub('')
      if (impAuto.current) { setImp(''); impAuto.current = false }
    }
  }, [desc, classe, note, ricorr])
  const proposte = desc.trim() ? note.filter((n) => norm(n.descrizione).includes(norm(desc)) && norm(n.descrizione) !== norm(desc))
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
    setDesc(''); setImp(''); setSub(''); setHint(''); setStraord(false); manuale.current = false; impAuto.current = false
    onSaved()
  }

  return (
    <form className="card form-nuovo" onSubmit={salva}>
      <h1>Nuovo movimento</h1>
      <label>Descrizione</label>
      <input value={desc} onChange={(e) => { setDesc(e.target.value); manuale.current = false }} placeholder="Es. Conad" autoCapitalize="sentences" enterKeyHint="next" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); impRef.current?.focus() } }} />
      {proposte.length > 0 && <ul className="auto auto-desk">{proposte.map((n) => <li key={n.descrizione + n.entrata}><button type="button" onClick={() => { setDesc(n.descrizione); manuale.current = false }}><b>{n.descrizione}</b><small>{n.entrata ? 'Entrata · ' : ''}{n.categoria} › {n.sottocategoria}</small></button></li>)}</ul>}
      {gestPref && <Preferite pref={pref} setPref={setPref} note={note} chiudi={() => setGestPref(false)} />}
      {hint && <div className="hint">{hint}</div>}
      <div className="row">
        <div><label>Importo (€)</label><input ref={impRef} enterKeyHint="done" value={imp} onChange={(e) => { setImp(e.target.value); impAuto.current = false }} onFocus={(e) => e.currentTarget.select()} inputMode="decimal" placeholder="0,00" /></div>
        <div><label>Data</label><input type="date" value={data} onChange={(e) => setData(e.target.value)} /></div>
      </div>
      <label>Tipo</label>
      <select value={tipo} onChange={(e) => { setTipo(e.target.value as Tipo); tipoManuale.current = true; manuale.current = false; setSub('') }}>
        <option value="uscita">Uscita</option><option value="entrata">Entrata</option><option value="rimborso">Rimborso</option>
      </select>
      <label>Categoria › sottocategoria</label>
      <Combo opzioni={subs.filter((x) => x.tipo === classe)} valore={sub} onScegli={(id) => { setSub(id); manuale.current = true }} />
      <label className="chk"><input type="checkbox" checked={straord} onChange={(e) => setStraord(e.target.checked)} />Straordinaria (esclusa da grafici e medie)</label>
      <div className="barra-rapida" style={{ ['--bar-bottom' as string]: kb > 0 ? `${kb}px` : 'calc(58px + env(safe-area-inset-bottom))' } as React.CSSProperties}>
        <div className="chips-riga">
          {desc.trim()
            ? proposte.map((n) => <button type="button" className="chip" key={n.descrizione + n.entrata} onClick={() => { setDesc(n.descrizione); manuale.current = false }}>{n.descrizione}</button>)
            : <>{chips.map((f) => <button type="button" className="chip" key={f} onClick={() => { setDesc(f); manuale.current = false }}>{pref.some((p) => norm(p) === norm(f)) ? '★ ' : ''}{f}</button>)}<button type="button" className="chip piu" onClick={() => setGestPref(true)}>★ Scegli</button></>}
        </div>
        <button disabled={busy}>{busy ? 'Salvo…' : 'Salva'}</button>
      </div>
      {msg && <p className={'msg' + (/^(Errore|Compila|Attenzione)/.test(msg) ? ' err' : '')}>{msg}{ultimo && <button type="button" className="sec" style={{ marginLeft: 10 }} onClick={annulla}>Annulla</button>}</p>}
    </form>
  )
}
