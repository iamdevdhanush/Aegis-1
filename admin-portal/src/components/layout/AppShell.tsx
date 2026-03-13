'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

const NAV = [
  { href: '/dashboard',  label: 'Dashboard',    icon: '⬡' },
  { href: '/exams',      label: 'Exam Manager',  icon: '◫' },
  { href: '/live',       label: 'Live Monitor',  icon: '◉' },
  { href: '/reports',    label: 'Reports',       icon: '◈' },
  { href: '/analytics',  label: 'Analytics',     icon: '▣' },
]

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router   = useRouter()
  const [admin, setAdmin] = useState<{ username: string } | null>(null)

  useEffect(() => {
    const token = localStorage.getItem('aegis_token')
    const a     = localStorage.getItem('aegis_admin')
    if (!token) { router.push('/'); return }
    if (a) setAdmin(JSON.parse(a))
  }, [router])

  function logout() {
    localStorage.removeItem('aegis_token')
    localStorage.removeItem('aegis_admin')
    router.push('/')
  }

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: '#04080F' }}>
      {/* Sidebar */}
      <aside style={{
        width: 220, flexShrink: 0,
        background: '#080F1C',
        borderRight: '1px solid rgba(0,200,255,0.08)',
        display: 'flex', flexDirection: 'column',
        fontFamily: "'Space Grotesk', sans-serif"
      }}>
        {/* Logo */}
        <div style={{
          padding: '22px 20px 18px',
          borderBottom: '1px solid rgba(0,200,255,0.08)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{
              fontSize: 22, color: '#00C8FF',
              filter: 'drop-shadow(0 0 8px #00C8FF)',
              fontFamily: "'Rajdhani', sans-serif",
              animation: 'glow-pulse 4s ease-in-out infinite'
            }}>◈</span>
            <div>
              <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 13, color: '#00C8FF', letterSpacing: '0.2em' }}>AEGIS</div>
              <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 8, color: '#1E4060', letterSpacing: '0.1em', marginTop: 1 }}>v4.0 COMMAND CENTER</div>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav style={{ flex: 1, padding: '12px 10px' }}>
          {NAV.map(n => {
            const active = pathname.startsWith(n.href)
            return (
              <Link key={n.href} href={n.href} style={{ textDecoration: 'none' }}>
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '9px 12px', borderRadius: 6, marginBottom: 2,
                  background: active ? 'rgba(0,200,255,0.07)' : 'transparent',
                  border: `1px solid ${active ? 'rgba(0,200,255,0.15)' : 'transparent'}`,
                  color: active ? '#00C8FF' : '#5A8FAA',
                  fontSize: 13, fontWeight: active ? 600 : 400,
                  transition: 'all 0.15s', cursor: 'pointer',
                }}>
                  <span style={{ fontSize: 14, width: 18, textAlign: 'center' }}>{n.icon}</span>
                  {n.label}
                  {active && <span style={{ marginLeft: 'auto', width: 4, height: 4, borderRadius: '50%', background: '#00C8FF', boxShadow: '0 0 6px #00C8FF' }} />}
                </div>
              </Link>
            )
          })}
        </nav>

        {/* User */}
        <div style={{
          padding: '14px 16px',
          borderTop: '1px solid rgba(0,200,255,0.08)',
        }}>
          <div style={{ fontSize: 11, color: '#1E4060', marginBottom: 8, fontFamily: "'Share Tech Mono', monospace", letterSpacing: '0.08em' }}>
            LOGGED IN AS
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 12, color: '#5A8FAA', fontWeight: 500 }}>
              {admin?.username || 'admin'}
            </span>
            <button onClick={logout} style={{
              fontSize: 10, color: '#1E4060', background: 'none', border: 'none',
              cursor: 'pointer', fontFamily: "'Share Tech Mono', monospace",
              letterSpacing: '0.06em', transition: 'color 0.15s'
            }}>
              LOGOUT
            </button>
          </div>
        </div>
      </aside>

      {/* Main */}
      <main style={{ flex: 1, overflow: 'auto', display: 'flex', flexDirection: 'column' }}>
        {children}
      </main>
    </div>
  )
}
