const BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'

async function req<T>(path: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...opts?.headers },
    ...opts,
  })
  if (!res.ok) throw new Error(`API ${res.status}: ${path}`)
  return res.json()
}

export const api = {
  // Auth
  adminLogin: (username: string, password: string) =>
    req<{ ok: boolean; token: string; admin: { username: string } }>('/auth/admin-login', {
      method: 'POST', body: JSON.stringify({ username, password }),
    }),

  // Students
  getStudents: () => req<{ students: import('@/types').Student[]; count: number }>('/students'),
  getStudent: (id: string) => req<import('@/types').Student>(`/students/${id}`),
  getStudentEvents: (id: string, limit = 100) =>
    req<{ events: import('@/types').ExamEvent[] }>(`/students/${id}/events?limit=${limit}`),
  getStudentReport: (id: string) => req<Record<string, unknown>>(`/students/${id}/report`),
  getStudentScreenshots: (id: string) =>
    req<{ screenshots: import('@/types').ExamEvent[] }>(`/students/${id}/screenshots`),

  // Exams
  getExams: () => req<{ exams: import('@/types').Exam[]; count: number }>('/exam/list'),
  getExam: (id: string) => req<{ exam: import('@/types').Exam; students: import('@/types').Student[] }>(`/exam/${id}`),
  createExam: (data: { title: string; duration_mins: number }) =>
    req<{ ok: boolean; exam: import('@/types').Exam }>('/exam/create', {
      method: 'POST', body: JSON.stringify(data),
    }),

  // Analytics
  getAnalytics: () => req<import('@/types').Analytics>('/exam/analytics'),
  getRiskDistribution: () => req<Record<string, number>>('/analytics/risk-distribution'),
  getViolationHeatmap: () => req<Record<string, number>>('/analytics/violation-heatmap'),
  getLiveSessions: () => req<{ sessions: import('@/types').Student[]; active_count: number }>('/exam/live-sessions'),
}
