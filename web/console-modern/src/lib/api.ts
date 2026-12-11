// Thin layer over upstream's generated client (../console/src/api, alias @api).
// Session lives in localStorage: since sctg.3 the server keeps sessions in its database, so a
// login survives both a closed tab and a server restart. A 401 drops back to the login page.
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
  const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null')
  if (saved?.token) Object.assign(session, saved)
} catch {
  /* storage blocked: start logged out */
}

export function setSession(token: string, user: UserInfo | null) {
  session.token = token
  session.user = user
  try {
    if (token) localStorage.setItem(KEY, JSON.stringify({ token, user }))
    else localStorage.removeItem(KEY)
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

/**
 * Endpoints newer than upstream's generated client in this branch (connection history,
 * device delete, backup). Same axios instance, so the 401 handling applies.
 */
export function raw<T = unknown>(method: 'get' | 'put' | 'post' | 'delete', url: string, data?: unknown, blob = false) {
  return http.request<T>({
    method,
    url: basePath + url,
    data,
    responseType: blob ? 'blob' : 'json',
    headers: { Authorization: `Bearer ${session.token}` },
  })
}
