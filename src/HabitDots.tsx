/** Titik Minggu sampai Sabtu. `later` menandai hari yang belum tiba. */
export function HabitDots({ week, later = [] }: { week: boolean[]; later?: boolean[] }) {
  return (
    <span className="dots" aria-hidden="true">
      {week.map((done, i) => <span key={i} className={done ? 'done' : later[i] ? 'later' : undefined} />)}
    </span>
  )
}
