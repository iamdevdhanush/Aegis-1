'use client'
import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { PageHeader, ScoreRing, RiskBadge, SeverityBadge } from '@/components/ui'
import type { Student } from '@/types'

export default function ReportsPage() {
  const [students, setStudents]     = useState<Student[]>([])
  const [selected, setSelected]     = useState<Student | null>(null)
  const [report, setReport]         = useState<Record<string, unknown> | null>(null)
  const [screenshots, setScreenshots] = useState<Array<{ id: string; event_type: string; timestamp: string; severity: string; screenshot_b64?: string }>>([])
  const [tab, setTab]               = useState<'summary' | 'timeline' | 'evidence'>('summary')
  const [loading, setLoading]       = useState(false)

  useEffect(() => {
    api.getStudents().then(r => setStudents(r.students)).catch(() => {})
  }, [])

  async function selectStudent(s: Student) {
    setSelected(s)
    setReport(null)
    setScreenshots([])
    setLoading(true)
    try {
      const [rep, ss] = await Promise.all([
        api.getStudentReport(s.student_id),
        api.getStudentScreenshots(s.student_id)
      ])
      setReport(rep)
      setScreenshots(ss.screenshots || [])
    } catch {} finally { setLoading(false) }
  }

  function exportReport() {
    if (!report || !selected) return
    const win = window.open('', '_blank', 'width=720,height=900')
    if (!win) return
    const r = report as Record<string, unknown>
    win.document.write(`
      <html><head><title>AEGIS Report — ${selected.student_id}</title>
      <link href="https://fonts.googleapis.com/css2?family=Share+Tech+Mono&family=Rajdhani:wght@400;600;700&display=swap" rel="stylesheet">
      <style>
        body{background:#04080F;color:#C8E6FF;font-family:'Rajdhani',sans-serif;padding:36px;max-width:680px;margin:auto}
        h1{font-family:'Share Tech Mono',monospace;color:#00C8FF;font-size:16px;letter-spacing:.2em;margin-bottom:24px}
        .section{background:#080F1C;border:1px solid rgba(0,200,255,0.1);border-radius:6px;padding:18px;margin-bottom:16px}
        .section-title{font-family:'Share Tech Mono',monospace;font-size:9px;color:#1E4060;text-transform:uppercase;letter-spacing:.12em;margin-bottom:12px}
        .row{display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid rgba(0,200,255,0.06);font-size:13px}
        .val-red{color:#FF3A3A}.val-green{color:#00FF88}.val-amber{color:#FFB800}.val-cyan{color:#00C8FF}
        .tl-row{display:flex;gap:12px;padding:3px 0;font-family:'Share Tech Mono',monospace;font-size:9px;color:#5A8FAA}
        .summary{font-size:13px;color:#C8E6FF;line-height:1.7;padding:10px 0}
        @media print{body{background:white;color:black}}
      </style></head><body>
      <h1>◈ AEGIS — INTEGRITY REPORT</h1>
      <div class="section">
        <div class="section-title">STUDENT SUMMARY</div>
        <div class="row"><span>Student ID</span><span class="val-cyan">${r.student_id}</span></div>
        <div class="row"><span>Exam ID</span><span>${r.exam_id || '—'}</span></div>
        <div class="row"><span>Integrity Score</span><span class="${(r.integrity_score as number) >= 75 ? 'val-green' : 'val-red'}">${Math.round(r.integrity_score as number)}</span></div>
        <div class="row"><span>Cheating Probability</span><span class="${(r.cheating_probability as number) >= 50 ? 'val-red' : 'val-green'}">${r.cheating_probability}%</span></div>
        <div class="row"><span>Risk Classification</span><span class="val-amber">${r.risk_classification}</span></div>
        <div class="row"><span>Total Violations</span><span class="val-amber">${r.total_violations}</span></div>
      </div>
      <div class="section">
        <div class="section-title">AI SUMMARY</div>
        <div class="summary">${r.summary || 'No summary available.'}</div>
        <div style="margin-top:10px;padding:10px;background:rgba(255,184,0,0.06);border-radius:4px;font-size:12px;color:#FFB800">
          <strong>Recommendation:</strong> ${r.recommendation}
        </div>
      </div>
      <div class="section">
        <div class="section-title">VIOLATION BREAKDOWN</div>
        ${Object.entries((r.violation_breakdown || {}) as Record<string,number>).map(([k,v]) =>
          `<div class="row"><span>${k.replace(/_/g,' ')}</span><span class="val-amber">${v}</span></div>`
        ).join('')}
      </div>
      <div class="section">
        <div class="section-title">TIMELINE (LAST 30 EVENTS)</div>
        ${((r.session_timeline || []) as Array<{ time: string; event: string; severity: string }>).slice(-30).map(e =>
          `<div class="tl-row"><span>${new Date(e.time).toLocaleTimeString()}</span><span>${e.event.replace(/_/g,' ')}</span><span style="color:${e.severity==='HIGH'?'#FF3A3A':e.severity==='MEDIUM'?'#FFB800':'#00C8FF'}">${e.severity}</span></div>`
        ).join('')}
      </div>
      <p style="font-family:'Share Tech Mono',monospace;font-size:9px;color:#1E4060;margin-top:20px">Generated: ${new Date().toISOString()} — AEGIS v4.0</p>
      </body></html>`)
    win.document.close()
    setTimeout(() => win.print(), 500)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <PageHeader title="Student Reports" subtitle="Integrity reports and session analysis" />

      <div style={{ flex: 1, overflow: 'hidden', display: 'grid', gridTemplateColumns: '240px 1fr' }}>
        {/* Student list */}
        <div style={{ borderRight: '1px solid rgba(0,200,255,0.06)', overflow: 'auto', background: '#060D18' }}>
          <div style={{ padding: '10px 14px 8px', borderBottom: '1px solid rgba(0,200,255,0.06)' }}>
            <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 8, color: '#1E4060', letterSpacing: '0.12em', textTransform: 'uppercase' }}>
              STUDENTS ({students.length})
            </div>
          </div>
          {students.map(s => {
            const borderColor = s.risk_level === 'HIGH_RISK' ? '#FF3A3A' : s.risk_level === 'SUSPICIOUS' ? '#FFB800' : s.is_active ? '#00FF88' : '#1E4060'
            return (
              <div key={s.student_id} onClick={() => selectStudent(s)} style={{
                padding: '10px 14px', cursor: 'pointer',
                background: selected?.student_id === s.student_id ? 'rgba(0,200,255,0.05)' : 'transparent',
                borderLeft: `2px solid ${borderColor}`,
                borderBottom: '1px solid rgba(0,200,255,0.04)',
                transition: 'background 0.15s'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                  <span style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 10, color: '#C8E6FF' }}>{s.student_id}</span>
                  <span style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 12, color: s.integrity_score >= 75 ? '#00FF88' : '#FF3A3A' }}>
                    {Math.round(s.integrity_score)}
                  </span>
                </div>
                <div style={{ fontSize: 9, color: '#1E4060' }}>{s.violations} violations · {Math.round(s.cheat_prob)}% cheat prob</div>
              </div>
            )
          })}
        </div>

        {/* Report panel */}
        <div style={{ overflow: 'auto', background: '#04080F' }}>
          {!selected && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 40, color: '#1E4060', marginBottom: 12 }}>◈</div>
                <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 11, color: '#1E4060' }}>Select a student to view their integrity report</div>
              </div>
            </div>
          )}

          {selected && loading && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
              <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 11, color: '#1E4060' }}>Loading report...</div>
            </div>
          )}

          {selected && report && !loading && (
            <div style={{ padding: 24 }}>
              {/* Report header */}
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <ScoreRing score={report.integrity_score as number} size={80} />
                  <div>
                    <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 16, color: '#C8E6FF', marginBottom: 4 }}>{selected.student_id}</div>
                    <RiskBadge level={(report.risk_classification as string)} />
                    <div style={{ marginTop: 6, fontSize: 11, color: '#5A8FAA' }}>Exam: {report.exam_id as string || '—'}</div>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={exportReport} style={{
                    background: 'linear-gradient(135deg,#002D5C,#004A9A)',
                    border: '1px solid rgba(0,200,255,0.25)', borderRadius: 6,
                    padding: '8px 16px', color: '#00C8FF',
                    fontFamily: "'Rajdhani', sans-serif", fontSize: 12, fontWeight: 600,
                    letterSpacing: '0.06em', cursor: 'pointer'
                  }}>
                    EXPORT REPORT
                  </button>
                </div>
              </div>

              {/* Tabs */}
              <div style={{ display: 'flex', gap: 0, borderBottom: '1px solid rgba(0,200,255,0.08)', marginBottom: 18 }}>
                {(['summary','timeline','evidence'] as const).map(t => (
                  <button key={t} onClick={() => setTab(t)} style={{
                    padding: '8px 18px', background: 'none',
                    borderBottom: `2px solid ${tab === t ? '#00C8FF' : 'transparent'}`,
                    color: tab === t ? '#00C8FF' : '#5A8FAA',
                    fontSize: 12, fontWeight: tab === t ? 600 : 400, cursor: 'pointer',
                    fontFamily: "'Rajdhani', sans-serif", letterSpacing: '0.06em',
                    textTransform: 'uppercase'
                  }}>{t}</button>
                ))}
              </div>

              {tab === 'summary' && <SummaryTab report={report} />}
              {tab === 'timeline' && <TimelineTab report={report} />}
              {tab === 'evidence' && <EvidenceTab screenshots={screenshots} />}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function SummaryTab({ report: r }: { report: Record<string, unknown> }) {
  const cheatColor = (r.cheating_probability as number) >= 60 ? '#FF3A3A' : (r.cheating_probability as number) >= 40 ? '#FFB800' : '#00FF88'
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
      <div>
        <SectionCard title="KEY METRICS">
          {[
            ['Integrity Score', Math.round(r.integrity_score as number), (r.integrity_score as number) >= 75 ? '#00FF88' : '#FF3A3A'],
            ['Cheating Probability', `${r.cheating_probability}%`, cheatColor],
            ['Behavior Risk', `${r.behavior_risk}%`, '#FFB800'],
            ['Total Violations', r.total_violations, '#FFB800'],
          ].map(([label, val, color]) => (
            <div key={label as string} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid rgba(0,200,255,0.05)' }}>
              <span style={{ fontSize: 12, color: '#5A8FAA' }}>{label}</span>
              <span style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 13, color: color as string }}>{val}</span>
            </div>
          ))}
        </SectionCard>

        <SectionCard title="AI SUMMARY" style={{ marginTop: 14 }}>
          <p style={{ fontSize: 13, color: '#C8E6FF', lineHeight: 1.7 }}>{(r.summary as string) || 'No summary available.'}</p>
          <div style={{ marginTop: 12, padding: '10px 12px', background: 'rgba(255,184,0,0.06)', border: '1px solid rgba(255,184,0,0.1)', borderRadius: 5 }}>
            <span style={{ fontSize: 11, color: '#FFB800' }}>⚑ {r.recommendation as string}</span>
          </div>
        </SectionCard>
      </div>

      <SectionCard title="VIOLATION BREAKDOWN">
        {Object.entries((r.violation_breakdown || {}) as Record<string, number>).length === 0 && (
          <p style={{ fontSize: 11, color: '#1E4060', fontFamily: "'Share Tech Mono', monospace" }}>No violations recorded</p>
        )}
        {Object.entries((r.violation_breakdown || {}) as Record<string, number>)
          .sort(([,a],[,b]) => b - a)
          .map(([k, v]) => (
            <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <div style={{ flex: 1, fontSize: 11, color: '#5A8FAA' }}>{k.replace(/_/g,' ')}</div>
              <div style={{
                height: 4, width: `${Math.min(v * 20, 120)}px`,
                background: 'rgba(255,184,0,0.4)', borderRadius: 2, minWidth: 4
              }} />
              <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 11, color: '#FFB800', width: 20, textAlign: 'right' }}>{v}</div>
            </div>
          ))}
      </SectionCard>
    </div>
  )
}

function TimelineTab({ report: r }: { report: Record<string, unknown> }) {
  const timeline = (r.session_timeline || []) as Array<{ time: string; event: string; severity: string }>
  return (
    <SectionCard title={`SESSION TIMELINE (${timeline.length} EVENTS)`}>
      {timeline.length === 0 && <p style={{ fontSize: 11, color: '#1E4060', fontFamily: "'Share Tech Mono', monospace" }}>No events recorded</p>}
      {timeline.map((e, i) => (
        <div key={i} style={{
          display: 'grid', gridTemplateColumns: '100px 1fr 70px',
          gap: 10, padding: '5px 0', borderBottom: '1px solid rgba(0,200,255,0.04)', alignItems: 'center'
        }}>
          <span style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 10, color: '#1E4060' }}>
            {new Date(e.time).toLocaleTimeString()}
          </span>
          <span style={{ fontSize: 12, color: '#5A8FAA' }}>{e.event.replace(/_/g,' ')}</span>
          <SeverityBadge severity={e.severity} />
        </div>
      ))}
    </SectionCard>
  )
}

function EvidenceTab({ screenshots }: { screenshots: Array<{ id: string; event_type: string; timestamp: string; severity: string; screenshot_b64?: string }> }) {
  return (
    <div>
      <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 9, color: '#1E4060', letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 14 }}>
        SCREENSHOT EVIDENCE ({screenshots.length})
      </div>
      {screenshots.length === 0 && (
        <div style={{ background: '#080F1C', border: '1px solid rgba(0,200,255,0.06)', borderRadius: 6, padding: 30, textAlign: 'center' }}>
          <div style={{ fontSize: 11, color: '#1E4060', fontFamily: "'Share Tech Mono', monospace" }}>No screenshot evidence captured</div>
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 10 }}>
        {screenshots.map(ss => (
          <div key={ss.id} style={{ background: '#080F1C', border: '1px solid rgba(0,200,255,0.08)', borderRadius: 6, overflow: 'hidden' }}>
            {ss.screenshot_b64 ? (
              <img src={`data:image/png;base64,${ss.screenshot_b64}`} alt="Evidence" style={{ width: '100%', height: 120, objectFit: 'cover', display: 'block' }} />
            ) : (
              <div style={{ height: 120, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#040C18', fontSize: 9, color: '#1E4060', fontFamily: "'Share Tech Mono', monospace" }}>
                NO IMAGE
              </div>
            )}
            <div style={{ padding: '8px 10px' }}>
              <div style={{ fontSize: 10, color: '#5A8FAA', marginBottom: 3 }}>{ss.event_type.replace(/_/g,' ')}</div>
              <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 9, color: '#1E4060' }}>
                {new Date(ss.timestamp).toLocaleTimeString()}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function SectionCard({ title, children, style }: { title: string; children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{ background: '#080F1C', border: '1px solid rgba(0,200,255,0.08)', borderRadius: 8, padding: 16, ...style }}>
      <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 9, color: '#1E4060', letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 12 }}>
        {title}
      </div>
      {children}
    </div>
  )
}
