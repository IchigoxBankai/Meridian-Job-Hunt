import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeft, ArrowRight, Check, Loader2 } from 'lucide-react'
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

const STEPS = [
  { num: 1, title: 'Personal Info' },
  { num: 2, title: 'Job Preferences' },
  { num: 3, title: 'Skills & Qualifications' },
  { num: 4, title: 'Additional' },
]

export function OnboardingPage() {
  const navigate = useNavigate()
  const { setUserDirect } = useAuth()
  const [step, setStep] = useState(1)
  const [userForm, setUserForm] = useState<Partial<User>>({})
  const [prefs, setPrefs] = useState<UserPreferences | null>(null)
  const [saving, setSaving] = useState(false)
  const [statusMsg, setStatusMsg] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    ;(async () => {
      try {
        const res = await apiFetch<{ user: User; preferences: UserPreferences }>('/api/profile')
        setUserForm(res.user)
        setPrefs(res.preferences)
        setStep(Math.min(4, Math.max(1, res.user.onboarding_step || 1)))
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const persist = async (nextStep: number, complete = false) => {
    if (!prefs) return
    setSaving(true)
    setStatusMsg('')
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
              onboarding_step: nextStep,
              onboarding_completed: complete,
            },
            preferences: prefs,
          }),
        }
      )
      setUserDirect(res.user, res.completion)
      setStatusMsg('Progress saved')
      if (complete) navigate('/resume')
      else setStep(nextStep)
    } finally {
      setSaving(false)
    }
  }

  const toggleArr = (list: string[], value: string) =>
    list.includes(value) ? (list.length > 1 ? list.filter((x) => x !== value) : list) : [...list, value]

  if (loading || !prefs) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F6F1EC]">
        <Loader2 className="h-5 w-5 animate-spin text-[#9E2A2B]" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-[#F6F1EC] px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-3xl">
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#9E2A2B] text-sm font-bold text-white">
              M
            </div>
            <div>
              <div className="text-sm font-bold text-[#241712]">Meridian Setup</div>
              <div className="text-xs text-[#8A6F62]">Personalize your job discovery engine</div>
            </div>
          </div>
          {statusMsg && <span className="text-xs font-medium text-[#9E2A2B]">{statusMsg}</span>}
        </div>

        {/* Progress indicator */}
        <div className="mb-8 grid grid-cols-4 gap-2">
          {STEPS.map((s) => {
            const done = step > s.num
            const active = step === s.num
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => void persist(s.num)}
                className="text-left"
              >
                <div
                  className={`h-1.5 rounded-full transition ${
                    done || active ? 'bg-[#9E2A2B]' : 'bg-[#DECFC2]'
                  }`}
                />
                <div className="mt-2 flex items-center gap-1.5 text-xs font-medium">
                  <span className={active ? 'text-[#9E2A2B] font-semibold' : done ? 'text-[#241712]' : 'text-[#8A6F62]'}>
                    {done ? <Check className="inline h-3.5 w-3.5 text-[#9E2A2B]" /> : `${s.num}.`} {s.title}
                  </span>
                </div>
              </button>
            )
          })}
        </div>

        {/* Card */}
        <div className="rounded-lg border border-[#DECFC2] bg-white p-6 shadow-xs sm:p-8">
          {step === 1 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-semibold text-[#241712]">Personal Information</h1>
                <p className="mt-1 text-sm text-[#5C453B]">Tell us about your background and current location.</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">Full name *</label>
                  <input
                    value={userForm.full_name || ''}
                    onChange={(e) => setUserForm({ ...userForm, full_name: e.target.value })}
                    className="w-full rounded-md border border-[#DECFC2] px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">Phone (optional)</label>
                  <input
                    value={userForm.phone || ''}
                    onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
                    placeholder="+91 ..."
                    className="w-full rounded-md border border-[#DECFC2] px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
                  />
                </div>
                <ComboSelect
                  label="Country"
                  value={userForm.country || 'India'}
                  onChange={(val) => setUserForm({ ...userForm, country: val })}
                  options={COUNTRIES}
                  placeholder="Select country..."
                />
                <ComboSelect
                  label="State"
                  value={userForm.state || ''}
                  onChange={(val) => setUserForm({ ...userForm, state: val })}
                  options={(!userForm.country || userForm.country === 'India') ? INDIA_STATES : []}
                  placeholder="Select or type state..."
                />
                <ComboSelect
                  label="City"
                  value={userForm.city || ''}
                  onChange={(val) => setUserForm({ ...userForm, city: val })}
                  options={(userForm.state && CITIES_BY_STATE[userForm.state]) || ALL_INDIA_CITIES}
                  placeholder="Select or type city..."
                />
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">Current Status</label>
                  <select
                    value={userForm.employment_status || ''}
                    onChange={(e) => setUserForm({ ...userForm, employment_status: e.target.value })}
                    className="w-full rounded-md border border-[#DECFC2] bg-white px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
                  >
                    <option value="">Select status...</option>
                    {EMPLOYMENT_STATUS_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
                <ComboSelect
                  label="Highest Qualification"
                  value={userForm.highest_qualification || ''}
                  onChange={(val) => setUserForm({ ...userForm, highest_qualification: val })}
                  options={QUALIFICATION_OPTIONS}
                  placeholder="Select qualification..."
                />
                <ComboSelect
                  label="College / University"
                  value={userForm.college || ''}
                  onChange={(val) => setUserForm({ ...userForm, college: val })}
                  options={COLLEGE_OPTIONS}
                  placeholder="Select or type college..."
                />
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">Graduation Year</label>
                  <select
                    value={userForm.graduation_year || ''}
                    onChange={(e) => setUserForm({ ...userForm, graduation_year: e.target.value })}
                    className="w-full rounded-md border border-[#DECFC2] bg-white px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
                  >
                    <option value="">Select year...</option>
                    {GRADUATION_YEARS.map((yr) => (
                      <option key={yr} value={yr}>{yr}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div>
                <h1 className="text-xl font-semibold text-[#241712]">Job Preferences</h1>
                <p className="mt-1 text-sm text-[#5C453B]">These shape every live search across Naukri, LinkedIn &amp; Indeed.</p>
              </div>
              <TagInput
                label="Preferred Job Titles"
                values={prefs.preferred_job_titles}
                onChange={(v) => setPrefs({ ...prefs, preferred_job_titles: v })}
                suggestions={ROLE_SUGGESTIONS}
              />
              <TagInput
                label="Alternative Job Titles (optional)"
                values={prefs.alternative_job_titles}
                onChange={(v) => setPrefs({ ...prefs, alternative_job_titles: v })}
                suggestions={ROLE_SUGGESTIONS}
              />

              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">Employment Type</label>
                <div className="flex flex-wrap gap-2">
                  {EMPLOYMENT_TYPES.map((t) => {
                    const active = prefs.employment_types.includes(t.id)
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setPrefs({ ...prefs, employment_types: toggleArr(prefs.employment_types, t.id) })}
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                          active ? 'border-[#9E2A2B] bg-[#9E2A2B] text-white' : 'border-[#DECFC2] bg-white text-[#5C453B] hover:bg-[#EFE6DC]'
                        }`}
                      >
                        {t.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">Work Arrangement</label>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {WORK_ARRANGEMENTS.map((w) => {
                    const active = prefs.work_arrangements.includes(w.id)
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => setPrefs({ ...prefs, work_arrangements: toggleArr(prefs.work_arrangements, w.id) })}
                        className={`rounded-md border p-3 text-left transition ${
                          active ? 'border-[#9E2A2B] bg-[#F9EBEB] text-[#9E2A2B]' : 'border-[#DECFC2] bg-white text-[#5C453B]'
                        }`}
                      >
                        <div className="text-sm font-semibold">{w.label}</div>
                        <div className="text-xs opacity-75">{w.desc}</div>
                      </button>
                    )
                  })}
                </div>
              </div>

              <TagInput
                label="Preferred Cities"
                values={prefs.preferred_cities}
                onChange={(v) => setPrefs({ ...prefs, preferred_cities: v })}
                suggestions={CITY_SUGGESTIONS}
              />

              <div className="flex flex-wrap gap-5 text-xs font-medium text-[#5C453B]">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={prefs.anywhere_in_india}
                    onChange={(e) => setPrefs({ ...prefs, anywhere_in_india: e.target.checked })}
                    className="h-4 w-4 accent-[#9E2A2B]"
                  />
                  Anywhere in India
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={prefs.international_opportunities}
                    onChange={(e) => setPrefs({ ...prefs, international_opportunities: e.target.checked })}
                    className="h-4 w-4 accent-[#9E2A2B]"
                  />
                  Open to international
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={prefs.willing_to_relocate}
                    onChange={(e) => setPrefs({ ...prefs, willing_to_relocate: e.target.checked })}
                    className="h-4 w-4 accent-[#9E2A2B]"
                  />
                  Willing to relocate
                </label>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">Experience Level</label>
                <div className="flex flex-wrap gap-2">
                  {EXPERIENCE_LEVELS.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => setPrefs({ ...prefs, experience_level: l.id })}
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium transition ${
                        prefs.experience_level === l.id
                          ? 'border-[#9E2A2B] bg-[#F9EBEB] text-[#9E2A2B]'
                          : 'border-[#DECFC2] bg-white text-[#5C453B]'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5C453B]">Currency</label>
                  <select
                    value={prefs.salary_currency}
                    onChange={(e) => setPrefs({ ...prefs, salary_currency: e.target.value })}
                    className="w-full rounded-md border border-[#DECFC2] bg-white px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
                  >
                    <option value="INR">INR (₹)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5C453B]">Period</label>
                  <select
                    value={prefs.salary_period}
                    onChange={(e) => setPrefs({ ...prefs, salary_period: e.target.value as 'annual' | 'monthly' })}
                    className="w-full rounded-md border border-[#DECFC2] bg-white px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
                  >
                    <option value="annual">Annual</option>
                    <option value="monthly">Monthly</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5C453B]">Min Salary</label>
                  <input
                    type="number"
                    placeholder="300000"
                    value={prefs.salary_min ?? ''}
                    onChange={(e) => setPrefs({ ...prefs, salary_min: e.target.value ? Number(e.target.value) : null, salary_max: null })}
                    className="w-full rounded-md border border-[#DECFC2] px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-[#5C453B]">
                <input
                  type="checkbox"
                  checked={prefs.salary_negotiable}
                  onChange={(e) => setPrefs({ ...prefs, salary_negotiable: e.target.checked })}
                  className="h-4 w-4 accent-[#9E2A2B]"
                />
                Salary is negotiable
              </label>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-semibold text-[#241712]">Skills &amp; Qualifications</h1>
                <p className="mt-1 text-sm text-[#5C453B]">Search or add custom skills — you can also auto-fill these after uploading your resume.</p>
              </div>
              <TagInput label="Technical Skills" values={prefs.technical_skills} onChange={(v) => setPrefs({ ...prefs, technical_skills: v })} suggestions={SKILL_SUGGESTIONS} />
              <TagInput label="Programming Languages" values={prefs.programming_languages} onChange={(v) => setPrefs({ ...prefs, programming_languages: v })} suggestions={['JavaScript', 'TypeScript', 'Python', 'Java', 'C++', 'SQL', 'Dart', 'Go']} />
              <TagInput label="Frameworks & Libraries" values={prefs.frameworks} onChange={(v) => setPrefs({ ...prefs, frameworks: v })} suggestions={['React.js', 'Next.js', 'Node.js', 'Express.js', 'Tailwind CSS', 'FastAPI', 'Django']} />
              <TagInput label="Tools & Platforms" values={prefs.tools} onChange={(v) => setPrefs({ ...prefs, tools: v })} suggestions={['Git', 'GitHub', 'Firebase', 'Docker', 'AWS', 'Postman', 'Vite', 'Figma']} />
              <TagInput label="Soft Skills (optional)" values={prefs.soft_skills} onChange={(v) => setPrefs({ ...prefs, soft_skills: v })} suggestions={['Problem Solving', 'Communication', 'Team Collaboration', 'Ownership']} />
              <TagInput label="Certifications (optional)" values={prefs.certifications} onChange={(v) => setPrefs({ ...prefs, certifications: v })} />
            </div>
          )}

          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h1 className="text-xl font-semibold text-[#241712]">Additional Preferences</h1>
                <p className="mt-1 text-sm text-[#5C453B]">All fields in this step are optional — skip or customize anytime.</p>
              </div>
              <TagInput label="Preferred Industries" values={prefs.preferred_industries} onChange={(v) => setPrefs({ ...prefs, preferred_industries: v })} suggestions={['SaaS', 'Fintech', 'E-commerce', 'EdTech', 'AI / ML', 'Developer Tools']} />
              <TagInput label="Preferred Companies (optional)" values={prefs.preferred_companies} onChange={(v) => setPrefs({ ...prefs, preferred_companies: v })} />
              <TagInput label="Companies to Exclude (optional)" values={prefs.excluded_companies} onChange={(v) => setPrefs({ ...prefs, excluded_companies: v })} />
              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">Notice Period</label>
                  <select
                    value={prefs.notice_period}
                    onChange={(e) => setPrefs({ ...prefs, notice_period: e.target.value })}
                    className="w-full rounded-md border border-[#DECFC2] bg-white px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
                  >
                    <option>Immediate</option>
                    <option>15 days</option>
                    <option>30 days</option>
                    <option>60 days</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">Joining Availability</label>
                  <input
                    value={prefs.joining_availability}
                    onChange={(e) => setPrefs({ ...prefs, joining_availability: e.target.value })}
                    className="w-full rounded-md border border-[#DECFC2] px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#5C453B]">Job Posting Age</label>
                  <select
                    value={String(prefs.job_posting_age_days)}
                    onChange={(e) => setPrefs({ ...prefs, job_posting_age_days: Number(e.target.value) })}
                    className="w-full rounded-md border border-[#DECFC2] bg-white px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
                  >
                    <option value="1">Last 24 hours</option>
                    <option value="3">Last 3 days</option>
                    <option value="7">Last 7 days</option>
                    <option value="30">Last 30 days</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="mt-8 flex items-center justify-between border-t border-[#EADFD4] pt-5">
            <button
              type="button"
              onClick={() => setStep((s) => Math.max(1, s - 1))}
              disabled={step === 1 || saving}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#DECFC2] bg-white px-4 py-2 text-sm font-medium text-[#5C453B] hover:bg-[#EFE6DC] disabled:opacity-40"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>

            <div className="flex items-center gap-2">
              {step === 4 && (
                <button
                  type="button"
                  onClick={() => void persist(4, true)}
                  disabled={saving}
                  className="rounded-md px-3 py-2 text-sm font-medium text-[#5C453B] hover:bg-[#EFE6DC]"
                >
                  Skip &amp; Continue
                </button>
              )}
              {step < 4 ? (
                <button
                  type="button"
                  onClick={() => void persist(step + 1)}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#9E2A2B] px-5 py-2 text-sm font-medium text-white hover:bg-[#7E1F20] disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save &amp; Next
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void persist(4, true)}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#9E2A2B] px-5 py-2 text-sm font-medium text-white hover:bg-[#7E1F20] disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Finish &amp; Upload Resume
                  <ArrowRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
