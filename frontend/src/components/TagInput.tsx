import { useState, type KeyboardEvent } from 'react'
import { Plus, X } from 'lucide-react'

interface TagInputProps {
  label: string
  hint?: string
  placeholder?: string
  values: string[]
  onChange: (next: string[]) => void
  suggestions?: string[]
}

export function TagInput({
  label,
  hint,
  placeholder = 'Type to search or add custom...',
  values,
  onChange,
  suggestions = [],
}: TagInputProps) {
  const [draft, setDraft] = useState('')
  const [open, setOpen] = useState(false)

  const add = (raw: string) => {
    const clean = raw.trim()
    if (!clean) return
    if (!values.some((v) => v.toLowerCase() === clean.toLowerCase())) {
      onChange([...values, clean])
    }
    setDraft('')
  }

  const remove = (idx: number) => onChange(values.filter((_, i) => i !== idx))

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault()
      add(draft)
    } else if (e.key === 'Backspace' && !draft && values.length > 0) {
      remove(values.length - 1)
    }
  }

  const filteredSuggestions = suggestions.filter(
    (s) =>
      !values.some((v) => v.toLowerCase() === s.toLowerCase()) &&
      (!draft.trim() || s.toLowerCase().includes(draft.trim().toLowerCase()))
  )

  return (
    <div className="relative">
      <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">
        {label}
      </label>
      {hint && <p className="mb-1.5 text-xs text-[#8A6F62]">{hint}</p>}

      <div className="flex min-h-[40px] flex-wrap items-center gap-1.5 rounded-md border border-[#DECFC2] bg-white px-2.5 py-1.5 transition focus-within:border-[#9E2A2B] focus-within:ring-1 focus-within:ring-[#9E2A2B]/25">
        {values.map((tag, idx) => (
          <span
            key={`${tag}-${idx}`}
            className="inline-flex items-center gap-1 rounded bg-[#F9EBEB] px-2 py-0.5 text-xs font-medium text-[#9E2A2B]"
          >
            {tag}
            <button
              type="button"
              onClick={() => remove(idx)}
              className="rounded hover:bg-[#E5B8B8]/60"
              aria-label={`Remove ${tag}`}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          type="text"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          className="min-w-[140px] flex-1 bg-transparent py-0.5 text-sm text-[#241712] outline-none placeholder:text-[#A28B7E]"
        />
        {draft.trim() && (
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => add(draft)}
            className="inline-flex items-center rounded bg-[#9E2A2B] p-1 text-white hover:bg-[#7E1F20]"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {open && filteredSuggestions.length > 0 && (
        <div className="absolute z-30 mt-1 max-h-44 w-full overflow-y-auto rounded-md border border-[#DECFC2] bg-white p-1.5 shadow-md">
          {filteredSuggestions.slice(0, 10).map((s) => (
            <button
              key={s}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => add(s)}
              className="flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-xs font-medium text-[#241712] hover:bg-[#EFE6DC]"
            >
              <span>{s}</span>
              <Plus className="h-3 w-3 text-[#8A6F62]" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
