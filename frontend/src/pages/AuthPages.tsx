import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Check, Loader2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { apiFetch } from '../lib/api'

function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen bg-[#F6F1EC] lg:grid-cols-12">
      {/* Editorial Brand Column */}
      <div className="hidden flex-col justify-between border-r border-[#DECFC2] bg-[#241712] p-12 text-[#F6F1EC] lg:col-span-5 lg:flex">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#9E2A2B] text-sm font-bold text-white">
            M
          </div>
          <span className="text-base font-semibold tracking-tight">Meridian</span>
        </div>

        <div className="max-w-sm">
          <h1 className="text-3xl font-semibold leading-tight tracking-tight">
            Focused job discovery across Naukri, LinkedIn &amp; Indeed.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-[#C9B7AA]">
            Meridian reads your real resume, learns your preferences, removes duplicate listings, and explains honestly why each opportunity fits you.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-[#DECFC2]">
            {[
              'Resume-grounded AI match scoring (0–100)',
              'Multi-platform duplicate consolidation',
              'Private saved shortlist & personal job tracker',
            ].map((item) => (
              <li key={item} className="flex items-center gap-2.5">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#9E2A2B] text-white">
                  <Check className="h-3 w-3" />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-[#8A6F62]">Meridian is a job discovery platform &mdash; never auto-applies without you.</p>
      </div>

      {/* Form Column */}
      <div className="flex items-center justify-center px-6 py-12 lg:col-span-7">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-2 lg:hidden">
            <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#9E2A2B] text-sm font-bold text-white">
              M
            </div>
            <span className="text-base font-bold text-[#241712]">Meridian</span>
          </div>

          <h2 className="text-2xl font-semibold tracking-tight text-[#241712]">{title}</h2>
          <p className="mt-1.5 text-sm text-[#5C453B]">{subtitle}</p>
          <div className="mt-7 rounded-lg border border-[#DECFC2] bg-white p-6 shadow-xs">{children}</div>
        </div>
      </div>
    </div>
  )
}

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const user = await login(email, password)
      navigate(user.onboarding_completed ? '/overview' : '/onboarding')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to log in.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout title="Welcome back" subtitle="Sign in to view your latest matched opportunities.">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>}
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#5C453B]">Email address</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-md border border-[#DECFC2] px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
          />
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-xs font-semibold text-[#5C453B]">Password</label>
            <Link to="/forgot-password" className="text-xs font-medium text-[#9E2A2B] hover:underline">
              Forgot password?
            </Link>
          </div>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            className="w-full rounded-md border border-[#DECFC2] px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-md bg-[#9E2A2B] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#7E1F20] disabled:opacity-60"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          Sign in
        </button>
      </form>
      <p className="mt-5 text-center text-xs text-[#5C453B]">
        New to Meridian?{' '}
        <Link to="/signup" className="font-semibold text-[#9E2A2B] hover:underline">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  )
}

export function SignupPage() {
  const { signup } = useAuth()
  const navigate = useNavigate()
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }
    setSubmitting(true)
    try {
      await signup(fullName, email, password)
      navigate('/onboarding')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout title="Create your account" subtitle="Set up your profile once and discover tailored roles every day.">
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <div className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>}
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#5C453B]">Full name</label>
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Nihar Puthran"
            className="w-full rounded-md border border-[#DECFC2] px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#5C453B]">Email address</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full rounded-md border border-[#DECFC2] px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold text-[#5C453B]">Password</label>
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Minimum 6 characters"
            className="w-full rounded-md border border-[#DECFC2] px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="flex w-full items-center justify-center gap-2 rounded-md bg-[#9E2A2B] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#7E1F20] disabled:opacity-60"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          Create account
        </button>
      </form>
      <p className="mt-5 text-center text-xs text-[#5C453B]">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-[#9E2A2B] hover:underline">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  )
}

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [step, setStep] = useState<'request' | 'reset'>('request')

  const handleRequest = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setMessage('')
    try {
      const res = await apiFetch<{ message: string; reset_token?: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      })
      setMessage(res.message)
      if (res.reset_token) {
        setResetToken(res.reset_token)
        setStep('reset')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.')
    }
  }

  const handleReset = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token: resetToken, new_password: newPassword }),
      })
      setMessage(res.message)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed.')
    }
  }

  return (
    <AuthLayout title="Reset your password" subtitle="Recover access to your Meridian account.">
      {message && <div className="mb-4 rounded-md border border-[#E5B8B8] bg-[#F9EBEB] px-3 py-2 text-xs text-[#9E2A2B]">{message}</div>}
      {error && <div className="mb-4 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</div>}

      {step === 'request' ? (
        <form onSubmit={handleRequest} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#5C453B]">Email address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-md border border-[#DECFC2] px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
            />
          </div>
          <button type="submit" className="w-full rounded-md bg-[#9E2A2B] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#7E1F20]">
            Send reset instructions
          </button>
        </form>
      ) : (
        <form onSubmit={handleReset} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#5C453B]">Reset token</label>
            <input
              type="text"
              required
              value={resetToken}
              onChange={(e) => setResetToken(e.target.value)}
              className="w-full rounded-md border border-[#DECFC2] px-3 py-2 text-xs font-mono outline-none focus:border-[#9E2A2B]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-[#5C453B]">New password</label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-md border border-[#DECFC2] px-3 py-2 text-sm outline-none focus:border-[#9E2A2B]"
            />
          </div>
          <button type="submit" className="w-full rounded-md bg-[#9E2A2B] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#7E1F20]">
            Update password
          </button>
        </form>
      )}
      <p className="mt-5 text-center text-xs text-[#5C453B]">
        <Link to="/login" className="font-semibold text-[#9E2A2B] hover:underline">
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  )
}
