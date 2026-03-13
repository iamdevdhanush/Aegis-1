'use client'
import { useEffect, useState, useRef, useCallback } from 'react'
import { api } from '@/lib/api'
import { useWebSocket } from '@/hooks/useWebSocket'
import { PageHeader, ScoreRing, RiskBadge } from '@/components/ui'
import type { Student } from '@/types'

const WS_BASE = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8000'

export default function LivePage() {
  const [students, setStudents] = useState<Student[]>([])
  const [filter, setFilter]     = useState<'all' | 'high' | 'active'>('active')
  const [alerts, setAlerts]     = useState<string[]>([])
  const clientId = useRef(`live-${Math.random().toString(36).substr(2, 6)}`)
  const { connected, lastMessage } = useWebSocket(`${WS_BASE}/ws/${clientId.current}`)

  const load = useCallback(async () => {
    try {
      const r = await api.getStudents()
      setStudents(r.students)
    } catch {}
  }, [])

  useEffect(() => { load() }, [load])
  useEffect(() => {
    const t = setInterval(load, 5000)
    return () => clearInterval(t)
  }, [load])

  useEffect(() => {
    if (!lastMessage) return
    const msg = lastMessage as Record<string, unknown>
    if (msg.type === 'NEW_EVENT' || msg.type === 'HEARTBEAT') {
      load()
    }
    if (msg.type === 'NEW_EVENT') {
      const ev = msg.event as { event_type: string; severity: string; student_id: string }
      if (ev?.severity === 'HIGH') {
        const alert = `⚠ ${ev.event_type.replace(/_/g,' ')} — ${ev.student_id}`
        setAlerts(a => [alert, ...a].slice(0, 5))
        setTimeout(() => setAlerts(a => a.slice(1)), 5000)
      }
    }
  }, [lastMessage, load])

  const filtered = students.filter(s => {
    if (filter === 'active') return s.is_active
    if (filter === 'high')   return ['HIGH_RISK','SUSPICIOUS'].includes(s.risk_level)
    return true
  })

  const stats = {
    active:   students.filter(s => s.is_active).length,
    safe:     students.filter(s => s.risk_level === 'SAFE').length,
    medium:   students.filter(s => ['LOW_RISK','SUSPICIOUS'].includes(s.risk_level)).length,
    high:     students.filter(s => s.risk_level === 'HIGH_RISK').length,
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <PageHeader title="Live Monitor" subtitle="Real-time exam session monitoring">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{
            width: 7, height: 7, borderRadius: '50%',
            background: connected ? '#00FF88' : '#FF3A3A',
            boxShadow: connected ? '0 0 8px #00FF88' : 'none',
            display: 'inline-block',
            animation: connected ? 'pulse-dot 2s infinite' : 'none'
          }} />
          <span style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 10, color: connected ? '#00FF88' : '#FF3A3A' }}>
            {connected ? 'STREAMING LIVE' : 'RECONNECTING'}
          </span>
        </div>
      </PageHeader>

      {/* Alerts */}
      {alerts.map((a, i) => (
        <div key={i} style={{
          padding: '8px 24px', background: 'rgba(255,58,58,0.08)', borderBottom: '1px solid rgba(255,58,58,0.15)',
          fontSize: 12, color: '#FF8888', fontFamily: "'Share Tech Mono', monospace",
          animation: 'slide-in-up 0.3s ease'
        }}>
          {a}
        </div>
      ))}

      {/* Risk summary strip */}
      <div style={{
        display: 'flex', gap: 0, borderBottom: '1px solid rgba(0,200,255,0.06)',
        background: '#060D18'
      }}>
        {[
          ['Active', stats.active, '#00C8FF'],
          ['Safe', stats.safe, '#00FF88'],
          ['Medium Risk', stats.medium, '#FFB800'],
          ['High Risk', stats.high, '#FF3A3A'],
        ].map(([label, val, color]) => (
          <div key={label as string} style={{
            flex: 1, padding: '10px 20px',
            borderRight: '1px solid rgba(0,200,255,0.06)',
            display: 'flex', alignItems: 'center', gap: 10
          }}>
            <span style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 22, color: color as string }}>{val}</span>
            <span style={{ fontSize: 11, color: '#5A8FAA' }}>{label}</span>
          </div>
        ))}
      </div>

      {/* Filter tabs */}
      <div style={{ padding: '10px 24px', borderBottom: '1px solid rgba(0,200,255,0.06)', display: 'flex', gap: 6 }}>
        {(['active', 'all', 'high'] as const).map(f => (
          <button key={f} onClick={() => setFilter(f)} style={{
            padding: '4px 14px', borderRadius: 4,
            background: filter === f ? 'rgba(0,200,255,0.08)' : 'transparent',
            border: `1px solid ${filter === f ? 'rgba(0,200,255,0.2)' : 'rgba(0,200,255,0.06)'}`,
            color: filter === f ? '#00C8FF' : '#5A8FAA',
            fontSize: 11, cursor: 'pointer', fontFamily: "'Share Tech Mono', monospace",
            letterSpacing: '0.06em', textTransform: 'uppercase'
          }}>
            {f === 'active' ? 'Active' : f === 'high' ? 'High Risk' : 'All'}
          </button>
        ))}
        <span style={{ marginLeft: 'auto', fontSize: 10, color: '#1E4060', fontFamily: "'Share Tech Mono', monospace", alignSelf: 'center' }}>
          {filtered.length} students
        </span>
      </div>

      {/* Student grid */}
      <div style={{ flex: 1, overflow: 'auto', padding: 20 }}>
        {filtered.length === 0 && (
          <div style={{ textAlign: 'center', padding: 60, fontFamily: "'Share Tech Mono', monospace", fontSize: 11, color: '#1E4060' }}>
            No students in this view
          </div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
          {filtered.map(s => <LiveStudentCard key={s.student_id} student={s} />)}
        </div>
      </div>
    </div>
  )
}

function LiveStudentCard({ student: s }: { student: Student }) {
  const borderColor = {
    HIGH_RISK:  '#FF3A3A',
    SUSPICIOUS: '#FFB800',
    LOW_RISK:   '#00C8FF',
    SAFE:       '#00FF88',
  }[s.risk_level] || '#5A8FAA'

  const autoFlagged = s.cheat_prob >= 60 && s.violations >= 3

  return (
    <div style={{
      background: '#080F1C',
      border: `1px solid ${borderColor}30`,
      borderTop: `2px solid ${borderColor}`,
      borderRadius: 8, padding: '12px 14px',
      position: 'relative', overflow: 'hidden'
    }}>
      {autoFlagged && (
        <div style={{
          position: 'absolute', top: 6, right: 6,
          background: 'rgba(255,58,58,0.15)', border: '1px solid rgba(255,58,58,0.3)',
          borderRadius: 3, padding: '1px 5px',
          fontSize: 8, color: '#FF3A3A', fontFamily: "'Share Tech Mono', monospace"
        }}>AUTO-FLAGGED</div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
        <ScoreRing score={s.integrity_score} size={50} />
        <div>
          <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 11, color: '#C8E6FF', marginBottom: 2 }}>
            {s.student_id}
          </div>
          <RiskBadge level={s.risk_level} />
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
        <Metric label="Cheat Prob" value={`${Math.round(s.cheat_prob)}%`}
          color={s.cheat_prob > 60 ? '#FF3A3A' : s.cheat_prob > 30 ? '#FFB800' : '#00FF88'} />
        <Metric label="Violations" value={s.violations} color="#FFB800" />
      </div>

      <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 5 }}>
        <span style={{
          width: 5, height: 5, borderRadius: '50%',
          background: s.is_active ? '#00FF88' : '#1E4060',
          boxShadow: s.is_active ? '0 0 5px #00FF88' : 'none',
          animation: s.is_active ? 'pulse-dot 2s infinite' : 'none'
        }} />
        <span style={{ fontSize: 9, color: s.is_active ? '#00FF88' : '#1E4060', fontFamily: "'Share Tech Mono', monospace" }}>
          {s.is_active ? 'ACTIVE' : 'ENDED'}
        </span>
        {s.exam_id && (
          <span style={{ marginLeft: 'auto', fontSize: 9, color: '#1E4060', fontFamily: "'Share Tech Mono', monospace" }}>
            {s.exam_id.slice(-8)}
          </span>
        )}
      </div>
    </div>
  )
}

function Metric({ label, value, color }: { label: string; value: string | number; color: string }) {
  return (
    <div>
      <div style={{ fontSize: 8, color: '#1E4060', marginBottom: 2 }}>{label}</div>
      <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 14, color }}>{value}</div>
    </div>
  )
}
