const line = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const

export const BackIcon = () => (
  <svg width="22" height="22" viewBox="0 0 20 20" strokeWidth="2" {...line}><path d="M12.5 4 L6.5 10 L12.5 16" /></svg>
)
export const PenIcon = ({ size = 21 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 20 20" strokeWidth="1.8" {...line}><path d="M3.5 16.5 L4.5 12.5 L13 4 L16 7 L7.5 15.5Z" /></svg>
)
export const TrashIcon = () => (
  <svg width="21" height="21" viewBox="0 0 20 20" strokeWidth="1.8" {...line}><path d="M3.5 5.5 H16.5 M7.5 5.5 V3.5 H12.5 V5.5 M5 5.5 L6 16.5 H14 L15 5.5 M8.5 8.5 V13.5 M11.5 8.5 V13.5" /></svg>
)
export const ChevronDown = () => (
  <svg width="16" height="16" viewBox="0 0 16 16" strokeWidth="2" {...line}><path d="M4 6 L8 10 L12 6" /></svg>
)
export const ChevronRight = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" strokeWidth="2" {...line}><path d="M7 4 L12 9 L7 14" /></svg>
)
export const CloseIcon = () => (
  <svg width="18" height="18" viewBox="0 0 18 18" strokeWidth="2" {...line}><path d="M4 4 L14 14 M14 4 L4 14" /></svg>
)
export const SearchIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" strokeWidth="1.8" {...line}><circle cx="11" cy="11" r="6.5" /><path d="M16 16 L20.5 20.5" /></svg>
)
export const PlusIcon = () => (
  <svg width="22" height="22" viewBox="0 0 22 22" strokeWidth="2" {...line}><path d="M11 4 V18 M4 11 H18" /></svg>
)
export const HomeIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" strokeWidth="1.8" {...line}><path d="M4 11 L12 4 L20 11 V20 H14 V14 H10 V20 H4Z" /></svg>
)
export const CalendarIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" strokeWidth="1.8" {...line}><path d="M4 6 H20 V20 H4Z M4 10.5 H20 M8.5 3.5 V7 M15.5 3.5 V7" /></svg>
)
export const SheetIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" strokeWidth="1.8" {...line}><path d="M6 3.5 H19 V20.5 H6Z M4 8 H8 M4 12 H8 M4 16 H8 M11.5 9 H15.5 M11.5 13 H15.5" /></svg>
)
export const SettingsIcon = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" strokeWidth="1.8" {...line}>
    <path d="M4 8 H10 M15 8 H20 M4 16 H8 M13 16 H20" /><circle cx="12.5" cy="8" r="2.5" /><circle cx="10.5" cy="16" r="2.5" />
  </svg>
)
export const BookArt = () => (
  <svg className="book" width="170" height="150" viewBox="0 0 170 150" strokeWidth="3" {...line}>
    <path d="M85 40 C66 24 38 22 14 30 V124 C38 116 66 118 85 134 C104 118 132 116 156 124 V30 C132 22 104 24 85 40Z M85 40 V134" />
    <path d="M32 52 C44 49 56 50 68 56 M32 70 C44 67 56 68 68 74 M32 88 C40 86 46 86 52 88" />
    <path d="M104 96 L108 80 L140 46 L150 56 L118 90Z" stroke="#FFFFFF" />
  </svg>
)
export const lockArt = (
  <svg width="44" height="44" viewBox="0 0 44 44" {...line} stroke="#FFC58F" strokeWidth="2.6"><path d="M9 20 H35 V38 H9Z M14 20 V14 Q14 6 22 6 Q30 6 30 14 V20 M22 27 V31" /></svg>
)
