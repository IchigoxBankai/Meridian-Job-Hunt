import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  Bell,
  Bookmark,
  BriefcaseBusiness,
  ChevronLeft,
  ChevronRight,
  Compass,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Search,
  Settings,
  UserRound,
  X,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { apiFetch, formatRelativeDate } from '../lib/api'
import type { NotificationItem } from '../lib/types'

const NAV_ITEMS = [
  { to: '/overview', label: 'Overview', icon: LayoutDashboard },
  { to: '/discover', label: 'Discover Jobs', icon: Compass },
  { to: '/saved', label: 'Saved Jobs', icon: Bookmark },
  { to: '/tracker', label: 'Job Tracker', icon: BriefcaseBusiness },
  { to: '/resume', label: 'Resume & AI Analysis', icon: FileText },
  { to: '/assistant', label: 'AI Career Assistant', icon: MessageSquareText },
  { to: '/profile', label: 'My Profile', icon: UserRound },
  { to: '/settings', label: 'Settings', icon: Settings },
]

export function AppShell() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [notifs, setNotifs] = useState<NotificationItem[]>([])
  const [unread, setUnread] = useState(0)
  const [quickSearch, setQuickSearch] = useState('')

  const loadNotifs = async () => {
    try {
      const res = await apiFetch<{ notifications: NotificationItem[]; unread_count: number }>('/api/notifications')
      setNotifs(res.notifications)
      setUnread(res.unread_count)
    } catch {
      // ignore transient error
    }
  }

  useEffect(() => {
    void loadNotifs()
    const id = window.setInterval(() => void loadNotifs(), 25000)
    return () => window.clearInterval(id)
  }, [])

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read', { method: 'POST' })
    setNotifs((prev) => prev.map((n) => ({ ...n, is_read: true })))
    setUnread(0)
  }

  const initials = (user?.full_name || user?.email || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')

  const sidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-16 items-center justify-between border-b border-[#DECFC2] px-4">
        <Link to="/overview" className="flex items-center gap-2.5" onClick={() => setMobileOpen(false)}>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[#9E2A2B] text-sm font-bold text-white">
            M
          </div>
          {(!collapsed || isMobile) && (
            <div className="leading-tight">
              <div className="text-[15px] font-bold tracking-tight text-[#241712]">Meridian</div>
              <div className="text-[10px] font-medium uppercase tracking-widest text-[#8A6F62]">
                Job Discovery
              </div>
            </div>
          )}
        </Link>
        {isMobile ? (
          <button
            onClick={() => setMobileOpen(false)}
            className="rounded-md p-1.5 text-[#5C453B] hover:bg-[#EFE6DC]"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden rounded-md p-1 text-[#8A6F62] hover:bg-[#EFE6DC] hover:text-[#241712] lg:inline-flex"
            aria-label="Collapse sidebar"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              title={collapsed && !isMobile ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-md px-3 py-2 text-[13.5px] font-medium transition ${
                  isActive
                    ? 'bg-[#F9EBEB] text-[#9E2A2B]'
                    : 'text-[#5C453B] hover:bg-[#EFE6DC] hover:text-[#241712]'
                } ${collapsed && !isMobile ? 'justify-center px-2' : ''}`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
            </NavLink>
          )
        })}
      </nav>

      {(!collapsed || isMobile) && (
        <div className="border-t border-[#DECFC2] p-4">
          <div className="rounded-md bg-[#F6F1EC] p-3 text-xs text-[#5C453B]">
            <div className="font-semibold text-[#241712]">Active Sources</div>
            <p className="mt-0.5 text-[11px] text-[#8A6F62]">Naukri &middot; LinkedIn &middot; Indeed</p>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div className="flex min-h-screen bg-[#F6F1EC]">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-[#DECFC2] transition-all duration-200 lg:sticky lg:top-0 lg:block lg:h-screen ${
          collapsed ? 'lg:w-[72px]' : 'lg:w-64'
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="absolute inset-0 bg-[#241712]/30" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 h-full w-64 border-r border-[#DECFC2] shadow-xl">
            {sidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#DECFC2] bg-[#F6F1EC]/90 px-4 backdrop-blur-sm sm:px-6 lg:px-8">
          <div className="flex flex-1 items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-md p-2 text-[#5C453B] hover:bg-[#EFE6DC] lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>

            <form
              onSubmit={(e) => {
                e.preventDefault()
                navigate(`/discover?q=${encodeURIComponent(quickSearch.trim())}`)
              }}
              className="relative hidden w-full max-w-md sm:block"
            >
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8A6F62]" />
              <input
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Search discovered jobs by title, company, or skill..."
                className="w-full rounded-md border border-[#DECFC2] bg-white py-1.5 pr-3 pl-9 text-sm text-[#241712] outline-none transition focus:border-[#9E2A2B]"
              />
            </form>
          </div>

          <div className="flex items-center gap-2">
            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifOpen((o) => !o)
                  setMenuOpen(false)
                  void loadNotifs()
                }}
                className="relative rounded-md border border-[#DECFC2] bg-white p-2 text-[#5C453B] hover:bg-[#EFE6DC]"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unread > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#9E2A2B] px-1 text-[10px] font-semibold text-white">
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-lg border border-[#DECFC2] bg-white shadow-lg">
                  <div className="flex items-center justify-between border-b border-[#DECFC2] px-4 py-2.5">
                    <span className="text-xs font-semibold text-[#241712]">Notifications</span>
                    {unread > 0 && (
                      <button
                        onClick={() => void markAllRead()}
                        className="text-[11px] font-medium text-[#9E2A2B] hover:underline"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 divide-y divide-[#EADFD4] overflow-y-auto">
                    {notifs.length === 0 ? (
                      <p className="px-4 py-6 text-center text-xs text-[#8A6F62]">No notifications yet.</p>
                    ) : (
                      notifs.slice(0, 10).map((n) => (
                        <div key={n.id} className={`px-4 py-3 ${n.is_read ? '' : 'bg-[#F9EBEB]/40'}`}>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-[#241712]">{n.title}</span>
                            <span className="text-[10px] text-[#8A6F62]">{formatRelativeDate(n.created_at)}</span>
                          </div>
                          <p className="mt-0.5 text-xs text-[#5C453B]">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Avatar Menu */}
            <div className="relative">
              <button
                onClick={() => {
                  setMenuOpen((o) => !o)
                  setNotifOpen(false)
                }}
                className="flex items-center gap-2 rounded-md border border-[#DECFC2] bg-white py-1 pr-2.5 pl-1.5 text-sm hover:bg-[#EFE6DC]"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded bg-[#9E2A2B] text-xs font-semibold text-white">
                  {initials}
                </div>
                <span className="hidden max-w-[120px] truncate text-xs font-medium text-[#241712] sm:inline">
                  {user?.full_name || user?.email}
                </span>
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-48 overflow-hidden rounded-lg border border-[#DECFC2] bg-white py-1 shadow-lg">
                  <Link
                    to="/profile"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#241712] hover:bg-[#EFE6DC]"
                  >
                    <UserRound className="h-3.5 w-3.5 text-[#8A6F62]" />
                    My Profile
                  </Link>
                  <Link
                    to="/settings"
                    onClick={() => setMenuOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#241712] hover:bg-[#EFE6DC]"
                  >
                    <Settings className="h-3.5 w-3.5 text-[#8A6F62]" />
                    Settings
                  </Link>
                  <div className="my-1 border-t border-[#EADFD4]" />
                  <button
                    onClick={() => {
                      logout()
                      navigate('/login')
                    }}
                    className="flex w-full items-center gap-2 px-3.5 py-2 text-left text-xs font-medium text-rose-700 hover:bg-rose-50"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
