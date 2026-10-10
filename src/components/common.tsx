import { useEffect, useRef, type ReactNode } from 'react'
import JsBarcode from 'jsbarcode'
import { animate, motion, useInView, useMotionValue, useTransform } from 'motion/react'
import {
  Footprints, Gem, Shirt, ShoppingBag, TrendingDown, TrendingUp, type LucideIcon,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'
import type { Category, Product } from '@/lib/types'

export const spring = { type: 'spring', stiffness: 380, damping: 32, mass: 0.8 } as const

export function PageHeader({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

// Counts up from 0 the first time it scrolls into view.
export function AnimatedNumber({ value, format = (n) => Math.round(n).toLocaleString('en-IN') }: { value: number; format?: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const inView = useInView(ref, { once: true })
  const mv = useMotionValue(0)
  const text = useTransform(mv, (v) => format(v))
  useEffect(() => {
    if (!inView) return
    const c = animate(mv, value, { duration: 1.1, ease: [0.16, 1, 0.3, 1] })
    return c.stop
  }, [inView, value, mv])
  return <motion.span ref={ref} className="tabular">{text}</motion.span>
}

export function StatCard({
  label, value, format, delta, icon: Icon, hint, accent, index = 0,
}: {
  label: string; value: number; format?: (n: number) => string; delta?: number; icon?: LucideIcon; hint?: ReactNode; accent?: boolean; index?: number
}) {
  return (
    <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: index * 0.05 }}>
      <Card className={cn('chrome-border relative h-full overflow-hidden py-4', accent && 'bg-primary text-primary-foreground')}>
        <CardContent className="px-4">
          <div className="flex items-center justify-between">
            <span className={cn('text-xs font-medium uppercase tracking-wider', accent ? 'text-primary-foreground/80' : 'text-muted-foreground')}>{label}</span>
            {Icon && (
              <span className={cn('grid size-8 place-items-center rounded-lg', accent ? 'bg-white/15' : 'chrome text-foreground/80 shadow-sm')}>
                <Icon className="size-4" />
              </span>
            )}
          </div>
          <div className="mt-2 text-2xl font-semibold tracking-tight sm:text-[1.7rem]">
            <AnimatedNumber value={value} format={format} />
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-xs">
            {delta !== undefined && Number.isFinite(delta) && (
              <span className={cn('inline-flex items-center gap-0.5 font-medium',
                accent ? 'text-primary-foreground' : delta >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-primary')}>
                {delta >= 0 ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
                {Math.abs(delta).toFixed(1)}%
              </span>
            )}
            {hint && <span className={accent ? 'text-primary-foreground/75' : 'text-muted-foreground'}>{hint}</span>}
          </div>
        </CardContent>
      </Card>
    </motion.div>
  )
}

const CAT_ICON: Record<Category, LucideIcon> = {
  Shirts: Shirt, 'T-Shirts': Shirt, Jeans: Shirt, Trousers: Shirt, Ethnic: Shirt, Jackets: Shirt,
  Sneakers: Footprints, 'Formal Shoes': Footprints, Sandals: Footprints, Accessories: Gem,
}

// Product image stand-in: tinted chrome tile with category glyph.
export function ProductThumb({ product, className }: { product?: Pick<Product, 'category' | 'hue'>; className?: string }) {
  const Icon = product ? CAT_ICON[product.category] : ShoppingBag
  const h = product?.hue ?? 0
  return (
    <div
      className={cn('grid size-10 shrink-0 place-items-center rounded-lg border shadow-inner', className)}
      style={{ background: `linear-gradient(135deg, oklch(0.93 0.035 ${h}), oklch(0.78 0.06 ${h}) 55%, oklch(0.9 0.03 ${h}))` }}
    >
      <Icon className="size-1/2 text-black/55" strokeWidth={1.6} />
    </div>
  )
}

export function BarcodeSvg({ value, height = 40, width = 1.4, fontSize = 12, className }: { value: string; height?: number; width?: number; fontSize?: number; className?: string }) {
  const ref = useRef<SVGSVGElement>(null)
  useEffect(() => {
    if (!ref.current) return
    try {
      JsBarcode(ref.current, value, { format: value.length === 13 ? 'EAN13' : 'CODE128', height, width, fontSize, margin: 0, background: 'transparent', lineColor: '#111' })
    } catch { /* invalid code: leave empty */ }
  }, [value, height, width, fontSize])
  return <svg ref={ref} className={className} />
}

export function EmptyState({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
      <span className="chrome grid size-12 place-items-center rounded-2xl shadow-sm"><Icon className="size-5" /></span>
      <p className="font-medium">{title}</p>
      {hint && <p className="max-w-xs text-sm text-muted-foreground">{hint}</p>}
    </div>
  )
}

// Staggered list/grid entrance helper
export const stagger = {
  container: { hidden: {}, show: { transition: { staggerChildren: 0.035 } } },
  item: { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: spring } },
}

export function Logo({ compact }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2 select-none">
      <span className="chrome chrome-border relative grid size-9 place-items-center rounded-xl shadow-md">
        <span className="text-lg font-black tracking-tighter text-primary">H</span>
        <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-primary ring-2 ring-background" />
      </span>
      {!compact && (
        <div className="leading-none">
          <div className="text-[15px] font-extrabold uppercase tracking-[0.18em]">Holysinner</div>
          <div className="mt-1 text-[10px] uppercase tracking-[0.25em] text-muted-foreground">Retail ERP</div>
        </div>
      )}
    </div>
  )
}
