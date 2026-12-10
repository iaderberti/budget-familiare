import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { breve, eur, nomeMese, oggi, somma, sposta } from '../lib/formato'
import { assi } from '../lib/grafici'
import type { R } from '../lib/tipi'

export function Cumulata({ cur, prev, m }: { cur: R[]; prev: R[]; m: string }) {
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
