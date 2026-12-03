import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { CheckCircle2, Flag, MapPin, PackagePlus, Plane, Plus, Receipt, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { errorMessage } from '@/lib/api'
import { useSaving } from '@/lib/useSaving'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Avatar } from '@/components/AppShell'
import { spring } from '@/components/common'
import { useStore } from '@/lib/store'
import { tripCost } from '@/lib/money'
import { fDate, inr } from '@/lib/format'
import type { Trip } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useIsDesktop } from './kit'

export function StatusBadge({ status }: { status: Trip['status'] }) {
  return (
    <Badge variant={status === 'ongoing' ? 'default' : status === 'planned' ? 'outline' : 'secondary'} className="gap-1.5 capitalize">
      {status === 'ongoing' && (
        <span className="relative flex size-1.5">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-75" />
          <span className="relative inline-flex size-1.5 rounded-full bg-current" />
        </span>
      )}
      {status}
    </Badge>
  )
}

export function BalanceLine({ balance, className }: { balance: number; className?: string }) {
  return balance >= 0
    ? <span className={cn('tabular font-semibold', className)}>Pay staff {inr(balance)}</span>
    : <span className={cn('tabular font-semibold text-emerald-600 dark:text-emerald-400', className)}>Staff returns {inr(-balance)}</span>
}

export function TripSheet({ tripId, onClose }: { tripId: string | null; onClose: () => void }) {
  const navigate = useNavigate()
  const desktop = useIsDesktop()
  const trip = useStore((s) => s.trips.find((t) => t.id === tripId))
  const staff = useStore((s) => s.users.find((u) => u.id === trip?.staffId))
  const purchases = useStore((s) => s.purchases)
  const { startTrip, addTripExpense, removeTripExpense, settleTrip } = useStore.getState() // actions never change
  const [label, setLabel] = useState('')
  const [amount, setAmount] = useState('')
  const [settling, setSettling] = useState(false)

  const c = trip ? tripCost(trip) : null
  const linked = trip ? purchases.filter((p) => p.tripId === trip.id) : []
  const bought = linked.reduce((t, p) => t + p.total, 0)

  // Runs a trip change and reports the server's reason if it is refused (e.g. the trip was settled elsewhere).
  const run = (change: Promise<void>, done: () => void) => change.then(done, (e) => toast.error('Trip not updated', { description: errorMessage(e) }))

  // One trip change at a time: expenses are removed by position, so a double tap on the bin would remove two lines.
  const [busy, guard] = useSaving()
  const addExpense = () => guard(() => {
    if (!trip) return
    const amt = Number(amount)
    if (!label.trim() || !(amt > 0)) return toast.error('Enter a label and amount')
    return run(addTripExpense(trip.id, { label: label.trim(), amount: amt }), () => {
      toast.success(`Expense added: ${label.trim()} · ${inr(amt)}`)
      setLabel(''); setAmount('')
    })
  })
  const removeExpense = (i: number) => guard(() => trip && run(removeTripExpense(trip.id, i), () => {}))
  const start = () => guard(() => trip && run(startTrip(trip.id), () => toast.success(`${staff?.name.split(' ')[0]} is on the way to ${trip.city}`)))

  const settle = () => guard(() => {
    if (!trip || !c) return
    return run(settleTrip(trip.id), () => {
      toast.success(`${trip.city} trip settled`, { description: c.balance >= 0 ? `Paid ${staff?.name} ${inr(c.balance)}` : `${staff?.name} returned ${inr(-c.balance)}` })
      setSettling(false)
    })
  })

  return (
    <>
      <Sheet open={!!trip} onOpenChange={(o) => !o && onClose()}>
        <SheetContent side={desktop ? 'right' : 'bottom'} className={cn('gap-0 overflow-y-auto', desktop ? 'w-full sm:max-w-md' : 'max-h-[90dvh] rounded-t-2xl')}>
          {trip && c && (
            <>
              <SheetHeader className="border-b">
                <div className="flex items-center gap-3 pr-8">
                  {staff && <Avatar user={staff} className="size-10" />}
                  <div className="min-w-0">
                    <SheetTitle className="truncate">Kochi → {trip.city}</SheetTitle>
                    <SheetDescription className="truncate">{staff?.name} · {trip.state}</SheetDescription>
                  </div>
                  <StatusBadge status={trip.status} />
                </div>
                <p className="text-sm text-muted-foreground">{trip.purpose}</p>
              </SheetHeader>

              <div className="grid gap-5 p-4">
                <div className="grid grid-cols-2 gap-2 text-sm">
                  {[
                    ['Allowance', `${inr(trip.allowancePerDay)} × ${c.days}d`, c.allowance],
                    ['Trip payment', 'fixed', c.payment],
                    ['Expenses', `${trip.expenses.length} entries`, c.expenses],
                    ['Advance given', 'cash in hand', -trip.advance],
                  ].map(([k, sub, v]) => (
                    <div key={k as string} className="rounded-xl bg-muted/50 p-3">
                      <div className="text-xs text-muted-foreground">{k}</div>
                      <div className="tabular font-semibold">{inr(Math.abs(v as number))}</div>
                      <div className="text-[11px] text-muted-foreground">{sub}</div>
                    </div>
                  ))}
                </div>
                <div className="chrome-border flex items-center justify-between rounded-xl border p-3">
                  <span className="text-sm text-muted-foreground">Balance to settle</span>
                  <BalanceLine balance={c.balance} />
                </div>

                {/* timeline */}
                <ol className="relative ml-3 border-l pl-5">
                  <li className="relative pb-4">
                    <span className="absolute -left-[29px] grid size-4 place-items-center rounded-full bg-primary text-primary-foreground ring-4 ring-background"><Plane className="size-2.5" /></span>
                    <div className="text-sm font-medium">Departed Kochi</div>
                    <div className="text-xs text-muted-foreground">{fDate(trip.startDate)} · advance {inr(trip.advance)}</div>
                  </li>
                  <AnimatePresence initial={false}>
                    {trip.expenses.map((e, i) => (
                      <motion.li key={`${i}-${e.label}`} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, height: 0 }} transition={spring} className="group relative pb-3">
                        <span className="absolute -left-[25px] top-1.5 size-2 rounded-full bg-muted-foreground/40 ring-4 ring-background" />
                        <div className="flex items-center gap-2 text-sm">
                          <Receipt className="size-3.5 text-muted-foreground" />
                          <span className="flex-1 truncate">{e.label}</span>
                          <span className="tabular font-medium">{inr(e.amount)}</span>
                          {trip.status !== 'settled' && (
                            <Button size="icon-xs" variant="ghost" aria-label="Remove expense" className="opacity-60 hover:opacity-100" onClick={() => removeExpense(i)} disabled={busy}><Trash2 /></Button>
                          )}
                        </div>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                  {linked.length > 0 && (
                    <li className="relative pb-4">
                      <span className="absolute -left-[25px] top-1.5 size-2 rounded-full bg-chart-2 ring-4 ring-background" />
                      <div className="text-sm font-medium">{linked.length} purchase bill{linked.length > 1 ? 's' : ''} · {inr(bought)}</div>
                      <div className="text-xs text-muted-foreground">{linked.map((p) => p.billNo).join(', ')}</div>
                    </li>
                  )}
                  <li className="relative">
                    <span className={cn('absolute -left-[29px] grid size-4 place-items-center rounded-full ring-4 ring-background', trip.status === 'settled' ? 'bg-emerald-600 text-white' : 'border bg-background')}>
                      {trip.status === 'settled' ? <CheckCircle2 className="size-2.5" /> : <MapPin className="size-2.5" />}
                    </span>
                    <div className="text-sm font-medium">{trip.status === 'settled' ? 'Settled' : 'Return & settlement'}</div>
                    <div className="text-xs text-muted-foreground">{fDate(trip.endDate)} · {c.days} days</div>
                  </li>
                </ol>

                {trip.status !== 'settled' && (
                  <div className="grid gap-2 rounded-xl border p-3">
                    <div className="text-sm font-medium">Add expense</div>
                    <div className="flex gap-2">
                      <Input placeholder="e.g. Auto to market" value={label} onChange={(e) => setLabel(e.target.value)} />
                      <Input type="number" min={0} placeholder="₹" className="tabular w-24" value={amount} onChange={(e) => setAmount(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && addExpense()} />
                      <Button size="icon" aria-label="Add expense" onClick={addExpense} disabled={busy}><Plus /></Button>
                    </div>
                  </div>
                )}

                <div className="grid gap-2">
                  {trip.status === 'planned' && (
                    <Button onClick={start} disabled={busy}>
                      <Plane />Mark ongoing
                    </Button>
                  )}
                  {trip.status === 'ongoing' && <Button onClick={() => setSettling(true)}><Flag />Settle trip</Button>}
                  {trip.status !== 'planned' && (
                    <Button variant="outline" onClick={() => navigate(`/purchases?trip=${trip.id}`)}><PackagePlus />Add purchase for this trip</Button>
                  )}
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <Dialog open={settling} onOpenChange={setSettling}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Settle {trip?.city} trip</DialogTitle>
            <DialogDescription>Confirm the final account with {staff?.name}.</DialogDescription>
          </DialogHeader>
          {c && trip && (
            <div className="grid gap-1.5 text-sm">
              {[
                [`Allowance (${c.days} × ${inr(trip.allowancePerDay)})`, c.allowance],
                ['Trip payment', c.payment],
                ['Expenses', c.expenses],
              ].map(([k, v]) => (
                <div key={k as string} className="flex justify-between"><span className="text-muted-foreground">{k}</span><span className="tabular">{inr(v as number)}</span></div>
              ))}
              <div className="flex justify-between border-t pt-1.5 font-medium"><span>Total trip cost</span><span className="tabular">{inr(c.total)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Less advance</span><span className="tabular">− {inr(trip.advance)}</span></div>
              <div className="mt-1 flex justify-between rounded-lg bg-muted/60 p-2.5"><span>Balance</span><BalanceLine balance={c.balance} /></div>
              {bought > 0 && <p className="text-xs text-muted-foreground">Stock bought on this trip: {inr(bought)} ({linked.length} bills)</p>}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setSettling(false)}>Cancel</Button>
            <Button onClick={settle} disabled={busy}><CheckCircle2 />Confirm settlement</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
