import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { format } from 'date-fns'
import { toast } from 'sonner'
import { errorMessage } from '@/lib/api'
import { useSaving } from '@/lib/useSaving'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { ArrowUpRight, CheckCircle2, Clock, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Avatar } from '@/components/AppShell'
import { spring } from '@/components/common'
import { Donut, moneyRow } from '@/components/dashboard/charts'
import { useStore } from '@/lib/store'
import { fDate, inr, inrShort } from '@/lib/format'
import { DAY } from '@/lib/catalog'
import type { Expense, PayMode } from '@/lib/types'
import { inRange, monthWindow } from './money'

type Range = { from: Date; to: Date }

const CATS: Expense['category'][] = ['Rent', 'Electricity', 'Marketing', 'Packaging', 'Shopify fees', 'Maintenance', 'Misc']

function AddExpense() {
  const addExpense = useStore((s) => s.addExpense)
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ category: 'Misc' as Expense['category'], amount: '', note: '', date: format(new Date(), 'yyyy-MM-dd') })
  const [saving, guard] = useSaving()
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const amount = Number(f.amount)
    if (!(amount > 0)) return toast.error('Enter an amount above ₹0')
    const d = new Date(`${f.date}T12:00:00`)
    try {
      await addExpense({ category: f.category, amount, note: f.note.trim() || f.category, date: d.toISOString() })
      toast.success(`${f.category} expense of ${inr(amount)} recorded`)
      setOpen(false)
      setF((x) => ({ ...x, amount: '', note: '' }))
    } catch (err) {
      toast.error('Expense not saved', { description: errorMessage(err) })
    }
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button size="sm" className="gap-1.5"><Plus className="size-4" />Add expense</Button></DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={(e) => { e.preventDefault(); void guard(() => submit(e)) }} className="space-y-4">
          <DialogHeader><DialogTitle>New expense</DialogTitle><DialogDescription>Shop running costs — shows up in P&L immediately.</DialogDescription></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Category</Label>
              <Select value={f.category} onValueChange={(v) => setF({ ...f, category: v as Expense['category'] })}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{CATS.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="exp-amt">Amount (₹)</Label>
              <Input id="exp-amt" type="number" inputMode="decimal" min={1} required value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} placeholder="5000" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="exp-date">Date</Label>
            <Input id="exp-date" type="date" required value={f.date} max={format(new Date(), 'yyyy-MM-dd')} onChange={(e) => setF({ ...f, date: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="exp-note">Note</Label>
            <Input id="exp-note" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} placeholder="e.g. Diwali window display" />
          </div>
          <DialogFooter><Button type="submit" disabled={saving}>Save expense</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function ExpensesTab({ range }: { range: Range }) {
  const expenses = useStore((s) => s.expenses)
  const list = useMemo(() => expenses.filter((e) => inRange(e.date, range.from, range.to)).sort((a, b) => b.date.localeCompare(a.date)), [expenses, range])
  const rows = useMemo(() => {
    const m = new Map<string, number>()
    for (const e of list) m.set(e.category, (m.get(e.category) ?? 0) + e.amount)
    return [...m].map(([name, value]) => ({ name, value }))
  }, [list])
  const total = list.reduce((t, e) => t + e.amount, 0)
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <div><CardTitle>Expenses</CardTitle><CardDescription className="tabular">{list.length} entries · {inr(total)}</CardDescription></div>
          <AddExpense />
        </CardHeader>
        <CardContent>
          <ul className="max-h-[420px] divide-y overflow-y-auto pr-1">
            <AnimatePresence initial={false}>
              {list.map((e) => (
                <motion.li key={e.id} layout initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0 }} transition={spring}
                  className="flex items-center gap-3 py-2.5">
                  <Badge variant="secondary" className="w-24 shrink-0 justify-center">{e.category}</Badge>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{e.note}</p>
                    <p className="text-xs text-muted-foreground">{fDate(e.date)}</p>
                  </div>
                  <span className="tabular text-sm font-semibold">{inr(e.amount)}</span>
                </motion.li>
              ))}
            </AnimatePresence>
            {!list.length && <li className="py-10 text-center text-sm text-muted-foreground">No expenses in this period.</li>}
          </ul>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Where it went</CardTitle><CardDescription>By category</CardDescription></CardHeader>
        <CardContent><Donut rows={rows} center={{ label: 'Total', value: inrShort(total) }} /></CardContent>
      </Card>
    </div>
  )
}

export function PayrollTab() {
  const users = useStore((s) => s.users)
  const payments = useStore((s) => s.salaryPayments)
  const paySalary = useStore((s) => s.paySalary)
  const months = [monthWindow(-1), monthWindow(0)]
  const staff = users.filter((u) => u.salary > 0 && u.active !== false) // the server refuses salary for a deactivated user
  const paid = useMemo(() => new Map(payments.map((p) => [`${p.userId}|${p.month}`, p])), [payments])
  const payroll = staff.reduce((t, u) => t + u.salary, 0)
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-end justify-between gap-3">
        <div>
          <CardTitle>Salaries & payroll</CardTitle>
          <CardDescription>Monthly payroll <span className="tabular font-medium text-foreground">{inr(payroll)}</span> · {staff.length} staff</CardDescription>
        </div>
        <p className="max-w-xs text-xs text-muted-foreground">Trip allowances & payments are settled separately in <Link to="/trips" className="text-primary hover:underline">Buying Trips</Link>.</p>
      </CardHeader>
      <CardContent>
        <ul className="divide-y">
          {staff.map((u) => (
            <li key={u.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center">
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <Avatar user={u} className="size-9" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{u.name}</p>
                  <p className="text-xs text-muted-foreground">{u.role} · <span className="tabular">{inr(u.salary)}</span>/mo</p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:flex">
                {months.map((m) => {
                  const p = paid.get(`${u.id}|${m.key}`)
                  return p ? (
                    <span key={m.key} className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md bg-emerald-500/10 px-3 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="size-3.5" />{m.label} paid
                    </span>
                  ) : (
                    <Button key={m.key} size="sm" variant="outline" className="gap-1.5"
                      onClick={() => paySalary(u.id, m.key).then(
                        () => toast.success(`${u.name.split(' ')[0]}'s ${m.label} salary paid · ${inr(u.salary)}`),
                        (e) => toast.error('Salary not paid', { description: errorMessage(e) }),
                      )}>
                      <Clock className="size-3.5 text-primary" />Pay {m.label}
                    </Button>
                  )
                })}
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

const purCfg = { paid: { label: 'Paid out', color: 'var(--chart-1)' }, due: { label: 'Still due', color: 'var(--chart-3)' } } satisfies ChartConfig

export function PurchasesTab() {
  const purchases = useStore((s) => s.purchases)
  const suppliers = useStore((s) => s.suppliers)
  const { data, outstanding, bySupplier } = useMemo(() => {
    // ponytail: no payment dates on purchases — cash outflow is booked in the purchase month
    const data = Array.from({ length: 6 }, (_, i) => {
      const m = monthWindow(i - 5)
      const ps = purchases.filter((p) => inRange(p.date, m.from, m.to))
      const paid = ps.reduce((t, p) => t + p.paid, 0)
      return { month: m.label, paid, due: ps.reduce((t, p) => t + p.total, 0) - paid }
    })
    const sm = new Map(suppliers.map((s) => [s.id, s.name]))
    const due = new Map<string, number>()
    for (const p of purchases) if (p.total > p.paid) due.set(p.supplierId, (due.get(p.supplierId) ?? 0) + p.total - p.paid)
    const bySupplier = [...due].map(([id, v]) => ({ name: sm.get(id) ?? id, v })).sort((a, b) => b.v - a.v)
    return { data, outstanding: bySupplier.reduce((t, s) => t + s.v, 0), bySupplier }
  }, [purchases, suppliers])
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="lg:col-span-2">
        <CardHeader><CardTitle>Purchases by month</CardTitle><CardDescription>Stock bought — a cash outflow, not a P&L expense (P&L uses COGS)</CardDescription></CardHeader>
        <CardContent className="px-2 sm:px-4">
          <ChartContainer config={purCfg} className="aspect-auto h-[240px] w-full">
            <BarChart data={data} margin={{ left: 4, right: 8, top: 8 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="month" tickLine={false} axisLine={false} />
              <YAxis width={52} tickLine={false} axisLine={false} tickFormatter={(v) => inrShort(v)} />
              <ChartTooltip cursor={{ fillOpacity: 0.4 }} content={<ChartTooltipContent formatter={(v, n, item) => moneyRow(v, purCfg[n as keyof typeof purCfg]?.label ?? n, item)} />} />
              <Bar dataKey="paid" stackId="a" fill="var(--color-paid)" maxBarSize={36} stroke="var(--card)" strokeWidth={2} />
              <Bar dataKey="due" stackId="a" fill="var(--color-due)" radius={[4, 4, 0, 0]} maxBarSize={36} stroke="var(--card)" strokeWidth={2} />
            </BarChart>
          </ChartContainer>
          <div className="mt-2 flex justify-center gap-4 text-xs text-muted-foreground">
            {Object.entries(purCfg).map(([k, c]) => <span key={k} className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: c.color }} />{c.label}</span>)}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Outstanding payable</CardTitle>
          <p className="tabular text-2xl font-semibold text-primary">{inr(outstanding)}</p>
        </CardHeader>
        <CardContent className="space-y-3">
          <ul className="space-y-2 text-sm">
            {bySupplier.slice(0, 5).map((s) => (
              <li key={s.name} className="flex justify-between gap-3"><span className="truncate">{s.name}</span><span className="tabular font-medium">{inr(s.v)}</span></li>
            ))}
            {!bySupplier.length && <li className="text-muted-foreground">All suppliers settled.</li>}
          </ul>
          <Button asChild variant="outline" size="sm" className="w-full gap-1.5"><Link to="/purchases">Open purchases<ArrowUpRight className="size-3.5" /></Link></Button>
        </CardContent>
      </Card>
    </div>
  )
}

const MODES: PayMode[] = ['cash', 'upi', 'card', 'credit-note']
const cashCfg = {
  cash: { label: 'Cash', color: 'var(--chart-2)' },
  upi: { label: 'UPI', color: 'var(--chart-1)' },
  card: { label: 'Card', color: 'var(--chart-3)' },
  'credit-note': { label: 'Credit note', color: 'var(--chart-4)' },
} satisfies ChartConfig

export function CashFlowTab({ range }: { range: Range }) {
  const sales = useStore((s) => s.sales)
  const { data, totals } = useMemo(() => {
    // one month → weekly buckets; longer → monthly
    const monthly = range.to.getTime() - range.from.getTime() > 32 * DAY
    const key = (d: Date) => (monthly ? format(d, 'MMM') : `${format(d, 'MMM')} wk ${Math.ceil(d.getDate() / 7)}`)
    const rows = new Map<string, Record<string, number | string>>()
    const totals: Record<string, number> = {}
    for (const s of sales) {
      if (!inRange(s.date, range.from, range.to)) continue
      const k = key(new Date(s.date))
      const r = rows.get(k) ?? { bucket: k, cash: 0, upi: 0, card: 0, 'credit-note': 0 }
      for (const p of s.payments) { r[p.mode] = (r[p.mode] as number) + p.amount; totals[p.mode] = (totals[p.mode] ?? 0) + p.amount }
      rows.set(k, r)
    }
    return { data: [...rows.values()], totals }
  }, [sales, range])
  const all = MODES.reduce((t, m) => t + (totals[m] ?? 0), 0)
  return (
    <Card>
      <CardHeader><CardTitle>Cash flow by payment mode</CardTitle><CardDescription>Money collected at the counter and online (gross of refunds)</CardDescription></CardHeader>
      <CardContent className="space-y-4 px-2 sm:px-4">
        <div className="grid grid-cols-2 gap-2 px-2 sm:grid-cols-4 sm:px-0">
          {MODES.map((m) => (
            <div key={m} className="rounded-xl border p-3">
              <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-wider text-muted-foreground"><span className="size-2.5 rounded-sm" style={{ background: cashCfg[m].color }} />{cashCfg[m].label}</p>
              <p className="tabular text-lg font-semibold">{inrShort(totals[m] ?? 0)}</p>
              <p className="tabular text-xs text-muted-foreground">{all ? (((totals[m] ?? 0) / all) * 100).toFixed(1) : 0}%</p>
            </div>
          ))}
        </div>
        <ChartContainer config={cashCfg} className="aspect-auto h-[260px] w-full">
          <BarChart data={data} margin={{ left: 4, right: 8, top: 8 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey="bucket" tickLine={false} axisLine={false} interval="preserveStartEnd" />
            <YAxis width={52} tickLine={false} axisLine={false} tickFormatter={(v) => inrShort(v)} />
            <ChartTooltip cursor={{ fillOpacity: 0.4 }} content={<ChartTooltipContent formatter={(v, n, item) => moneyRow(v, cashCfg[n as PayMode]?.label ?? n, item)} />} />
            {MODES.map((m) => <Bar key={m} dataKey={m} stackId="a" fill={`var(--color-${m})`} maxBarSize={44} stroke="var(--card)" strokeWidth={1.5} />)}
          </BarChart>
        </ChartContainer>
      </CardContent>
    </Card>
  )
}
