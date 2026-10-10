import { useSyncExternalStore } from 'react'

// Shared bits for purchases / trips / customers pages.
// ponytail: native <select> styled like Input — best on phones, no extra component.
export const selectCls =
  'h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm dark:bg-input/30 [&>option]:bg-popover'

const mq = typeof window !== 'undefined' ? window.matchMedia('(min-width: 768px)') : null
export function useIsDesktop() {
  return useSyncExternalStore(
    (cb) => { mq?.addEventListener('change', cb); return () => mq?.removeEventListener('change', cb) },
    () => mq?.matches ?? true,
  )
}

export const INDIAN_STATES = [
  'Andhra Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand',
  'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Odisha', 'Punjab', 'Rajasthan', 'Tamil Nadu', 'Telangana',
  'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
]

export const monthStart = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).getTime() }
export const todayInput = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)
// date input (yyyy-mm-dd) -> ISO at local noon so it doesn't slip a day across timezones
export const fromInput = (d: string) => new Date(`${d}T12:00:00`).toISOString()
