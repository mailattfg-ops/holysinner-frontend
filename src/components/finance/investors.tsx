import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { toast } from 'sonner'
import { errorMessage } from '@/lib/api'
import { Area, AreaChart } from 'recharts'
import { Pencil, TrendingUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Avatar } from '@/components/AppShell'
import { AnimatedNumber, spring, stagger } from '@/components/common'
import { Donut, moneyRow } from '@/components/dashboard/charts'
import { useStore } from '@/lib/store'
import { inr, inrShort } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { User } from '@/lib/types'

export type MonthShare = { key: string; label: string; netProfit: number; share: number }

const sparkCfg = { share: { label: 'Your share', color: 'var(--chart-1)' } } satisfies ChartConfig

export function MyShareHero({ user, periodLabel, periodShare, months }: { user: User; periodLabel: string; periodShare: number; months: MonthShare[] }) {
  const sixMonth = months.reduce((t, m) => t + m.share, 0)
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={spring}
      className="chrome self-start rounded-2xl p-[1.5px] shadow-xl">
      <div className="relative overflow-hidden rounded-[calc(1rem-1.5px)] bg-card p-5 sm:p-6">
        <span className="pointer-events-none absolute -right-16 -top-16 size-48 rounded-full bg-primary/25 blur-3xl" />
        <span className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-primary" />
        <div className="relative flex items-center gap-3">
          <Avatar user={user} className="size-11 text-sm" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{user.name}</p>
            <p className="text-xs text-muted-foreground">{user.role} · Holysinner</p>
          </div>
          <span className="rounded-full bg-primary px-3 py-1 text-sm font-semibold text-primary-foreground tabular">{user.sharePct}%</span>
        </div>
        <p className="relative mt-6 text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">Your profit share · {periodLabel}</p>
        <p className={cn('relative mt-1 text-4xl font-bold tracking-tight sm:text-5xl', periodShare < 0 && 'text-primary')}>
          <AnimatedNumber value={periodShare} format={(n) => inr(n)} />
        </p>
        <div className="relative mt-5 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs text-muted-foreground">6-month total</p>
            <p className="tabular text-lg font-semibold">{inr(sixMonth)}</p>
          </div>
          <ChartContainer config={sparkCfg} className="aspect-auto h-14 w-36 sm:w-48">
            <AreaChart data={months} margin={{ top: 4, bottom: 2, left: 2, right: 2 }}>
              <defs>
                <linearGradient id="spark" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-share)" stopOpacity={0.4} />
                  <stop offset="100%" stopColor="var(--color-share)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <ChartTooltip cursor={false} content={<ChartTooltipContent labelKey="label" formatter={(v, _n, item) => moneyRow(v, item.payload?.label, item)} hideLabel />} />
              <Area dataKey="share" type="monotone" stroke="var(--color-share)" strokeWidth={2} fill="url(#spark)" />
            </AreaChart>
          </ChartContainer>
        </div>
      </div>
    </motion.div>
  )
}

export function MonthlyBreakdown({ months, pct }: { months: MonthShare[]; pct: number }) {
  const rows = [...months].reverse()
  return (
    <Card>
      <CardHeader><CardTitle>Month by month</CardTitle><CardDescription>Business net profit × your {pct}%</CardDescription></CardHeader>
      <CardContent>
        <motion.ul variants={stagger.container} initial="hidden" animate="show" className="space-y-2">
          {rows.map((m, i) => (
            <motion.li key={m.key} variants={stagger.item}
              className={cn('flex items-center gap-3 rounded-xl border p-3', i === 0 && 'border-primary/40 bg-primary/5')}>
              <div className="chrome grid size-11 shrink-0 place-items-center rounded-lg text-center leading-none">
                <span className="text-xs font-semibold">{m.label}</span>
                <span className="text-[9px] text-muted-foreground">{m.key.slice(0, 4)}</span>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Business net profit</p>
                <p className={cn('tabular text-sm font-medium', m.netProfit < 0 && 'text-primary')}>{inr(m.netProfit)}</p>
              </div>
              <div className="text-right">
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Your share</p>
                <p className={cn('tabular text-base font-semibold', m.share < 0 && 'text-primary')}>{inr(m.share)}</p>
              </div>
            </motion.li>
          ))}
        </motion.ul>
      </CardContent>
    </Card>
  )
}

export type HolderRow = { user: User; amount: number; sixMonth: number }

export function HoldersOverview({ rows, netProfit, periodLabel, canEdit }: { rows: HolderRow[]; netProfit: number; periodLabel: string; canEdit: boolean }) {
  return (
    <div className="grid gap-4 lg:grid-cols-5">
      <Card className="lg:col-span-2">
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <div><CardTitle>Shareholding</CardTitle><CardDescription>Profit-share split</CardDescription></div>
          {canEdit && <EditShares holders={rows.map((r) => r.user)} />}
        </CardHeader>
        <CardContent className="space-y-4">
          <Donut rows={rows.map((r) => ({ name: r.user.name, value: r.user.sharePct ?? 0 }))} fmt={(v) => `${v}%`}
            center={{ label: 'Holders', value: String(rows.length) }} height={160} />
          <div className="rounded-xl bg-muted/60 p-3 text-xs leading-relaxed text-muted-foreground">
            <p className="mb-1 flex items-center gap-1.5 font-medium text-foreground"><TrendingUp className="size-3.5 text-primary" />Profit pool</p>
            Net profit (sales − GST − COGS − expenses − salaries − trip costs) for {periodLabel.toLowerCase()} is
            <span className="tabular font-semibold text-foreground"> {inr(netProfit)}</span>. Each holder gets net profit × share %.
          </div>
        </CardContent>
      </Card>
      <Card className="lg:col-span-3">
        <CardHeader><CardTitle>Holders</CardTitle><CardDescription>{periodLabel} and the last 6 months</CardDescription></CardHeader>
        <CardContent>
          <table className="hidden w-full text-sm md:table">
            <thead><tr className="border-b text-left text-xs uppercase tracking-wider text-muted-foreground">
              <th className="py-2 font-medium">Holder</th><th className="py-2 text-right font-medium">Share</th>
              <th className="py-2 text-right font-medium">{periodLabel}</th><th className="py-2 text-right font-medium">6 months</th>
            </tr></thead>
            <tbody className="tabular">
              {rows.map((r) => (
                <tr key={r.user.id} className="border-b last:border-0">
                  <td className="py-3"><span className="flex items-center gap-2.5"><Avatar user={r.user} /><span><span className="block font-medium">{r.user.name}</span><span className="text-xs text-muted-foreground">{r.user.role}</span></span></span></td>
                  <td className="py-3 text-right font-medium">{r.user.sharePct}%</td>
                  <td className={cn('py-3 text-right font-semibold', r.amount < 0 && 'text-primary')}>{inr(r.amount)}</td>
                  <td className="py-3 text-right">{inr(r.sixMonth)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="space-y-2 md:hidden">
            {rows.map((r) => (
              <li key={r.user.id} className="rounded-xl border p-3">
                <div className="flex items-center gap-2.5">
                  <Avatar user={r.user} />
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{r.user.name}</p><p className="text-xs text-muted-foreground">{r.user.role}</p></div>
                  <span className="tabular rounded-full bg-primary/10 px-2.5 py-0.5 text-sm font-semibold text-primary">{r.user.sharePct}%</span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                  <div><p className="text-[11px] uppercase tracking-wider text-muted-foreground">{periodLabel}</p><p className="tabular font-semibold">{inr(r.amount)}</p></div>
                  <div className="text-right"><p className="text-[11px] uppercase tracking-wider text-muted-foreground">6 months</p><p className="tabular">{inrShort(r.sixMonth)}</p></div>
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}

// Current holders plus any Investor without a share yet, so a newly added investor can be given one here.
function EditShares({ holders: current }: { holders: User[] }) {
  const setShares = useStore((s) => s.setShares)
  const users = useStore((s) => s.users)
  const holders = useMemo(() => [...current, ...users.filter((u) => u.role === 'Investor' && u.active !== false && !current.some((h) => h.id === u.id))], [current, users])
  const [open, setOpen] = useState(false)
  const [vals, setVals] = useState<Record<string, string>>({})
  const reset = () => setVals(Object.fromEntries(holders.map((h) => [h.id, String(h.sharePct ?? 0)])))
  const nums = holders.map((h) => Number(vals[h.id]))
  const total = nums.reduce((t, n) => t + (Number.isFinite(n) ? n : 0), 0)
  const invalid = nums.some((n) => !Number.isFinite(n) || n < 0 || n > 100)
  const ok = !invalid && Math.abs(total - 100) < 0.001
  const save = async () => {
    try {
      // A holder set to 0% drops out of the split (the server only stores shares above 0).
      await setShares(holders.map((h) => ({ userId: h.id, sharePct: Number(vals[h.id]) })).filter((x) => x.sharePct > 0))
      toast.success('Profit-share split updated')
      setOpen(false)
    } catch (e) {
      toast.error('Split not saved', { description: errorMessage(e) })
    }
  }
  return (
    <Dialog open={open} onOpenChange={(o) => { if (o) reset(); setOpen(o) }}>
      <DialogTrigger asChild><Button size="sm" variant="outline" className="gap-1.5"><Pencil className="size-3.5" />Edit</Button></DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>Edit profit shares</DialogTitle><DialogDescription>Percentages must add up to exactly 100%.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          {holders.map((h) => (
            <label key={h.id} className="flex items-center gap-3">
              <Avatar user={h} />
              <span className="min-w-0 flex-1 truncate text-sm font-medium">{h.name}</span>
              <span className="relative w-28">
                <Input type="number" inputMode="decimal" min={0} max={100} step="0.5" value={vals[h.id] ?? ''} className="pr-7 text-right tabular"
                  onChange={(e) => setVals({ ...vals, [h.id]: e.target.value })} />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">%</span>
              </span>
            </label>
          ))}
          <div className={cn('flex justify-between rounded-lg px-3 py-2 text-sm font-medium', ok ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-primary/10 text-primary')}>
            <span>Total</span><span className="tabular">{total}%{!ok && (invalid ? ' · 0–100 each' : ` · ${total > 100 ? 'over' : 'short'} by ${Math.abs(100 - total)}%`)}</span>
          </div>
        </div>
        <DialogFooter><Button disabled={!ok} onClick={save}>Save split</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
