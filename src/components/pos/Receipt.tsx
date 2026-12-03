import { useMemo } from 'react'
import { BarcodeSvg } from '@/components/common'
import { computeBill, pointsEarned, round2, splitTax } from '@/lib/billing'
import { fDate, fDateTime, inr } from '@/lib/format'
import { productMap, useStore } from '@/lib/store'
import type { CreditNote, PayMode, Sale } from '@/lib/types'
import { cn } from '@/lib/utils'

export const PAY_LABEL: Record<PayMode, string> = { cash: 'Cash', upi: 'UPI', card: 'Card', 'credit-note': 'Credit note' }

const money = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// Reconstruct the GST breakdown of a saved sale (offer + manual discount fold into one flat reduction — same pro-rata factor).
function saleTotals(sale: Sale) {
  return computeBill(sale.items, { manualDiscount: sale.discount, pointsRedeemed: sale.pointsRedeemed, interState: sale.interState })
}

function useSaleParties(sale: Sale) {
  const settings = useStore((s) => s.settings)
  const customers = useStore((s) => s.customers)
  const users = useStore((s) => s.users)
  const products = useStore((s) => s.products)
  return useMemo(() => ({
    settings,
    customer: customers.find((c) => c.id === sale.customerId),
    cashier: users.find((u) => u.id === sale.cashierId),
    pmap: productMap(products),
  }), [settings, customers, users, products, sale.customerId, sale.cashierId])
}

const Row = ({ l, r, bold }: { l: string; r: string; bold?: boolean }) => (
  <div className={cn('flex justify-between gap-2', bold && 'font-bold')}><span>{l}</span><span className="tabular">{r}</span></div>
)
const Dash = () => <div className="my-1.5 border-t border-dashed border-black/60" />

/** 80mm thermal receipt (~302px). Always paper-white: it's a print preview. */
export function Receipt({ sale, className }: { sale: Sale; className?: string }) {
  const { settings, customer, cashier } = useSaleParties(sale)
  const t = saleTotals(sale)
  const earned = sale.customerId ? pointsEarned(sale.total, settings.pointsPer100) : 0
  return (
    <div className={cn('w-[302px] bg-white p-3 font-mono text-[11px] leading-snug text-black', className)}>
      <div className="text-center">
        <div className="text-base font-black uppercase tracking-[0.2em]">{settings.shopName}</div>
        <div>{settings.tagline}</div>
        <div>{settings.address}</div>
        <div>Ph: {settings.phone}</div>
        <div>GSTIN: {settings.gstin}</div>
        <div className="mt-1 font-bold">TAX INVOICE</div>
      </div>
      <Dash />
      <Row l={`Bill: ${sale.invoiceNo}`} r={fDateTime(sale.date)} />
      <Row l={`Cashier: ${cashier?.name ?? '-'}`} r={sale.channel === 'store' ? 'Counter 1' : 'Online'} />
      {customer && <div>Customer: {customer.name} ({customer.phone})</div>}
      <Dash />
      <div className="flex font-bold"><span className="flex-1">Item</span><span className="w-8 text-right">Qty</span><span className="w-16 text-right">Amt</span></div>
      <Dash />
      {sale.items.map((i) => (
        <div key={i.variantId} className="mb-1">
          <div className="truncate">{i.name}</div>
          <div className="flex text-black/80">
            <span className="flex-1">{i.size}/{i.color} @{money(i.price)} · {i.gstRate}%</span>
            <span className="w-8 text-right">{i.qty}</span>
            <span className="tabular w-16 text-right">{money(i.price * i.qty)}</span>
          </div>
        </div>
      ))}
      <Dash />
      <Row l="Subtotal (incl. GST)" r={money(t.subtotal)} />
      {sale.discount > 0 && <Row l={`Discount${sale.offerCode ? ` (${sale.offerCode})` : ''}`} r={`-${money(sale.discount)}`} />}
      {sale.pointsRedeemed > 0 && <Row l="Points redeemed" r={`-${money(sale.pointsRedeemed)}`} />}
      {t.roundOff !== 0 && <Row l="Round off" r={money(t.roundOff)} />}
      <div className="my-1 border-y border-black py-1 text-sm"><Row l="TOTAL" r={`₹ ${money(sale.total)}`} bold /></div>
      <div className="font-bold">GST summary</div>
      {t.slabs.map((s) => (
        <div key={s.rate}>
          <Row l={`@${s.rate}% on ${money(s.taxable)}`} r={money(s.tax)} />
          {!sale.interState && <div className="pl-2 text-black/70">CGST {s.rate / 2}% {money(splitTax(s.tax).cgst)} · SGST {s.rate / 2}% {money(splitTax(s.tax).sgst)}</div>}
        </div>
      ))}
      <Row l={sale.interState ? 'IGST' : 'Total GST'} r={money(t.taxTotal)} />
      <Dash />
      {sale.payments.map((p, i) => <Row key={i} l={`Paid · ${PAY_LABEL[p.mode]}`} r={money(p.amount)} />)}
      {customer && (
        <>
          <Dash />
          <Row l="Points earned" r={`+${earned}`} />
          <Row l="Points balance" r={String(customer.loyaltyPoints)} />
        </>
      )}
      <Dash />
      <p className="text-center text-[10px]">{settings.receiptFooter}</p>
      <div className="mt-2 flex justify-center"><BarcodeSvg value={sale.invoiceNo} height={34} width={1.1} fontSize={10} /></div>
      <div className="mt-1 text-center font-bold">*** Thank you, visit again ***</div>
    </div>
  )
}

/** A4 GST tax invoice with HSN and CGST/SGST or IGST columns. */
export function TaxInvoice({ sale, className }: { sale: Sale; className?: string }) {
  const { settings, customer, cashier, pmap } = useSaleParties(sale)
  const t = saleTotals(sale)
  const factor = t.subtotal ? (t.subtotal - sale.discount - sale.pointsRedeemed) / t.subtotal : 0
  const rows = sale.items.map((i) => {
    const gross = i.price * i.qty * factor
    const taxable = gross / (1 + i.gstRate / 100)
    const tax = round2(gross - taxable)
    return { ...i, hsn: pmap.get(i.productId)?.hsn ?? '-', taxable, tax, ...splitTax(tax), gross }
  })
  const th = 'border border-black/40 px-1.5 py-1 text-left font-semibold'
  const td = 'border border-black/40 px-1.5 py-1 tabular'
  return (
    <div className={cn('w-[794px] bg-white p-10 font-sans text-[12px] text-black', className)}>
      <div className="flex items-start justify-between border-b-2 border-black pb-3">
        <div>
          <div className="text-2xl font-black uppercase tracking-[0.2em]">{settings.shopName}</div>
          <div>{settings.tagline}</div>
          <div>{settings.address}, {settings.state}</div>
          <div>Ph: {settings.phone} · GSTIN: <b>{settings.gstin}</b></div>
        </div>
        <div className="text-right">
          <div className="text-lg font-bold">TAX INVOICE</div>
          <div>Invoice: <b>{sale.invoiceNo}</b></div>
          <div>Date: {fDate(sale.date)}</div>
          <div>Place of supply: {sale.interState ? 'Outside Kerala' : 'Kerala (32)'}</div>
        </div>
      </div>
      <div className="my-3 grid grid-cols-2 gap-4">
        <div><div className="font-semibold">Billed to</div>{customer ? <>{customer.name}<br />{customer.phone}<br />{customer.city}</> : 'Walk-in customer'}</div>
        <div className="text-right"><div className="font-semibold">Cashier</div>{cashier?.name}</div>
      </div>
      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-black/5">
            <th className={th}>#</th><th className={th}>Item</th><th className={th}>HSN</th><th className={th}>Qty</th>
            <th className={th}>Rate</th><th className={th}>Taxable</th>
            {sale.interState
              ? <th className={th}>IGST</th>
              : <><th className={th}>CGST</th><th className={th}>SGST</th></>}
            <th className={th}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.variantId}>
              <td className={td}>{i + 1}</td>
              <td className={td}>{r.name}<div className="text-[10px] text-black/60">{r.size} · {r.color}</div></td>
              <td className={td}>{r.hsn}</td><td className={td}>{r.qty}</td><td className={td}>{money(r.price)}</td>
              <td className={td}>{money(r.taxable)}</td>
              {sale.interState
                ? <td className={td}>{money(r.tax)}<div className="text-[10px]">@{r.gstRate}%</div></td>
                : <>
                    <td className={td}>{money(r.cgst)}<div className="text-[10px]">@{r.gstRate / 2}%</div></td>
                    <td className={td}>{money(r.sgst)}<div className="text-[10px]">@{r.gstRate / 2}%</div></td>
                  </>}
              <td className={td}>{money(r.gross)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 flex justify-between gap-6">
        <div className="text-[11px]">
          <div className="font-semibold">Payment</div>
          {sale.payments.map((p, i) => <div key={i}>{PAY_LABEL[p.mode]}: {inr(p.amount)}</div>)}
          <p className="mt-4 max-w-xs text-black/70">{settings.receiptFooter}</p>
        </div>
        <div className="w-64 space-y-0.5">
          <Row l="Gross (incl. GST)" r={money(t.subtotal)} />
          {sale.discount > 0 && <Row l={`Discount${sale.offerCode ? ` (${sale.offerCode})` : ''}`} r={`-${money(sale.discount)}`} />}
          {sale.pointsRedeemed > 0 && <Row l="Loyalty points" r={`-${money(sale.pointsRedeemed)}`} />}
          <Row l="Taxable value" r={money(t.taxable)} />
          {sale.interState ? <Row l="IGST" r={money(t.igst)} /> : <><Row l="CGST" r={money(t.cgst)} /><Row l="SGST" r={money(t.sgst)} /></>}
          <Row l="Round off" r={money(t.roundOff)} />
          <div className="border-t-2 border-black pt-1 text-base"><Row l="Grand total" r={inr(sale.total)} bold /></div>
        </div>
      </div>
      <div className="mt-10 flex items-end justify-between">
        <BarcodeSvg value={sale.invoiceNo} height={36} width={1.2} fontSize={10} />
        <div className="text-center"><div className="h-10" /><div className="border-t border-black px-6 pt-1">Authorised signatory</div></div>
      </div>
    </div>
  )
}

/** Small 80mm credit note slip. */
export function CreditNoteSlip({ cn: note, invoiceNo, className }: { cn: CreditNote; invoiceNo?: string; className?: string }) {
  const settings = useStore((s) => s.settings)
  const customer = useStore((s) => s.customers.find((c) => c.id === note.customerId))
  return (
    <div className={cn('w-[302px] bg-white p-3 font-mono text-[11px] leading-snug text-black', className)}>
      <div className="text-center">
        <div className="text-base font-black uppercase tracking-[0.2em]">{settings.shopName}</div>
        <div>{settings.address}</div>
        <div>GSTIN: {settings.gstin}</div>
        <div className="mt-1 font-bold">CREDIT NOTE</div>
      </div>
      <Dash />
      <Row l="CN No" r={note.no} bold />
      <Row l="Date" r={fDate(note.date)} />
      {invoiceNo && <Row l="Against bill" r={invoiceNo} />}
      {customer && <Row l="Customer" r={customer.name} />}
      <Dash />
      <div className="py-1 text-center text-lg font-black">₹ {money(note.amount)}</div>
      <Row l="Balance" r={money(note.balance)} />
      <Dash />
      <p className="text-center text-[10px]">Redeemable against any purchase at {settings.shopName} within 90 days. Not encashable.</p>
      <div className="mt-2 flex justify-center"><BarcodeSvg value={note.no} height={30} width={1.3} fontSize={10} /></div>
    </div>
  )
}
