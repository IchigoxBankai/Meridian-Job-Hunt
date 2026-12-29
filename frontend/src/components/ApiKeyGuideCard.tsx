import { useState } from 'react'
import { CheckCircle2, ExternalLink, KeyRound, Loader2, ShieldCheck, Trash2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { apiFetch } from '../lib/api'

interface ApiKeyGuideCardProps {
  compact?: boolean
  keyHint?: string
  hasOwnKey?: boolean
  onSaved?: (hint: string) => void
  onRemoved?: () => void
}

export function ApiKeyGuideCard({
  compact = false,
  keyHint = '',
  hasOwnKey = false,
  onSaved,
  onRemoved,
}: ApiKeyGuideCardProps) {
  const { refreshUser } = useAuth()
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const handleSave = async () => {
    setErr('')
    setMsg('')
    if (!draft.trim()) return
    setSaving(true)
    try {
      const res = await apiFetch<{ ai_key_hint: string }>('/api/settings/gemini-key', {
        method: 'POST',
        body: JSON.stringify({ gemini_api_key: draft.trim() }),
      })
      setDraft('')
      setMsg(`Saved privately (${res.ai_key_hint}). AI features are now active for your account!`)
      await refreshUser()
      onSaved?.(res.ai_key_hint)
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not save API key.')
    } finally {
      setSaving(false)
    }
  }

  const handleRemove = async () => {
    setErr('')
    setMsg('')
    try {
      await apiFetch('/api/settings/gemini-key', { method: 'DELETE' })
      setMsg('Removed your API key from your account.')
      await refreshUser()
      onRemoved?.()
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Could not remove API key.')
    }
  }

  return (
    <div className="rounded-lg border border-[#E5B8B8] bg-[#F9EBEB]/70 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#9E2A2B] text-white">
            <KeyRound className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-[#241712]">
              {hasOwnKey ? 'Your Personal Gemini API Key is Active' : 'Add Your Free Gemini API Key to Unlock AI'}
            </h3>
            <p className="mt-0.5 text-xs text-[#5C453B]">
              {hasOwnKey
                ? `Connected key: ${keyHint || 'Saved securely'}. Only your account can use this key.`
                : 'Each user brings their own free key — Meridian never shares or charges the site owner’s key.'}
            </p>
          </div>
        </div>

        <a
          href="https://aistudio.google.com/apikey"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1.5 rounded-md border border-[#E5B8B8] bg-white px-3 py-1.5 text-xs font-semibold text-[#9E2A2B] transition hover:bg-[#EFE6DC]"
        >
          Get Free Key
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>

      {!compact && (
        <ol className="mt-4 grid gap-2 rounded-md border border-[#DECFC2] bg-white p-3.5 text-xs text-[#5C453B] sm:grid-cols-3">
          <li>
            <strong className="text-[#241712]">1. Open Google AI Studio</strong>
            <br />
            Visit{' '}
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="font-medium text-[#9E2A2B] underline"
            >
              aistudio.google.com/apikey
            </a>{' '}
            and sign in with Google.
          </li>
          <li>
            <strong className="text-[#241712]">2. Create API Key</strong>
            <br />
            Click <em>&ldquo;Create API key&rdquo;</em> and copy the key (free tier is enough for daily job matching).
          </li>
          <li>
            <strong className="text-[#241712]">3. Paste &amp; Save Below</strong>
            <br />
            It’s encrypted for your account and remembered every time you log back in.
          </li>
        </ol>
      )}

      {msg && (
        <div className="mt-3 flex items-center gap-1.5 rounded-md border border-[#C5E0D5] bg-white px-3 py-2 text-xs font-medium text-[#241712]">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          {msg}
        </div>
      )}
      {err && (
        <div className="mt-3 rounded-md border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {err}
        </div>
      )}

      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <input
          type="password"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={hasOwnKey ? 'Paste a new key to replace your current one...' : 'Paste your Gemini API key here (AIza...)'}
          className="flex-1 rounded-md border border-[#DECFC2] bg-white px-3 py-2 text-sm text-[#241712] outline-none focus:border-[#9E2A2B]"
        />
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving || !draft.trim()}
          className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#9E2A2B] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#7E1F20] disabled:opacity-50"
        >
          {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {hasOwnKey ? 'Update My Key' : 'Save My Key'}
        </button>
        {hasOwnKey && (
          <button
            type="button"
            onClick={() => void handleRemove()}
            className="inline-flex items-center justify-center gap-1 rounded-md border border-[#DECFC2] bg-white px-3 py-2 text-xs font-medium text-[#5C453B] hover:text-rose-700"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Remove
          </button>
        )}
      </div>

      <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-[#8A6F62]">
        <ShieldCheck className="h-3.5 w-3.5 text-[#9E2A2B]" />
        Encrypted server-side with Fernet (linked strictly to your account). Never exposed to other users or frontend bundles.
      </p>
    </div>
  )
}
