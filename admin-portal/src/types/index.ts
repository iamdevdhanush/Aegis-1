export interface Student {
  student_id: string
  exam_id: string
  name?: string
  integrity_score: number
  violations: number
  risk_level: 'SAFE' | 'LOW_RISK' | 'SUSPICIOUS' | 'HIGH_RISK'
  cheat_prob: number
  behavior_risk: number
  is_active: number
  start_time?: string
  end_time?: string
  last_seen?: string
}

export interface ExamEvent {
  id: string
  student_id: string
  exam_id: string
  event_type: string
  severity: 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH'
  timestamp: string
  duration?: number
  metadata?: Record<string, unknown>
  screenshot_b64?: string
}

export interface Exam {
  exam_id: string
  title: string
  session_code: string
  created_by: string
  status: 'active' | 'ended' | 'draft'
  duration_mins: number
  scheduled_at?: string
  created_at: string
  student_count?: number
  active_students?: number
}

export interface Analytics {
  total_students: number
  active_students: number
  high_risk_count: number
  total_violations: number
  avg_cheat_prob: number
  violation_breakdown: Record<string, number>
  active_exams: number
  risk_distribution?: Record<string, number>
  flagged_count?: number
}

export type RiskLevel = 'SAFE' | 'LOW_RISK' | 'SUSPICIOUS' | 'HIGH_RISK'
