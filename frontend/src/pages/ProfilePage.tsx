import { useEffect, useState } from 'react'
import { Loader2, Save } from 'lucide-react'
import { ComboSelect } from '../components/ComboSelect'
import { TagInput } from '../components/TagInput'
import { useAuth } from '../context/AuthContext'
import { apiFetch } from '../lib/api'
import {
  ALL_INDIA_CITIES,
  CITIES_BY_STATE,
  CITY_SUGGESTIONS,
  COLLEGE_OPTIONS,
  COUNTRIES,
  EMPLOYMENT_STATUS_OPTIONS,
  EMPLOYMENT_TYPES,
  EXPERIENCE_LEVELS,
  GRADUATION_YEARS,
  INDIA_STATES,
  QUALIFICATION_OPTIONS,
  ROLE_SUGGESTIONS,
  SKILL_SUGGESTIONS,
  WORK_ARRANGEMENTS,
} from '../lib/constants'
import type { ProfileCompletion, User, UserPreferences } from '../lib/types'

export function ProfilePage() {
  const { setUserDirect } = useAuth()
  const [userForm, setUserForm] = useState<Partial<User>>({})
  const [prefs, setPrefs] = useState<UserPreferences | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    ;(async () => {
      try {
        const res = await apiFetch<{ user: User; preferences: UserPreferences }>('/api/profile')
        setUserForm(res.user)
        setPrefs(res.preferences)
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const save = async () => {
    if (!prefs) return
    setSaving(true)
    setMsg('')
    try {
      const res = await apiFetch<{ user: User; preferences: UserPreferences; completion: ProfileCompletion }>(
        '/api/profile',
        {
          method: 'PUT',
          body: JSON.stringify({
            user: {
              full_name: userForm.full_name || '',
              phone: userForm.phone || '',
              city: userForm.city || '',
              state: userForm.state || '',
              country: userForm.country || 'India',
              employment_status: userForm.employment_status || '',
              highest_qualification: userForm.highest_qualification || '',
              college: userForm.college || '',
              graduation_year: userForm.graduation_year || '',
            },
            preferences: prefs,
          }),
        }
      )
      setUserDirect(res.user, res.completion)
      setMsg('Profile & preferences saved. Future searches and AI matches will use these updates.')
    } finally {
      setSaving(false)
    }
  }

  const toggleArr = (list: string[], value: string) =>
    list.includes(value) ? (list.length > 1 ? list.filter((x) => x !== value) : list) : [...list, value]

  if (loading || !prefs) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-5 w-5 animate-spin text-[#9E2A2B]" />
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#241712]">My Profile</h1>
          <p className="mt-1 text-sm text-[#5C453B]">Any change here updates future searches and invalidates stale match caches.</p>
        </div>
        <button
          onClick={() => void save()}
          disabled={saving}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#9E2A2B] px-4 py-2 text-sm font-medium text-white hover:bg-[#7E1F20] disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save Changes
        </button>
      </div>

      {msg && <div className="rounded-md border border-[#E5B8B8] bg-[#F9EBEB] px-4 py-2.5 text-sm font-medium text-[#9E2A2B]">{msg}</div>}

      {/* Personal */}
      <section className="rounded-lg border border-[#DECFC2] bg-white p-6">
        <h2 className="mb-4 text-sm font-semibold text-[#241712]">Personal &amp; Education</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">Full Name</label>
            <input value={userForm.full_name || ''} onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })} className="w-full rounded-md border border-[#DECFC2] px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">Phone</label>
            <input value={userForm.phone || ''} onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })} className="w-full rounded-md border border-[#DECFC2] px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">Employment Status</label>
            <select value={userForm.employment_status || ''} onChange={(e) => setUserForm({ ...userForm, employment_status: e.target.value })} className="w-full rounded-md border border-[#DECFC2] bg-white px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]">
              <option value="">Select status...</option>
              {EMPLOYMENT_STATUS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>
          <ComboSelect label="Country" value={userForm.country || 'India'} onChange={(val) => setUserForm({ ...userForm, country: val })} options={COUNTRIES} placeholder="Select country..." />
          <ComboSelect label="State" value={userForm.state || ''} onChange={(val) => setUserForm({ ...userForm, state: val })} options={(!userForm.country || userForm.country === 'India') ? INDIA_STATES : []} placeholder="Select or type state..." />
          <ComboSelect label="City" value={userForm.city || ''} onChange={(val) => setUserForm({ ...userForm, city: val })} options={(userForm.state && CITIES_BY_STATE[userForm.state]) || ALL_INDIA_CITIES} placeholder="Select or type city..." />
          <ComboSelect label="Highest Qualification" value={userForm.highest_qualification || ''} onChange={(val) => setUserForm({ ...userForm, highest_qualification: val })} options={QUALIFICATION_OPTIONS} placeholder="Select qualification..." />
          <ComboSelect label="College / University" value={userForm.college || ''} onChange={(val) => setUserForm({ ...userForm, college: val })} options={COLLEGE_OPTIONS} placeholder="Select or type college..." />
          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">Graduation Year</label>
            <select value={userForm.graduation_year || ''} onChange={(e) => setUserForm({ ...userForm, graduation_year: e.target.value })} className="w-full rounded-md border border-[#DECFC2] bg-white px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]">
              <option value="">Select year...</option>
              {GRADUATION_YEARS.map((yr) => (
                <option key={yr} value={yr}>{yr}</option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Preferences */}
      <section className="space-y-5 rounded-lg border border-[#DECFC2] bg-white p-6">
        <h2 className="text-sm font-semibold text-[#241712]">Job Preferences</h2>
        <TagInput label="Preferred Job Titles" values={prefs.preferred_job_titles} onChange={(v) => setPrefs({ ...prefs, preferred_job_titles: v })} suggestions={ROLE_SUGGESTIONS} />
        <TagInput label="Alternative Titles" values={prefs.alternative_job_titles} onChange={(v) => setPrefs({ ...prefs, alternative_job_titles: v })} suggestions={ROLE_SUGGESTIONS} />
        <TagInput label="Preferred Cities" values={prefs.preferred_cities} onChange={(v) => setPrefs({ ...prefs, preferred_cities: v })} suggestions={CITY_SUGGESTIONS} />

        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">Employment Types</label>
          <div className="flex flex-wrap gap-2">
            {EMPLOYMENT_TYPES.map((t) => (
              <button key={t.id} type="button" onClick={() => setPrefs({ ...prefs, employment_types: toggleArr(prefs.employment_types, t.id) })} className={`rounded-md border px-3 py-1.5 text-xs font-medium ${prefs.employment_types.includes(t.id) ? 'border-[#9E2A2B] bg-[#9E2A2B] text-white' : 'border-[#DECFC2] bg-white text-[#5C453B]'}`}>
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">Work Arrangements</label>
          <div className="flex flex-wrap gap-2">
            {WORK_ARRANGEMENTS.map((w) => (
              <button key={w.id} type="button" onClick={() => setPrefs({ ...prefs, work_arrangements: toggleArr(prefs.work_arrangements, w.id) })} className={`rounded-md border px-3 py-1.5 text-xs font-medium ${prefs.work_arrangements.includes(w.id) ? 'border-[#9E2A2B] bg-[#F9EBEB] text-[#9E2A2B]' : 'border-[#DECFC2] bg-white text-[#5C453B]'}`}>
                {w.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#5C453B]">Experience Level</label>
            <select value={prefs.experience_level} onChange={(e) => setPrefs({ ...prefs, experience_level: e.target.value })} className="w-full rounded-md border border-[#DECFC2] bg-white px-2.5 py-2 text-sm outline-none focus:border-[#9E2A2B]">
              {EXPERIENCE_LEVELS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#5C453B]">Currency</label>
            <select value={prefs.salary_currency} onChange={(e) => setPrefs({ ...prefs, salary_currency: e.target.value })} className="w-full rounded-md border border-[#DECFC2] bg-white px-2.5 py-2 text-sm outline-none focus:border-[#9E2A2B]">
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#5C453B]">Min Salary</label>
            <input type="number" value={prefs.salary_min ?? ''} onChange={(e) => setPrefs({ ...prefs, salary_min: e.target.value ? Number(e.target.value) : null, salary_max: null })} className="w-full rounded-md border border-[#DECFC2] px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]" />
          </div>
        </div>
      </section>

      {/* Skills */}
      <section className="space-y-4 rounded-lg border border-[#DECFC2] bg-white p-6">
        <h2 className="text-sm font-semibold text-[#241712]">Skills &amp; Qualifications</h2>
        <TagInput label="Technical Skills" values={prefs.technical_skills} onChange={(v) => setPrefs({ ...prefs, technical_skills: v })} suggestions={SKILL_SUGGESTIONS} />
        <TagInput label="Programming Languages" values={prefs.programming_languages} onChange={(v) => setPrefs({ ...prefs, programming_languages: v })} />
        <TagInput label="Frameworks" values={prefs.frameworks} onChange={(v) => setPrefs({ ...prefs, frameworks: v })} />
        <TagInput label="Tools" values={prefs.tools} onChange={(v) => setPrefs({ ...prefs, tools: v })} />
      </section>
    </div>
  )
}
