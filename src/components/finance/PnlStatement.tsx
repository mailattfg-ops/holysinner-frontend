import { useMemo } from 'react'
import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from 'recharts'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { AnimatedNumber } from '@/components/common'
import { moneyRow } from '@/components/dashboard/charts'
import { inr, inrShort } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { profitAndLoss } from '@/lib/store'
import { pctOf, type monthlyPnl } from './money'

type Pnl = ReturnType<typeof profitAndLoss>

function Line_({ label, value, sub, strong, minus, indent }: { label: string; value: number; sub?: string; strong?: boolean; minus?: boolean; indent?: boolean }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-3 py-2', strong && 'border-t font-semibold', indent && 'py-1 pl-4 text-sm text-muted-foreground')}>
      <span className="min-w-0">
        {minus && <span className="mr-1 text-muted-foreground">less</span>}{label}
        {sub && <span className="ml-2 text-xs font-normal text-muted-foreground">{sub}</span>}
      </span>
      <span className="tabular shrink-0">{minus && '('}<AnimatedNumber value={value} format={(n) => inr(n)} />{minus && ')'}</span>
    </div>
  )
}

export function PnlStatement({ pnl, byCategory, label }: { pnl: Pnl; byCategory: [string, number][]; label: string }) {
  const positive = pnl.netProfit >= 0
  return (
    <Card className="chrome-border h-full">
      <CardHeader>
        <CardTitle>Profit & loss statement</CardTitle>
        <CardDescription>{label} · ₹, prices GST-inclusive</CardDescription>
      </CardHeader>
      <CardContent className="text-[15px]">
        <Line_ label="Gross sales" sub="incl. GST" value={pnl.revenue} />
        <Line_ label="GST collected" value={pnl.tax} minus />
        <Line_ label="Net sales" value={pnl.netRevenue} strong />
        <Line_ label="Cost of goods sold" value={pnl.cogs} minus />
        <Line_ label="Gross profit" sub={`${pctOf(pnl.grossProfit, pnl.netRevenue).toFixed(1)}% margin`} value={pnl.grossProfit} strong />
        <Line_ label="Operating expenses" value={pnl.expenses} minus />
        {byCategory.map(([c, v]) => <Line_ key={c} label={c} value={v} indent />)}
        <Line_ label="Salaries" value={pnl.salaries} minus />
        <Line_ label="Buying-trip costs" value={pnl.trips} minus />
        <div className={cn('mt-3 flex items-end justify-between gap-3 rounded-xl p-4',
          positive ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-primary/10 text-primary')}>
          <div>
            <p className="text-xs font-medium uppercase tracking-wider opacity-80">Net {positive ? 'profit' : 'loss'}</p>
            <p className="text-xs opacity-80">{pctOf(pnl.netProfit, pnl.netRevenue).toFixed(1)}% net margin</p>
          </div>
          <span className="text-2xl font-bold tracking-tight sm:text-3xl"><AnimatedNumber value={pnl.netProfit} format={(n) => inr(n)} /></span>
        </div>
      </CardContent>
    </Card>
  )
}

const cfg = {
  revenue: { label: 'Net sales', color: 'var(--chart-2)' },
  costs: { label: 'Total costs', color: 'var(--chart-3)' },
  profit: { label: 'Net profit', color: 'var(--chart-1)' },
} satisfies ChartConfig

export function MonthlyChart({ months }: { months: ReturnType<typeof monthlyPnl> }) {
  const data = useMemo(() => months.map((m) => ({
    month: m.label, revenue: m.netRevenue, costs: m.cogs + m.expenses + m.salaries + m.trips, profit: m.netProfit,
  })), [months])
  return (
    <Card className="h-full">
      <CardHeader>
        <CardTitle>Last 6 months</CardTitle>
        <CardDescription>Net sales vs total costs, with net profit</CardDescription>
      </CardHeader>
      <CardContent className="px-2 sm:px-4">
        <ChartContainer config={cfg} className="aspect-auto h-[260px] w-full sm:h-[300px]">
          <ComposedChart data={data} margin={{ left: 4, right: 8, top: 10 }} barGap={2}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={8} />
            <YAxis width={52} tickLine={false} axisLine={false} tickFormatter={(v) => inrShort(v)} />
            <ChartTooltip cursor={{ fillOpacity: 0.4 }} content={<ChartTooltipContent formatter={(v, n, item) => moneyRow(v, cfg[n as keyof typeof cfg]?.label ?? n, item)} />} />
            <Bar dataKey="revenue" fill="var(--color-revenue)" radius={[4, 4, 0, 0]} maxBarSize={28} />
            <Bar dataKey="costs" fill="var(--color-costs)" radius={[4, 4, 0, 0]} maxBarSize={28} />
            <Line dataKey="profit" type="monotone" stroke="var(--color-profit)" strokeWidth={2.5}
              dot={{ r: 4, fill: 'var(--color-profit)', stroke: 'var(--card)', strokeWidth: 2 }} activeDot={{ r: 5 }} />
          </ComposedChart>
        </ChartContainer>
        <div className="mt-2 flex flex-wrap justify-center gap-4 text-xs text-muted-foreground">
          {Object.entries(cfg).map(([k, c]) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span className={k === 'profit' ? 'h-0.5 w-3 rounded' : 'size-2.5 rounded-sm'} style={{ background: c.color }} />{c.label}
            </span>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
