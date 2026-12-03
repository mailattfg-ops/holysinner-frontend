import { useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import { Download } from 'lucide-react'
import { api, errorMessage, serverMode } from '@/lib/api'
import { gstReport, gstTables, type GstAmounts, type GstReport } from '@/lib/billing'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useStore } from '@/lib/store'
import { inr } from '@/lib/format'
import { inRange } from './money'
import { downloadCsv } from '@/lib/download'

type Range = { from: Date; to: Date }
type Loaded = { key: string; report?: GstReport; error?: string }

// Server mode asks the API, which has every till's bills (this screen's store only has those loaded at login).
// The demo runs the same shared gstReport on its local data.
function useGstReport(range: Range): Loaded | null {
  const sales = useStore((s) => s.sales)
  const returns = useStore((s) => s.returns)
  const products = useStore((s) => s.products)
  const key = `from=${range.from.toISOString()}&to=${range.to.toISOString()}`
  const local = useMemo(() => {
    if (serverMode) return null
    const byId = new Map(sales.map((s) => [s.id, s]))
    const hsn = new Map(products.map((p) => [p.id, p.hsn]))
    const returned = returns.filter((r) => inRange(r.date, range.from, range.to)).map((entry) => ({ entry, sale: byId.get(entry.saleId)! }))
    return { key, report: gstReport(sales.filter((s) => inRange(s.date, range.from, range.to)), returned, (id) => hsn.get(id) ?? '') }
  }, [sales, returns, products, range, key])
  const [remote, setRemote] = useState<Loaded | null>(null)
  useEffect(() => {
    if (!serverMode) return
    let current = true
    api<GstReport>(`/reports/gst?${key}`).then(
      (report) => current && setRemote({ key, report }),
      (e) => current && setRemote({ key, error: errorMessage(e) }),
    )
    return () => { current = false }
  }, [key])
  return local ?? (remote?.key === key ? remote : null)
}

const COLS = ['taxable', 'cgst', 'sgst', 'igst'] as const
const HEAD = { taxable: 'Taxable value', cgst: 'CGST', sgst: 'SGST', igst: 'IGST' }
const totalTax = (x: GstAmounts) => x.cgst + x.sgst + x.igst

export function GstTab({ range }: { range: Range }) {
  const loaded = useGstReport(range)
  const shopState = useStore((s) => s.settings.state)
  const r = loaded?.report
  const download = (table: 'hsn' | 'b2cs' | 'documents') => {
    const t = gstTables(r!, shopState)[table]
    const lastDay = new Date(range.to.getTime() - 1) // the range ends exclusively at midnight
    downloadCsv(`holysinner-gstr1-${table}-${format(range.from, 'yyyy-MM-dd')}-to-${format(lastDay, 'yyyy-MM-dd')}.csv`, [t.columns, ...t.rows])
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>GST summary · output tax (GSTR-1)</CardTitle>
        <CardDescription>
          As charged on the invoices, after offers, discounts and points. Intra-state ({shopState}) → CGST + SGST, inter-state online orders → IGST.
        </CardDescription>
        <CardAction className="flex flex-wrap justify-end gap-1.5">
          {(['hsn', 'b2cs', 'documents'] as const).map((t) => (
            <Button key={t} size="sm" variant="outline" disabled={!r} onClick={() => download(t)}>
              <Download className="size-3.5" />{{ hsn: 'HSN', b2cs: 'B2C', documents: 'Documents' }[t]}
            </Button>
          ))}
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        {!loaded && <p className="text-sm text-muted-foreground">Loading the GST report…</p>}
        {loaded?.error && <p className="text-sm text-destructive">GST report not loaded: {loaded.error}</p>}
        {r && <GstTables r={r} shopState={shopState} />}
        <p className="text-xs text-muted-foreground">
          Returns are subtracted in the month they happen, so a filed month never changes. Slabs: apparel & footwear ≤ ₹2,500/piece at 5%, above at 18%.
          Input tax credit on purchases is not netted here. Inter-state place of supply isn't recorded yet: online bills don't carry a ship-to state.
        </p>
      </CardContent>
    </Card>
  )
}

function GstTables({ r, shopState }: { r: GstReport; shopState: string }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[['Total output GST', totalTax(r.totals)], ['CGST', r.totals.cgst], ['SGST', r.totals.sgst], ['IGST', r.totals.igst]].map(([l, v], i) => (
          <div key={l} className={i ? 'rounded-xl border p-3' : 'rounded-xl bg-primary p-3 text-primary-foreground'}>
            <p className="text-[11px] uppercase tracking-wider opacity-75">{l}</p>
            <p className="tabular text-lg font-semibold">{inr(Number(v))}</p>
          </div>
        ))}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-sm">
          <thead><tr className="border-b text-left text-xs uppercase tracking-wider text-muted-foreground">
            <th className="py-2 font-medium">Supply</th><th className="py-2 font-medium">Slab</th>
            {COLS.map((c) => <th key={c} className="py-2 text-right font-medium">{HEAD[c]}</th>)}<th className="py-2 text-right font-medium">Total tax</th>
          </tr></thead>
          <tbody className="tabular">
            {r.b2cs.map((x) => (
              <tr key={`${x.supply}${x.rate}`} className="border-b">
                <td className="py-2.5">{x.supply} <span className="text-xs text-muted-foreground">· {x.supply === 'Intra-state' ? shopState : 'other states'}</span></td>
                <td className="py-2.5"><Badge variant={x.rate === 18 ? 'default' : 'secondary'}>{x.rate}%</Badge></td>
                {COLS.map((c) => <td key={c} className="py-2.5 text-right">{inr(x[c], c !== 'taxable')}</td>)}
                <td className="py-2.5 text-right font-medium">{inr(totalTax(x), true)}</td>
              </tr>
            ))}
            <tr className="font-semibold">
              <td className="py-2.5" colSpan={2}>Total</td>{COLS.map((c) => <td key={c} className="py-2.5 text-right">{inr(r.totals[c], c !== 'taxable')}</td>)}
              <td className="py-2.5 text-right">{inr(totalTax(r.totals), true)}</td>
            </tr>
          </tbody>
        </table>
      </div>
      {r.documents.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Documents issued: {r.documents.map((d) => `${d.first} – ${d.last} (${d.count})`).join(' · ')}
        </p>
      )}
    </>
  )
}
