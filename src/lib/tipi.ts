

export type Tipo = 'uscita' | 'entrata' | 'rimborso'

export type Sub = { id: number; nome: string; cat: string; tipo: 'uscita' | 'entrata'; ordC: number; ordS: number }

export type Riga = { id: number; data: string; descrizione: string; categoria: string; sottocategoria: string; importo: number; tipo: Tipo; straordinaria: boolean }

export type Tab = 'home' | 'nuovo' | 'mese' | 'analisi' | 'movimenti'

export type Mov = { id: number; data: string; descrizione: string; importo: number; tipo: Tipo; straordinaria: boolean; sottocategoria_id: number; sottocategorie: { nome: string; categorie: { nome: string } } }

export type R = { id: number; data: string; descrizione: string; categoria: string; sottocategoria: string; importo: number; tipo: Tipo; straordinaria: boolean }

export type Conferma = { titolo: string; testo: string; ok: string; azione: () => void }

export type Tema = { colore: string; modo: 'auto' | 'chiaro' | 'scuro' }

export type CatDb = { id: number; nome: string; tipo: 'uscita' | 'entrata'; attiva: boolean; ordine: number }

export type SubDb = { id: number; categoria_id: number; nome: string; attiva: boolean; ordine: number }
