import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Loader2, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ApiError, loadBootstrap, refreshSession, serverMode } from '@/lib/api'
import { useStore } from '@/lib/store'
import { LoginPage } from './LoginPage'

type Phase = 'checking' | 'signed-out' | 'unreachable' | 'ready'

// Server mode: restore the session from the refresh cookie, else show the PIN login; then fill the store from
// /bootstrap. The offline demo (VITE_DEMO=true) renders the app straight away.
export function SessionGate({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>(serverMode ? 'checking' : 'ready')
  const [problem, setProblem] = useState('')
  const hydrate = useStore((s) => s.hydrate)

  const enter = async () => {
    hydrate(await loadBootstrap())
    setPhase('ready')
  }

  // Only the server saying "no session" means signed out. Being offline or a server error leaves the cookie
  // valid, so offer a retry instead of the PIN page.
  const start = () => {
    setPhase('checking')
    refreshSession()
      .then((user) => (user ? enter() : setPhase('signed-out')))
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401) return setPhase('signed-out')
        setProblem(err instanceof ApiError ? err.message : 'Something went wrong while loading.')
        setPhase('unreachable')
      })
  }

  const started = useRef(false) // React's dev mode runs effects twice; load the ~2.5 MB bootstrap once
  useEffect(() => {
    if (!serverMode || started.current) return
    started.current = true
    start()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps -- runs once on load

  if (phase === 'ready') return children
  if (phase === 'signed-out') return <LoginPage onSignedIn={enter} />
  if (phase === 'unreachable') {
    return (
      <div className="grid min-h-dvh place-items-center px-4">
        <div role="alert" className="flex max-w-sm flex-col items-center gap-3 text-center">
          <WifiOff className="size-8 text-muted-foreground" />
          <h1 className="text-lg font-semibold">Can't reach the server</h1>
          <p className="text-sm text-muted-foreground">{problem} You're still signed in.</p>
          <Button onClick={start}>Try again</Button>
        </div>
      </div>
    )
  }
  return <div className="grid min-h-dvh place-items-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>
}
