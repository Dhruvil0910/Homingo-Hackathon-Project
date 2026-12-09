export type ReviewStatus = 'unverified' | 'verified' | 'rejected'

export interface DeviationField {
  key: string
  label: string
  value: string
  verified: boolean
  mono?: boolean
  multiline?: boolean
  wide?: boolean
}

export interface WhyStep {
  id: string
  label: string
  text: string
  evidence: string
  verified: boolean
  isRoot?: boolean
}

export type SixM = 'Man' | 'Machine' | 'Material' | 'Method' | 'Measurement' | 'Environment'

export interface Factor {
  id: string
  category: SixM
  text: string
  verified: boolean
  fromAI: boolean
}

export interface RootCause {
  id: string
  title: string
  rationale: string
  evidenceRefs: string[]
  confidence: number
  status: ReviewStatus
  rejectReason?: string
}

export type Priority = 'High' | 'Medium' | 'Low'

export interface Capa {
  id: string
  action: string
  rationale: string
  owner: string
  due: string
  priority: Priority
  verified: boolean
  fromAI: boolean
}

export interface EvidenceGap {
  id: string
  label: string
  required: boolean
  checked: boolean
  note: string
}

export interface EmailDraft {
  id: string
  subject: string
  sender: string
  timestamp: string
  preview: string
}

export interface Person {
  id: string
  name: string
  role: string
}

export interface Analysis {
  fields: DeviationField[]
  whys: WhyStep[]
  factors: Factor[]
  causes: RootCause[]
  contributing: string[]
  capas: Capa[]
  gaps: EvidenceGap[]
}
