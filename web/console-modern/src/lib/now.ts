import { onScopeDispose, ref } from 'vue'

/** A clock for relative times and the online check; ticks every 15 s. */
export function useNow() {
  const now = ref(Date.now())
  const t = setInterval(() => (now.value = Date.now()), 15000)
  onScopeDispose(() => clearInterval(t))
  return now
}
