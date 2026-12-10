import type { Tema } from './tipi'

export const COLORI = ['#0f766e', '#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#16a34a']

export const luce = (h: string) => {
  const n = parseInt(h.slice(1), 16), f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
  return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255)
}

export function leggiTema(): Tema {
  try { return { colore: '#0f766e', modo: 'auto', ...JSON.parse(localStorage.getItem('tema') ?? '{}') } } catch { return { colore: '#0f766e', modo: 'auto' } }
}
