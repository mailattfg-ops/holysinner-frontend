import { useMemo, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus } from 'lucide-react'
import { Bar, CartesianGrid, ComposedChart, Line as LineMark, XAxis, YAxis } from 'recharts'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardAction } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ProductThumb, spring, stagger } from '@/components/common'
import { saleNet } from '@/lib/money'
import { fAgo, inr, inrShort, num } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { Product, Sale, Variant } from '@/lib/types'
import { byKey, inWindow, margin, movers, trend, type ChannelFilter, type Line, type Range } from './lib'
import { APPAREL_SIZES, CATEGORIES, DAY, SHOE_SIZES, lastSoldByProduct } from '@/lib/catalog'

export function Section({ title, description, action, children, className }: { title: string; description?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={cn('chrome-border', className)}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  )
}

const trendConfig = {
  current: { label: 'This period', color: 'var(--chart-1)' },
  previous: { label: 'Previous period', color: 'var(--chart-3)' },
} satisfies ChartConfig

const money = (v: unknown, name: unknown, cfg: ChartConfig) => (
  <div className="flex w-full items-center justify-between gap-4">
    <span className="flex items-center gap-1.5 text-muted-foreground">
      <span className="size-2 rounded-[2px]" style={{ background: cfg[String(name)]?.color }} />{cfg[String(name)]?.label}
    </span>
    <span className="tabular font-medium text-foreground">{inr(Number(v))}</span>
  </div>
)

export function TrendChart({ cur, prev, range }: { cur: Sale[]; prev: Sale[]; range: Range }) {
  const data = useMemo(() => trend(cur, prev, range), [cur, prev, range])
  return (
    <Section title="Sales trend" description={`Revenue ${range.hourly ? 'by hour' : 'by day'} · dashed line ${range.label.replace('vs ', '')}`}>
      <ChartContainer config={trendConfig} className="aspect-auto h-64 w-full">
        <ComposedChart data={data} margin={{ left: 0, right: 4, top: 8 }}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={12} />
          <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={(v) => inrShort(v)} />
          <ChartTooltip cursor={{ fillOpacity: 0.4 }} content={<ChartTooltipContent formatter={(v, n) => money(v, n, trendConfig)} />} />
          <Bar dataKey="current" fill="var(--color-current)" radius={[4, 4, 0, 0]} maxBarSize={28} />
          <LineMark dataKey="previous" stroke="var(--color-previous)" strokeWidth={2} strokeDasharray="4 4" dot={false} type="monotone" />
        </ComposedChart>
      </ChartContainer>
      <div className="mt-3 flex gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-[2px] bg-[var(--chart-1)]" />This period</span>
        <span className="flex items-center gap-1.5"><span className="h-0 w-4 border-t-2 border-dashed border-[var(--chart-3)]" />Previous period</span>
      </div>
    </Section>
  )
}

export function FastMovers({ ls, products, variants, channel, days }: { ls: Line[]; products: Product[]; variants: Variant[]; channel: ChannelFilter; days: number }) {
  const all = useMemo(() => movers(ls, products, variants, channel, days), [ls, products, variants, channel, days])
  const top = all.filter((m) => m.units > 0).slice(0, 10)
  return (
    <Section title="Fast-moving items" description="Top 10 by units sold · sell-through & days of stock cover">
      {top.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">No sales in this period yet.</p> : (
        <motion.ol variants={stagger.container} initial="hidden" animate="show" className="divide-y">
          {top.map((m, i) => (
            <motion.li key={m.product.id} variants={stagger.item} layout className="flex items-center gap-3 py-2.5">
              <span className="w-5 text-center text-xs font-semibold text-muted-foreground tabular">{i + 1}</span>
              <ProductThumb product={m.product} className="size-9" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{m.product.name}</p>
                <p className="truncate text-xs text-muted-foreground">{m.product.brand} · {m.stock} in stock</p>
              </div>
              <div className="hidden w-24 sm:block" title={`Sell-through ${m.sellThrough.toFixed(0)}%`}>
                <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                  <div className="h-full rounded-full bg-[var(--chart-1)]" style={{ width: `${m.sellThrough}%` }} />
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground tabular">{m.sellThrough.toFixed(0)}% sell-through</p>
              </div>
              <div className="flex flex-col items-end gap-1">
                <span className="text-sm font-semibold tabular">{num(m.units)} pcs</span>
                {m.cover < 14
                  ? <Badge variant="destructive" className="text-[10px]">Reorder soon · {Math.floor(m.cover)}d</Badge>
                  : <Badge variant="secondary" className="text-[10px] tabular">{Number.isFinite(m.cover) ? `${Math.round(m.cover)}d cover` : '—'}</Badge>}
              </div>
            </motion.li>
          ))}
        </motion.ol>
      )}
    </Section>
  )
}

export function SlowMovers({ ls, products, variants, channel, days, allSales }: { ls: Line[]; products: Product[]; variants: Variant[]; channel: ChannelFilter; days: number; allSales: Sale[] }) {
  const last = useMemo(() => lastSoldByProduct(allSales), [allSales])
  const bottom = useMemo(() => movers(ls, products, variants, channel, days).filter((m) => m.stock > 0).slice(-5).reverse(), [ls, products, variants, channel, days])
  return (
    <Section title="Slow movers" description="Stock that isn't turning — free up cash"
      action={<Button asChild variant="ghost" size="sm"><Link to="/inventory?filter=dead">Dead stock <ArrowRight className="size-3.5" /></Link></Button>}>
      <ul className="divide-y">
        {bottom.map((m) => (
          <li key={m.product.id} className="flex items-center gap-3 py-2.5">
            <ProductThumb product={m.product} className="size-9" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{m.product.name}</p>
              <p className="text-xs text-muted-foreground">{last.get(m.product.id) ? `Last sold ${fAgo(last.get(m.product.id)!)}` : 'Never sold'}</p>
            </div>
            <div className="text-right">
              <p className="text-sm font-semibold tabular">{m.units} sold</p>
              <p className="text-xs text-muted-foreground tabular">{m.stock} pcs · {inrShort(m.stock * m.product.cost)}</p>
            </div>
          </li>
        ))}
      </ul>
    </Section>
  )
}

function Shift({ pp }: { pp: number }) {
  if (Math.abs(pp) < 0.5) return <span className="inline-flex items-center text-xs text-muted-foreground"><Minus className="size-3" /></span>
  const up = pp > 0
  return (
    <span className={cn('inline-flex items-center text-xs font-medium tabular', up ? 'text-emerald-600 dark:text-emerald-400' : 'text-primary')} title="Share of revenue vs previous period">
      {up ? <ArrowUpRight className="size-3.5" /> : <ArrowDownRight className="size-3.5" />}{Math.abs(pp).toFixed(1)}pp
    </span>
  )
}

export function CategoryInsights({ ls, prevLs }: { ls: Line[]; prevLs: Line[] }) {
  const rows = useMemo(() => {
    const cur = byKey(ls, (l) => l.product?.category), prev = byKey(prevLs, (l) => l.product?.category)
    const tot = [...cur.values()].reduce((t, e) => t + e.revenue, 0) || 1
    const ptot = [...prev.values()].reduce((t, e) => t + e.revenue, 0) || 1
    return CATEGORIES.map((c) => {
      const e = cur.get(c), p = prev.get(c)
      return { c, revenue: e?.revenue ?? 0, units: e?.units ?? 0, margin: margin(e), share: ((e?.revenue ?? 0) / tot) * 100, shift: ((e?.revenue ?? 0) / tot - (p?.revenue ?? 0) / ptot) * 100 }
    }).sort((a, b) => b.revenue - a.revenue)
  }, [ls, prevLs])
  const max = rows[0]?.revenue || 1
  return (
    <Section title="Category insights" description="Revenue, margin, units and mix shift vs previous period">
      <div className="mb-2 grid grid-cols-[6.5rem_1fr_3.5rem_3rem_3.5rem] gap-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground sm:grid-cols-[8rem_1fr_4rem_4rem_4rem]">
        <span>Category</span><span>Revenue</span><span className="text-right">Margin</span><span className="text-right">Units</span><span className="text-right">Mix</span>
      </div>
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={r.c} className="grid grid-cols-[6.5rem_1fr_3.5rem_3rem_3.5rem] items-center gap-2 text-sm sm:grid-cols-[8rem_1fr_4rem_4rem_4rem]" title={`${r.c}: ${inr(r.revenue)} · ${r.share.toFixed(1)}% of revenue`}>
            <span className="truncate">{r.c}</span>
            <div className="flex min-w-0 items-center gap-2">
              <motion.div className="h-3 rounded-r-[4px] bg-[var(--chart-1)]" initial={{ width: 0 }} animate={{ width: `${(r.revenue / max) * 100}%` }} transition={{ ...spring, delay: i * 0.03 }} />
              <span className="shrink-0 text-xs text-muted-foreground tabular">{inrShort(r.revenue)}</span>
            </div>
            <span className="text-right tabular">{r.margin.toFixed(0)}%</span>
            <span className="text-right tabular">{num(r.units)}</span>
            <span className="text-right"><Shift pp={r.shift} /></span>
          </div>
        ))}
      </div>
    </Section>
  )
}

function SizeBars({ title, sizes, units }: { title: string; sizes: string[]; units: Map<string, number> }) {
  const total = sizes.reduce((t, s) => t + (units.get(s) ?? 0), 0) || 1
  const max = Math.max(1, ...sizes.map((s) => units.get(s) ?? 0))
  const best = sizes.reduce((a, b) => ((units.get(b) ?? 0) > (units.get(a) ?? 0) ? b : a))
  return (
    <div>
      <div className="mb-3 flex items-baseline justify-between">
        <p className="text-sm font-medium">{title}</p>
        <p className="text-xs text-muted-foreground">Best: <span className="font-semibold text-foreground">{best}</span> · {(((units.get(best) ?? 0) / total) * 100).toFixed(0)}%</p>
      </div>
      <div className="flex h-32 items-end gap-2">
        {sizes.map((s) => {
          const u = units.get(s) ?? 0
          return (
            <div key={s} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${s}: ${u} pcs (${((u / total) * 100).toFixed(0)}%)`}>
              <span className="text-[11px] text-muted-foreground tabular">{((u / total) * 100).toFixed(0)}%</span>
              <motion.div className={cn('w-full rounded-t-[4px]', s === best ? 'bg-[var(--chart-1)]' : 'bg-[var(--chart-3)]')} initial={{ height: 0 }} animate={{ height: `${(u / max) * 75}%` }} transition={spring} />
              <span className="text-xs tabular">{s.replace('UK ', '')}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function SizeCurve({ ls }: { ls: Line[] }) {
  const { apparel, shoes } = useMemo(() => {
    const apparel = new Map<string, number>(), shoes = new Map<string, number>()
    for (const l of ls) {
      const m = SHOE_SIZES.includes(l.item.size) ? shoes : APPAREL_SIZES.includes(l.item.size) ? apparel : null
      if (m) m.set(l.item.size, (m.get(l.item.size) ?? 0) + l.units)
    }
    return { apparel, shoes }
  }, [ls])
  return (
    <Section title="Size curve" description="Which sizes sell — buy deeper in these on the next trip">
      <div className="grid gap-6 sm:grid-cols-2">
        <SizeBars title="Apparel (S–XXL)" sizes={APPAREL_SIZES} units={apparel} />
        <SizeBars title="Footwear (UK 6–10)" sizes={SHOE_SIZES} units={shoes} />
      </div>
    </Section>
  )
}

export function BrandPerformance({ ls }: { ls: Line[] }) {
  const { own, ext, brands, total } = useMemo(() => {
    const m = byKey(ls, (l) => l.product?.brand)
    const own = m.get('Holysinner') ?? { revenue: 0, netRevenue: 0, cogs: 0, units: 0 }
    const ext = { revenue: 0, netRevenue: 0, cogs: 0, units: 0 }
    for (const [b, e] of m) if (b !== 'Holysinner') { ext.revenue += e.revenue; ext.netRevenue += e.netRevenue; ext.cogs += e.cogs; ext.units += e.units }
    const brands = [...m].sort((a, b) => b[1].revenue - a[1].revenue).slice(0, 6)
    return { own, ext, brands, total: own.revenue + ext.revenue || 1 }
  }, [ls])
  const ownShare = (own.revenue / total) * 100
  const gap = margin(own) - margin(ext)
  return (
    <Section title="Own label vs external brands" description="Holysinner private label against everything else">
      <div className="flex h-4 overflow-hidden rounded-[4px]">
        <motion.div className="bg-[var(--chart-1)]" initial={{ width: 0 }} animate={{ width: `${ownShare}%` }} transition={spring} />
        <div className="w-0.5 bg-card" />
        <div className="flex-1 bg-[var(--chart-3)]" />
      </div>
      <div className="mt-4 grid grid-cols-2 gap-4">
        {[{ name: 'Holysinner', e: own, share: ownShare, color: 'var(--chart-1)' }, { name: 'External brands', e: ext, share: 100 - ownShare, color: 'var(--chart-3)' }].map((x) => (
          <div key={x.name}>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className="size-2.5 rounded-[2px]" style={{ background: x.color }} />{x.name}</p>
            <p className="mt-1 text-2xl font-semibold tabular">{x.share.toFixed(0)}%</p>
            <p className="text-xs text-muted-foreground tabular">{inrShort(x.e.revenue)} · {margin(x.e).toFixed(0)}% margin</p>
          </div>
        ))}
      </div>
      {own.revenue > 0 && (
        <p className="mt-4 rounded-lg bg-muted/60 px-3 py-2 text-sm">
          Own label earns <span className="font-semibold">{Math.abs(gap).toFixed(0)} pts {gap >= 0 ? 'higher' : 'lower'}</span> margin than external brands
          {gap >= 0 ? ' — every ₹1 L shifted to Holysinner adds ' + inrShort(gap * 1000) + ' gross profit.' : '.'}
        </p>
      )}
      <ul className="mt-4 space-y-1.5 text-sm">
        {brands.map(([b, e]) => (
          <li key={b} className="flex items-center justify-between gap-2">
            <span className={cn('truncate', b === 'Holysinner' && 'font-semibold text-primary')}>{b}</span>
            <span className="shrink-0 text-xs text-muted-foreground tabular">{inrShort(e.revenue)} · {margin(e).toFixed(0)}%</span>
          </li>
        ))}
      </ul>
    </Section>
  )
}

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const HOURS = Array.from({ length: 13 }, (_, i) => i + 10) // 10am – 10pm

export function Heatmap({ allSales, channel }: { allSales: Sale[]; channel: ChannelFilter }) {
  const { grid, max } = useMemo(() => {
    const now = new Date(), from = new Date(now.getTime() - 30 * DAY)
    const grid = DOW.map(() => HOURS.map(() => 0))
    for (const s of allSales) {
      if (!inWindow(s, from, now, channel)) continue
      const d = new Date(s.date), h = HOURS.indexOf(d.getHours())
      if (h >= 0) grid[(d.getDay() + 6) % 7][h] += saleNet(s).revenue
    }
    return { grid, max: Math.max(1, ...grid.flat()) }
  }, [allSales, channel])
  return (
    <Section title="When customers buy" description="Revenue by weekday × hour, last 30 days — plan staff shifts around the dark cells">
      <div className="overflow-x-auto">
        <div className="grid min-w-[22rem] grid-cols-[2.25rem_repeat(13,minmax(0,1fr))] gap-[2px] text-[10px]">
          <span />
          {HOURS.map((h) => <span key={h} className="text-center text-muted-foreground">{h % 12 || 12}{h < 12 ? 'a' : 'p'}</span>)}
          {grid.map((row, d) => [
            <span key={`l${d}`} className="flex items-center text-muted-foreground">{DOW[d]}</span>,
            ...row.map((v, h) => (
              <div key={`${d}-${h}`} className="aspect-square rounded-[3px] bg-muted" title={`${DOW[d]} ${HOURS[h] % 12 || 12}${HOURS[h] < 12 ? 'am' : 'pm'} · ${inr(v)}`}>
                <div className="size-full rounded-[3px] bg-[var(--chart-1)]" style={{ opacity: v ? 0.12 + (v / max) * 0.88 : 0 }} />
              </div>
            )),
          ])}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-end gap-1.5 text-[11px] text-muted-foreground">
        Less{[0.15, 0.4, 0.65, 1].map((o) => <span key={o} className="size-3 rounded-[3px] bg-[var(--chart-1)]" style={{ opacity: o }} />)}More
      </div>
    </Section>
  )
}
