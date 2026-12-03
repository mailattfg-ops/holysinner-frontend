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
let refreshing: Promise<User | null> | null = null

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
  const offline = verb === 'GET'
    ? 'Cannot reach the server. Check the connection.'
    : 'The connection dropped, so this may have been saved. Reload and check before trying again.'
  let res = await send(path, verb, body).catch(() => { throw new ApiError('offline', offline, 0) })
  if (res.status === 401 && !path.startsWith('/auth/')) {
    if (await refreshSession()) res = await send(path, verb, body)
    else window.location.assign('/') // the session is over (PIN reset, deactivated, logged out elsewhere): back to the login
  }
  const data = await res.json().catch(() => undefined)
  if (!res.ok) throw new ApiError(data?.error?.code ?? 'http', data?.error?.message ?? 'Something went wrong. Please try again.', res.status)
  // A 200 that isn't JSON is the app's own page, not the API (e.g. the /api rewrite is missing on the host).
  if (data === undefined) throw new ApiError('no_api', 'The server is not reachable at /api. Check the deployment.', res.status)
  return data as T
}

const start = (s: Session) => { accessToken = s.accessToken; return s.user }

export const login = async (phone: string, pin: string) => start(await api<Session>('/auth/login', { body: { phone, pin } }))

// One refresh at a time, however many calls hit a 401 together. Resolves to null only when the server says there
// is no valid session; a dropped connection rejects, so it isn't mistaken for being logged out.
export function refreshSession() {
  refreshing ??= api<Session>('/auth/refresh', { method: 'POST' })
    .then(start, (e) => { if (e instanceof ApiError && e.status === 401) return null; throw e })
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
