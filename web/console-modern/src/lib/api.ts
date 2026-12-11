// Thin layer over upstream's generated client (../console/src/api, alias @api).
// Session lives in sessionStorage: a reload keeps you logged in, closing the tab does not.
// Server tokens are in-memory only, so after a server restart every call answers 401
// and we drop back to the login page.
import axios, { AxiosError, type AxiosResponse } from 'axios'
import { reactive } from 'vue'
import {
  AddressBookApi,
  Configuration,
  GroupApi,
  LoginApi,
  PeerApi,
  SoftwareApi,
  UserApi,
  type UserInfo,
} from '@api'
import { toast } from './toast'

const KEY = 'sctgdesk.session'

export const session = reactive<{ token: string; user: UserInfo | null }>({ token: '', user: null })

try {
  const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
  if (saved?.token) Object.assign(session, saved)
} catch {
  /* storage blocked: start logged out */
}

export function setSession(token: string, user: UserInfo | null) {
  session.token = token
  session.user = user
  try {
    if (token) sessionStorage.setItem(KEY, JSON.stringify({ token, user }))
    else sessionStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}

let onUnauthorized: () => void = () => {}
export function handleUnauthorized(fn: () => void) {
  onUnauthorized = fn
}

const http = axios.create()
http.interceptors.response.use(undefined, (error: AxiosError) => {
  if (error.response?.status === 401 && session.token) {
    setSession('', null)
    toast('Sitzung abgelaufen, bitte neu anmelden.', 'error')
    onUnauthorized()
  }
  return Promise.reject(error)
})

const basePath = window.location.origin
const config = new Configuration({ basePath, accessToken: () => session.token })

export const api = {
  login: new LoginApi(config, basePath, http),
  user: new UserApi(config, basePath, http),
  group: new GroupApi(config, basePath, http),
  peer: new PeerApi(config, basePath, http),
  ab: new AddressBookApi(config, basePath, http),
  software: new SoftwareApi(config, basePath, http),
}

/** All rows in one page; the server takes u32 page sizes. */
export const ALL = 100000

/**
 * Await an API call, return its body. Shows a toast and rethrows on failure.
 * Many SCTGDesk endpoints answer 200 with {msg: "..."} where anything but "success" is an error.
 */
export async function call<T>(p: Promise<AxiosResponse<T>>, failure = 'Aktion fehlgeschlagen'): Promise<T> {
  try {
    const r = await p
    const msg = (r.data as { msg?: unknown } | null)?.msg
    if (typeof msg === 'string' && msg !== 'success') throw new Error(msg)
    return r.data
  } catch (e) {
    const err = e as AxiosError
    if (err.response?.status !== 401) {
      const detail = err.response ? `HTTP ${err.response.status}` : (err as Error).message
      toast(`${failure}: ${detail}`, 'error')
    }
    throw e
  }
}
