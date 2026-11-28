// Talks to the Holysinner backend. That's the default; VITE_DEMO=true (`npm run dev:demo`) runs the offline demo instead.
// The access token lives only in memory; the refresh token is an httpOnly cookie the browser sends to /auth.
import type { SeedData } from './seed'
import type { User } from './types'

// GET /bootstrap: the store's slices the user's modules may read (others come back empty), plus who is logged in.
// Shopify stays client-side until the real integration (step 16).
export type Bootstrap = Omit<SeedData, 'shopify'> & { me: User; supplierDues: number }

export const serverMode = import.meta.env.VITE_DEMO !== 'true'
// /api: same origin (the Vite proxy in dev, or a rewrite on the host). Set VITE_API_URL to call a backend elsewhere.
const BASE = (import.meta.env.VITE_API_URL as string | undefined) || '/api'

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
  let res = await send(path, verb, body).catch(() => { throw new ApiError('offline', 'Cannot reach the server. Check the connection.', 0) })
  if (res.status === 401 && !path.startsWith('/auth/') && (await refreshSession())) res = await send(path, verb, body)
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new ApiError(data.error?.code ?? 'http', data.error?.message ?? 'Something went wrong. Please try again.', res.status)
  return data as T
}

const start = (s: Session) => { accessToken = s.accessToken; return s.user }

export const login = async (phone: string, pin: string) => start(await api<Session>('/auth/login', { body: { phone, pin } }))

// One refresh at a time, however many calls hit a 401 together. Resolves to null when there is no valid session.
export function refreshSession() {
  refreshing ??= api<Session>('/auth/refresh', { method: 'POST' }).then(start, () => null).finally(() => { refreshing = null })
  return refreshing
}

export const loadBootstrap = () => api<Bootstrap>('/bootstrap')

export async function logout() {
  await api('/auth/logout', { method: 'POST' }).catch(() => undefined) // signing out locally matters more than the server's answer
  accessToken = null
}
