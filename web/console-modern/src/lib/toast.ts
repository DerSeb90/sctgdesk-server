import { reactive } from 'vue'

export type Toast = { id: number; text: string; kind: 'ok' | 'error' }

export const toasts = reactive<Toast[]>([])
let next = 1

export function toast(text: string, kind: Toast['kind'] = 'ok') {
  const id = next++
  toasts.push({ id, text, kind })
  setTimeout(() => dismiss(id), kind === 'error' ? 7000 : 3500)
}

export function dismiss(id: number) {
  const i = toasts.findIndex((t) => t.id === id)
  if (i >= 0) toasts.splice(i, 1)
}
