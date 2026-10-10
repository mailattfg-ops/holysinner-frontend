import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { Phone, Receipt, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { stagger } from '@/components/common'
import { useStore } from '@/lib/store'
import { fDate, inr, initials } from '@/lib/format'
import type { Supplier } from '@/lib/types'

export function SuppliersTab() {
  const suppliers = useStore((s) => s.suppliers)
  const purchases = useStore((s) => s.purchases)
  const [paying, setPaying] = useState<Supplier | null>(null)
  const [amount, setAmount] = useState('')

  const rows = useMemo(() => suppliers.map((s) => {
    const ps = purchases.filter((p) => p.supplierId === s.id)
    return {
      s,
      total: ps.reduce((t, p) => t + p.total, 0),
      due: ps.reduce((t, p) => t + p.total - p.paid, 0),
      last: ps.reduce((m, p) => (p.date > m ? p.date : m), ''),
      bills: ps.length,
    }
  }).sort((a, b) => b.due - a.due || b.total - a.total), [suppliers, purchases])

  const due = paying ? rows.find((r) => r.s.id === paying.id)?.due ?? 0 : 0

  const pay = () => {
    if (!paying) return
    let left = Math.min(Number(amount) || 0, due)
    if (left <= 0) return toast.error('Enter an amount up to the outstanding balance')
    const paidTotal = left
    // settle oldest unpaid bills first (FIFO)
    const order = purchases.filter((p) => p.supplierId === paying.id && p.paid < p.total).sort((a, b) => a.date.localeCompare(b.date)).map((p) => p.id)
    useStore.setState((st) => {
      const patch = new Map<string, number>()
      for (const id of order) {
        if (left <= 0) break
        const p = st.purchases.find((x) => x.id === id)!
        const pay = Math.min(left, p.total - p.paid)
        patch.set(id, p.paid + pay); left -= pay
      }
      return { purchases: st.purchases.map((p) => (patch.has(p.id) ? { ...p, paid: patch.get(p.id)! } : p)) }
    })
    useStore.getState().log('Supplier payment', `${paying.name} · ₹${paidTotal.toLocaleString('en-IN')}`)
    toast.success(`Paid ${inr(paidTotal)} to ${paying.name}`, { description: `Balance due: ${inr(due - paidTotal)}` })
    setPaying(null); setAmount('')
  }

  return (
    <>
      <motion.div variants={stagger.container} initial="hidden" animate="show" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map(({ s, total, due, last, bills }) => (
          <motion.div key={s.id} variants={stagger.item}>
            <Card className="h-full py-4">
              <CardContent className="flex h-full flex-col gap-3 px-4">
                <div className="flex items-start gap-3">
                  <span className="chrome grid size-10 shrink-0 place-items-center rounded-xl text-sm font-bold shadow-sm">{initials(s.name)}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{s.name}</div>
                    <div className="text-xs text-muted-foreground">{s.city}, {s.state}</div>
                  </div>
                  {due > 0 ? <Badge variant="destructive">Due</Badge> : <Badge variant="secondary">Clear</Badge>}
                </div>
                <div className="grid gap-1 text-xs text-muted-foreground">
                  <span className="font-mono tracking-tight">GSTIN {s.gstin || '—'}</span>
                  {s.phone && <a href={`tel:${s.phone}`} className="inline-flex items-center gap-1 hover:text-foreground"><Phone className="size-3" />{s.phone}</a>}
                </div>
                <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/50 p-2.5 text-center">
                  <div><div className="text-[11px] text-muted-foreground">Purchased</div><div className="tabular text-sm font-semibold">{inr(total)}</div></div>
                  <div><div className="text-[11px] text-muted-foreground">Outstanding</div><div className={`tabular text-sm font-semibold ${due > 0 ? 'text-primary' : ''}`}>{inr(due)}</div></div>
                  <div><div className="text-[11px] text-muted-foreground">Bills</div><div className="tabular text-sm font-semibold">{bills}</div></div>
                </div>
                <div className="mt-auto flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground"><Receipt className="size-3.5" />{last ? `Last bill ${fDate(last)}` : 'No purchases yet'}</span>
                  <Button size="sm" variant={due > 0 ? 'default' : 'outline'} disabled={due <= 0} onClick={() => { setPaying(s); setAmount(String(due)) }}>
                    <Wallet />Record payment
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </motion.div>

      <Dialog open={!!paying} onOpenChange={(o) => !o && setPaying(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Record payment</DialogTitle>
            <DialogDescription>{paying?.name} · outstanding {inr(due)}. Oldest bills are cleared first.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label>Amount (₹)</Label>
            <Input type="number" min={0} max={due} className="tabular" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPaying(null)}>Cancel</Button>
            <Button onClick={pay}>Pay {inr(Math.min(Number(amount) || 0, due))}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
