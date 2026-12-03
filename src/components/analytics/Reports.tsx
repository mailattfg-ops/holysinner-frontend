import { useState } from 'react'
import { motion } from 'motion/react'
import { CalendarDays, Download, Eye, FileSpreadsheet, IndianRupee, Layers, Printer, Receipt, Shirt, Users, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { stagger } from '@/components/common'
import { fDate } from '@/lib/format'
import { buildReport, printReport, type ReportCtx, type ReportKey } from './lib'
import { downloadCsv } from '@/lib/download'

const REPORTS: { key: ReportKey; title: string; desc: string; icon: typeof Receipt; period: 'fixed' | 'range' }[] = [
  { key: 'daily', title: 'Daily sales report', desc: "Every bill raised today with GST and payment mode — the end-of-day cash-up sheet.", icon: Receipt, period: 'fixed' },
  { key: 'weekly', title: 'Weekly sales report', desc: 'Day-wise bills, units, revenue and gross profit for the last 7 days.', icon: CalendarDays, period: 'fixed' },
  { key: 'monthly', title: 'Monthly sales report', desc: 'Day-wise summary for the current month — for the partners’ meeting.', icon: FileSpreadsheet, period: 'fixed' },
  { key: 'items', title: 'Item-wise sales', desc: 'Units, revenue and margin per product for the selected period.', icon: Shirt, period: 'range' },
  { key: 'categories', title: 'Category-wise sales', desc: 'Revenue, cost and margin by category for the selected period.', icon: Layers, period: 'range' },
  { key: 'payments', title: 'Payment mode summary', desc: 'Cash vs UPI vs card vs credit note — match against the drawer and bank.', icon: Wallet, period: 'range' },
  { key: 'gst', title: 'GST summary (HSN-wise)', desc: 'Taxable value, CGST/SGST/IGST by HSN and slab — ready for GSTR-1.', icon: IndianRupee, period: 'range' },
  { key: 'customers', title: 'Customer report', desc: 'Repeat buyers ranked by spend, with last visit and loyalty points.', icon: Users, period: 'range' },
]

export default function Reports({ ctx }: { ctx: ReportCtx }) {
  const [preview, setPreview] = useState<ReportKey | null>(null)
  const rangeLabel = `${fDate(ctx.range.from)} – ${fDate(new Date(ctx.range.to.getTime() - 1))}`
  const meta = REPORTS.find((r) => r.key === preview)
  const data = preview ? buildReport(preview, ctx) : null
  const sub = (r: (typeof REPORTS)[number]) => `${r.period === 'range' ? rangeLabel : 'Generated ' + fDate(new Date())} · ${ctx.channel === 'all' ? 'All channels' : ctx.channel === 'store' ? 'Store' : 'Online'}`

  const download = (r: (typeof REPORTS)[number]) => {
    const { columns, rows } = buildReport(r.key, ctx)
    downloadCsv(`holysinner-${r.key}-${new Date().toISOString().slice(0, 10)}.csv`, [columns, ...rows])
    toast.success(`${r.title} downloaded`)
  }

  return (
    <>
      <motion.div variants={stagger.container} initial="hidden" animate="show" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {REPORTS.map((r) => (
          <motion.div key={r.key} variants={stagger.item}>
            <Card className="chrome-border h-full py-4">
              <CardContent className="flex h-full flex-col gap-3 px-4">
                <div className="flex items-start gap-3">
                  <span className="chrome grid size-9 shrink-0 place-items-center rounded-lg shadow-sm"><r.icon className="size-4" /></span>
                  <div>
                    <p className="font-medium">{r.title}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">{r.desc}</p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">{sub(r)}</p>
                <div className="mt-auto flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => setPreview(r.key)}><Eye className="size-3.5" />Preview</Button>
                  <Button size="sm" onClick={() => download(r)}><Download className="size-3.5" />CSV</Button>
                  <Button size="sm" variant="ghost" onClick={() => printReport(r.title, sub(r), buildReport(r.key, ctx))}><Printer className="size-3.5" />Print</Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </motion.div>

      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="max-h-[85vh] overflow-hidden sm:max-w-3xl">
          {meta && data && (
            <>
              <DialogHeader>
                <DialogTitle>{meta.title}</DialogTitle>
                <DialogDescription>{sub(meta)} · {data.rows.length} rows</DialogDescription>
              </DialogHeader>
              <div className="max-h-[55vh] overflow-auto rounded-lg border">
                <Table>
                  <TableHeader><TableRow>{data.columns.map((c) => <TableHead key={c} className="whitespace-nowrap">{c}</TableHead>)}</TableRow></TableHeader>
                  <TableBody>
                    {data.rows.slice(0, 100).map((row, i) => (
                      <TableRow key={i}>{row.map((c, j) => <TableCell key={j} className={typeof c === 'number' ? 'text-right tabular' : 'whitespace-nowrap'}>{typeof c === 'number' ? c.toLocaleString('en-IN') : c}</TableCell>)}</TableRow>
                    ))}
                    {data.rows.length === 0 && <TableRow><TableCell colSpan={data.columns.length} className="py-8 text-center text-muted-foreground">No data for this period.</TableCell></TableRow>}
                  </TableBody>
                </Table>
              </div>
              {data.rows.length > 100 && <p className="text-xs text-muted-foreground">Showing first 100 rows — download CSV for all {data.rows.length}.</p>}
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => printReport(meta.title, sub(meta), data)}><Printer className="size-4" />Print</Button>
                <Button onClick={() => download(meta)}><Download className="size-4" />Download CSV</Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
