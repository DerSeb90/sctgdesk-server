<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, RouterView, useRoute, useRouter } from 'vue-router'
import { BookUser, History, LayoutGrid, LogOut, Menu, MonitorSmartphone, Users, UsersRound, X } from 'lucide-vue-next'
import { api, session, setSession } from './lib/api'
import ThemeSwitch from './components/ThemeSwitch.vue'
import ToastHost from './components/ToastHost.vue'

const route = useRoute()
const router = useRouter()
const open = ref(false)
watch(() => route.fullPath, () => (open.value = false))

const nav = computed(() =>
  [
    { to: '/', label: 'Übersicht', icon: LayoutGrid, show: true },
    { to: '/geraete', label: 'Geräte', icon: MonitorSmartphone, show: true },
    { to: '/adressbuecher', label: 'Adressbücher', icon: BookUser, show: true },
    { to: '/verbindungen', label: 'Verbindungen', icon: History, show: true },
    { to: '/benutzer', label: 'Benutzer', icon: Users, show: !!session.user?.admin },
    { to: '/gruppen', label: 'Gruppen', icon: UsersRound, show: !!session.user?.admin },
  ].filter((n) => n.show),
)

function active(to: string) {
  return to === '/' ? route.path === '/' : route.path.startsWith(to)
}

async function logout() {
  try {
    await api.login.logout({ id: '', uuid: '' })
  } catch {
    /* token may already be gone */
  }
  setSession('', null)
  router.push({ name: 'login' })
}
</script>

<template>
  <RouterView v-if="route.meta.public" />
  <div v-else class="min-h-dvh lg:grid lg:grid-cols-[15rem_1fr]">
    <!-- mobile top bar -->
    <header class="lg:hidden sticky top-0 z-30 flex items-center justify-between h-14 px-4 border-b border-line bg-panel/90 backdrop-blur">
      <span class="font-semibold">RustDesk Verwaltung</span>
      <button class="icon-btn" :aria-label="open ? 'Menü schließen' : 'Menü öffnen'" @click="open = !open">
        <component :is="open ? X : Menu" class="size-5" />
      </button>
    </header>

    <aside
      :class="[
        'fixed inset-y-0 left-0 z-40 w-60 flex flex-col border-r border-line bg-panel transition-transform lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0',
        open ? 'translate-x-0' : '-translate-x-full',
      ]"
    >
      <div class="px-5 pt-6 pb-8">
        <div class="flex items-center gap-2.5">
          <img src="/favicon.svg" alt="" class="size-7" />
          <div class="leading-tight">
            <div class="font-semibold">RustDesk</div>
            <div class="text-xs text-muted">Verwaltung</div>
          </div>
        </div>
      </div>
      <nav class="flex-1 px-3 space-y-0.5">
        <RouterLink
          v-for="n in nav"
          :key="n.to"
          :to="n.to"
          :class="[
            'relative flex items-center gap-3 rounded-lg px-3 h-9 text-sm transition-colors',
            active(n.to)
              ? 'bg-accent-soft text-accent font-medium before:absolute before:left-0 before:inset-y-2 before:w-0.5 before:rounded-full before:bg-accent'
              : 'text-muted hover:text-ink hover:bg-raised',
          ]"
        >
          <component :is="n.icon" class="size-4" />
          {{ n.label }}
        </RouterLink>
      </nav>
      <div class="p-3 border-t border-line space-y-3">
        <ThemeSwitch />
        <div class="flex items-center gap-3 px-2">
          <div class="size-8 rounded-full bg-raised border border-line grid place-items-center text-sm font-medium uppercase">
            {{ session.user?.name?.[0] }}
          </div>
          <div class="flex-1 min-w-0 leading-tight">
            <div class="text-sm font-medium truncate">{{ session.user?.name }}</div>
            <div class="text-xs text-muted">{{ session.user?.admin ? 'Administrator' : 'Benutzer' }}</div>
          </div>
          <button class="icon-btn" title="Abmelden" aria-label="Abmelden" @click="logout">
            <LogOut class="size-4" />
          </button>
        </div>
      </div>
    </aside>
    <div v-if="open" class="fixed inset-0 z-30 bg-black/40 lg:hidden" @click="open = false" />

    <main class="min-w-0 px-4 py-6 sm:px-8 sm:py-8">
      <RouterView />
    </main>
  </div>
  <ToastHost />
</template>
