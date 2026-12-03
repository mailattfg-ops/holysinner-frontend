import { useState } from 'react'
import { KeyRound, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { login } from '@/lib/api'
import { cleanPhone, PHONE_RE, PIN_RE } from '@/lib/format'
import { SETTINGS } from '@/lib/seed'

// Phone + PIN sign-in. The server answers the same way for an unknown phone and a wrong PIN, and locks after 5 tries.
export function LoginPage({ onSignedIn }: { onSignedIn: () => Promise<void> }) {
  const [phone, setPhone] = useState('')
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const mobile = cleanPhone(phone)
    if (!PHONE_RE.test(mobile)) return toast.error('Enter your 10-digit mobile number')
    if (!PIN_RE.test(pin)) return toast.error('PIN is 4–6 digits')
    setBusy(true)
    try {
      await login(mobile, pin)
      await onSignedIn()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not sign in')
      setPin('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-muted/40 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">{SETTINGS.shopName}</CardTitle>
          <CardDescription>Sign in with your mobile number and PIN.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="grid gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor="phone">Mobile</Label>
              <Input id="phone" inputMode="numeric" autoComplete="username" placeholder="98470 12345" className="tabular"
                value={phone} onChange={(e) => setPhone(e.target.value)} autoFocus />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="pin">PIN</Label>
              <Input id="pin" type="password" inputMode="numeric" autoComplete="current-password" maxLength={6} className="tabular tracking-[0.4em]"
                value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
            </div>
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? <Loader2 className="animate-spin" /> : <KeyRound />}Sign in
            </Button>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}
