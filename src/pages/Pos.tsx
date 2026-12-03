import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronUp, History, PauseCircle, Printer, ShoppingCart } from 'lucide-react'
import { toast } from 'sonner'
import { PageHeader, spring } from '@/components/common'
import { CartPanel } from '@/components/pos/CartPanel'
import { ProductFinder } from '@/components/pos/ProductFinder'
import { ScanBar } from '@/components/pos/ScanBar'
import { SuccessDialog } from '@/components/pos/SuccessDialog'
import { useBill } from '@/components/pos/useBill'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { ApiError, errorMessage } from '@/lib/api'
import { fAgo, inr } from '@/lib/format'
import { useStore, type CartLine } from '@/lib/store'
import type { Sale } from '@/lib/types'

interface Held { id: string; at: string; lines: CartLine[]; customerId?: string; label: string }
const HELD_KEY = 'hs-pos-held'
const readHeld = (): Held[] => { try { return JSON.parse(localStorage.getItem(HELD_KEY) ?? '[]') } catch { return [] } }
const writeHeld = (h: Held[]) => { try { localStorage.setItem(HELD_KEY, JSON.stringify(h)) } catch { /* private mode */ } }

export default function PosPage() {
  const bill = useBill()
  const checkout = useStore((s) => s.checkout)
  const customers = useStore((s) => s.customers)
  const creditNotes = useStore((s) => s.creditNotes)
  const scanRef = useRef<HTMLInputElement>(null)
  const [sheet, setSheet] = useState(false)
  const [done, setDone] = useState<{ sale: Sale; change: number } | null>(null)
  const [held, setHeld] = useState<Held[]>(readHeld)
  const [params, setParams] = useSearchParams()

  // /pos?customer=<id>&cn=<no> (from Returns → exchange): the customer is picked and the exchange credit applied
  const preCustomer = params.get('customer')
  const preNote = params.get('cn')
  useEffect(() => {
    if (!preCustomer && !preNote) return
    const c = customers.find((x) => x.id === preCustomer)
    if (c) bill.setCustomerId(c.id)
    const note = creditNotes.find((x) => x.no === preNote)
    if (note) bill.setPay({ ...bill.pay, cnNo: note.no })
    toast.info(`Exchange bill${c ? ` for ${c.name}` : ''}`, { description: note ? `${note.no} (${inr(note.balance)}) is taken off the replacement` : undefined })
    setParams({}, { replace: true })
  }, [preCustomer, preNote]) // eslint-disable-line react-hooks/exhaustive-deps

  const charging = useRef(false) // a second F9 / tap while the server answers must not bill twice
  const charge = async () => {
    if (bill.error) return toast.error(bill.error)
    if (charging.current) return
    charging.current = true
    try {
      const sale = await checkout({
        // An offer the cart has dropped below (the panel says "Add ₹X more") gives nothing, so it isn't sent:
        // the server would refuse the whole bill for it.
        lines: bill.lines, customerId: bill.customerId, offerCode: bill.totals.offerDiscount > 0 ? bill.offerCode : undefined,
        manualDiscount: bill.totals.manualDiscount,
        pointsToRedeem: bill.pointsToRedeem, payments: bill.payments, creditNoteNo: bill.cn?.no,
      })
      setSheet(false)
      setDone({ sale, change: Math.max(0, bill.change) })
      const left = bill.cn ? bill.cn.balance - bill.cnAmount : 0
      if (left > 0) toast.info(`${bill.cn!.no} keeps ${inr(left)}`, { description: 'The customer can use it on a later bill.' })
    } catch (e) {
      // A dropped connection may have saved the bill anyway: don't tell the cashier it wasn't.
      toast.error(e instanceof ApiError && e.code === 'offline' ? 'Bill may have been saved' : 'Bill not saved', { description: errorMessage(e) })
    } finally {
      charging.current = false
    }
  }
  const newBill = () => { setDone(null); bill.reset(); setTimeout(() => scanRef.current?.focus(), 50) }

  // F2 focus scanner, F9 charge
  const chargeRef = useRef(charge)
  useEffect(() => { chargeRef.current = charge })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') { e.preventDefault(); setSheet(false); scanRef.current?.focus(); scanRef.current?.select() }
      if (e.key === 'F9') { e.preventDefault(); chargeRef.current() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const hold = () => {
    if (!bill.lines.length) return toast.error('Nothing to hold')
    const label = bill.customer?.name ?? `Walk-in · ${bill.items} item${bill.items === 1 ? '' : 's'}`
    const next = [{ id: Date.now().toString(36), at: new Date().toISOString(), lines: bill.lines, customerId: bill.customerId, label }, ...held].slice(0, 8)
    setHeld(next); writeHeld(next); bill.reset()
    toast.success('Bill parked', { description: `${label} — recall it anytime.` })
  }
  const recall = (h: Held) => {
    if (bill.lines.length) return toast.error('Hold or clear the current bill first')
    bill.load(h.lines, h.customerId)
    const next = held.filter((x) => x.id !== h.id)
    setHeld(next); writeHeld(next)
    toast.success(`Recalled ${h.label}`)
  }

  return (
    <div className="pb-20 lg:pb-0">
      <PageHeader
        title="POS Billing"
        description="Scan, bill and print in seconds. Stock updates live across store & online."
        actions={
          <>
            {/* No printer status: bills print through the browser's dialog, so the app can't know what's connected. */}
            <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1 text-xs text-muted-foreground">
              <Printer className="size-3.5" />Prints via the browser
            </span>
            <Button variant="outline" size="sm" onClick={hold}><PauseCircle />Hold</Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" disabled={!held.length}><History />Recall{held.length > 0 && <span className="tabular rounded-full bg-primary px-1.5 text-[10px] text-primary-foreground">{held.length}</span>}</Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-64">
                <DropdownMenuLabel>Parked bills</DropdownMenuLabel>
                <DropdownMenuSeparator />
                {held.map((h) => (
                  <DropdownMenuItem key={h.id} onSelect={() => recall(h)} className="flex justify-between gap-2">
                    <span className="truncate">{h.label}</span><span className="shrink-0 text-xs text-muted-foreground">{fAgo(h.at)}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_420px]">
        <div className="min-w-0 space-y-5">
          <ScanBar onAdd={bill.add} inputRef={scanRef} />
          <ProductFinder onAdd={bill.add} />
        </div>
        <aside className="hidden lg:block">
          <Card className="chrome-border sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto p-4">
            <CartPanel bill={bill} onCharge={charge} />
          </Card>
        </aside>
      </div>

      {/* mobile cart bar — portalled so the shell's animated wrapper doesn't trap position:fixed */}
      {createPortal(
        <AnimatePresence>
          {!sheet && (
            <motion.button
              initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 80, opacity: 0 }} transition={spring}
              onClick={() => setSheet(true)}
              className="fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 flex items-center gap-3 rounded-2xl bg-primary px-4 py-3 text-primary-foreground shadow-xl shadow-primary/30 md:bottom-4 md:left-[calc(16rem+1rem)] lg:hidden">
              <span className="relative">
                <ShoppingCart className="size-5" />
                <motion.span key={bill.items} initial={{ scale: 1.6 }} animate={{ scale: 1 }} transition={spring}
                  className="tabular absolute -top-2 -right-2.5 grid size-4.5 min-w-4.5 place-items-center rounded-full bg-white px-1 text-[10px] font-bold text-primary">{bill.items}</motion.span>
              </span>
              <span className="text-sm font-medium">{bill.items ? 'View bill' : 'Cart empty'}</span>
              <span className="tabular ml-auto text-lg font-bold">{inr(bill.due)}</span>
              <ChevronUp className="size-4" />
            </motion.button>
          )}
        </AnimatePresence>,
        document.body,
      )}
      <Sheet open={sheet} onOpenChange={setSheet}>
        <SheetContent side="bottom" className="max-h-[92dvh] overflow-y-auto rounded-t-2xl lg:hidden">
          <SheetHeader className="pb-0"><SheetTitle>Bill</SheetTitle></SheetHeader>
          <CartPanel bill={bill} onCharge={charge} className="px-4 pb-6" />
        </SheetContent>
      </Sheet>

      <SuccessDialog sale={done?.sale ?? null} change={done?.change ?? 0} onNew={newBill} />
    </div>
  )
}
