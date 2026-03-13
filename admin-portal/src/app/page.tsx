'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { api } from '@/lib/api'

export default function LoginPage() {
  const router = useRouter()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true); setError('')
    try {
      const res = await api.adminLogin(username, password)
      if (res.ok) {
        localStorage.setItem('aegis_token', res.token)
        localStorage.setItem('aegis_admin', JSON.stringify(res.admin))
        router.push('/dashboard')
      }
    } catch {
      setError('Invalid credentials. Try admin / aegis2024')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: 'radial-gradient(ellipse at 30% 20%, rgba(0,200,255,0.04) 0%, transparent 60%), #04080F',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: "'Space Grotesk', system-ui, sans-serif"
    }}>
      {/* Grid background */}
      <div style={{
        position: 'fixed', inset: 0, pointerEvents: 'none',
        backgroundImage: 'linear-gradient(rgba(0,200,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(0,200,255,0.03) 1px, transparent 1px)',
        backgroundSize: '60px 60px'
      }} />

      <div style={{
        width: 400, background: '#080F1C',
        border: '1px solid rgba(0,200,255,0.12)',
        borderRadius: 12, padding: '40px 36px',
        boxShadow: '0 0 80px rgba(0,200,255,0.06), 0 32px 64px rgba(0,0,0,0.6)',
        position: 'relative', zIndex: 1
      }}>
        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 36 }}>
          <div style={{
            fontSize: 42, color: '#00C8FF',
            filter: 'drop-shadow(0 0 12px #00C8FF)',
            marginBottom: 10, fontFamily: "'Rajdhani', sans-serif"
          }}>◈</div>
          <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 20, color: '#00C8FF', letterSpacing: '0.3em' }}>AEGIS</div>
          <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 10, color: '#1E4060', letterSpacing: '0.15em', marginTop: 4 }}>ADMIN COMMAND CENTER</div>
        </div>

        <form onSubmit={handleLogin}>
          <div style={{ marginBottom: 16 }}>
            <label style={{ display: 'block', fontSize: 10, color: '#1E4060', letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 6, fontFamily: "'Share Tech Mono', monospace" }}>
              USERNAME
            </label>
            <input
              value={username}
              onChange={e => setUsername(e.target.value)}
              placeholder="admin"
              required
              style={{
                width: '100%', background: '#040C18', border: '1px solid rgba(0,200,255,0.1)',
                borderRadius: 6, padding: '10px 14px', fontFamily: "'Share Tech Mono', monospace",
                fontSize: 13, color: '#C8E6FF', outline: 'none',
              }}
            />
          </div>

          <div style={{ marginBottom: 24 }}>
            <label style={{ display: 'block', fontSize: 10, color: '#1E4060', letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 6, fontFamily: "'Share Tech Mono', monospace" }}>
              PASSWORD
            </label>
            <input
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="••••••••"
              required
              style={{
                width: '100%', background: '#040C18', border: '1px solid rgba(0,200,255,0.1)',
                borderRadius: 6, padding: '10px 14px', fontFamily: "'Share Tech Mono', monospace",
                fontSize: 13, color: '#C8E6FF', outline: 'none',
              }}
            />
          </div>

          {error && (
            <div style={{ background: 'rgba(255,58,58,0.08)', border: '1px solid rgba(255,58,58,0.2)', borderRadius: 6, padding: '8px 12px', fontSize: 11, color: '#FF8888', marginBottom: 16 }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            style={{
              width: '100%', padding: '12px',
              background: loading ? '#0A2040' : 'linear-gradient(135deg, #002D5C, #0050A0)',
              border: '1px solid rgba(0,200,255,0.25)', borderRadius: 8,
              color: '#00C8FF', fontFamily: "'Rajdhani', sans-serif",
              fontSize: 14, fontWeight: 600, letterSpacing: '0.1em',
              textTransform: 'uppercase', cursor: loading ? 'default' : 'pointer',
              transition: 'all 0.2s'
            }}
          >
            {loading ? 'Authenticating...' : '▶  Access Command Center'}
          </button>
        </form>

        <p style={{ textAlign: 'center', fontSize: 10, color: '#1E4060', marginTop: 20, fontFamily: "'Share Tech Mono', monospace" }}>
          Default: admin / aegis2024
        </p>
      </div>
    </div>
  )
}
