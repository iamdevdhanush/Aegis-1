'use client'
import { useEffect, useState } from 'react'
import { api } from '@/lib/api'
import { PageHeader, StatCard } from '@/components/ui'
import type { Analytics } from '@/types'

export default function AnalyticsPage() {
  const [analytics, setAnalytics]  = useState<Analytics | null>(null)
  const [heatmap, setHeatmap]      = useState<Record<string, number>>({})
  const [dist, setDist]            = useState<Record<string, number>>({})
  const [loading, setLoading]      = useState(true)

  useEffect(() => {
    Promise.all([
      api.getAnalytics(),
      api.getViolationHeatmap(),
      api.getRiskDistribution()
    ]).then(([a, h, d]) => {
      setAnalytics(a)
      setHeatmap(h)
      setDist(d)
    }).catch(() => {}).finally(() => setLoading(false))
  }, [])

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
      <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 11, color: '#1E4060' }}>Loading analytics...</div>
    </div>
  )

  const breakdownEntries = Object.entries(analytics?.violation_breakdown || {}).sort(([,a],[,b]) => b - a).slice(0, 10)
  const maxBreakdown = breakdownEntries[0]?.[1] || 1
  const heatmapEntries = Object.entries(heatmap)
  const maxHeat = Math.max(...Object.values(heatmap), 1)

  const distEntries: [string, string, number][] = [
    ['SAFE',      '#00FF88', dist.SAFE || 0],
    ['LOW_RISK',  '#00C8FF', dist.LOW_RISK || 0],
    ['SUSPICIOUS','#FFB800', dist.SUSPICIOUS || 0],
    ['HIGH_RISK', '#FF3A3A', dist.HIGH_RISK || 0],
  ]
  const totalDist = distEntries.reduce((s, [,,v]) => s + v, 0) || 1

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <PageHeader title="Analytics" subtitle="Platform-wide monitoring statistics" />

      <div style={{ flex: 1, overflow: 'auto', padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
        {/* Overview cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12 }}>
          <StatCard label="Total Students"   value={analytics?.total_students ?? 0}   accent="cyan"  />
          <StatCard label="Active Now"        value={analytics?.active_students ?? 0}  accent="green" />
          <StatCard label="High Risk Count"   value={analytics?.high_risk_count ?? 0}  accent="red"   />
          <StatCard label="Total Violations"  value={analytics?.total_violations ?? 0} accent="amber" />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
          {/* Risk distribution */}
          <div style={{ background: '#080F1C', border: '1px solid rgba(0,200,255,0.08)', borderRadius: 8, padding: 18 }}>
            <SectionTitle>RISK DISTRIBUTION</SectionTitle>
            {distEntries.map(([label, color, count]) => (
              <div key={label} style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ fontSize: 11, color: '#5A8FAA' }}>{label.replace('_',' ')}</span>
                  <span style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 11, color }}>
                    {count} ({Math.round(count / totalDist * 100)}%)
                  </span>
                </div>
                <div style={{ height: 5, background: '#0C1525', borderRadius: 3, overflow: 'hidden' }}>
                  <div style={{
                    height: '100%', width: `${(count / totalDist) * 100}%`,
                    background: color, borderRadius: 3,
                    boxShadow: `0 0 6px ${color}60`,
                    transition: 'width 0.8s ease'
                  }} />
                </div>
              </div>
            ))}
          </div>

          {/* Top violations */}
          <div style={{ background: '#080F1C', border: '1px solid rgba(0,200,255,0.08)', borderRadius: 8, padding: 18 }}>
            <SectionTitle>TOP VIOLATION TYPES</SectionTitle>
            {breakdownEntries.length === 0 && (
              <div style={{ fontSize: 11, color: '#1E4060', fontFamily: "'Share Tech Mono', monospace" }}>No violations recorded</div>
            )}
            {breakdownEntries.map(([type, count]) => (
              <div key={type} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 9 }}>
                <div style={{ fontSize: 10, color: '#5A8FAA', flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {type.replace(/_/g,' ')}
                </div>
                <div style={{
                  height: 4, width: `${(count / maxBreakdown) * 120}px`,
                  background: 'rgba(255,184,0,0.45)', borderRadius: 2, minWidth: 4, flexShrink: 0
                }} />
                <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 11, color: '#FFB800', width: 24, textAlign: 'right', flexShrink: 0 }}>
                  {count}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Heatmap */}
        <div style={{ background: '#080F1C', border: '1px solid rgba(0,200,255,0.08)', borderRadius: 8, padding: 18 }}>
          <SectionTitle>VIOLATION HEATMAP (HOURLY)</SectionTitle>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 80, marginTop: 8 }}>
            {heatmapEntries.map(([hour, count]) => {
              const ratio = count / maxHeat
              const opacity = 0.15 + ratio * 0.85
              return (
                <div key={hour} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                  <div style={{
                    width: '100%', height: `${Math.max(ratio * 64, 2)}px`,
                    background: `rgba(0,200,255,${opacity})`,
                    borderRadius: '2px 2px 0 0',
                    transition: 'height 0.5s ease',
                    boxShadow: count > 0 ? `0 0 4px rgba(0,200,255,${opacity * 0.5})` : 'none'
                  }} />
                  <span style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 7, color: '#1E4060' }}>{hour}</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Integrity heatmap legend */}
        <div style={{ background: '#080F1C', border: '1px solid rgba(0,200,255,0.08)', borderRadius: 8, padding: 18 }}>
          <SectionTitle>INTEGRITY SCORE HEATMAP</SectionTitle>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {['0-10','10-20','20-30','30-40','40-50','50-60','60-70','70-80','80-90','90-100'].map((range, i) => {
              const color = i < 4 ? '#FF3A3A' : i < 6 ? '#FFB800' : i < 8 ? '#00C8FF' : '#00FF88'
              const intensity = (i + 1) / 10
              return (
                <div key={range} style={{ flex: 1, textAlign: 'center' }}>
                  <div style={{
                    height: 28, background: color,
                    opacity: 0.15 + intensity * 0.7, borderRadius: 2
                  }} />
                  <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 7, color: '#1E4060', marginTop: 3 }}>{range}</div>
                </div>
              )
            })}
          </div>
          <div style={{ marginTop: 10, display: 'flex', justifyContent: 'space-between', fontSize: 9, color: '#1E4060', fontFamily: "'Share Tech Mono', monospace" }}>
            <span>← HIGH RISK (low score)</span>
            <span>LOW RISK (high score) →</span>
          </div>
        </div>
      </div>
    </div>
  )
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 9, color: '#1E4060', letterSpacing: '0.12em', textTransform: 'uppercase', marginBottom: 14 }}>
      {children}
    </div>
  )
}
