import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowLeftRight, Banknote, Minus, Plus, Printer, ShoppingBag, Ticket } from 'lucide-react'
import { toast } from 'sonner'
import { ProductThumb } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { errorMessage } from '@/lib/api'
import { cashRefundable, returnAmounts, returnsWholeBill } from '@/lib/billing'
import { fDateTime, inr } from '@/lib/format'
import { productMap, refundedOn, useStore } from '@/lib/store'
import type { ReturnEntry, Sale } from '@/lib/types'
import { useSaving } from '@/lib/useSaving'
import { cn } from '@/lib/utils'
import { PrintRoot, usePrint } from './print'
import { CreditNoteSlip } from './Receipt'
import { AnimatedCheck } from './SuccessDialog'

export const REASONS = ['Size issue', 'Colour mismatch', 'Defect / damage', 'Changed mind', 'Gift exchange', 'Wrong item billed']
export const MODE_LABEL: Record<ReturnEntry['mode'], string> = { refund: 'Refund', exchange: 'Exchange', 'credit-note': 'Credit note' }

export function ReturnDialog({ sale, onClose }: { sale: Sale | null; onClose: () => void }) {
  return (
    <Dialog open={!!sale} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        {sale && <ReturnForm key={sale.id} sale={sale} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

function ReturnForm({ sale, onClose }: { sale: Sale; onClose: () => void }) {
  const processReturn = useStore((s) => s.processReturn)
  const products = useStore((s) => s.products)
  const customer = useStore((s) => s.customers.find((c) => c.id === sale.customerId))
  const creditNotes = useStore((s) => s.creditNotes)
  const pmap = useMemo(() => productMap(products), [products])
  const navigate = useNavigate()
  const [qty, setQty] = useState<Record<string, number>>({})
  const [reason, setReason] = useState(REASONS[0])
  const [mode, setMode] = useState<ReturnEntry['mode']>('exchange')
  const [result, setResult] = useState<ReturnEntry | null>(null)
  const [job, print] = usePrint<'cn'>()

  const picked = sale.items.filter((i) => qty[i.variantId] > 0)
  const refunded = useStore((s) => refundedOn(s.returns, sale.id))
  const pickedLines = picked.map((i) => ({ variantId: i.variantId, price: i.price, qty: qty[i.variantId] }))
  const amount = returnAmounts(pickedLines, sale, refunded, returnsWholeBill(sale.items, pickedLines)).reduce((t, a) => t + a, 0)
  const allReturns = useStore((s) => s.returns)
  const cashLeft = useMemo(() => cashRefundable(sale, allReturns.filter((r) => r.saleId === sale.id)), [sale, allReturns])
  const overCash = mode === 'refund' && amount > cashLeft // the server refuses it too

  const [saving, guard] = useSaving() // one return per tap, even while the server answers
  const confirm = () => guard(async () => {
    try {
      const entry = await processReturn({ saleId: sale.id, items: picked.map((i) => ({ variantId: i.variantId, qty: qty[i.variantId] })), mode, reason })
      setResult(entry)
      toast.success(`${MODE_LABEL[mode]} processed · ${inr(entry.amount)}`, { description: `${sale.invoiceNo} · stock returned to ${sale.channel === 'store' ? 'the store' : 'online'}` })
    } catch (e) {
      toast.error('Return not saved', { description: errorMessage(e) })
    }
  })

  if (result) {
    const note = creditNotes.find((c) => c.no === result.creditNoteNo)
    return (
      <div className="flex flex-col items-center gap-3 text-center">
        <AnimatedCheck />
        <DialogTitle>{MODE_LABEL[result.mode]} done</DialogTitle>
        <DialogDescription>{sale.invoiceNo} · {result.items.reduce((t, i) => t + i.qty, 0)} pcs back in stock</DialogDescription>
        {result.mode === 'refund' && <p className="text-sm">Refund <b className="tabular">{inr(result.amount)}</b> to the customer by cash / UPI.</p>}
        {result.mode === 'exchange' && <p className="text-sm">Exchange credit <b className="tabular">{inr(result.amount)}</b>. Bill the replacement: the credit is taken off it, and anything left stays on the note.</p>}
        {note && (
          <div className="chrome-border w-full rounded-xl border bg-muted/40 p-4">
            <div className="text-xs tracking-widest text-muted-foreground uppercase">Credit note</div>
            <div className="tabular mt-1 text-3xl font-black tracking-tight text-primary">{note.no}</div>
            <div className="tabular text-lg font-semibold">{inr(note.amount)}</div>
          </div>
        )}
        <div className="grid w-full gap-2">
          {note && <Button onClick={() => print('cn')}><Printer />Print credit note</Button>}
          {result.mode === 'exchange' && (
            <Button onClick={() => navigate(`/pos?${new URLSearchParams({ ...(sale.customerId && { customer: sale.customerId }), ...(note && { cn: note.no }) })}`)}><ShoppingBag />Bill the replacement in POS</Button>
          )}
          <Button variant="outline" onClick={onClose}>Done</Button>
        </div>
        {job && note && <PrintRoot thermal><CreditNoteSlip cn={note} invoiceNo={sale.invoiceNo} /></PrintRoot>}
      </div>
    )
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Return · {sale.invoiceNo}</DialogTitle>
        <DialogDescription>{fDateTime(sale.date)} · {customer ? `${customer.name} (${customer.phone})` : 'Walk-in'} · paid {inr(sale.total)}</DialogDescription>
      </DialogHeader>
      <ul className="space-y-1.5">
        {sale.items.map((i) => {
          const left = i.qty - (i.returnedQty ?? 0)
          const q = qty[i.variantId] ?? 0
          const set = (n: number) => setQty((x) => ({ ...x, [i.variantId]: Math.max(0, Math.min(left, n)) }))
          return (
            <li key={i.variantId} className={cn('flex items-center gap-2.5 rounded-xl border p-2', q > 0 && 'border-primary/50 bg-primary/5', !left && 'opacity-50')}>
              <ProductThumb product={pmap.get(i.productId)} className="size-9" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{i.name}</div>
                <div className="text-xs text-muted-foreground">{i.size} · {i.color} · {inr(i.price)} × {i.qty}{i.returnedQty ? ` · ${i.returnedQty} returned` : ''}</div>
              </div>
              {left ? (
                <div className="flex items-center rounded-lg border">
                  <Button size="icon-xs" variant="ghost" aria-label="Less" onClick={() => set(q - 1)}><Minus /></Button>
                  <span className="tabular w-8 text-center text-sm">{q}/{left}</span>
                  <Button size="icon-xs" variant="ghost" aria-label="More" onClick={() => set(q + 1)}><Plus /></Button>
                </div>
              ) : <span className="text-xs text-muted-foreground">Returned</span>}
            </li>
          )
        })}
      </ul>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label>Reason</Label>
          <Select value={reason} onValueChange={setReason}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{REASONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label>Settle as</Label>
          <ToggleGroup type="single" variant="outline" spacing={0} size="sm" value={mode} onValueChange={(m) => m && setMode(m as ReturnEntry['mode'])} className="grid w-full grid-cols-3">
            <ToggleGroupItem value="refund" className="h-9 gap-1 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"><Banknote className="size-3.5" />Refund</ToggleGroupItem>
            <ToggleGroupItem value="exchange" className="h-9 gap-1 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"><ArrowLeftRight className="size-3.5" />Exch.</ToggleGroupItem>
            <ToggleGroupItem value="credit-note" className="h-9 gap-1 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"><Ticket className="size-3.5" />CN</ToggleGroupItem>
          </ToggleGroup>
        </div>
      </div>
      <div className="flex items-end justify-between rounded-xl bg-muted/50 p-3">
        <div className="text-xs text-muted-foreground">
          {mode === 'refund' ? 'Refund (cash / UPI)' : mode === 'exchange' ? 'Exchange value' : 'Credit note value'}
          {sale.discount + sale.pointsRedeemed > 0 && <div>pro-rata after bill discount</div>}
        </div>
        <div className="tabular text-2xl font-bold">{inr(amount)}</div>
      </div>
      {overCash && (
        <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
          This bill was paid with a credit note, so only {inr(cashLeft)} can be refunded in cash, UPI or card. Settle it as a credit note or an exchange.
        </p>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button disabled={!picked.length || saving || overCash} onClick={confirm}>Confirm {MODE_LABEL[mode].toLowerCase()}</Button>
      </DialogFooter>
    </>
  )
}
