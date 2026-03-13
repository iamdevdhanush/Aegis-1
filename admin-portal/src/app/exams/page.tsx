'use client'
import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { PageHeader, RiskBadge, EmptyState } from '@/components/ui'
import type { Exam } from '@/types'

export default function ExamsPage() {
  const [exams, setExams]       = useState<Exam[]>([])
  const [loading, setLoading]   = useState(true)
  const [showNew, setShowNew]   = useState(false)
  const [title, setTitle]       = useState('')
  const [duration, setDuration] = useState(60)
  const [creating, setCreating] = useState(false)
  const [selected, setSelected] = useState<Exam | null>(null)

  async function load() {
    try {
      const r = await api.getExams()
      setExams(r.exams)
    } catch {} finally { setLoading(false) }
  }

  useEffect(() => { load() }, [])

  async function createExam(e: React.FormEvent) {
    e.preventDefault()
    setCreating(true)
    try {
      await api.createExam({ title, duration_mins: duration })
      setTitle(''); setDuration(60); setShowNew(false)
      await load()
    } catch {} finally { setCreating(false) }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <PageHeader title="Exam Manager" subtitle="Create and manage exam sessions">
        <button onClick={() => setShowNew(true)} style={{
          background: 'linear-gradient(135deg, #002D5C, #004A9A)',
          border: '1px solid rgba(0,200,255,0.25)', borderRadius: 7,
          padding: '8px 16px', color: '#00C8FF',
          fontFamily: "'Rajdhani', sans-serif", fontSize: 13, fontWeight: 600,
          letterSpacing: '0.08em', cursor: 'pointer'
        }}>
          + New Exam
        </button>
      </PageHeader>

      <div style={{ flex: 1, overflow: 'auto', padding: 24, display: 'grid', gridTemplateColumns: '1fr 360px', gap: 20 }}>
        {/* Exam list */}
        <div>
          <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 9, color: '#1E4060', letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 12 }}>
            ALL EXAMS ({exams.length})
          </div>
          {loading && <EmptyState message="Loading exams..." />}
          {!loading && exams.length === 0 && <EmptyState message="No exams created yet. Click + New Exam to start." />}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {exams.map(exam => (
              <div key={exam.exam_id} onClick={() => setSelected(exam)} style={{
                background: selected?.exam_id === exam.exam_id ? 'rgba(0,200,255,0.06)' : '#080F1C',
                border: `1px solid ${selected?.exam_id === exam.exam_id ? 'rgba(0,200,255,0.18)' : 'rgba(0,200,255,0.08)'}`,
                borderRadius: 8, padding: '14px 16px', cursor: 'pointer',
                transition: 'all 0.15s'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 600, color: '#C8E6FF', marginBottom: 3, fontFamily: "'Rajdhani', sans-serif" }}>{exam.title}</div>
                    <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 10, color: '#5A8FAA' }}>{exam.exam_id}</div>
                  </div>
                  <StatusBadge status={exam.status} />
                </div>
                <div style={{ display: 'flex', gap: 20, alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: 9, color: '#1E4060', marginBottom: 2 }}>SESSION CODE</div>
                    <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 16, color: '#00C8FF', letterSpacing: '0.2em', filter: 'drop-shadow(0 0 6px rgba(0,200,255,0.5))' }}>
                      {exam.session_code}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 9, color: '#1E4060', marginBottom: 2 }}>DURATION</div>
                    <div style={{ fontSize: 13, color: '#5A8FAA' }}>{exam.duration_mins} min</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 9, color: '#1E4060', marginBottom: 2 }}>STUDENTS</div>
                    <div style={{ fontSize: 13, color: '#5A8FAA' }}>{(exam as Exam & { student_count?: number }).student_count || 0}</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 9, color: '#1E4060', marginBottom: 2 }}>CREATED</div>
                    <div style={{ fontSize: 11, color: '#5A8FAA' }}>{new Date(exam.created_at).toLocaleDateString()}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right panel */}
        <div>
          {showNew && (
            <div style={{
              background: '#080F1C', border: '1px solid rgba(0,200,255,0.12)',
              borderRadius: 8, padding: 20, marginBottom: 16
            }}>
              <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 9, color: '#1E4060', letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 14 }}>
                CREATE EXAM
              </div>
              <form onSubmit={createExam}>
                <InputField label="Exam Title" value={title} onChange={setTitle} placeholder="e.g. CS101 Midterm" required />
                <div style={{ marginBottom: 14 }}>
                  <label style={labelStyle}>Duration (minutes)</label>
                  <input type="number" value={duration} min={5} max={300}
                    onChange={e => setDuration(parseInt(e.target.value) || 60)}
                    style={inputStyle} />
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="submit" disabled={creating} style={{
                    flex: 1, padding: '10px', background: 'linear-gradient(135deg,#002D5C,#004A9A)',
                    border: '1px solid rgba(0,200,255,0.25)', borderRadius: 6,
                    color: '#00C8FF', fontFamily: "'Rajdhani', sans-serif", fontSize: 12, fontWeight: 600,
                    letterSpacing: '0.08em', cursor: 'pointer'
                  }}>
                    {creating ? 'CREATING...' : 'CREATE EXAM'}
                  </button>
                  <button type="button" onClick={() => setShowNew(false)} style={{
                    padding: '10px 14px', background: 'transparent',
                    border: '1px solid rgba(255,58,58,0.2)', borderRadius: 6,
                    color: '#FF3A3A', fontSize: 12, cursor: 'pointer'
                  }}>✕</button>
                </div>
              </form>
            </div>
          )}

          {selected && (
            <div style={{ background: '#080F1C', border: '1px solid rgba(0,200,255,0.08)', borderRadius: 8, padding: 18 }}>
              <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 9, color: '#1E4060', letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 14 }}>
                EXAM DETAILS
              </div>
              <DetailRow label="ID" value={selected.exam_id} mono />
              <DetailRow label="Title" value={selected.title} />
              <DetailRow label="Session Code" value={selected.session_code} mono accent />
              <DetailRow label="Status" value={selected.status.toUpperCase()} />
              <DetailRow label="Duration" value={`${selected.duration_mins} minutes`} />
              <DetailRow label="Created" value={new Date(selected.created_at).toLocaleString()} />

              <div style={{ marginTop: 16, padding: 12, background: 'rgba(0,200,255,0.04)', border: '1px solid rgba(0,200,255,0.1)', borderRadius: 6 }}>
                <div style={{ fontSize: 10, color: '#5A8FAA', marginBottom: 4 }}>Share with students:</div>
                <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 11, color: '#C8E6FF' }}>
                  Exam ID: <span style={{ color: '#00C8FF' }}>{selected.exam_id}</span>
                </div>
                <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 11, color: '#C8E6FF', marginTop: 4 }}>
                  Session Code: <span style={{ color: '#00FF88', fontSize: 18, letterSpacing: '0.2em' }}>{selected.session_code}</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = { active: '#00FF88', ended: '#5A8FAA', draft: '#FFB800' }
  const c = colors[status] || '#5A8FAA'
  return (
    <span style={{ padding: '2px 8px', borderRadius: 100, background: `${c}14`, border: `1px solid ${c}30`, color: c, fontSize: 9, fontFamily: "'Share Tech Mono', monospace" }}>
      {status.toUpperCase()}
    </span>
  )
}

const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: 10, color: '#1E4060',
  letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: 5,
  fontFamily: "'Share Tech Mono', monospace"
}
const inputStyle: React.CSSProperties = {
  width: '100%', background: '#040C18', border: '1px solid rgba(0,200,255,0.1)',
  borderRadius: 5, padding: '8px 12px', color: '#C8E6FF',
  fontFamily: "'Share Tech Mono', monospace", fontSize: 12, outline: 'none'
}

function InputField({ label, value, onChange, placeholder, required }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; required?: boolean
}) {
  return (
    <div style={{ marginBottom: 14 }}>
      <label style={labelStyle}>{label}</label>
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        required={required} style={inputStyle} />
    </div>
  )
}

function DetailRow({ label, value, mono, accent }: { label: string; value: string; mono?: boolean; accent?: boolean }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid rgba(0,200,255,0.04)' }}>
      <span style={{ fontSize: 10, color: '#1E4060' }}>{label}</span>
      <span style={{
        fontFamily: mono ? "'Share Tech Mono', monospace" : undefined,
        fontSize: mono ? 11 : 12,
        color: accent ? '#00C8FF' : '#C8E6FF',
        letterSpacing: accent ? '0.15em' : undefined
      }}>{value}</span>
    </div>
  )
}
