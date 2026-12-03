import { useMemo, useState } from 'react'
import { Boxes, IndianRupee, Info, Percent, Wallet } from 'lucide-react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { PageHeader, StatCard } from '@/components/common'
import { HoldersOverview, MonthlyBreakdown, MyShareHero } from '@/components/finance/investors'
import { holdersOf, monthlyPnl, pctOf, periodRange, type PeriodKey } from '@/components/finance/money'
import { useCurrentUser, useStore } from '@/lib/store'
import { profitAndLoss } from '@/lib/money'
import { splitProfit } from '@/lib/billing'
import { inrShort } from '@/lib/format'

const PERIODS = { this: 'This month', last: 'Last month', '6m': '6 months' } as const
type P = keyof typeof PERIODS

export default function InvestorsPage() {
  const user = useCurrentUser()
  const sales = useStore((s) => s.sales)
  const expenses = useStore((s) => s.expenses)
  const salaryPayments = useStore((s) => s.salaryPayments)
  const trips = useStore((s) => s.trips)
  const users = useStore((s) => s.users)
  const variants = useStore((s) => s.variants)
  const products = useStore((s) => s.products)
  const [period, setPeriod] = useState<P>('this')

  const d = useMemo(() => {
    const slice = { sales, expenses, salaryPayments, trips }
    const { from, to } = periodRange(period as PeriodKey)
    const pnl = profitAndLoss(slice, from, to)
    const months = monthlyPnl(slice, 6)
    const holders = holdersOf(users)
    const hs = holders.map((h) => ({ id: h.id, sharePct: h.sharePct! }))
    const periodSplit = new Map(splitProfit(pnl.netProfit, hs).map((x) => [x.id, x.amount]))
    const monthSplits = months.map((m) => new Map(splitProfit(m.netProfit, hs).map((x) => [x.id, x.amount])))
    const rows = holders.map((u) => ({ user: u, amount: periodSplit.get(u.id) ?? 0, sixMonth: monthSplits.reduce((t, s) => t + (s.get(u.id) ?? 0), 0) }))
    const cost = new Map(products.map((p) => [p.id, p.cost]))
    const inventory = variants.reduce((t, v) => t + (v.stockOffline + v.stockOnline) * (cost.get(v.productId) ?? 0), 0)
    return { pnl, months, rows, monthSplits, inventory }
  }, [sales, expenses, salaryPayments, trips, users, variants, products, period])

  const label = PERIODS[period]
  const mine = user.sharePct ? d.rows.find((r) => r.user.id === user.id) : undefined
  const myMonths = mine ? d.months.map((m, i) => ({ key: m.key, label: m.label, netProfit: m.netProfit, share: d.monthSplits[i].get(user.id) ?? 0 })) : []

  return (
    <div className="space-y-5">
      <PageHeader title={mine && user.role === 'Investor' ? 'My investment' : 'Investors'} description="Profit share from live business numbers." />

      <ToggleGroup type="single" variant="outline" value={period} onValueChange={(v) => v && setPeriod(v as P)} className="w-full sm:w-max">
        {(Object.keys(PERIODS) as P[]).map((p) => <ToggleGroupItem key={p} value={p} className="flex-1 px-4 text-xs sm:text-sm">{PERIODS[p]}</ToggleGroupItem>)}
      </ToggleGroup>

      {mine && (
        <div className="grid gap-4 lg:grid-cols-2">
          <MyShareHero user={user} periodLabel={label.toLowerCase()} periodShare={mine.amount} months={myMonths} />
          <MonthlyBreakdown months={myMonths} pct={user.sharePct!} />
        </div>
      )}

      <div>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted-foreground">Business snapshot · {label}</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard index={0} label="Revenue" value={d.pnl.revenue} format={inrShort} icon={IndianRupee} hint="incl. GST" />
          <StatCard index={1} accent={d.pnl.netProfit >= 0} label="Net profit" value={d.pnl.netProfit} format={inrShort} icon={Wallet} hint="after all costs" />
          <StatCard index={2} label="Gross margin" value={pctOf(d.pnl.grossProfit, d.pnl.netRevenue)} format={(n) => `${n.toFixed(1)}%`} icon={Percent} hint="on net sales" />
          <StatCard index={3} label="Inventory" value={d.inventory} format={inrShort} icon={Boxes} hint="at cost, today" />
        </div>
      </div>

      {user.role !== 'Investor' && (
        <HoldersOverview rows={d.rows} netProfit={d.pnl.netProfit} periodLabel={label} canEdit={user.role === 'Owner'} />
      )}

      <p className="flex items-start gap-2 rounded-xl border border-dashed p-3 text-xs text-muted-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        Figures are computed live from POS sales, purchases, expenses, salaries and trip costs. Payouts are recorded by the owner.
      </p>
    </div>
  )
}
