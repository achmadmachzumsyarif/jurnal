interface Props {
  label: string
  value: string
  shown: boolean
  autoComplete: 'new-password' | 'current-password'
  onChange: (value: string) => void
}

export function PasswordField({ label, value, shown, autoComplete, onChange }: Props) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        type={shown ? 'text' : 'password'}
        value={value}
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  )
}
