import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { errorMessage } from '@/lib/api'
import { useSaving } from '@/lib/useSaving'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useStore } from '@/lib/store'
import { inr } from '@/lib/format'
import { tripCost } from '@/lib/money'
import type { Trip } from '@/lib/types'
import { INDIAN_STATES, fromInput, selectCls, todayInput } from './kit'

const plusDays = (d: string, n: number) => { const x = new Date(`${d}T12:00:00`); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10) }

export function PlanTripDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const allUsers = useStore((s) => s.users)
  const addTrip = useStore((s) => s.addTrip)
  const [saving, guard] = useSaving()
  // Not by salary: the server hides other people's salaries from users without Finance (e.g. the buyer).
  const staff = useMemo(() => allUsers.filter((u) => u.role !== 'Investor' && u.active !== false), [allUsers])
  const blank = () => ({
    staffId: staff.find((u) => u.role === 'Purchase')?.id ?? staff[0]?.id ?? '', city: '', state: 'Gujarat',
    startDate: plusDays(todayInput(), 7), endDate: plusDays(todayInput(), 11), purpose: '', allowancePerDay: '1200', tripPayment: '3000', advance: '15000',
  })
  const [f, setF] = useState(blank)
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  const trip: Omit<Trip, 'id'> = {
    staffId: f.staffId, city: f.city.trim(), state: f.state, startDate: fromInput(f.startDate), endDate: fromInput(f.endDate),
    purpose: f.purpose.trim() || 'Stock sourcing', allowancePerDay: Number(f.allowancePerDay) || 0, tripPayment: Number(f.tripPayment) || 0,
    advance: Number(f.advance) || 0, expenses: [], status: 'planned',
  }
  const { days, total: est } = tripCost({ ...trip, id: '' }) // the same sum the trip is settled with

  const save = async () => {
    if (!f.staffId || !f.city.trim()) return toast.error('Pick a staff member and destination city')
    if (f.endDate < f.startDate) return toast.error('End date must be after the start date')
    try {
      const t = await addTrip(trip)
      toast.success(`Trip to ${t.city} planned`, { description: `${days} days · advance ${inr(t.advance)}` })
      setF(blank()); onOpenChange(false)
    } catch (e) {
      toast.error('Trip not saved', { description: errorMessage(e) })
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Plan new buying trip</DialogTitle>
          <DialogDescription>Send staff to a wholesale hub. Allowance and advance are tracked until settlement.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid gap-1.5 sm:col-span-2">
            <Label>Staff</Label>
            <select className={selectCls} value={f.staffId} onChange={set('staffId')}>
              {staff.map((u) => <option key={u.id} value={u.id}>{u.name} — {u.role}</option>)}
            </select>
          </div>
          <div className="grid gap-1.5"><Label>City</Label><Input placeholder="e.g. Surat" value={f.city} onChange={set('city')} /></div>
          <div className="grid gap-1.5">
            <Label>State</Label>
            <select className={selectCls} value={f.state} onChange={set('state')}>{INDIAN_STATES.map((s) => <option key={s}>{s}</option>)}</select>
          </div>
          <div className="grid gap-1.5"><Label>Start</Label><Input type="date" value={f.startDate} onChange={set('startDate')} /></div>
          <div className="grid gap-1.5"><Label>End</Label><Input type="date" value={f.endDate} min={f.startDate} onChange={set('endDate')} /></div>
          <div className="grid gap-1.5 sm:col-span-2"><Label>Purpose</Label><Input placeholder="e.g. Festive kurta lots for Onam" value={f.purpose} onChange={set('purpose')} /></div>
          <div className="grid gap-1.5"><Label>Allowance / day (₹)</Label><Input type="number" min={0} className="tabular" value={f.allowancePerDay} onChange={set('allowancePerDay')} /></div>
          <div className="grid gap-1.5"><Label>Trip payment (₹)</Label><Input type="number" min={0} className="tabular" value={f.tripPayment} onChange={set('tripPayment')} /></div>
          <div className="grid gap-1.5 sm:col-span-2"><Label>Advance given (₹)</Label><Input type="number" min={0} className="tabular" value={f.advance} onChange={set('advance')} /></div>
        </div>
        <div className="rounded-xl bg-muted/50 p-3 text-sm">
          <span className="text-muted-foreground">Estimate before expenses: </span>
          <span className="tabular font-semibold">{days} days × {inr(Number(f.allowancePerDay) || 0)} + {inr(Number(f.tripPayment) || 0)} = {inr(est)}</span>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={() => guard(save)} disabled={saving}>Plan trip</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
