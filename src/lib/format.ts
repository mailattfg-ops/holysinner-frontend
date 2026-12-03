import { format, formatDistanceToNowStrict } from 'date-fns'

const inrFmt = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 })
const inrFmt2 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const inr = (n: number, paise = false) => (paise ? inrFmt2 : inrFmt).format(n)
export const num = (n: number) => Math.round(n).toLocaleString('en-IN')
// Plain "₹1,23,456.5" for activity-feed lines, the same text the server audits (backend lib/format.ts).
export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`
// % change for a stat badge. No previous value means no badge (not "+100%"); a negative one (a loss) still compares.
export const pctDelta = (cur: number, prev: number) => (prev ? ((cur - prev) / Math.abs(prev)) * 100 : undefined)

// ₹ 1.2 L / ₹ 1.52 Cr — how Indian owners read big numbers
export function inrShort(n: number) {
  const a = Math.abs(n), sign = n < 0 ? '-' : ''
  if (a >= 1e7) return `${sign}₹${(a / 1e7).toFixed(2)} Cr`
  if (a >= 1e5) return `${sign}₹${(a / 1e5).toFixed(1)} L`
  if (a >= 1e3) return `${sign}₹${(a / 1e3).toFixed(1)}K`
  return `${sign}₹${Math.round(a)}`
}

export const fDate = (d: string | Date) => format(new Date(d), 'dd MMM yyyy')
export const fDateTime = (d: string | Date) => format(new Date(d), 'dd MMM, hh:mm a')
// A missing date (e.g. the demo-only Shopify sync time, in server mode) reads "never" instead of throwing and blanking the page.
export const fAgo = (d: string | Date) => (d && !isNaN(new Date(d).getTime()) ? formatDistanceToNowStrict(new Date(d), { addSuffix: true }) : 'never')
// Indian mobile numbers: "+91 98470 12345" / "098470 12345" → "9847012345" (same rule as the backend).
export const PHONE_RE = /^[6-9]\d{9}$/
// Staff login PIN: 4–6 digits (same rule as the backend).
export const PIN_RE = /^\d{4,6}$/
// Customer birthday, month and day only: "08-21" (same rule as the backend).
export const BDAY_RE = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
export const cleanPhone = (p: string) => p.replace(/\D/g, '').replace(/^(91|0)(?=\d{10}$)/, '')

export const initials = (name: string) => name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
