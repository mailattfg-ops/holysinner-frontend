import { useRef, useState } from 'react'

// One save at a time. The server accepts some writes twice (an expense, a stock move), so a second tap while the
// first is still on its way must be ignored. The ref stops even two taps in the same instant; `saving` is for
// disabling the button.
export function useSaving() {
  const busy = useRef(false)
  const [saving, setSaving] = useState(false)
  const guard = async (save: () => Promise<unknown> | unknown) => {
    if (busy.current) return
    busy.current = true
    setSaving(true)
    try {
      await save()
    } finally {
      busy.current = false
      setSaving(false)
    }
  }
  return [saving, guard] as const
}
