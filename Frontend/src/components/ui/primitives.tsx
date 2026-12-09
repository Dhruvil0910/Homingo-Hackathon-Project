import * as React from 'react'
import * as TabsPrimitive from '@radix-ui/react-tabs'
import * as TooltipPrimitive from '@radix-ui/react-tooltip'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import * as AccordionPrimitive from '@radix-ui/react-accordion'
import * as ProgressPrimitive from '@radix-ui/react-progress'
import { ChevronDown, X } from 'lucide-react'
import { cn } from '@/lib/utils'

/* ---------- Button ---------- */
type Variant = 'primary' | 'outline' | 'ghost' | 'danger' | 'amber'
const variants: Record<Variant, string> = {
  primary: 'bg-teal text-white hover:bg-teal-hover disabled:bg-slate-300 disabled:text-slate-500',
  outline: 'border border-line bg-white text-slate-700 hover:bg-slate-50 disabled:text-slate-400',
  ghost: 'text-slate-600 hover:bg-slate-100 disabled:text-slate-400',
  danger: 'border border-red-200 bg-white text-crimson hover:bg-crimson-soft disabled:text-slate-400',
  amber: 'border border-amber-line bg-amber-soft text-amber-ai hover:bg-orange-100 disabled:text-slate-400',
}
export const Button = React.forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' }
>(({ className, variant = 'primary', size = 'md', ...props }, ref) => (
  <button
    ref={ref}
    className={cn(
      'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-colors disabled:cursor-not-allowed',
      size === 'sm' ? 'h-8 px-3 text-xs' : 'h-10 px-4 text-sm',
      variants[variant],
      className,
    )}
    {...props}
  />
))
Button.displayName = 'Button'

/* ---------- Badge ---------- */
export function Badge({
  className,
  tone = 'slate',
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: 'slate' | 'amber' | 'emerald' | 'crimson' | 'teal' }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-600 border-slate-200',
    amber: 'bg-amber-soft text-amber-ai border-amber-line',
    emerald: 'bg-emerald-soft text-emerald-qa border-emerald-line',
    crimson: 'bg-crimson-soft text-crimson border-red-200',
    teal: 'bg-teal-soft text-teal border-teal/30',
  }
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4',
        tones[tone],
        className,
      )}
      {...props}
    />
  )
}

/* ---------- Tabs ---------- */
export const Tabs = TabsPrimitive.Root
export const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.List ref={ref} className={cn('flex gap-1 border-b border-line', className)} {...props} />
))
TabsList.displayName = 'TabsList'
export const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      '-mb-px inline-flex items-center gap-1.5 border-b-2 border-transparent px-3 py-2 text-sm font-medium text-muted transition-colors hover:text-slate-900',
      'data-[state=active]:border-teal data-[state=active]:text-teal',
      className,
    )}
    {...props}
  />
))
TabsTrigger.displayName = 'TabsTrigger'
export const TabsContent = TabsPrimitive.Content

/* ---------- Tooltip ---------- */
export const TooltipProvider = TooltipPrimitive.Provider
export function Tooltip({
  content,
  children,
  side = 'top',
}: {
  content: React.ReactNode
  children: React.ReactNode
  side?: 'top' | 'bottom' | 'left' | 'right'
}) {
  return (
    <TooltipPrimitive.Root delayDuration={150}>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={6}
          className="z-[100] max-w-xs rounded-lg bg-slate-900 px-3 py-2 text-xs leading-relaxed text-white shadow-lg"
        >
          {content}
          <TooltipPrimitive.Arrow className="fill-slate-900" />
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  )
}

/* ---------- Dialog / Sheet ---------- */
export const Dialog = DialogPrimitive.Root
export function DialogContent({
  title,
  description,
  children,
  className,
  sheet,
}: {
  title: string
  description?: string
  children: React.ReactNode
  className?: string
  sheet?: boolean
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-slate-900/40" />
      <DialogPrimitive.Content
        className={cn(
          'fixed z-50 flex flex-col border border-line bg-white shadow-xl',
          sheet
            ? 'sheet-in inset-y-0 right-0 w-full max-w-md rounded-l-lg'
            : 'left-1/2 top-1/2 w-[92vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg',
          className,
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line p-4">
          <div>
            <DialogPrimitive.Title className="text-base font-semibold text-slate-900">{title}</DialogPrimitive.Title>
            {description && (
              <DialogPrimitive.Description className="mt-1 text-sm text-muted">{description}</DialogPrimitive.Description>
            )}
          </div>
          <DialogPrimitive.Close aria-label="Close" className="rounded-md p-1 text-muted hover:bg-slate-100">
            <X className="h-4 w-4" />
          </DialogPrimitive.Close>
        </div>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

/* ---------- Accordion ---------- */
export const Accordion = AccordionPrimitive.Root
export const AccordionItem = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Item>
>(({ className, ...props }, ref) => (
  <AccordionPrimitive.Item ref={ref} className={cn('rounded-lg border border-line bg-white', className)} {...props} />
))
AccordionItem.displayName = 'AccordionItem'
export function AccordionTrigger({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <AccordionPrimitive.Header className="flex">
      <AccordionPrimitive.Trigger className="group flex flex-1 items-center gap-3 p-4 text-left">
        {children}
        <span className="ml-auto flex items-center gap-3">
          {right}
          <ChevronDown className="h-4 w-4 text-muted transition-transform group-data-[state=open]:rotate-180" />
        </span>
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  )
}
export const AccordionContent = React.forwardRef<
  React.ElementRef<typeof AccordionPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof AccordionPrimitive.Content>
>(({ className, children, ...props }, ref) => (
  <AccordionPrimitive.Content ref={ref} className="overflow-hidden" {...props}>
    <div className={cn('border-t border-line p-4', className)}>{children}</div>
  </AccordionPrimitive.Content>
))
AccordionContent.displayName = 'AccordionContent'

/* ---------- Progress ---------- */
export function Progress({ value }: { value: number }) {
  return (
    <ProgressPrimitive.Root value={value} className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
      <ProgressPrimitive.Indicator
        className="h-full bg-teal transition-all duration-300"
        style={{ width: `${value}%` }}
      />
    </ProgressPrimitive.Root>
  )
}

/* ---------- Form bits ---------- */
export const inputCls =
  'w-full rounded-lg border border-line bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 hover:border-slate-300'
