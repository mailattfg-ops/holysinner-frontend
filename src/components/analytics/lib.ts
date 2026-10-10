import {
  addDays, differenceInCalendarDays, format, startOfDay, startOfMonth, subDays, subMonths, addMonths,
} from 'date-fns'
import { saleNet } from '@/lib/store'
import type { Category, Channel, Customer, Product, Sale, SaleItem, Variant } from '@/lib/types'

export type RangeMode = 'daily' | 'weekly' | 'monthly' | 'custom'
export type ChannelFilter = 'all' | Channel

export interface Range { from: Date; to: Date; prevFrom: Date; prevTo: Date; hourly: boolean; days: number; label: string }

// [from, to) windows plus the equally long window just before (or yesterday / last month)
export function getRange(mode: RangeMode, custom: { from: string; to: string }, now = new Date()): Range {
  const today = startOfDay(now)
  if (mode === 'daily') return { from: today, to: addDays(today, 1), prevFrom: subDays(today, 1), prevTo: today, hourly: true, days: 1, label: 'vs yesterday' }
  if (mode === 'monthly') {
    const from = startOfMonth(now)
    return { from, to: addMonths(from, 1), prevFrom: subMonths(from, 1), prevTo: from, hourly: false, days: differenceInCalendarDays(now, from) + 1, label: 'vs last month' }
  }
  let from = subDays(today, 6), to = addDays(today, 1)
  if (mode === 'custom' && custom.from && custom.to) {
    from = startOfDay(new Date(custom.from)); to = addDays(startOfDay(new Date(custom.to)), 1)
    if (to <= from) to = addDays(from, 1)
  }
  const len = differenceInCalendarDays(to, from)
  return { from, to, prevFrom: subDays(from, len), prevTo: from, hourly: false, days: Math.min(len, differenceInCalendarDays(now, from) + 1), label: mode === 'weekly' ? 'vs previous 7 days' : `vs previous ${len} days` }
}

export const inWindow = (s: Sale, from: Date, to: Date, ch: ChannelFilter) => {
  const t = new Date(s.date).getTime()
  return t >= from.getTime() && t < to.getTime() && (ch === 'all' || s.channel === ch)
}

// Per-line view of sales: saleNet() split pro-rata by line value so line totals add back up to the sale.
export interface Line { sale: Sale; item: SaleItem; product?: Product; units: number; revenue: number; netRevenue: number; cogs: number }
export function lines(sales: Sale[], pmap: Map<string, Product>): Line[] {
  const out: Line[] = []
  for (const sale of sales) {
    const n = saleNet(sale)
    const kept = sale.items.reduce((t, i) => t + i.price * (i.qty - (i.returnedQty ?? 0)), 0) || 1
    for (const item of sale.items) {
      const units = item.qty - (item.returnedQty ?? 0)
      const share = (item.price * units) / kept
      out.push({ sale, item, product: pmap.get(item.productId), units, revenue: n.revenue * share, netRevenue: n.netRevenue * share, cogs: units * item.cost })
    }
  }
  return out
}

export function kpis(sales: Sale[]) {
  let revenue = 0, profit = 0, units = 0
  for (const s of sales) {
    const n = saleNet(s); revenue += n.revenue; profit += n.grossProfit
    for (const i of s.items) units += i.qty - (i.returnedQty ?? 0)
  }
  const bills = sales.length
  return { revenue, profit, bills, units, avgBill: bills ? revenue / bills : 0, ipb: bills ? units / bills : 0 }
}

export const delta = (a: number, b: number) => (b ? ((a - b) / b) * 100 : a ? 100 : 0)

export function trend(cur: Sale[], prev: Sale[], r: Range) {
  const n = r.hourly ? 24 : differenceInCalendarDays(r.to, r.from)
  const rows = Array.from({ length: n }, (_, i) => ({
    label: r.hourly ? format(new Date(2000, 0, 1, i), 'ha') : format(addDays(r.from, i), n > 14 ? 'd' : 'EEE d'),
    current: 0, previous: 0,
  }))
  const idx = (s: Sale, base: Date) => r.hourly ? new Date(s.date).getHours() : differenceInCalendarDays(new Date(s.date), base)
  for (const s of cur) { const i = idx(s, r.from); if (rows[i]) rows[i].current += saleNet(s).revenue }
  for (const s of prev) { const i = idx(s, r.prevFrom); if (rows[i]) rows[i].previous += saleNet(s).revenue }
  return r.hourly ? rows.slice(9, 23) : rows // ponytail: daily view shows shop hours 9a–10p; online orders outside that still count in KPIs
}

export const stockOf = (v: Variant, ch: ChannelFilter) => ch === 'store' ? v.stockOffline : ch === 'online' ? v.stockOnline : v.stockOffline + v.stockOnline

export function movers(ls: Line[], products: Product[], variants: Variant[], ch: ChannelFilter, days: number) {
  const units = new Map<string, number>()
  for (const l of ls) units.set(l.item.productId, (units.get(l.item.productId) ?? 0) + l.units)
  const stock = new Map<string, number>()
  for (const v of variants) stock.set(v.productId, (stock.get(v.productId) ?? 0) + stockOf(v, ch))
  return products.map((p) => {
    const u = units.get(p.id) ?? 0, st = stock.get(p.id) ?? 0
    const perDay = u / Math.max(1, days)
    return { product: p, units: u, stock: st, sellThrough: u + st ? (u / (u + st)) * 100 : 0, cover: perDay ? st / perDay : Infinity }
  }).sort((a, b) => b.units - a.units)
}

export const CATEGORIES: Category[] = ['Shirts', 'T-Shirts', 'Jeans', 'Trousers', 'Ethnic', 'Jackets', 'Sneakers', 'Formal Shoes', 'Sandals', 'Accessories']

export function byKey<K extends string>(ls: Line[], key: (l: Line) => K | undefined) {
  const m = new Map<K, { revenue: number; netRevenue: number; cogs: number; units: number }>()
  for (const l of ls) {
    const k = key(l); if (!k) continue
    const e = m.get(k) ?? { revenue: 0, netRevenue: 0, cogs: 0, units: 0 }
    e.revenue += l.revenue; e.netRevenue += l.netRevenue; e.cogs += l.cogs; e.units += l.units
    m.set(k, e)
  }
  return m
}
export const margin = (e?: { netRevenue: number; cogs: number }) => (e && e.netRevenue ? ((e.netRevenue - e.cogs) / e.netRevenue) * 100 : 0)

export const APPAREL_SIZES = ['S', 'M', 'L', 'XL', 'XXL']
export const SHOE_SIZES = ['UK 6', 'UK 7', 'UK 8', 'UK 9', 'UK 10']

// ---------- printing & CSV
export function printHtml(html: string) {
  // own throwaway node: never touch a React-managed #print-root (POS/Barcodes render their own)
  const root = document.createElement('div')
  root.id = 'print-root'
  root.innerHTML = html
  document.body.appendChild(root)
  window.print()
  root.remove()
}

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export interface Report { columns: string[]; rows: (string | number)[][] }

export function downloadCsv(name: string, r: Report) {
  const cell = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const csv = [r.columns, ...r.rows].map((row) => row.map(cell).join(',')).join('\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  a.download = `${name}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}

export function printReport(title: string, subtitle: string, r: Report) {
  printHtml(`<div style="font-family:system-ui;padding:24px;color:#000">
<h2 style="margin:0">${esc(title)}</h2><p style="margin:4px 0 16px;color:#555">${esc(subtitle)}</p>
<table style="border-collapse:collapse;font-size:12px;width:100%">
<thead><tr>${r.columns.map((c) => `<th style="text-align:left;border-bottom:2px solid #000;padding:4px 8px">${esc(c)}</th>`).join('')}</tr></thead>
<tbody>${r.rows.map((row) => `<tr>${row.map((c) => `<td style="border-bottom:1px solid #ddd;padding:4px 8px">${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`)
}

// ---------- reports: one builder, every report is {columns, rows}
export type ReportKey = 'daily' | 'weekly' | 'monthly' | 'items' | 'categories' | 'payments' | 'gst' | 'customers'

export interface ReportCtx { sales: Sale[]; products: Product[]; customers: Customer[]; range: Range; channel: ChannelFilter }

const r2 = (n: number) => Math.round(n * 100) / 100

export function buildReport(key: ReportKey, ctx: ReportCtx, now = new Date()): Report {
  const pmap = new Map(ctx.products.map((p) => [p.id, p]))
  const pick = (from: Date, to: Date) => ctx.sales.filter((s) => inWindow(s, from, to, ctx.channel))
  const today = startOfDay(now)
  const perDay = (from: Date, to: Date): Report => {
    const n = differenceInCalendarDays(to, from)
    const rows = Array.from({ length: n }, (_, i) => {
      const d = addDays(from, i), k = kpis(pick(d, addDays(d, 1)))
      return [format(d, 'dd MMM yyyy, EEE'), k.bills, k.units, r2(k.revenue), r2(k.profit), r2(k.avgBill)]
    })
    return { columns: ['Date', 'Bills', 'Units', 'Revenue (₹)', 'Gross profit (₹)', 'Avg bill (₹)'], rows }
  }
  const sales = pick(ctx.range.from, ctx.range.to)
  switch (key) {
    case 'daily':
      return {
        columns: ['Invoice', 'Time', 'Channel', 'Items', 'Discount (₹)', 'GST (₹)', 'Total (₹)', 'Payment'],
        rows: pick(today, addDays(today, 1)).map((s) => [s.invoiceNo, format(new Date(s.date), 'hh:mm a'), s.channel, s.items.reduce((t, i) => t + i.qty, 0), s.discount, s.taxTotal, r2(saleNet(s).revenue), s.payments.map((p) => p.mode).join('+')]),
      }
    case 'weekly': return perDay(subDays(today, 6), addDays(today, 1))
    case 'monthly': return perDay(startOfMonth(now), addDays(today, 1))
    case 'items': {
      const m = byKey(lines(sales, pmap), (l) => l.item.productId)
      return {
        columns: ['Product', 'Brand', 'Category', 'Units', 'Revenue (₹)', 'Margin %'],
        rows: [...m].sort((a, b) => b[1].revenue - a[1].revenue).map(([id, e]) => {
          const p = pmap.get(id)
          return [p?.name ?? id, p?.brand ?? '', p?.category ?? '', e.units, r2(e.revenue), r2(margin(e))]
        }),
      }
    }
    case 'categories': {
      const m = byKey(lines(sales, pmap), (l) => l.product?.category)
      return { columns: ['Category', 'Units', 'Revenue (₹)', 'COGS (₹)', 'Margin %'], rows: [...m].sort((a, b) => b[1].revenue - a[1].revenue).map(([c, e]) => [c, e.units, r2(e.revenue), r2(e.cogs), r2(margin(e))]) }
    }
    case 'payments': {
      const m = new Map<string, { n: number; amt: number }>()
      for (const s of sales) for (const p of s.payments) { const e = m.get(p.mode) ?? { n: 0, amt: 0 }; e.n++; e.amt += p.amount; m.set(p.mode, e) }
      const total = [...m.values()].reduce((t, e) => t + e.amt, 0) || 1
      return { columns: ['Mode', 'Transactions', 'Amount (₹)', 'Share %'], rows: [...m].map(([k, e]) => [k.toUpperCase(), e.n, r2(e.amt), r2((e.amt / total) * 100)]) }
    }
    case 'gst': {
      const m = new Map<string, { taxable: number; cgst: number; sgst: number; igst: number; units: number }>()
      for (const l of lines(sales, pmap)) {
        const k = `${l.product?.hsn ?? '—'}|${l.item.gstRate}`
        const e = m.get(k) ?? { taxable: 0, cgst: 0, sgst: 0, igst: 0, units: 0 }
        const tax = l.revenue - l.revenue / (1 + l.item.gstRate / 100)
        e.taxable += l.revenue - tax; e.units += l.units
        if (l.sale.interState) e.igst += tax; else { e.cgst += tax / 2; e.sgst += tax / 2 }
        m.set(k, e)
      }
      return {
        columns: ['HSN', 'GST %', 'Qty', 'Taxable (₹)', 'CGST (₹)', 'SGST (₹)', 'IGST (₹)', 'Total tax (₹)'],
        rows: [...m].sort().map(([k, e]) => { const [hsn, rate] = k.split('|'); return [hsn, rate, e.units, r2(e.taxable), r2(e.cgst), r2(e.sgst), r2(e.igst), r2(e.cgst + e.sgst + e.igst)] }),
      }
    }
    case 'customers': {
      const m = new Map<string, { bills: number; spend: number; last: string }>()
      for (const s of sales) {
        if (!s.customerId) continue
        const e = m.get(s.customerId) ?? { bills: 0, spend: 0, last: '' }
        e.bills++; e.spend += saleNet(s).revenue; if (s.date > e.last) e.last = s.date
        m.set(s.customerId, e)
      }
      const cmap = new Map(ctx.customers.map((c) => [c.id, c]))
      return {
        columns: ['Customer', 'Phone', 'City', 'Bills', 'Spend (₹)', 'Last visit', 'Points'],
        rows: [...m].sort((a, b) => b[1].spend - a[1].spend).map(([id, e]) => {
          const c = cmap.get(id)
          return [c?.name ?? id, c?.phone ?? '', c?.city ?? '', e.bills, r2(e.spend), format(new Date(e.last), 'dd MMM yyyy'), c?.loyaltyPoints ?? 0]
        }),
      }
    }
  }
}
