import { useMemo, useState } from 'react'
import { format, subDays } from 'date-fns'
import { toast } from 'sonner'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { PageHeader } from '@/components/common'
import { MonthlyChart, PnlStatement } from '@/components/finance/PnlStatement'
import { GstTab } from '@/components/finance/GstTab'
import { CashFlowTab, ExpensesTab, PayrollTab, PurchasesTab } from '@/components/finance/tabs'
import { PERIOD_LABEL, inRange, monthlyPnl, pctOf, periodRange, type PeriodKey } from '@/components/finance/money'
import { downloadCsv } from '@/lib/download'
import { useStore } from '@/lib/store'
import { profitAndLoss } from '@/lib/money'

export default function FinancePage() {
  const sales = useStore((s) => s.sales)
  const expenses = useStore((s) => s.expenses)
  const salaryPayments = useStore((s) => s.salaryPayments)
  const trips = useStore((s) => s.trips)
  const [period, setPeriod] = useState<PeriodKey>('this')

  const range = useMemo(() => periodRange(period), [period])
  const { pnl, byCategory, months } = useMemo(() => {
    const slice = { sales, expenses, salaryPayments, trips }
    const m = new Map<string, number>()
    for (const e of expenses) if (inRange(e.date, range.from, range.to)) m.set(e.category, (m.get(e.category) ?? 0) + e.amount)
    return { pnl: profitAndLoss(slice, range.from, range.to), byCategory: [...m].sort((a, b) => b[1] - a[1]), months: monthlyPnl(slice, 6) }
  }, [sales, expenses, salaryPayments, trips, range])

  const label = `${PERIOD_LABEL[period]} · ${format(range.from, 'd MMM')} – ${format(subDays(range.to, 1), 'd MMM yyyy')}`

  const exportCsv = () => {
    const r = (n: number) => n.toFixed(2)
    downloadCsv(`holysinner-pnl-${format(range.from, 'yyyy-MM')}-${period}.csv`, [
      ['Holysinner — Profit & Loss', label],
      ['Line', 'Amount (INR)'],
      ['Gross sales (incl GST)', r(pnl.revenue)],
      ['Less: GST collected', r(pnl.tax)],
      ['Net sales', r(pnl.netRevenue)],
      ['Less: Cost of goods sold', r(pnl.cogs)],
      ['Gross profit', r(pnl.grossProfit)],
      ['Gross margin %', pctOf(pnl.grossProfit, pnl.netRevenue).toFixed(1)],
      ...byCategory.map(([c, v]) => [`Less: Expense — ${c}`, r(v)]),
      ['Less: Salaries', r(pnl.salaries)],
      ['Less: Buying-trip costs', r(pnl.trips)],
      ['Net profit', r(pnl.netProfit)],
      ['Net margin %', pctOf(pnl.netProfit, pnl.netRevenue).toFixed(1)],
    ])
    toast.success('P&L exported as CSV')
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Finance" description="Profit & loss, expenses, payroll and GST — computed live from every bill."
        actions={<Button variant="outline" size="sm" className="gap-1.5" onClick={exportCsv}><Download className="size-4" />Export P&L</Button>} />

      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <ToggleGroup type="single" variant="outline" value={period} onValueChange={(v) => v && setPeriod(v as PeriodKey)} className="w-max">
          {(Object.keys(PERIOD_LABEL) as PeriodKey[]).map((p) => <ToggleGroupItem key={p} value={p} className="px-3 text-xs sm:text-sm">{PERIOD_LABEL[p]}</ToggleGroupItem>)}
        </ToggleGroup>
      </div>

      <div className="grid gap-4 xl:grid-cols-5">
        <div className="xl:col-span-2"><PnlStatement pnl={pnl} byCategory={byCategory} label={label} /></div>
        <div className="xl:col-span-3"><MonthlyChart months={months} /></div>
      </div>

      <Tabs defaultValue="expenses" className="gap-4">
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <TabsList className="w-max">
            <TabsTrigger value="expenses">Expenses</TabsTrigger>
            <TabsTrigger value="payroll">Salaries & payroll</TabsTrigger>
            <TabsTrigger value="purchases">Purchases</TabsTrigger>
            <TabsTrigger value="gst">GST summary</TabsTrigger>
            <TabsTrigger value="cash">Cash flow</TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="expenses"><ExpensesTab range={range} /></TabsContent>
        <TabsContent value="payroll"><PayrollTab /></TabsContent>
        <TabsContent value="purchases"><PurchasesTab /></TabsContent>
        <TabsContent value="gst"><GstTab range={range} /></TabsContent>
        <TabsContent value="cash"><CashFlowTab range={range} /></TabsContent>
      </Tabs>
    </div>
  )
}
