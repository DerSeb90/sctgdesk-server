import { ref, watch } from 'vue'

export type Theme = 'system' | 'light' | 'dark'

function read(): Theme {
  try {
    const t = localStorage.getItem('theme')
    if (t === 'light' || t === 'dark') return t
  } catch {
    /* ignore */
  }
  return 'system'
}

export const theme = ref<Theme>(read())
const media = matchMedia('(prefers-color-scheme: dark)')

function apply() {
  const dark = theme.value === 'dark' || (theme.value === 'system' && media.matches)
  document.documentElement.classList.toggle('dark', dark)
}

watch(theme, (t) => {
  try {
    if (t === 'system') localStorage.removeItem('theme')
    else localStorage.setItem('theme', t)
  } catch {
    /* ignore */
  }
  apply()
})
media.addEventListener('change', apply)
apply()
