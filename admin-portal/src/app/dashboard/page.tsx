'use client'
import { useEffect, useState, useRef, useCallback } from 'react'
import { api } from '@/lib/api'
import { useWebSocket } from '@/hooks/useWebSocket'
import { StatCard, RiskBadge, SeverityBadge, ScoreRing, PageHeader } from '@/components/ui'
import type { Student, ExamEvent, Analytics } from '@/types'

const WS_BASE = process.env.NEXT_PUBLIC_WS_URL || 'ws://localhost:8000'

export default function DashboardPage() {
  const [analytics, setAnalytics]   = useState<Analytics | null>(null)
  const [students, setStudents]      = useState<Student[]>([])
  const [feed, setFeed]              = useState<Array<{ event: ExamEvent; student?: Student }>>([])
  const [selected, setSelected]      = useState<Student | null>(null)
  const [events, setEvents]          = useState<ExamEvent[]>([])
  const [nlqInput, setNlqInput]      = useState('')
  const [nlqResults, setNlqResults]  = useState<Student[] | null>(null)
  const clientId = useRef(`admin-${Math.random().toString(36).substr(2, 6)}`)
  const { connected, lastMessage, send } = useWebSocket(`${WS_BASE}/ws/${clientId.current}`)

  const loadData = useCallback(async () => {
    try {
      const [ana, stu] = await Promise.all([api.getAnalytics(), api.getStudents()])
      setAnalytics(ana)
      setStudents(stu.students)
    } catch {}
  }, [])

  useEffect(() => { loadData() }, [loadData])
  useEffect(() => {
    const t = setInterval(loadData, 6000)
    return () => clearInterval(t)
  }, [loadData])

  useEffect(() => {
    if (!lastMessage) return
    const msg = lastMessage as Record<string, unknown>
    if (msg.type === 'NEW_EVENT') {
      const ev = msg.event as ExamEvent
      const st = msg.student as Student | undefined
      if (ev?.severity !== 'INFO') {
        setFeed(f => [{ event: ev, student: st }, ...f].slice(0, 50))
      }
      if (st) setStudents(prev => {
        const idx = prev.findIndex(s => s.student_id === st.student_id)
        if (idx >= 0) { const n = [...prev]; n[idx] = st; return n }
        return [st, ...prev]
      })
    }
    if (msg.type === 'STUDENT_JOINED') loadData()
    if (msg.type === 'NLP_RESULT') {
      const r = msg.result as { students: Student[] }
      setNlqResults(r.students || [])
    }
  }, [lastMessage, loadData])

  async function selectStudent(s: Student) {
    setSelected(s)
    try {
      const res = await api.getStudentEvents(s.student_id, 80)
      setEvents(res.events)
    } catch {}
  }

  function runNLQ() {
    if (!nlqInput.trim()) return
    send({ type: 'NLP_QUERY', query: nlqInput })
  }

  const active   = students.filter(s => s.is_active)
  const highRisk = students.filter(s => ['HIGH_RISK','SUSPICIOUS'].includes(s.risk_level))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Header */}
      <PageHeader title="Dashboard" subtitle="Live overview of all active exam sessions">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{
            width: 7, height: 7, borderRadius: '50%',
            background: connected ? '#00FF88' : '#FF3A3A',
            boxShadow: connected ? '0 0 8px #00FF88' : 'none',
            display: 'inline-block',
            animation: connected ? 'pulse-dot 2s infinite' : 'none'
          }} />
          <span style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 10, color: connected ? '#00FF88' : '#FF3A3A' }}>
            {connected ? 'LIVE' : 'OFFLINE'}
          </span>
        </div>
      </PageHeader>

      {/* NLQ Bar */}
      <div style={{
        padding: '10px 28px', borderBottom: '1px solid rgba(0,200,255,0.06)',
        background: '#060D18', display: 'flex', alignItems: 'center', gap: 10
      }}>
        <span style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 10, color: '#1E4060', whiteSpace: 'nowrap' }}>▸ QUERY:</span>
        <input
          value={nlqInput}
          onChange={e => setNlqInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && runNLQ()}
          placeholder='e.g. "show high risk students" or "cheat probability above 60"'
          style={{
            flex: 1, background: 'transparent', border: 'none', outline: 'none',
            fontFamily: "'Share Tech Mono', monospace", fontSize: 11, color: '#00C8FF'
          }}
        />
        <button onClick={runNLQ} style={{
          background: 'transparent', border: '1px solid rgba(0,200,255,0.2)',
          borderRadius: 4, padding: '4px 12px', fontFamily: "'Share Tech Mono', monospace",
          fontSize: 9, color: '#00C8FF', cursor: 'pointer', letterSpacing: '0.1em'
        }}>RUN</button>
        {nlqResults && (
          <button onClick={() => setNlqResults(null)} style={{ background: 'none', border: 'none', color: '#1E4060', cursor: 'pointer', fontSize: 12 }}>✕</button>
        )}
      </div>

      {/* NLQ results */}
      {nlqResults && (
        <div style={{
          padding: '10px 28px', background: '#06111E',
          borderBottom: '1px solid rgba(0,200,255,0.06)'
        }}>
          <span style={{ fontSize: 10, color: '#1E4060', fontFamily: "'Share Tech Mono', monospace", marginRight: 12 }}>
            {nlqResults.length} RESULT{nlqResults.length !== 1 ? 'S' : ''}
          </span>
          {nlqResults.slice(0, 8).map(s => (
            <button key={s.student_id} onClick={() => { selectStudent(s); setNlqResults(null) }} style={{
              background: 'rgba(0,200,255,0.05)', border: '1px solid rgba(0,200,255,0.1)',
              borderRadius: 4, padding: '3px 10px', marginRight: 6,
              color: '#00C8FF', fontSize: 10, fontFamily: "'Share Tech Mono', monospace", cursor: 'pointer'
            }}>
              {s.student_id}
            </button>
          ))}
        </div>
      )}

      <div style={{ flex: 1, overflow: 'hidden', display: 'grid', gridTemplateColumns: '220px 1fr 280px' }}>
        {/* Left: Student list */}
        <div style={{ borderRight: '1px solid rgba(0,200,255,0.06)', overflow: 'auto', background: '#060D18' }}>
          <div style={{ padding: '10px 12px 6px', borderBottom: '1px solid rgba(0,200,255,0.06)' }}>
            <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 8, color: '#1E4060', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
              LIVE STUDENTS ({active.length})
            </div>
          </div>
          {active.length === 0 && (
            <div style={{ padding: 20, textAlign: 'center', fontFamily: "'Share Tech Mono', monospace", fontSize: 9, color: '#1E4060' }}>
              No active students
            </div>
          )}
          {active.map(s => (
            <StudentCard key={s.student_id} student={s} selected={selected?.student_id === s.student_id} onClick={() => selectStudent(s)} />
          ))}
          {students.filter(s => !s.is_active).length > 0 && (
            <>
              <div style={{ padding: '10px 12px 6px', borderTop: '1px solid rgba(0,200,255,0.06)', borderBottom: '1px solid rgba(0,200,255,0.06)', marginTop: 8 }}>
                <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 8, color: '#1E4060', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
                  ENDED SESSIONS
                </div>
              </div>
              {students.filter(s => !s.is_active).map(s => (
                <StudentCard key={s.student_id} student={s} selected={selected?.student_id === s.student_id} onClick={() => selectStudent(s)} />
              ))}
            </>
          )}
        </div>

        {/* Center: Stats + Timeline */}
        <div style={{ overflow: 'auto', padding: '18px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Stat cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 10 }}>
            <StatCard label="Active Students" value={active.length}   accent="green" sub="Currently monitored" />
            <StatCard label="High Risk"        value={highRisk.length} accent="red"   sub="Require review" />
            <StatCard label="Avg Cheat Prob"   value={(analytics?.avg_cheat_prob ?? 0) + '%'} accent="amber" sub="Across sessions" />
            <StatCard label="Total Violations" value={analytics?.total_violations ?? 0} accent="cyan" sub="All time" />
          </div>

          {/* Selected student detail */}
          {selected ? (
            <SelectedStudentPanel student={selected} events={events} />
          ) : (
            <div style={{
              flex: 1, background: '#080F1C', border: '1px solid rgba(0,200,255,0.06)',
              borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center',
              minHeight: 200
            }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 28, color: '#1E4060', marginBottom: 10 }}>◈</div>
                <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 10, color: '#1E4060' }}>
                  Select a student to view session details
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Live feed */}
        <div style={{ borderLeft: '1px solid rgba(0,200,255,0.06)', overflow: 'auto', background: '#060D18' }}>
          <div style={{ padding: '10px 14px 8px', borderBottom: '1px solid rgba(0,200,255,0.06)' }}>
            <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 8, color: '#1E4060', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
              LIVE VIOLATION FEED
            </div>
          </div>
          {feed.length === 0 && (
            <div style={{ padding: 20, textAlign: 'center', fontFamily: "'Share Tech Mono', monospace", fontSize: 9, color: '#1E4060' }}>
              Monitoring active...
            </div>
          )}
          {feed.map((f, i) => (
            <FeedItem key={i} event={f.event} student={f.student} />
          ))}
        </div>
      </div>
    </div>
  )
}

function StudentCard({ student: s, selected, onClick }: { student: Student; selected: boolean; onClick: () => void }) {
  const borderColor = s.risk_level === 'HIGH_RISK' ? '#FF3A3A' : s.risk_level === 'SUSPICIOUS' ? '#FFB800' : s.risk_level === 'LOW_RISK' ? '#00C8FF' : '#00FF88'
  const scoreColor  = s.integrity_score >= 75 ? '#00FF88' : s.integrity_score >= 50 ? '#FFB800' : '#FF3A3A'
  return (
    <div onClick={onClick} style={{
      padding: '8px 12px', cursor: 'pointer',
      background: selected ? 'rgba(0,200,255,0.05)' : 'transparent',
      borderLeft: `2px solid ${borderColor}`,
      borderBottom: '1px solid rgba(0,200,255,0.04)',
      transition: 'background 0.15s'
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
        <span style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 10, color: '#C8E6FF' }}>{s.student_id}</span>
        <span style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 13, fontWeight: 600, color: scoreColor }}>{Math.round(s.integrity_score)}</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 9, color: '#1E4060' }}>{s.violations} viols</span>
        <span style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 9, color: borderColor }}>{s.risk_level.replace('_',' ')}</span>
      </div>
    </div>
  )
}

function SelectedStudentPanel({ student: s, events }: { student: Student; events: ExamEvent[] }) {
  const cheatColor = s.cheat_prob > 60 ? '#FF3A3A' : s.cheat_prob > 30 ? '#FFB800' : '#00FF88'
  return (
    <div style={{ background: '#080F1C', border: '1px solid rgba(0,200,255,0.08)', borderRadius: 8 }}>
      {/* Header */}
      <div style={{ padding: '14px 16px', borderBottom: '1px solid rgba(0,200,255,0.06)', display: 'flex', alignItems: 'center', gap: 14 }}>
        <ScoreRing score={s.integrity_score} size={70} />
        <div style={{ flex: 1 }}>
          <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 14, color: '#C8E6FF', marginBottom: 4 }}>{s.student_id}</div>
          <RiskBadge level={s.risk_level} />
          <div style={{ fontSize: 11, color: '#5A8FAA', marginTop: 6 }}>Exam: {s.exam_id || '—'}</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 22, color: cheatColor, filter: `drop-shadow(0 0 6px ${cheatColor})` }}>
            {Math.round(s.cheat_prob)}%
          </div>
          <div style={{ fontSize: 9, color: '#1E4060', marginTop: 2 }}>CHEAT PROB</div>
        </div>
      </div>

      {/* Stats row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', borderBottom: '1px solid rgba(0,200,255,0.06)' }}>
        {[
          ['Violations', s.violations, '#FF3A3A'],
          ['Behavior Risk', Math.round(s.behavior_risk) + '%', '#FFB800'],
          ['Status', s.is_active ? 'ACTIVE' : 'ENDED', s.is_active ? '#00FF88' : '#5A8FAA'],
          ['Score', Math.round(s.integrity_score), s.integrity_score >= 75 ? '#00FF88' : '#FF3A3A'],
        ].map(([label, val, color]) => (
          <div key={label as string} style={{ padding: '10px 14px', borderRight: '1px solid rgba(0,200,255,0.06)' }}>
            <div style={{ fontSize: 9, color: '#1E4060', marginBottom: 4 }}>{label}</div>
            <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 16, color: color as string }}>{val}</div>
          </div>
        ))}
      </div>

      {/* Timeline */}
      <div style={{ padding: '10px 14px 6px', borderBottom: '1px solid rgba(0,200,255,0.04)' }}>
        <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 8, color: '#1E4060', letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 8 }}>
          SESSION TIMELINE
        </div>
        <div style={{ maxHeight: 180, overflow: 'auto' }}>
          {events.length === 0 && (
            <div style={{ fontSize: 10, color: '#1E4060', padding: '8px 0' }}>No events recorded</div>
          )}
          {events.filter(e => e.severity !== 'INFO').slice(0, 40).map(e => (
            <div key={e.id} style={{
              display: 'grid', gridTemplateColumns: '64px 1fr 60px', gap: 8, alignItems: 'center',
              padding: '4px 0', borderBottom: '1px solid rgba(10,40,69,0.4)'
            }}>
              <span style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 9, color: '#1E4060' }}>
                {new Date(e.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
              </span>
              <span style={{ fontSize: 10, color: '#5A8FAA' }}>{e.event_type.replace(/_/g, ' ')}</span>
              <SeverityBadge severity={e.severity} />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function FeedItem({ event: e, student }: { event: ExamEvent; student?: Student }) {
  const severityColor = e.severity === 'HIGH' ? '#FF3A3A' : e.severity === 'MEDIUM' ? '#FFB800' : '#00C8FF'
  const bg = e.severity === 'HIGH' ? 'rgba(255,58,58,0.04)' : e.severity === 'MEDIUM' ? 'rgba(255,184,0,0.04)' : 'transparent'
  const ts = new Date(e.timestamp)
  return (
    <div style={{
      display: 'grid', gridTemplateColumns: '44px 1fr', gap: 8, alignItems: 'center',
      padding: '6px 14px', borderBottom: '1px solid rgba(0,200,255,0.04)',
      borderLeft: `2px solid ${severityColor}`,
      background: bg, animation: 'slide-in-right 0.3s ease'
    }}>
      <span style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 9, color: '#1E4060' }}>
        {ts.getHours().toString().padStart(2,'0')}:{ts.getMinutes().toString().padStart(2,'0')}
      </span>
      <div>
        <div style={{ fontSize: 10, color: '#C8E6FF' }}>{e.event_type.replace(/_/g, ' ')}</div>
        <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 8, color: '#1E4060', marginTop: 1 }}>
          {e.student_id}
        </div>
      </div>
    </div>
  )
}
