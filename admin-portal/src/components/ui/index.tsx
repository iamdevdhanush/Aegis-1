'use client'
import { ReactNode } from 'react'

interface StatCardProps {
  label: string
  value: string | number
  sub?: string
  accent?: 'cyan' | 'green' | 'amber' | 'red'
}

const ACCENT_COLORS = {
  cyan:  '#00C8FF',
  green: '#00FF88',
  amber: '#FFB800',
  red:   '#FF3A3A',
}

export function StatCard({ label, value, sub, accent = 'cyan' }: StatCardProps) {
  const color = ACCENT_COLORS[accent]
  return (
    <div style={{
      background: '#080F1C', border: '1px solid rgba(0,200,255,0.08)',
      borderRadius: 8, padding: '16px 18px', position: 'relative', overflow: 'hidden'
    }}>
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, height: 1,
        background: `linear-gradient(90deg, transparent, ${color}40, transparent)`
      }} />
      <div style={{ fontSize: 10, color: '#1E4060', textTransform: 'uppercase', letterSpacing: '0.12em', marginBottom: 8, fontFamily: "'Share Tech Mono', monospace" }}>
        {label}
      </div>
      <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: 32, fontWeight: 400, color, filter: `drop-shadow(0 0 8px ${color}80)`, lineHeight: 1 }}>
        {value}
      </div>
      {sub && <div style={{ fontSize: 10, color: '#1E4060', marginTop: 5 }}>{sub}</div>}
    </div>
  )
}

interface RiskBadgeProps { level: string }
export function RiskBadge({ level }: RiskBadgeProps) {
  const map: Record<string, [string, string]> = {
    SAFE:      ['#00FF88', 'rgba(0,255,136,0.08)'],
    LOW_RISK:  ['#00C8FF', 'rgba(0,200,255,0.08)'],
    SUSPICIOUS:['#FFB800', 'rgba(255,184,0,0.08)'],
    HIGH_RISK: ['#FF3A3A', 'rgba(255,58,58,0.08)'],
  }
  const [color, bg] = map[level] || ['#5A8FAA', 'transparent']
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      padding: '2px 8px', borderRadius: 100,
      background: bg, border: `1px solid ${color}30`,
      color, fontSize: 10, fontFamily: "'Share Tech Mono', monospace", letterSpacing: '0.08em'
    }}>
      <span style={{ width: 4, height: 4, borderRadius: '50%', background: color, boxShadow: `0 0 4px ${color}` }} />
      {level.replace('_', ' ')}
    </span>
  )
}

interface SeverityBadgeProps { severity: string }
export function SeverityBadge({ severity }: SeverityBadgeProps) {
  const map: Record<string, string> = {
    HIGH:   '#FF3A3A',
    MEDIUM: '#FFB800',
    LOW:    '#00C8FF',
    INFO:   '#1E4060',
  }
  const color = map[severity] || '#1E4060'
  return (
    <span style={{
      padding: '1px 6px', borderRadius: 3,
      background: `${color}14`, color,
      fontSize: 9, fontFamily: "'Share Tech Mono', monospace", letterSpacing: '0.06em'
    }}>
      {severity}
    </span>
  )
}

interface ScoreRingProps { score: number; size?: number }
export function ScoreRing({ score, size = 80 }: ScoreRingProps) {
  const r = (size / 2) - 6
  const circ = 2 * Math.PI * r
  const offset = circ - (score / 100) * circ
  const color = score >= 75 ? '#00FF88' : score >= 50 ? '#FFB800' : '#FF3A3A'
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="#0C1525" strokeWidth={5} />
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={5}
          strokeDasharray={circ} strokeDashoffset={offset}
          strokeLinecap="round" transform={`rotate(-90 ${size/2} ${size/2})`}
          style={{ filter: `drop-shadow(0 0 4px ${color})`, transition: 'all 0.6s ease' }}
        />
      </svg>
      <div style={{
        position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)',
        textAlign: 'center'
      }}>
        <div style={{ fontFamily: "'Share Tech Mono', monospace", fontSize: size > 70 ? 18 : 13, color, lineHeight: 1 }}>
          {Math.round(score)}
        </div>
      </div>
    </div>
  )
}

interface PageHeaderProps { title: string; subtitle?: string; children?: ReactNode }
export function PageHeader({ title, subtitle, children }: PageHeaderProps) {
  return (
    <div style={{
      padding: '20px 28px', borderBottom: '1px solid rgba(0,200,255,0.06)',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      background: '#080F1C'
    }}>
      <div>
        <h1 style={{ fontFamily: "'Rajdhani', sans-serif", fontSize: 22, fontWeight: 700, color: '#C8E6FF', letterSpacing: '0.05em' }}>{title}</h1>
        {subtitle && <p style={{ fontSize: 12, color: '#5A8FAA', marginTop: 2 }}>{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}

interface EmptyStateProps { message: string }
export function EmptyState({ message }: EmptyStateProps) {
  return (
    <div style={{ padding: '40px', textAlign: 'center', fontFamily: "'Share Tech Mono', monospace", fontSize: 11, color: '#1E4060' }}>
      {message}
    </div>
  )
}
