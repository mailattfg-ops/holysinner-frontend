import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { startOfMonth } from 'date-fns'
import { Percent, Printer, ReceiptText, RotateCcw, Search, Ticket, Undo2 } from 'lucide-react'
import { EmptyState, PageHeader, StatCard, stagger } from '@/components/common'
import { PrintRoot, usePrint } from '@/components/pos/print'
import { CreditNoteSlip } from '@/components/pos/Receipt'
import { MODE_LABEL, ReturnDialog } from '@/components/pos/ReturnDialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { fDate, fDateTime, inr, inrShort } from '@/lib/format'
import { useStore } from '@/lib/store'
import type { CreditNote, ReturnEntry, Sale } from '@/lib/types'

const MODE_VARIANT: Record<ReturnEntry['mode'], 'default' | 'secondary' | 'outline'> = { refund: 'secondary', exchange: 'outline', 'credit-note': 'default' }

export default function ReturnsPage() {
  const sales = useStore((s) => s.sales)
  const returns = useStore((s) => s.returns)
  const creditNotes = useStore((s) => s.creditNotes)
  const customers = useStore((s) => s.customers)
  const users = useStore((s) => s.users)
  const [q, setQ] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [printCn, setPrintCn] = useState<CreditNote | null>(null)
  const [job, print] = usePrint<'cn'>()

  const cmap = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers])
  const smap = useMemo(() => new Map(sales.map((s) => [s.id, s])), [sales])
  const umap = useMemo(() => new Map(users.map((u) => [u.id, u])), [users])

  const bills = useMemo(() => {
    const store = sales.filter((s) => s.channel === 'store')
    const t = q.trim().toLowerCase()
    const digits = t.replace(/\D/g, '')
    const hit = (s: Sale) => s.invoiceNo.toLowerCase().includes(t)
      || (digits.length >= 4 && !!s.customerId && (cmap.get(s.customerId)?.phone.replace(/\D/g, '') ?? '').includes(digits))
      || (!!s.customerId && (cmap.get(s.customerId)?.name.toLowerCase().includes(t) ?? false))
    return (t ? store.filter(hit) : store).slice(-30).reverse()
  }, [sales, q, cmap])

  const stats = useMemo(() => {
    const from = startOfMonth(new Date()).toISOString()
    const monthReturns = returns.filter((r) => r.date >= from)
    const value = monthReturns.reduce((t, r) => t + r.amount, 0)
    const salesValue = sales.filter((s) => s.date >= from).reduce((t, s) => t + s.total, 0)
    return {
      count: monthReturns.length, value,
      rate: salesValue ? (value / salesValue) * 100 : 0,
      openCn: creditNotes.reduce((t, c) => t + c.balance, 0),
      openCnCount: creditNotes.filter((c) => c.balance > 0).length,
    }
  }, [returns, sales, creditNotes])

  const history = useMemo(() => [...returns].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40), [returns])
  const notes = useMemo(() => [...creditNotes].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 20), [creditNotes])
  const itemsLabel = (r: ReturnEntry) => {
    const sale = smap.get(r.saleId)
    const names = r.items.map((i) => sale?.items.find((x) => x.variantId === i.variantId)?.name ?? i.variantId)
    return `${r.items.reduce((t, i) => t + i.qty, 0)} pc · ${names[0]}${names.length > 1 ? ` +${names.length - 1}` : ''}`
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Returns & Exchange" description="Find the bill, pick the pieces, settle as refund, exchange or credit note. Stock goes back automatically." />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard index={0} label="Returns this month" value={stats.count} icon={RotateCcw} hint="bills with returns" />
        <StatCard index={1} label="Return value" value={stats.value} format={inrShort} icon={Undo2} hint="this month" />
        <StatCard index={2} label="Return rate" value={stats.rate} format={(n) => `${n.toFixed(1)}%`} icon={Percent} hint="of sales value" />
        <StatCard index={3} accent label="Open credit notes" value={stats.openCn} format={inrShort} icon={Ticket} hint={`${stats.openCnCount} notes with balance`} />
      </div>

      <Card className="chrome-border">
        <CardHeader className="gap-3 sm:flex sm:items-end sm:justify-between">
          <div>
            <CardTitle>Find bill</CardTitle>
            <CardDescription>{q ? `${bills.length} match${bills.length === 1 ? '' : 'es'}` : 'Last 30 store bills, newest first'}</CardDescription>
          </div>
          <div className="relative sm:w-80">
            <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Invoice no. or customer phone" className="pl-8" autoFocus />
          </div>
        </CardHeader>
        <CardContent>
          {!bills.length ? <EmptyState icon={ReceiptText} title="No bill found" hint="Check the invoice number on the receipt, or search by the customer's mobile." /> : (
            <motion.ul variants={stagger.container} initial="hidden" animate="show" key={q ? 'search' : 'recent'} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {bills.map((s) => {
                const c = s.customerId ? cmap.get(s.customerId) : undefined
                const pcs = s.items.reduce((t, i) => t + i.qty, 0)
                return (
                  <motion.li key={s.id} variants={stagger.item}>
                    <button onClick={() => setOpenId(s.id)} disabled={s.status === 'returned'}
                      className="flex w-full items-center gap-3 rounded-xl border bg-card p-3 text-left transition hover:border-primary/40 hover:shadow-sm disabled:opacity-55">
                      <span className="chrome grid size-9 shrink-0 place-items-center rounded-lg"><ReceiptText className="size-4" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="tabular block truncate text-sm font-semibold">{s.invoiceNo}</span>
                        <span className="block truncate text-xs text-muted-foreground">{c ? `${c.name} · ${c.phone}` : 'Walk-in'} · {fDateTime(s.date)}</span>
                      </span>
                      <span className="text-right">
                        <span className="tabular block text-sm font-semibold">{inr(s.total)}</span>
                        {s.status === 'paid'
                          ? <span className="text-xs text-muted-foreground">{pcs} pc</span>
                          : <Badge variant="outline" className="text-[10px]">{s.status === 'returned' ? 'Returned' : 'Part return'}</Badge>}
                      </span>
                    </button>
                  </motion.li>
                )
              })}
            </motion.ul>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardHeader><CardTitle>Return history</CardTitle><CardDescription>Latest {history.length} returns & exchanges</CardDescription></CardHeader>
          <CardContent>
            {!history.length ? <EmptyState icon={RotateCcw} title="No returns yet" /> : (
              <>
                <Table className="hidden md:table">
                  <TableHeader>
                    <TableRow><TableHead>Date</TableHead><TableHead>Invoice</TableHead><TableHead>Items</TableHead><TableHead>Mode</TableHead><TableHead className="text-right">Amount</TableHead><TableHead>Reason</TableHead><TableHead>By</TableHead></TableRow>
                  </TableHeader>
                  <TableBody>
                    {history.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="whitespace-nowrap text-muted-foreground">{fDate(r.date)}</TableCell>
                        <TableCell className="tabular font-medium">{smap.get(r.saleId)?.invoiceNo ?? '—'}</TableCell>
                        <TableCell className="max-w-48 truncate">{itemsLabel(r)}</TableCell>
                        <TableCell><Badge variant={MODE_VARIANT[r.mode]}>{MODE_LABEL[r.mode]}{r.creditNoteNo ? ` · ${r.creditNoteNo}` : ''}</Badge></TableCell>
                        <TableCell className="tabular text-right font-medium">{inr(r.amount)}</TableCell>
                        <TableCell className="text-muted-foreground">{r.reason}</TableCell>
                        <TableCell>{umap.get(r.userId)?.name.split(' ')[0] ?? '—'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <ul className="space-y-2 md:hidden">
                  {history.map((r) => (
                    <li key={r.id} className="rounded-xl border p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="tabular text-sm font-semibold">{smap.get(r.saleId)?.invoiceNo ?? '—'}</span>
                        <span className="tabular font-semibold">{inr(r.amount)}</span>
                      </div>
                      <div className="mt-0.5 truncate text-xs text-muted-foreground">{itemsLabel(r)}</div>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                        <Badge variant={MODE_VARIANT[r.mode]}>{MODE_LABEL[r.mode]}{r.creditNoteNo ? ` · ${r.creditNoteNo}` : ''}</Badge>
                        <span>{r.reason}</span><span>·</span><span>{fDate(r.date)}</span><span>·</span><span>{umap.get(r.userId)?.name.split(' ')[0]}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Credit notes</CardTitle><CardDescription>Redeemable at POS as payment</CardDescription></CardHeader>
          <CardContent>
            {!notes.length ? <EmptyState icon={Ticket} title="No credit notes" /> : (
              <ul className="divide-y">
                {notes.map((n) => {
                  const c = n.customerId ? cmap.get(n.customerId) : undefined
                  return (
                    <li key={n.no} className="flex items-center gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="tabular text-sm font-semibold">{n.no}</span>
                          {n.balance > 0 ? <Badge variant="secondary" className="text-[10px]">Open</Badge> : <Badge variant="outline" className="text-[10px] text-muted-foreground">Used</Badge>}
                        </div>
                        <div className="truncate text-xs text-muted-foreground">{c?.name ?? 'Walk-in'} · {fDate(n.date)}</div>
                      </div>
                      <div className="text-right text-sm">
                        <div className="tabular font-semibold">{inr(n.balance)}</div>
                        <div className="tabular text-xs text-muted-foreground">of {inr(n.amount)}</div>
                      </div>
                      <Button size="icon-sm" variant="ghost" aria-label={`Print ${n.no}`} onClick={() => { setPrintCn(n); print('cn') }}><Printer /></Button>
                    </li>
                  )
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <ReturnDialog sale={openId ? smap.get(openId) ?? null : null} onClose={() => setOpenId(null)} />
      {job && printCn && <PrintRoot thermal><CreditNoteSlip cn={printCn} /></PrintRoot>}
    </div>
  )
}
