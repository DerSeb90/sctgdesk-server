import type { Peer } from '@api'

/** RustDesk shows IDs in groups of three from the right: 1 368 116 918 */
export function groupId(id: string | null | undefined): string {
  if (!id) return ''
  if (!/^\d+$/.test(id)) return id
  return id.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
}

/** SQLite current_timestamp is UTC without zone: "2026-11-09 10:04:51" */
export function parseUtc(s: string | null | undefined): Date | null {
  if (!s) return null
  const d = new Date(s.replace(' ', 'T') + 'Z')
  return isNaN(d.getTime()) ? null : d
}

/** The client sends a heartbeat every few seconds while it talks to this API server. */
export const ONLINE_MS = 2 * 60 * 1000

export function isOnline(p: Peer, now = Date.now()): boolean {
  const d = parseUtc(p.last_online)
  return !!d && now - d.getTime() < ONLINE_MS
}

const rtf = new Intl.RelativeTimeFormat('de', { numeric: 'auto' })
const dtf = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' })

export function relative(s: string | null | undefined, now = Date.now()): string {
  const d = parseUtc(s)
  if (!d) return 'nie'
  const sec = Math.round((d.getTime() - now) / 1000)
  const abs = Math.abs(sec)
  if (abs < 60) return 'gerade eben'
  if (abs < 3600) return rtf.format(Math.round(sec / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(sec / 3600), 'hour')
  if (abs < 86400 * 30) return rtf.format(Math.round(sec / 86400), 'day')
  return dtf.format(d)
}

export function absolute(s: string | null | undefined): string {
  const d = parseUtc(s)
  return d ? dtf.format(d) : '–'
}

export type Platform = 'windows' | 'linux' | 'mac' | 'android' | 'ios' | 'unknown'

/** info.os looks like "windows / Windows 11 Pro - 11 (26300)" */
export function platformOf(os: string | null | undefined): Platform {
  const s = (os ?? '').toLowerCase()
  if (s.startsWith('windows')) return 'windows'
  if (s.startsWith('linux')) return 'linux'
  if (s.startsWith('mac')) return 'mac'
  if (s.startsWith('android')) return 'android'
  if (s.startsWith('ios')) return 'ios'
  return 'unknown'
}

export function osLabel(os: string | null | undefined): string {
  if (!os) return 'Unbekannt'
  const [, rest] = os.split(' / ')
  return (rest ?? os).replace(/ - \d+ \((\d+)\)$/, ' (Build $1)')
}

export const platformName: Record<Platform, string> = {
  windows: 'Windows',
  linux: 'Linux',
  mac: 'macOS',
  android: 'Android',
  ios: 'iOS',
  unknown: 'Unbekannt',
}

export function cleanIp(ip: string | null | undefined): string {
  return (ip ?? '').replace(/^::ffff:/, '')
}

/** Tag colors are ARGB u32 as stored by the RustDesk client. */
export function tagHex(color: number): string {
  return '#' + ((color >>> 0) & 0xffffff).toString(16).padStart(6, '0')
}

export function hexToTag(hex: string): number {
  return (0xff000000 | parseInt(hex.slice(1), 16)) >>> 0
}

export const TAG_COLORS = ['#2f6bff', '#16a34a', '#d97706', '#dc2626', '#9333ea', '#0891b2', '#db2777', '#64748b']

export const RIGHTS: Record<number, string> = {
  1: 'Lesen',
  2: 'Lesen und schreiben',
  3: 'Vollzugriff',
}
