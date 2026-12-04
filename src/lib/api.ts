// Talks to the Holysinner backend. That's the default; VITE_DEMO=true (`npm run dev:demo`) runs the offline demo instead.
// The access token lives only in memory; the refresh token is an httpOnly cookie the browser sends to /auth.
import type { SeedData } from './seed'
import type { User } from './types'

// GET /bootstrap: the store's slices the user's modules may read (others come back empty), plus who is logged in.
// No Shopify slice: the simulated Shopify panel is demo-only (step 16 dropped).
export type Bootstrap = Omit<SeedData, 'shopify'> & { me: User; supplierDues: number }

export const serverMode = import.meta.env.VITE_DEMO !== 'true'
// Always same origin: the Vite proxy in dev, the /api rewrite in vercel.json in production. The login cookie is
// first-party (SameSite=Lax), so an API on another site would lose the session.
const BASE = '/api'

export class ApiError extends Error {
  code: string
  status: number
  constructor(code: string, message: string, status: number) {
    super(message)
    this.code = code
    this.status = status
  }
}

// For toasts: the server's message is written to be shown; anything else gets a generic line.
export const errorMessage = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Please try again.')

interface Session { accessToken: string; user: User }
let accessToken: string | null = null
let sessionUserId: string | null = null // who this tab is working as
let refreshing: Promise<User | null> | null = null
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

const send = (path: string, method: string, body?: unknown) =>
  fetch(`${BASE}${path}`, {
    method,
    credentials: 'include', // the refresh cookie
    headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...(accessToken && { authorization: `Bearer ${accessToken}` }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

// Calls the API; an expired access token is refreshed once and the call retried. Errors carry the server's message.
export async function api<T>(path: string, { method, body }: { method?: string; body?: unknown } = {}): Promise<T> {
  const verb = method ?? (body === undefined ? 'GET' : 'POST')
  // A write whose connection drops may still have reached the server and been saved: say so, so nobody bills twice.
  // Reads and session calls save nothing, so a dropped connection there needs no warning.
  const offline = verb === 'GET' || path.startsWith('/auth/')
    ? 'Cannot reach the server. Check the connection.'
    : 'The connection dropped, so this may have been saved. Reload and check before trying again.'
  let res = await send(path, verb, body).catch(() => { throw new ApiError('offline', offline, 0) })
  if (res.status === 401 && !path.startsWith('/auth/')) {
    const before = sessionUserId
    const user = await refreshSession()
    // No session any more (PIN reset, deactivated, logged out elsewhere), or the browser's one login cookie now
    // belongs to someone else (they logged in on another tab): start this tab over, so nothing is saved under the
    // wrong person.
    if (!user || (before && user.id !== before)) {
      window.location.assign('/')
      throw new ApiError('session_changed', 'Your session changed. Reloading…', 401)
    }
    res = await send(path, verb, body)
  }
  const data = await res.json().catch(() => undefined)
  if (!res.ok) throw new ApiError(data?.error?.code ?? 'http', data?.error?.message ?? 'Something went wrong. Please try again.', res.status)
  // A 200 that isn't JSON is the app's own page, not the API (e.g. the /api rewrite is missing on the host).
  if (data === undefined) throw new ApiError('no_api', 'The server is not reachable at /api. Check the deployment.', res.status)
  return data as T
}

const start = (s: Session) => { accessToken = s.accessToken; sessionUserId = s.user.id; return s.user }

export const login = async (phone: string, pin: string) => start(await api<Session>('/auth/login', { body: { phone, pin } }))

// One refresh at a time, however many calls hit a 401 together. Resolves to null only when the server says there
// is no valid session (no cookie at all comes back as { user: null }, not a 401); a dropped connection rejects, so it isn't mistaken for being logged out.
// Two tabs refreshing at the same moment: the loser gets `refresh_raced` while the winner's new cookie lands, so it
// waits a moment and tries once more with that cookie instead of being logged out.
export function refreshSession() {
  const call = () => api<Session | { user: null }>('/auth/refresh', { method: 'POST' })
  refreshing ??= call()
    .catch(async (e) => { if (e instanceof ApiError && e.code === 'refresh_raced') { await sleep(400); return call() } throw e })
    .then((s) => ('accessToken' in s ? start(s) : null), (e) => { if (e instanceof ApiError && e.status === 401) return null; throw e })
    .finally(() => { refreshing = null })
  return refreshing
}

export const loadBootstrap = () => api<Bootstrap>('/bootstrap')

// Throws if the server didn't end the session: the cookie would still be valid, and a reload would sign
// the same person straight back in.
export async function logout() {
  await api('/auth/logout', { method: 'POST' })
  accessToken = null
}
