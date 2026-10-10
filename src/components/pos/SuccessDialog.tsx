import { useState } from 'react'
import { motion } from 'motion/react'
import { FileText, MessageCircle, Plus, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { pointsEarned } from '@/lib/billing'
import { fDateTime, inr } from '@/lib/format'
import { useStore } from '@/lib/store'
import type { Sale } from '@/lib/types'
import { PrintRoot, usePrint } from './print'
import { PAY_LABEL, Receipt, TaxInvoice } from './Receipt'

export function AnimatedCheck() {
  return (
    <motion.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}
      className="mx-auto grid size-16 place-items-center rounded-full bg-emerald-500/15">
      <svg viewBox="0 0 52 52" className="size-10 text-emerald-600 dark:text-emerald-400">
        <motion.circle cx="26" cy="26" r="23" fill="none" stroke="currentColor" strokeWidth="3"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.5, ease: 'easeOut' }} />
        <motion.path d="M15 27 l7 7 l15 -16" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.35, delay: 0.4, ease: 'easeOut' }} />
      </svg>
    </motion.div>
  )
}

export function SuccessDialog({ sale, change, onNew }: { sale: Sale | null; change: number; onNew: () => void }) {
  const [view, setView] = useState<'receipt' | 'a4'>('receipt')
  const [job, print] = usePrint<'receipt' | 'a4'>()
  const customer = useStore((s) => s.customers.find((c) => c.id === sale?.customerId))
  const settings = useStore((s) => s.settings)
  const phone = customer?.phone.replace(/\D/g, '').slice(-10)

  const whatsapp = () => {
    if (!sale || !phone) return
    const lines = [
      `*${settings.shopName}* — ${settings.tagline}`,
      `Bill ${sale.invoiceNo} · ${fDateTime(sale.date)}`,
      '',
      ...sale.items.map((i) => `• ${i.name} (${i.size}/${i.color}) × ${i.qty} — ${inr(i.price * i.qty)}`),
      '',
      sale.discount + sale.pointsRedeemed > 0 ? `Savings: ${inr(sale.discount + sale.pointsRedeemed)}` : '',
      `*Total: ${inr(sale.total)}* (${sale.payments.map((p) => PAY_LABEL[p.mode]).join(' + ')})`,
      `Loyalty: +${pointsEarned(sale.total, settings.pointsPer100)} pts · balance ${customer?.loyaltyPoints ?? 0}`,
      '',
      `Thank you for shopping with us, ${customer?.name.split(' ')[0]}!`,
      settings.receiptFooter,
    ].filter((l, i, a) => l || a[i - 1])
    window.open(`https://wa.me/91${phone}?text=${encodeURIComponent(lines.join('\n'))}`, '_blank', 'noopener')
  }

  return (
    <Dialog open={!!sale} onOpenChange={(o) => !o && onNew()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-xl">
        {sale && (
          <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
            <div className="flex flex-col gap-3 text-center sm:text-left">
              <AnimatedCheck />
              <div className="sm:text-center">
                <DialogTitle className="text-xl">Payment received</DialogTitle>
                <DialogDescription className="mt-1">Invoice <b className="tabular text-foreground">{sale.invoiceNo}</b></DialogDescription>
                <div className="tabular mt-3 text-3xl font-bold">{inr(sale.total)}</div>
                {change > 0 && <div className="mt-1 text-sm text-emerald-700 dark:text-emerald-400">Return change <b className="tabular">{inr(change)}</b></div>}
              </div>
              <div className="mt-auto grid gap-2">
                <Button onClick={() => print('receipt')}><Printer />Print receipt <span className="text-xs opacity-75">80mm</span></Button>
                <Button variant="outline" onClick={() => print('a4')}><FileText />Print A4 tax invoice</Button>
                <Button variant="outline" disabled={!phone} onClick={whatsapp} title={phone ? undefined : 'Add a customer with a phone number'}>
                  <MessageCircle className="text-emerald-600" />Send on WhatsApp
                </Button>
                <Button variant="secondary" onClick={onNew}><Plus />New bill</Button>
              </div>
            </div>
            <div className="min-w-0">
              <Tabs value={view} onValueChange={(v) => setView(v as 'receipt' | 'a4')} className="mb-2">
                <TabsList className="w-full"><TabsTrigger value="receipt">Receipt</TabsTrigger><TabsTrigger value="a4">A4 invoice</TabsTrigger></TabsList>
              </Tabs>
              <div className="h-[420px] overflow-auto rounded-lg border bg-neutral-200 p-3 dark:bg-neutral-800">
                {view === 'receipt'
                  ? <Receipt sale={sale} className="mx-auto shadow-md" />
                  : <div className="h-[460px] w-[302px] overflow-hidden"><TaxInvoice sale={sale} className="origin-top-left scale-[0.38] shadow-md" /></div>}
              </div>
            </div>
          </div>
        )}
      </DialogContent>
      {sale && job && <PrintRoot thermal={job === 'receipt'}>{job === 'receipt' ? <Receipt sale={sale} /> : <TaxInvoice sale={sale} />}</PrintRoot>}
    </Dialog>
  )
}
