import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'

/** Borderless-until-hover inline editor. Auto-grows when multiline. */
export function EditableText({
  value,
  onChange,
  label,
  multiline,
  mono,
  className,
  placeholder,
}: {
  value: string
  onChange: (v: string) => void
  label: string
  multiline?: boolean
  mono?: boolean
  className?: string
  placeholder?: string
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    if (multiline && ref.current) {
      ref.current.style.height = 'auto'
      ref.current.style.height = `${ref.current.scrollHeight}px`
    }
  }, [value, multiline])
  const cls = cn(
    'w-full rounded-md border border-transparent bg-transparent px-2 py-1 text-sm text-slate-900 hover:border-line focus:border-teal focus:bg-white',
    mono && 'font-mono text-[13px]',
    className,
  )
  return multiline ? (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      placeholder={placeholder}
      aria-label={label}
      onChange={(e) => onChange(e.target.value)}
      className={cn(cls, 'resize-none leading-relaxed')}
    />
  ) : (
    <input value={value} placeholder={placeholder} aria-label={label} onChange={(e) => onChange(e.target.value)} className={cls} />
  )
}
