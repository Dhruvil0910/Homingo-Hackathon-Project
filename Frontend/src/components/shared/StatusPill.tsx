import { Check, Sparkles, Ban } from 'lucide-react'
import { Badge } from '@/components/ui/primitives'
import type { ReviewStatus } from '@/lib/types'

/** Pill used on every AI-derived item. Unverified = amber, Verified = emerald, Rejected = slate. */
export function StatusPill({
  status,
  short,
  onClick,
}: {
  status: ReviewStatus
  short?: boolean
  onClick?: () => void
}) {
  const content =
    status === 'verified' ? (
      <Badge tone="emerald">
        <Check className="h-3 w-3" aria-hidden /> {short ? 'Verified' : 'QA Verified'}
      </Badge>
    ) : status === 'rejected' ? (
      <Badge tone="slate">
        <Ban className="h-3 w-3" aria-hidden /> Rejected
      </Badge>
    ) : (
      <Badge tone="amber">
        <Sparkles className="h-3 w-3" aria-hidden /> {short ? 'AI Extracted' : 'AI Suggested — Unverified'}
      </Badge>
    )
  if (!onClick) return content
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-full"
      aria-label={status === 'verified' ? 'Verified. Click to mark unverified' : 'Unverified. Click to verify'}
    >
      {content}
    </button>
  )
}
