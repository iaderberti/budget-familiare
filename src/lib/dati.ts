import { useEffect, useState } from 'react'
import { oggi } from './formato'
import { supabase } from './supabase'
import type { R, Sub } from './tipi'

export function useCarica<T>(fn: () => Promise<T>, init: T, dep: unknown[]) {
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

export async function righeAnno(anno: string) {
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

export function useRighe(anno: string, v: number, on = true) { return useCarica<R[]>(() => (on ? righeAnno(anno) : Promise.resolve([])), [], [anno, v, on]) }

export function useBudget(v: number) {
  return useCarica(async () => {
    const { data } = await supabase.from('sottocategorie').select('nome,budget_mensile,categorie(nome)').not('budget_mensile', 'is', null)
    return new Map(((data ?? []) as unknown as { nome: string; budget_mensile: number; categorie: { nome: string } }[]).map((x) => [`${x.categorie.nome}|${x.nome}`, Number(x.budget_mensile)]))
  }, new Map<string, number>(), [v])
}

export async function esportaCsv() {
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

export const gruppiDi = (subs: Sub[], classe: string) => {
  const m = new Map<string, Sub[]>()
  subs.filter((x) => x.tipo === classe).forEach((x) => m.set(x.cat, [...(m.get(x.cat) ?? []), x]))
  return [...m.entries()]
}
