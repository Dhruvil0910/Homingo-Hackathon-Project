export type InvestigationStatus = 'DRAFT' | 'AI_POPULATED' | 'UNDER_REVIEW' | 'APPROVED'
export type SourceType = 'PDF' | 'TEXT' | 'EMAIL'
export type SelectedMethod = 'FIVE_WHYS' | 'FISHBONE' | 'BOTH'
export type CapaType = 'CORRECTION' | 'CORRECTIVE' | 'PREVENTIVE'
export type CauseStatus = 'UNVERIFIED' | 'VERIFIED' | 'REJECTED'

export interface WhyItem {
  question: string
  answer: string
  evidence_ref: string | null
}

export interface RootCauseItem {
  id: string
  text: string
  evidence_ref: string | null
  is_ai_suggested: boolean
  verification_status: CauseStatus
}

export interface RcaAnalysis {
  id: string
  investigation_id: string
  selected_method: SelectedMethod | null
  five_whys: WhyItem[]
  fishbone: Record<string, unknown>
  root_causes: RootCauseItem[]
  contributing_factors: string[]
  missing_evidence: string[]
  updated_at: string
}

export interface CapaItem {
  id: string
  investigation_id: string
  capa_type: CapaType
  description: string
  rationale: string | null
  owner_name: string | null
  due_date: string | null
  effectiveness_criteria: string | null
  is_ai_suggested: boolean
  is_approved: boolean
}

export interface CapaDraftInput {
  capa_type: CapaType
  description: string
  rationale: string | null
  owner_name: string | null
  due_date: string | null
  effectiveness_criteria: string | null
  is_ai_suggested: boolean
}

export interface ExtractedInvestigationFields {
  deviation_code: string | null
  title: string | null
  api_name: string | null
  batch_number: string | null
  equipment_id: string | null
  severity: string | null
}

export interface AnalysisPreview {
  source_type: SourceType
  raw_input_text: string
  investigation_fields: ExtractedInvestigationFields
  selected_method: SelectedMethod
  analysis_summary: string
  five_whys: WhyItem[]
  fishbone: Record<string, unknown>
  root_causes: RootCauseItem[]
  contributing_factors: string[]
  missing_evidence: string[]
  capa_items: CapaDraftInput[]
  ai_raw_output: Record<string, unknown>
}

export interface ReviewedInvestigationSavePayload {
  deviation_code: string
  title: string
  api_name: string | null
  batch_number: string | null
  equipment_id: string | null
  severity: string | null
  source_type: SourceType
  raw_input_text: string
  selected_method: SelectedMethod
  five_whys: WhyItem[]
  fishbone: Record<string, unknown>
  root_causes: RootCauseItem[]
  contributing_factors: string[]
  missing_evidence: string[]
  capa_items: CapaDraftInput[]
  ai_raw_output: Record<string, unknown>
}

export interface AuditLog {
  id: string
  investigation_id: string
  actor_name: string
  action_type: string
  before_state: Record<string, unknown> | null
  after_state: Record<string, unknown> | null
  created_at: string
}

export interface InvestigationSummary {
  id: string
  deviation_code: string
  title: string
  api_name: string | null
  batch_number: string | null
  severity: string | null
  status: InvestigationStatus
  source_type: SourceType | null
  created_at: string
}

export interface Investigation extends InvestigationSummary {
  equipment_id: string | null
  raw_input_text: string | null
  ai_raw_output: Record<string, unknown> | null
  reviewed_by: string | null
  approved_at: string | null
  rca_analysis: RcaAnalysis | null
  capa_items: CapaItem[]
  audit_logs: AuditLog[]
}

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/+$/, '')

function formatErrorDetail(detail: unknown, status: number): string {
  if (typeof detail === 'string' && detail.trim()) {
    return detail
  }
  if (Array.isArray(detail)) {
    const messages = detail
      .map((entry) => {
        if (typeof entry === 'object' && entry !== null && 'msg' in entry) {
          const item = entry as { loc?: unknown; msg?: unknown }
          const loc = Array.isArray(item.loc) ? item.loc.filter((part) => part !== 'body').join('.') : ''
          return loc ? `${loc}: ${String(item.msg)}` : String(item.msg)
        }
        return String(entry)
      })
      .filter(Boolean)
    if (messages.length > 0) {
      return messages.join(' ')
    }
  }
  return `Request failed (${status})`
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  actorName?: string,
): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  if (actorName?.trim()) headers.set('X-Actor-Name', actorName.trim())
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { ...init, headers })
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err
    }
    throw new Error(
      'Could not connect to the investigation service. Please make sure the backend server is running and try again.',
    )
  }
  const rawText = await response.text()
  let body: unknown = null
  if (rawText) {
    try {
      body = JSON.parse(rawText) as unknown
    } catch {
      body = rawText
    }
  }

  if (!response.ok) {
    const detail =
      typeof body === 'object' && body !== null && 'detail' in body
        ? formatErrorDetail((body as { detail: unknown }).detail, response.status)
        : typeof body === 'string' && body.trim()
          ? body
          : `Request failed (${response.status})`
    throw new Error(detail)
  }
  return body as T
}

export function getInvestigations(): Promise<InvestigationSummary[]> {
  return apiRequest('/investigations')
}

export function getInvestigation(id: string): Promise<Investigation> {
  return apiRequest(`/investigations/${id}`)
}

export function analyzePreview(formData: FormData, signal?: AbortSignal): Promise<AnalysisPreview> {
  return apiRequest('/investigations/analysis-preview', {
    method: 'POST',
    body: formData,
    signal,
  })
}

export function saveReviewedInvestigation(
  payload: ReviewedInvestigationSavePayload,
  actorName: string,
): Promise<Investigation> {
  return apiRequest(
    '/investigations/reviewed',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    actorName,
  )
}
