import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { loadBootstrap, refreshSession, serverMode } from '@/lib/api'
import { useStore } from '@/lib/store'
import { LoginPage } from './LoginPage'

type Phase = 'checking' | 'signed-out' | 'ready'

// Server mode: restore the session from the refresh cookie, else show the PIN login; then fill the store from
// /bootstrap. The offline demo (VITE_DEMO=true) renders the app straight away.
export function SessionGate({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>(serverMode ? 'checking' : 'ready')
  const hydrate = useStore((s) => s.hydrate)

  const enter = async () => {
    hydrate(await loadBootstrap())
    setPhase('ready')
  }

  const started = useRef(false) // React's dev mode runs effects twice; load the ~2.5 MB bootstrap once
  useEffect(() => {
    if (!serverMode || started.current) return
    started.current = true
    refreshSession()
      .then((user) => (user ? enter() : setPhase('signed-out')))
      .catch((err: Error) => { toast.error(err.message); setPhase('signed-out') })
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- runs once on load

  if (phase === 'ready') return children
  if (phase === 'signed-out') return <LoginPage onSignedIn={enter} />
  return <div className="grid min-h-dvh place-items-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
}
