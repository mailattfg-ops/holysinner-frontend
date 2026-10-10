import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { format, startOfDay, startOfMonth, startOfWeek, subDays, subMonths, subWeeks } from 'date-fns'
import { BarChart3, CalendarDays, CalendarRange, Coins, IndianRupee, PackagePlus, ReceiptText, ScanLine, Sparkles, Wallet } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { AnimatedNumber, StatCard, spring } from '@/components/common'
import { CategoryDonut, HourlyChart, SalesTrend } from '@/components/dashboard/charts'
import { AlertsCard, RecentActivity, RecentBills, TopProducts } from '@/components/dashboard/panels'
import { pctDelta } from '@/components/finance/money'
import { profitAndLoss, saleNet, useCurrentUser, useStore } from '@/lib/store'
import { inr, inrShort } from '@/lib/format'
import type { Sale } from '@/lib/types'

function totals(sales: Sale[], from: Date, to: Date) {
  let revenue = 0, bills = 0, store = 0, online = 0
  for (const s of sales) {
    const t = new Date(s.date)
    if (t < from || t >= to) continue
    const r = saleNet(s).revenue
    revenue += r; bills++
    if (s.channel === 'store') store += r; else online += r
  }
  return { revenue, bills, store, online, avg: bills ? revenue / bills : 0 }
}

const greeting = (h: number) => (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening')

export default function DashboardPage() {
  const user = useCurrentUser()
  // profit is owner/finance-level info; cashiers & buyers only see sales
  const seesProfit = user.modules.includes('finance') || user.modules.includes('investors')
  const sales = useStore((s) => s.sales)
  const expenses = useStore((s) => s.expenses)
  const salaryPayments = useStore((s) => s.salaryPayments)
  const trips = useStore((s) => s.trips)

  // Each KPI compares against the same elapsed slice of the previous period (today till now vs yesterday till this time).
  const k = useMemo(() => {
    const now = new Date()
    const range = (from: Date, prevFrom: Date) => ({
      cur: totals(sales, from, now),
      prev: totals(sales, prevFrom, new Date(prevFrom.getTime() + (now.getTime() - from.getTime()))),
    })
    const today = range(startOfDay(now), subDays(startOfDay(now), 1))
    const week = range(startOfWeek(now, { weekStartsOn: 1 }), subWeeks(startOfWeek(now, { weekStartsOn: 1 }), 1))
    const month = range(startOfMonth(now), subMonths(startOfMonth(now), 1))
    const slice = { sales, expenses, salaryPayments, trips }
    const pm = startOfMonth(subMonths(now, 1))
    const profit = profitAndLoss(slice, startOfMonth(now), now)
    const prevProfit = profitAndLoss(slice, pm, new Date(pm.getTime() + (now.getTime() - startOfMonth(now).getTime())))
    return { today, week, month, profit, prevProfit }
  }, [sales, expenses, salaryPayments, trips])

  const firstName = user.name.split(' ')[0]
  const now = new Date()
  const actions = [
    { to: '/pos', label: 'New bill', icon: ScanLine, mod: 'pos', primary: true },
    { to: '/purchases', label: 'Purchase entry', icon: PackagePlus, mod: 'purchases' },
    { to: '/analytics', label: 'Reports', icon: BarChart3, mod: 'analytics' },
  ].filter((a) => user.modules.includes(a.mod as never))
  const t = k.today.cur
  const storePct = t.revenue ? (t.store / t.revenue) * 100 : 0
  const share = user.role === 'Investor' && user.sharePct ? (k.profit.netProfit * user.sharePct) / 100 : null

  return (
    <div className="space-y-5">
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={spring}
        className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">
            <CalendarDays className="size-3.5" /> {format(now, 'EEEE, d MMMM yyyy')}
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-tight sm:text-3xl">
            {greeting(now.getHours())}, <span className="text-primary">{firstName}</span>
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">Here's how Holysinner is doing today.</p>
        </div>
        {actions.length > 0 && (
          <div className="grid grid-cols-3 gap-2 sm:flex">
            {actions.map((a) => (
              <Button key={a.to} asChild variant={a.primary ? 'default' : 'outline'} className="h-10 gap-1.5 px-3 text-xs sm:text-sm">
                <Link to={a.to}><a.icon className="size-4" />{a.label}</Link>
              </Button>
            ))}
          </div>
        )}
      </motion.div>

      {share !== null && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.05 }}>
          <Link to="/investors" className="chrome-border group relative flex items-center gap-4 overflow-hidden rounded-xl bg-foreground p-4 text-background shadow-lg">
            <span className="absolute -right-10 -top-10 size-32 rounded-full bg-primary/40 blur-2xl" />
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground"><Sparkles className="size-5" /></span>
            <div className="relative min-w-0 flex-1">
              <p className="text-xs uppercase tracking-wider opacity-70">Your share this month · {user.sharePct}%</p>
              <p className="text-2xl font-semibold"><AnimatedNumber value={share} format={(n) => inr(n)} /></p>
            </div>
            <span className="relative text-xs font-medium opacity-80 group-hover:opacity-100">Details →</span>
          </Link>
        </motion.div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
        <StatCard index={0} accent label="Today's sales" value={t.revenue} format={inrShort} delta={pctDelta(t.revenue, k.today.prev.revenue)} icon={IndianRupee} hint="vs yesterday" />
        <StatCard index={1} label="This week" value={k.week.cur.revenue} format={inrShort} delta={pctDelta(k.week.cur.revenue, k.week.prev.revenue)} icon={CalendarRange} hint="vs last week" />
        <StatCard index={2} label="This month" value={k.month.cur.revenue} format={inrShort} delta={pctDelta(k.month.cur.revenue, k.month.prev.revenue)} icon={Coins} hint="vs last month" />
        {seesProfit && <StatCard index={3} label="Net profit (MTD)" value={k.profit.netProfit} format={inrShort} delta={pctDelta(k.profit.netProfit, k.prevProfit.netProfit)} icon={Wallet} hint="after all costs" />}
        <StatCard index={4} label="Avg bill today" value={t.avg} format={(n) => inr(n)} delta={pctDelta(t.avg, k.today.prev.avg)} icon={ReceiptText} hint={`${t.bills} bills`} />
        <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: 0.25 }}>
          <Card className="chrome-border h-full py-4">
            <CardContent className="flex h-full flex-col px-4">
              <span className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Store vs Online</span>
              <div className="mt-2 flex items-baseline justify-between gap-2 text-sm">
                <span className="tabular font-semibold">{inrShort(t.store)}</span>
                <span className="tabular font-semibold">{inrShort(t.online)}</span>
              </div>
              <div className="mt-2 flex h-2 gap-0.5 overflow-hidden rounded-full bg-muted">
                <motion.div className="rounded-full bg-[var(--chart-1)]" initial={{ width: 0 }} animate={{ width: `${storePct}%` }} transition={{ ...spring, delay: 0.35 }} />
                <motion.div className="flex-1 rounded-full bg-[var(--chart-2)]" initial={{ opacity: 0 }} animate={{ opacity: t.online ? 1 : 0 }} />
              </div>
              <div className="mt-1.5 flex justify-between text-xs text-muted-foreground">
                <span>Store {Math.round(storePct)}%</span><span>Online {t.revenue ? 100 - Math.round(storePct) : 0}%</span>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2"><SalesTrend /></div>
        <AlertsCard />
      </div>

      <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <TopProducts />
        <CategoryDonut />
        <div className="lg:col-span-2 xl:col-span-1"><HourlyChart /></div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <RecentBills />
        <RecentActivity />
      </div>
    </div>
  )
}
