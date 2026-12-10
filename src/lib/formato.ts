import type { R, Tipo } from './tipi'

export const eur = (n: number) => new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format(n)

export const oggi = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)

export const sposta = (m: string, d: number) => {
  const [y, mo] = m.split('-').map(Number)
  const dt = new Date(y, mo - 1 + d, 1)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`
}

export const nomeMese = (m: string) => {
  const [y, mo] = m.split('-').map(Number)
  return new Date(y, mo - 1, 1).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' })
}

export const netto = (r: { importo: number; tipo: Tipo }) => (r.tipo === 'uscita' ? r.importo : r.tipo === 'rimborso' ? -r.importo : 0)

export const somma = (x: R[]) => Math.round(x.reduce((a, r) => a + netto(r), 0) * 100) / 100

export const breve = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1).replace('.', ',').replace(',0', '')}k` : String(Math.round(n)))

export const colorCat = (i: number) => `hsl(${(i * 137.5) % 360} 58% 50%)`

export const ym = (d: string) => d.slice(0, 7)

export const med = (a: number[]) => { const x = [...a].sort((p, q) => p - q); return x.length ? x[Math.floor(x.length / 2)] : 0 }

export const nomeBreve = (k: string) => new Date(+k.slice(0, 4), +k.slice(5) - 1, 1).toLocaleDateString('it-IT', { month: 'short' })
