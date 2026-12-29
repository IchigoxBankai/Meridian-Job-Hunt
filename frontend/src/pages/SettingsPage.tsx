import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2, Save, Trash2 } from 'lucide-react'
import { ApiKeyGuideCard } from '../components/ApiKeyGuideCard'
import { useAuth } from '../context/AuthContext'
import { apiFetch } from '../lib/api'
import { sourceLabel } from '../lib/constants'
import type { MatchWeights } from '../lib/types'

interface SettingsStatus {
  ai_configured: boolean
  has_own_key: boolean
  ai_key_hint: string
  byok_required: boolean
  ai_model: string
  match_weights: MatchWeights
  naukri_authorized_key: boolean
  linkedin_authorized_key: boolean
  indeed_authorized_key: boolean
}

export function SettingsPage() {
  const { logout } = useAuth()
  const navigate = useNavigate()
  const [status, setStatus] = useState<SettingsStatus | null>(null)
  const [weights, setWeights] = useState<MatchWeights | null>(null)
  const [enabledSources, setEnabledSources] = useState<string[]>(['naukri', 'linkedin', 'indeed'])
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [loading, setLoading] = useState(true)

  const load = async () => {
    try {
      const [s, p] = await Promise.all([
        apiFetch<SettingsStatus>('/api/settings/status'),
        apiFetch<{ preferences: { enabled_sources: string[]; match_weights: MatchWeights } }>('/api/profile'),
      ])
      setStatus(s)
      setWeights(p.preferences.match_weights)
      setEnabledSources(p.preferences.enabled_sources)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const saveWeightsAndSources = async () => {
    setErr('')
    setMsg('')
    await apiFetch('/api/profile', {
      method: 'PUT',
      body: JSON.stringify({ preferences: { match_weights: weights, enabled_sources: enabledSources } }),
    })
    setMsg('Saved matching weights and active job sources.')
  }

  const handleChangePassword = async () => {
    setErr('')
    setMsg('')
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
      })
      setCurrentPassword('')
      setNewPassword('')
      setMsg('Password updated successfully.')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Password change failed.')
    }
  }

  const handleDeleteAccount = async () => {
    if (!window.confirm('Permanently delete your account, resume, saved jobs, and tracking history? This cannot be undone.')) {
      return
    }
    await apiFetch('/api/auth/account', { method: 'DELETE' })
    logout()
    navigate('/signup')
  }

  const toggleSource = (src: string) => {
    setEnabledSources((prev) => (prev.includes(src) ? (prev.length > 1 ? prev.filter((x) => x !== src) : prev) : [...prev, src]))
  }

  if (loading || !status || !weights) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-5 w-5 animate-spin text-[#9E2A2B]" />
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-12">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#241712]">Settings</h1>
        <p className="mt-1 text-sm text-[#5C453B]">Manage job sources, AI match weights, server API configuration, and account security.</p>
      </div>

      {msg && <div className="rounded-md border border-[#E5B8B8] bg-[#F9EBEB] px-4 py-2.5 text-sm text-[#9E2A2B]">{msg}</div>}
      {err && <div className="rounded-md border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-700">{err}</div>}

      {/* Job Sources */}
      <section className="rounded-lg border border-[#DECFC2] bg-white p-6">
        <h2 className="text-sm font-semibold text-[#241712]">Job Source Connectors</h2>
        <p className="mt-1 text-xs text-[#8A6F62]">Toggle which platforms Meridian queries during live discovery.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          {(['naukri', 'linkedin', 'indeed'] as const).map((src) => {
            const active = enabledSources.includes(src)
            const hasAuthKey =
              src === 'naukri'
                ? status.naukri_authorized_key
                : src === 'linkedin'
                  ? status.linkedin_authorized_key
                  : status.indeed_authorized_key
            return (
              <button
                key={src}
                type="button"
                onClick={() => toggleSource(src)}
                className={`rounded-md border p-4 text-left transition ${
                  active ? 'border-[#9E2A2B] bg-[#F9EBEB]' : 'border-[#DECFC2] bg-white'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#241712]">{sourceLabel(src)}</span>
                  <span className={`text-[10px] font-semibold uppercase ${active ? 'text-[#9E2A2B]' : 'text-[#8A6F62]'}`}>
                    {active ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[#5C453B]">
                  {hasAuthKey ? 'Authorized provider key configured' : 'Public adapter (optional API key in .env)'}
                </p>
              </button>
            )
          })}
        </div>
      </section>

      {/* AI Match Weights */}
      <section className="rounded-lg border border-[#DECFC2] bg-white p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[#241712]">AI Match Scoring Weights</h2>
            <p className="mt-0.5 text-xs text-[#8A6F62]">Adjust how heavily each criterion contributes to the 0–100 score.</p>
          </div>
          <button
            onClick={() => void saveWeightsAndSources()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#9E2A2B] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#7E1F20]"
          >
            <Save className="h-3.5 w-3.5" /> Save Settings
          </button>
        </div>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {(Object.keys(weights) as (keyof MatchWeights)[]).map((k) => (
            <div key={k} className="rounded-md border border-[#DECFC2] bg-[#F6F1EC] p-3">
              <div className="flex justify-between text-xs">
                <span className="font-medium capitalize text-[#5C453B]">{k.replace('_', ' ')}</span>
                <span className="tabular-nums font-semibold text-[#241712]">{weights[k]}</span>
              </div>
              <input
                type="range"
                min={0}
                max={45}
                value={weights[k]}
                onChange={(e) => setWeights({ ...weights, [k]: Number(e.target.value) })}
                className="mt-2 w-full accent-[#9E2A2B]"
              />
            </div>
          ))}
        </div>
      </section>

      {/* Per-User BYOK Gemini Key */}
      <ApiKeyGuideCard
        hasOwnKey={status.has_own_key}
        keyHint={status.ai_key_hint}
        onSaved={() => void load()}
        onRemoved={() => void load()}
      />

      {/* Password & Danger Zone */}
      <section className="rounded-lg border border-[#DECFC2] bg-white p-6">
        <h2 className="text-sm font-semibold text-[#241712]">Account Security</h2>
        <div className="mt-3 grid max-w-xl gap-3 sm:grid-cols-2">
          <input
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current password"
            className="rounded-md border border-[#DECFC2] px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
          />
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password (min 6 chars)"
            className="rounded-md border border-[#DECFC2] px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
          />
        </div>
        <button
          onClick={() => void handleChangePassword()}
          className="mt-3 rounded-md border border-[#DECFC2] bg-[#F6F1EC] px-4 py-2 text-xs font-semibold text-[#241712] hover:bg-[#EFE6DC]"
        >
          Update Password
        </button>

        <div className="mt-6 border-t border-[#EADFD4] pt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-rose-700">Delete Account</h3>
          <p className="mt-1 text-xs text-[#5C453B]">
            Permanently deletes your account, uploaded resume file, preferences, saved jobs, tracking records, and chat history.
          </p>
          <button
            onClick={() => void handleDeleteAccount()}
            className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete My Account &amp; Data
          </button>
        </div>
      </section>
    </div>
  )
}
