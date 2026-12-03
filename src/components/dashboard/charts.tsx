import { useMemo, useState } from 'react'
import { format, startOfDay, subDays } from 'date-fns'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, XAxis, YAxis } from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useStore } from '@/lib/store'
import { saleNet } from '@/lib/money'
import { inr, inrShort } from '@/lib/format'
import type { Category } from '@/lib/types'

const money = (v: unknown) => inr(Number(v))

/** Tooltip row: colour dot + label + ₹ value (shadcn default prints raw floats). */
export const moneyRow = (v: unknown, n: unknown, item: { color?: string; payload?: { fill?: string } }) => (
  <span className="flex w-full items-center gap-2">
    <span className="size-2.5 shrink-0 rounded-[2px]" style={{ background: item.color ?? item.payload?.fill }} />
    <span className="text-muted-foreground">{String(n)}</span>
    <span className="tabular ml-auto pl-3 font-medium text-foreground">{money(v)}</span>
  </span>
)

const trendConfig = {
  store: { label: 'Store', color: 'var(--chart-1)' },
  online: { label: 'Online', color: 'var(--chart-2)' },
} satisfies ChartConfig

export function SalesTrend() {
  const sales = useStore((s) => s.sales)
  const [range, setRange] = useState('30')
  const days = Number(range)
  const data = useMemo(() => {
    const start = startOfDay(subDays(new Date(), days - 1))
    const rows = Array.from({ length: days }, (_, i) => ({ day: format(subDays(new Date(), days - 1 - i), 'yyyy-MM-dd'), store: 0, online: 0 }))
    const idx = new Map(rows.map((r, i) => [r.day, i]))
    for (const s of sales) {
      if (new Date(s.date) < start) continue
      const i = idx.get(format(new Date(s.date), 'yyyy-MM-dd'))
      if (i !== undefined) rows[i][s.channel] += saleNet(s).revenue
    }
    return rows
  }, [sales, days])
  const total = data.reduce((t, r) => t + r.store + r.online, 0)

  return (
    <Card className="h-full">
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
        <div>
          <CardTitle>Sales trend</CardTitle>
          <CardDescription className="tabular">{inrShort(total)} in the last {days} days · incl. GST</CardDescription>
        </div>
        <ToggleGroup type="single" variant="outline" size="sm" value={range} onValueChange={(v) => v && setRange(v)}>
          {['7', '30', '90'].map((d) => <ToggleGroupItem key={d} value={d} className="px-3 text-xs">{d}D</ToggleGroupItem>)}
        </ToggleGroup>
      </CardHeader>
      <CardContent className="px-2 sm:px-4">
        <ChartContainer config={trendConfig} className="aspect-auto h-[240px] w-full sm:h-[280px]">
          <AreaChart data={data} margin={{ left: 4, right: 8, top: 8 }}>
            <defs>
              {(['store', 'online'] as const).map((k) => (
                <linearGradient key={k} id={`fill-${k}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={`var(--color-${k})`} stopOpacity={k === 'store' ? 0.45 : 0.25} />
                  <stop offset="95%" stopColor={`var(--color-${k})`} stopOpacity={0.02} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="day" tickLine={false} axisLine={false} minTickGap={28} tickMargin={8}
              tickFormatter={(d) => format(new Date(d), days > 30 ? 'MMM d' : 'd MMM')} />
            <YAxis width={48} tickLine={false} axisLine={false} tickFormatter={(v) => inrShort(v)} />
            <ChartTooltip cursor={false} content={<ChartTooltipContent formatter={(v, n, item) => moneyRow(v, trendConfig[n as keyof typeof trendConfig]?.label ?? n, item)}
              labelFormatter={(d) => format(new Date(String(d)), 'EEE, dd MMM')} />} />
            <Area dataKey="online" type="monotone" stackId="a" stroke="var(--color-online)" strokeWidth={2} fill="url(#fill-online)" animationDuration={700} />
            <Area dataKey="store" type="monotone" stackId="a" stroke="var(--color-store)" strokeWidth={2} fill="url(#fill-store)" animationDuration={700} />
          </AreaChart>
        </ChartContainer>
        <div className="mt-2 flex justify-center gap-5 text-xs text-muted-foreground">
          {Object.entries(trendConfig).map(([k, c]) => (
            <span key={k} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: c.color }} />{c.label}</span>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

const hourConfig = { avg: { label: 'Avg sales / day', color: 'var(--chart-3)' } } satisfies ChartConfig

export function HourlyChart() {
  const sales = useStore((s) => s.sales)
  const { data, peak } = useMemo(() => {
    const since = subDays(new Date(), 30).getTime()
    const by = new Map<number, number>()
    for (const s of sales) {
      const d = new Date(s.date)
      if (s.channel !== 'store' || d.getTime() < since) continue
      by.set(d.getHours(), (by.get(d.getHours()) ?? 0) + saleNet(s).revenue)
    }
    const hrs = [...by.keys()]
    const lo = Math.min(10, ...hrs), hi = Math.max(21, ...hrs)
    const data = Array.from({ length: hi - lo + 1 }, (_, i) => ({ hour: lo + i, avg: (by.get(lo + i) ?? 0) / 30 }))
    const peak = data.reduce((a, b) => (b.avg > a.avg ? b : a), data[0])
    return { data, peak }
  }, [sales])
  const h12 = (h: number) => `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`

  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Store rush hours</CardTitle>
        <CardDescription>Avg in-store sales per hour · last 30 days · peak <span className="font-medium text-foreground">{h12(peak.hour)}–{h12(peak.hour + 1)}</span></CardDescription>
      </CardHeader>
      <CardContent className="px-2 sm:px-4">
        <ChartContainer config={hourConfig} className="aspect-auto h-[200px] w-full">
          <BarChart data={data} margin={{ left: 0, right: 4, top: 8 }} barCategoryGap={3}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="hour" tickLine={false} axisLine={false} tickFormatter={h12} interval="preserveStartEnd" />
            <YAxis width={44} tickLine={false} axisLine={false} tickFormatter={(v) => inrShort(v)} />
            <ChartTooltip cursor={false} content={<ChartTooltipContent labelFormatter={(_, p) => `${h12(Number(p?.[0]?.payload?.hour))} – ${h12(Number(p?.[0]?.payload?.hour) + 1)}`}
              formatter={(v) => <span className="tabular font-medium">{money(v)} / day</span>} />} />
            <Bar dataKey="avg" radius={[4, 4, 0, 0]}>
              {data.map((d) => <Cell key={d.hour} fill={d.hour === peak.hour ? 'var(--chart-1)' : d.avg >= peak.avg * 0.75 ? 'var(--chart-4)' : 'var(--chart-3)'} />)}
            </Bar>
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}

const DONUT = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)']

/** Donut of value by name; top 4 + "Other" so colours never cycle. */
export function Donut({ rows, center, height = 180, fmt = money }: { rows: { name: string; value: number }[]; center?: { label: string; value: string }; height?: number; fmt?: (v: unknown) => string }) {
  const data = useMemo(() => {
    const sorted = [...rows].filter((r) => r.value > 0).sort((a, b) => b.value - a.value)
    const top = sorted.slice(0, 4)
    const rest = sorted.slice(4).reduce((t, r) => t + r.value, 0)
    return (rest ? [...top, { name: 'Other', value: rest }] : top).map((r, i) => ({ ...r, fill: DONUT[i] }))
  }, [rows])
  const total = data.reduce((t, r) => t + r.value, 0)
  const config = Object.fromEntries(data.map((d) => [d.name, { label: d.name, color: d.fill }])) satisfies ChartConfig
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row">
      <div className="relative shrink-0" style={{ width: height, height }}>
        <ChartContainer config={config} className="aspect-square h-full w-full">
          <PieChart>
            <ChartTooltip content={<ChartTooltipContent hideLabel nameKey="name" formatter={(v, n) => (
              <span className="flex w-full justify-between gap-3"><span className="text-muted-foreground">{n}</span><span className="tabular font-medium">{fmt(v)}</span></span>)} />} />
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="100%" paddingAngle={0} stroke="var(--card)" strokeWidth={2}>
              {data.map((d) => <Cell key={d.name} fill={d.fill} />)}
            </Pie>
          </PieChart>
        </ChartContainer>
        {center && (
          <div className="pointer-events-none absolute inset-0 grid place-content-center text-center">
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground">{center.label}</span>
            <span className="tabular text-sm font-semibold">{center.value}</span>
          </div>
        )}
      </div>
      <ul className="w-full min-w-0 space-y-1.5 text-sm">
        {data.map((d) => (
          <li key={d.name} className="flex items-center gap-2">
            <span className="size-2.5 shrink-0 rounded-sm" style={{ background: d.fill }} />
            <span className="truncate">{d.name}</span>
            <span className="tabular ml-auto text-muted-foreground">{total ? Math.round((d.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function CategoryDonut() {
  const sales = useStore((s) => s.sales)
  const products = useStore((s) => s.products)
  const rows = useMemo(() => {
    const cat = new Map(products.map((p) => [p.id, p.category]))
    const from = new Date(); from.setDate(1); from.setHours(0, 0, 0, 0)
    const by = new Map<Category, number>()
    for (const s of sales) {
      if (new Date(s.date) < from) continue
      const f = s.subtotal ? (s.total + s.pointsRedeemed) / s.subtotal : 0
      for (const i of s.items) {
        const c = cat.get(i.productId)
        if (c) by.set(c, (by.get(c) ?? 0) + i.price * (i.qty - (i.returnedQty ?? 0)) * f)
      }
    }
    return [...by].map(([name, value]) => ({ name, value }))
  }, [sales, products])
  const total = rows.reduce((t, r) => t + r.value, 0)
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Category mix</CardTitle>
        <CardDescription>Sales by category · this month</CardDescription>
      </CardHeader>
      <CardContent>
        <Donut rows={rows} center={{ label: 'Total', value: inrShort(total) }} />
      </CardContent>
    </Card>
  )
}
