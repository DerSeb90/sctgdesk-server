import { api, call } from './api'

export type Book = { guid: string; name: string; note: string; rule: number; personal: boolean; owner: string }

/** Personal book first, then the shared books this user can see. rule: 1 read, 2 read/write, 3 full. */
export async function loadBooks(): Promise<Book[]> {
  const [personal, shared] = await Promise.all([
    call(api.ab.abPersonal(), 'Adressbuch laden'),
    call(api.ab.abShared(), 'Adressbücher laden'),
  ])
  return [
    { guid: personal.guid, name: 'Persönlich', note: '', rule: 3, personal: true, owner: '' },
    ...shared.data.map((b) => ({
      guid: b.guid,
      name: b.name,
      note: b.note ?? '',
      rule: b.rule,
      personal: false,
      owner: b.owner,
    })),
  ]
}
