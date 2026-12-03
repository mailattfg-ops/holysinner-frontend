import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import {
  Banknote, Check, CreditCard, Minus, Plus, ReceiptText, ShoppingCart, Smartphone, Split, Tag, Ticket, Trash2, X,
} from 'lucide-react'
import { AnimatedNumber, ProductThumb, spring } from '@/components/common'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Switch } from '@/components/ui/switch'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { errorMessage } from '@/lib/api'
import { splitTax } from '@/lib/billing'
import { inr } from '@/lib/format'
import { useStore } from '@/lib/store'
import { cn } from '@/lib/utils'
import { CustomerPicker } from './CustomerPicker'
import type { Bill, SplitKey, TenderMode } from './useBill'

const money = (x: number) => inr(x, true)

export function CartPanel({ bill, onCharge, className }: { bill: Bill; onCharge: () => void; className?: string }) {
  const pointValue = useStore((s) => s.settings.pointValue)
  return (
    <div className={cn('flex flex-col gap-4', className)}>
      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-semibold"><ShoppingCart className="size-4" />Current bill</h2>
          <span className="tabular text-xs text-muted-foreground">{bill.items} item{bill.items === 1 ? '' : 's'}</span>
        </div>
        <CartLines bill={bill} />
      </section>
      <section className="space-y-2">
        <CustomerPicker customer={bill.customer} onChange={bill.setCustomerId} />
        {bill.customer && bill.customer.loyaltyPoints > 0 && (
          <label className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm">
            <span>Redeem points <span className="text-xs text-muted-foreground">({bill.customer.loyaltyPoints} available · {inr(pointValue, true)} each)</span></span>
            <span className="flex items-center gap-2">
              {bill.redeem && <span className="tabular text-xs font-medium text-primary">-{inr(bill.totals.pointsRedeemed, true)}</span>}
              <Switch checked={bill.redeem} onCheckedChange={bill.setRedeem} />
            </span>
          </label>
        )}
      </section>
      <Discounts bill={bill} />
      <Totals bill={bill} />
      <Payment bill={bill} />
      <Button size="lg" className="h-14 w-full text-base shadow-lg shadow-primary/20" disabled={!!bill.error} onClick={onCharge}>
        <ReceiptText className="size-5" />
        {/* What's left to collect: a credit note (e.g. an exchange's) is already taken off. */}
        {bill.error && bill.lines.length ? bill.error
          : bill.cn && bill.due === 0 ? `Pay with ${bill.cn.no}`
          : <>Charge <span className="tabular">{inr(bill.due)}</span></>}
        <kbd className="ml-auto rounded border border-white/30 bg-white/10 px-1.5 text-[10px] font-normal">F9</kbd>
      </Button>
    </div>
  )
}

function CartLines({ bill }: { bill: Bill }) {
  if (!bill.rows.length) {
    return (
      <div className="flex flex-col items-center gap-1 rounded-xl border border-dashed py-8 text-center">
        <ShoppingCart className="size-6 text-muted-foreground/60" />
        <p className="text-sm font-medium">Scan an item to start</p>
        <p className="text-xs text-muted-foreground">or pick from the catalogue</p>
      </div>
    )
  }
  return (
    <ul className="space-y-1.5">
      <AnimatePresence initial={false} mode="popLayout">
        {bill.rows.map((r) => (
          <motion.li key={r.variantId} layout
            initial={{ opacity: 0, y: -18, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 48, transition: { duration: 0.18 } }}
            transition={{ type: 'spring', stiffness: 520, damping: 30 }}
            className="relative flex items-center gap-2.5 overflow-hidden rounded-xl border bg-card p-2">
            {bill.flash.id === r.variantId && (
              <motion.span key={bill.flash.n} className="pointer-events-none absolute inset-0 bg-primary/15"
                initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.9 }} />
            )}
            <ProductThumb product={r.p} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{r.p.name}</div>
              <div className="truncate text-xs text-muted-foreground">{r.v.size} · {r.v.color} · <span className="tabular">{inr(r.price)}</span></div>
            </div>
            <div className="flex items-center rounded-lg border">
              <Button size="icon-xs" variant="ghost" aria-label="Decrease" onClick={() => bill.setQty(r.variantId, r.qty - 1)}><Minus /></Button>
              <motion.span key={r.qty} initial={{ y: -6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="tabular w-6 text-center text-sm font-medium">{r.qty}</motion.span>
              <Button size="icon-xs" variant="ghost" aria-label="Increase" onClick={() => bill.setQty(r.variantId, r.qty + 1)}><Plus /></Button>
            </div>
            <span className="tabular w-16 text-right text-sm font-semibold">{inr(r.price * r.qty)}</span>
            <Button size="icon-xs" variant="ghost" aria-label="Remove" className="text-muted-foreground hover:text-primary" onClick={() => bill.setQty(r.variantId, 0)}><Trash2 /></Button>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  )
}

function Discounts({ bill }: { bill: Bill }) {
  const [code, setCode] = useState('')
  const [err, setErr] = useState('')
  const short = bill.offer && bill.totals.subtotal < bill.offer.minBill
  return (
    <section className="grid gap-2 sm:grid-cols-[1fr_8rem]">
      {bill.offer ? (
        <motion.div initial={{ scale: 0.96 }} animate={{ scale: 1 }} transition={spring}
          className={cn('flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm', short ? 'border-amber-500/50 bg-amber-500/10' : 'border-emerald-600/40 bg-emerald-600/10')}>
          <Ticket className="size-4 shrink-0" />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="font-semibold">{bill.offer.code} {short ? '' : <Check className="inline size-3.5 text-emerald-600" />}</div>
            <div className="truncate text-xs text-muted-foreground">{short ? `Add ${inr(bill.offer.minBill - bill.totals.subtotal)} more to unlock` : bill.offer.description}</div>
          </div>
          <Button size="icon-xs" variant="ghost" aria-label="Remove offer" onClick={() => bill.setOfferCode(undefined)}><X /></Button>
        </motion.div>
      ) : (
        <div>
          <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); const m = bill.applyOffer(code); setErr(m); if (!m) setCode('') }}>
            <div className="relative flex-1">
              <Tag className="absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setErr('') }} placeholder="Offer code" aria-invalid={!!err} className="pl-7 uppercase" />
            </div>
            <Button type="submit" variant="outline" disabled={!code}>Apply</Button>
          </form>
          <AnimatePresence>{err && <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mt-1 text-xs text-destructive">{err}</motion.p>}</AnimatePresence>
        </div>
      )}
      <div className="relative">
        <span className="absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground">₹</span>
        <Input value={bill.manual} onChange={(e) => bill.setManual(e.target.value.replace(/[^\d]/g, ''))} inputMode="numeric" placeholder="Discount" className="tabular pl-6" aria-label="Manual discount in rupees" />
      </div>
    </section>
  )
}

const Row = ({ l, r, muted, accent }: { l: React.ReactNode; r: string; muted?: boolean; accent?: boolean }) => (
  <div className={cn('flex justify-between', muted && 'text-xs text-muted-foreground', accent && 'text-emerald-700 dark:text-emerald-400')}><span>{l}</span><span className="tabular">{r}</span></div>
)

function Totals({ bill }: { bill: Bill }) {
  const t = bill.totals
  return (
    <section className="space-y-1 rounded-xl bg-muted/50 p-3 text-sm">
      <Row l="Subtotal (incl. GST)" r={money(t.subtotal)} />
      {t.offerDiscount > 0 && <Row l={`Offer ${bill.offer?.code}`} r={`-${money(t.offerDiscount)}`} accent />}
      {t.manualDiscount > 0 && <Row l="Discount" r={`-${money(t.manualDiscount)}`} accent />}
      {t.pointsRedeemed > 0 && <Row l="Loyalty points" r={`-${money(t.pointsRedeemed)}`} accent />}
      <Separator className="my-1.5" />
      <Row l="Taxable value" r={money(t.taxable)} muted />
      {[...t.slabs].sort((a, b) => a.rate - b.rate).map((s) => (
        <Row key={s.rate} muted l={<>GST {s.rate}% <span className="opacity-70">on {inr(s.taxable)}</span></>} r={`CGST ${money(splitTax(s.tax).cgst)} · SGST ${money(splitTax(s.tax).sgst)}`} />
      ))}
      {t.roundOff !== 0 && <Row l="Round off" r={money(t.roundOff)} muted />}
      <div className="flex items-end justify-between pt-1.5">
        <span className="text-xs font-semibold tracking-widest text-muted-foreground uppercase">Total</span>
        <span className="text-3xl font-bold tracking-tight"><AnimatedNumber value={t.total} format={(x) => inr(x)} /></span>
      </div>
    </section>
  )
}

const MODES: { v: TenderMode; label: string; icon: typeof Banknote }[] = [
  { v: 'cash', label: 'Cash', icon: Banknote }, { v: 'upi', label: 'UPI', icon: Smartphone },
  { v: 'card', label: 'Card', icon: CreditCard }, { v: 'split', label: 'Split', icon: Split },
]

function Payment({ bill }: { bill: Bill }) {
  const { pay, setPay, due } = bill
  const [cnInput, setCnInput] = useState('')
  const [cnErr, setCnErr] = useState('')
  // Notes are fetched fresh (server mode): another till may have issued this one, or spent part of it, since login.
  const applyCn = async () => {
    try {
      await useStore.getState().refreshCreditNotes()
    } catch (e) {
      return setCnErr(errorMessage(e))
    }
    const c = useStore.getState().creditNotes.find((x) => x.no.toLowerCase() === cnInput.trim().toLowerCase())
    if (!c) return setCnErr('Credit note not found')
    if (c.balance <= 0) return setCnErr(`${c.no} is fully used`)
    setPay({ ...pay, cnNo: c.no }); setCnInput(''); setCnErr('')
  }
  const quick = [...new Set([due, Math.ceil(due / 100) * 100, Math.ceil(due / 500) * 500, Math.ceil(due / 2000) * 2000])].filter((x) => x > 0).slice(0, 4)

  return (
    <section className="space-y-2.5">
      <ToggleGroup type="single" variant="outline" spacing={0} className="grid w-full grid-cols-4" value={pay.mode}
        onValueChange={(m) => m && setPay({ ...pay, mode: m as TenderMode })}>
        {MODES.map((m) => <ToggleGroupItem key={m.v} value={m.v} className="h-10 gap-1.5 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"><m.icon className="size-4" />{m.label}</ToggleGroupItem>)}
      </ToggleGroup>

      {bill.cn ? (
        <div className="flex items-center gap-2 rounded-lg border border-dashed px-3 py-1.5 text-sm">
          <Ticket className="size-4 text-primary" />
          <span className="flex-1">{bill.cn.no} <span className="text-xs text-muted-foreground">· balance {inr(bill.cn.balance)}</span></span>
          <span className="tabular font-medium">-{inr(bill.cnAmount)}</span>
          <Button size="icon-xs" variant="ghost" aria-label="Remove credit note" onClick={() => setPay({ ...pay, cnNo: undefined })}><X /></Button>
        </div>
      ) : (
        <div>
          <div className="flex gap-1.5">
            <Input value={cnInput} onChange={(e) => { setCnInput(e.target.value.toUpperCase()); setCnErr('') }} placeholder="Credit note no. (CN-…)" className="h-8 text-xs" aria-invalid={!!cnErr}
              onKeyDown={(e) => e.key === 'Enter' && applyCn()} />
            <Button size="sm" variant="outline" disabled={!cnInput} onClick={applyCn}>Use</Button>
          </div>
          {cnErr && <p className="mt-1 text-xs text-destructive">{cnErr}</p>}
        </div>
      )}

      {due > 0 && pay.mode === 'cash' && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <span className="absolute top-1/2 left-2.5 -translate-y-1/2 text-sm text-muted-foreground">₹</span>
              <Input value={pay.tendered} onChange={(e) => setPay({ ...pay, tendered: e.target.value.replace(/[^\d]/g, '') })} inputMode="numeric" placeholder={`Tendered (${due})`} className="tabular pl-6" />
            </div>
            <div className="text-right text-sm leading-tight">
              <div className="text-[10px] tracking-wider text-muted-foreground uppercase">Change</div>
              <div className={cn('tabular font-semibold', bill.change < 0 ? 'text-destructive' : 'text-emerald-700 dark:text-emerald-400')}>{inr(Math.max(0, bill.change))}</div>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {quick.map((q) => <Button key={q} size="xs" variant="secondary" className="tabular" onClick={() => setPay({ ...pay, tendered: String(q) })}>{inr(q)}</Button>)}
          </div>
        </div>
      )}
      {due > 0 && pay.mode === 'upi' && <p className="text-xs text-muted-foreground">Collect <b className="tabular text-foreground">{inr(due)}</b> on the counter QR (GPay / PhonePe / Paytm) and confirm the credit alert.</p>}
      {due > 0 && pay.mode === 'card' && <p className="text-xs text-muted-foreground">Tap / swipe <b className="tabular text-foreground">{inr(due)}</b> on the Pine Labs terminal, then charge.</p>}
      {due > 0 && pay.mode === 'split' && (
        <div className="grid grid-cols-3 gap-1.5">
          {(['cash', 'upi', 'card'] as SplitKey[]).map((k) => (
            <label key={k} className="grid gap-1 text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
              {k}
              <Input value={pay.split[k]} inputMode="numeric" className="tabular h-8" placeholder="0"
                onChange={(e) => setPay({ ...pay, split: { ...pay.split, [k]: e.target.value.replace(/[^\d]/g, '') } })}
                onFocus={() => {
                  // convenience: fill the remainder into an empty box
                  if (pay.split[k]) return
                  const rest = due - (Object.keys(pay.split) as SplitKey[]).reduce((t, x) => t + (Number(pay.split[x]) || 0), 0)
                  if (rest > 0) setPay({ ...pay, split: { ...pay.split, [k]: String(rest) } })
                }} />
            </label>
          ))}
        </div>
      )}
      {due === 0 && bill.cnAmount > 0 && <p className="text-xs text-muted-foreground">Fully covered by credit note.</p>}
    </section>
  )
}
