import { useEffect, useState } from 'react'
import { journalDate } from './date'

/** Tanggal jurnal hari ini, ikut berganti saat aplikasi dibiarkan terbuka. */
export function useToday() {
  const [today, setToday] = useState(() => journalDate())
  useEffect(() => {
    const check = () => setToday(journalDate())
    const timer = setInterval(check, 30_000)
    document.addEventListener('visibilitychange', check)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [])
  return today
}
