import { useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'

interface ComboSelectProps {
  label: string
  value: string
  onChange: (val: string) => void
  options: string[]
  placeholder?: string
  allowCustom?: boolean
}

export function ComboSelect({
  label,
  value,
  onChange,
  options,
  placeholder = 'Select or type...',
  allowCustom = true,
}: ComboSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')

  const activeFilter = open ? query.trim().toLowerCase() : ''
  const filtered = activeFilter
    ? options.filter((o) => o.toLowerCase().includes(activeFilter))
    : options

  const exactMatch = options.some((o) => o.toLowerCase() === query.trim().toLowerCase())

  return (
    <div className="relative">
      <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">
        {label}
      </label>
      <div className="relative flex items-center">
        <input
          type="text"
          value={open ? query : value}
          onFocus={() => {
            setQuery(value)
            setOpen(true)
          }}
          onChange={(e) => {
            setQuery(e.target.value)
            if (allowCustom) onChange(e.target.value)
            setOpen(true)
          }}
          onBlur={() => {
            window.setTimeout(() => {
              setOpen(false)
              setQuery('')
            }, 150)
          }}
          placeholder={placeholder}
          className="w-full rounded-md border border-[#DECFC2] bg-white py-2 pr-8 pl-3 text-sm text-[#241712] outline-none transition focus:border-[#9E2A2B]"
        />
        <button
          type="button"
          tabIndex={-1}
          onMouseDown={(e) => {
            e.preventDefault()
            if (open) {
              setOpen(false)
              setQuery('')
            } else {
              setQuery('')
              setOpen(true)
            }
          }}
          className="absolute right-2 text-[#8A6F62] hover:text-[#241712]"
          aria-label={`Toggle ${label}`}
        >
          <ChevronDown className={`h-4 w-4 transition ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {open && (
        <div className="absolute z-40 mt-1 max-h-56 w-full overflow-y-auto rounded-md border border-[#DECFC2] bg-white p-1 shadow-lg">
          {filtered.length > 0 ? (
            filtered.map((opt) => {
              const selected = opt.toLowerCase() === value.toLowerCase()
              return (
                <button
                  key={opt}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault()
                    onChange(opt)
                    setQuery('')
                    setOpen(false)
                  }}
                  className={`flex w-full items-center justify-between rounded px-2.5 py-1.5 text-left text-xs font-medium transition ${
                    selected
                      ? 'bg-[#F9EBEB] text-[#9E2A2B]'
                      : 'text-[#241712] hover:bg-[#EFE6DC]'
                  }`}
                >
                  <span className="truncate">{opt}</span>
                  {selected && <Check className="h-3.5 w-3.5 shrink-0 text-[#9E2A2B]" />}
                </button>
              )
            })
          ) : allowCustom && query.trim() ? (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault()
                onChange(query.trim())
                setQuery('')
                setOpen(false)
              }}
              className="w-full rounded px-2.5 py-1.5 text-left text-xs font-medium text-[#9E2A2B] hover:bg-[#F9EBEB]"
            >
              Use custom: &ldquo;{query.trim()}&rdquo;
            </button>
          ) : (
            <div className="px-2.5 py-2 text-xs text-[#8A6F62]">No matches found</div>
          )}

          {allowCustom && query.trim() && filtered.length > 0 && !exactMatch && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault()
                onChange(query.trim())
                setQuery('')
                setOpen(false)
              }}
              className="mt-1 w-full rounded border-t border-[#EADFD4] px-2.5 py-1.5 text-left text-xs font-medium text-[#9E2A2B] hover:bg-[#F9EBEB]"
            >
              Use custom: &ldquo;{query.trim()}&rdquo;
            </button>
          )}
        </div>
      )}
    </div>
  )
}
