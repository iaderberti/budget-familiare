import { useEffect, useState } from 'react'

// Altezza della tastiera su smartphone (0 se chiusa): serve a tenere la barra rapida appena sopra la tastiera
export function useTastiera() {
  const [kb, setKb] = useState(0)
  useEffect(() => {
    const v = window.visualViewport
    if (!v) return
    const f = () => { const h = Math.round(window.innerHeight - v.height - v.offsetTop); setKb(h > 120 ? h : 0) }
    f()
    v.addEventListener('resize', f); v.addEventListener('scroll', f)
    return () => { v.removeEventListener('resize', f); v.removeEventListener('scroll', f) }
  }, [])
  return kb
}
