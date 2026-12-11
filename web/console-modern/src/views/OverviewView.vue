<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'
import { ExternalLink, RefreshCw } from 'lucide-vue-next'
import type { Peer } from '@api'
import { ALL, api, call, raw, session } from '../lib/api'
import { absolute, cleanIp, duration, groupId, isOnline, osLabel, parseUtc, platformName, platformOf, relative, type Platform } from '../lib/format'
import { useNow } from '../lib/now'
import DeviceId from '../components/DeviceId.vue'
import PageHeader from '../components/PageHeader.vue'
import PlatformIcon from '../components/PlatformIcon.vue'
import StatusDot from '../components/StatusDot.vue'

const now = useNow()
const router = useRouter()
const open = (id: string) => router.push({ name: 'devices', query: { id } })
const peers = ref<Peer[]>([])
const loading = ref(true)
const counts = ref({ users: 0, groups: 0, books: 0 })
const versions = ref({ server: '', client: '' })
type Conn = { guid: string; device_id: string | null; device_name: string | null; controller_name: string | null; user: string | null; ip: string | null; started_at: string | null; ended_at: string | null }
const recent = ref<Conn[]>([])
const connTotal = ref(0)

function span(c: Conn): string {
  const a = parseUtc(c.started_at)
  if (!a) return ''
  const b = parseUtc(c.ended_at)
  return duration((b ? b.getTime() : now.value) - a.getTime())
}


async function load() {
  loading.value = true
  try {
    const [p, v] = await Promise.all([
      call(api.peer.peers(), 'Geräte laden'),
      api.software.softwareVersion().then((r) => r.data).catch(() => ({ server: '', client: '' })),
    ])
    peers.value = p.data
    versions.value = { server: v.server ?? '', client: v.client ?? '' }
    raw<{ total: number; data: Conn[] }>('get', '/api/audit/conn?current=1&pageSize=6')
      .then((r) => {
        recent.value = r.data.data
        connTotal.value = r.data.total
      })
      .catch(() => (recent.value = []))
    const books = await api.ab.abShared().then((r) => r.data.total).catch(() => 0)
    counts.value.books = books + 1
    if (session.user?.admin) {
      const [u, g] = await Promise.all([
        api.user.users(1, ALL).then((r) => r.data.total).catch(() => 0),
        api.group.groups(1, ALL).then((r) => r.data.total).catch(() => 0),
      ])
      counts.value.users = u
      counts.value.groups = g
    }
  } finally {
    loading.value = false
  }
}
onMounted(load)

const sorted = computed(() =>
  [...peers.value].sort((a, b) => {
    const d = Number(isOnline(b, now.value)) - Number(isOnline(a, now.value))
    return d || (b.last_online ?? '').localeCompare(a.last_online ?? '')
  }),
)
const online = computed(() => peers.value.filter((p) => isOnline(p, now.value)).length)

const platforms = computed(() => {
  const m = new Map<Platform, number>()
  for (const p of peers.value) {
    const k = platformOf(p.info.os)
    m.set(k, (m.get(k) ?? 0) + 1)
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1])
})
const clientVersions = computed(() => {
  const m = new Map<string, number>()
  for (const p of peers.value) {
    const v = p.info.version ?? 'unbekannt'
    m.set(v, (m.get(v) ?? 0) + 1)
  }
  return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0], undefined, { numeric: true }))
})
const barColor: Record<Platform, string> = {
  windows: 'bg-accent',
  linux: 'bg-amber-500',
  mac: 'bg-zinc-400',
  android: 'bg-emerald-500',
  ios: 'bg-pink-500',
  unknown: 'bg-line',
}
</script>

<template>
  <div class="max-w-6xl">
    <PageHeader
      title="Übersicht"
      :sub="loading ? 'Lade …' : `${online} von ${peers.length} ${peers.length === 1 ? 'Gerät' : 'Geräten'} online`"
    >
      <button class="btn-quiet" :disabled="loading" @click="load">
        <RefreshCw :class="['size-4', loading && 'animate-spin']" /> Aktualisieren
      </button>
    </PageHeader>

    <section aria-label="Geräte" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <div
        v-for="p in sorted"
        :key="p.guid"
        :class="[
          'panel p-4 cursor-pointer transition-colors hover:border-accent/60 focus-within:border-accent/60',
          !isOnline(p, now) && 'opacity-75 hover:opacity-100',
        ]"
        @click="open(p.id)"
      >
        <div class="flex items-center justify-between text-xs text-muted">
          <span class="inline-flex items-center gap-2">
            <StatusDot :online="isOnline(p, now)" />
            {{ isOnline(p, now) ? 'Online' : relative(p.last_online, now) }}
          </span>
          <span class="inline-flex items-center gap-1.5">
            <PlatformIcon :platform="platformOf(p.info.os)" />
            v{{ p.info.version ?? '?' }}
            <a
              class="icon-btn size-7 -my-1 -mr-1.5 ml-1"
              :href="`rustdesk://connection/new/${p.id}`"
              title="Im RustDesk-Client verbinden"
              :aria-label="`Mit ${p.info.hostname ?? p.id} verbinden`"
              @click.stop
            >
              <ExternalLink class="size-3.5" />
            </a>
          </span>
        </div>
        <div class="mt-3"><DeviceId :id="p.id" size="lg" /></div>
        <RouterLink
          :to="{ name: 'devices', query: { id: p.id } }"
          class="mt-1 block font-medium truncate focus-visible:outline-none focus-visible:underline"
          @click.stop
        >
          {{ p.info.hostname ?? 'Unbenanntes Gerät' }}
        </RouterLink>
        <div class="text-sm text-muted truncate">
          {{ p.info.username ? `${p.info.username} auf ` : '' }}{{ osLabel(p.info.os) }}
        </div>
        <div v-if="p.info.cpu || p.info.memory" class="mt-3 pt-3 border-t border-line text-xs text-muted truncate" :title="p.info.cpu ?? ''">
          {{ [p.info.memory, (p.info.cpu ?? '').split(',')[0]].filter(Boolean).join(' · ') }}
        </div>
      </div>

      <div v-if="!loading && !peers.length" class="panel p-6 sm:col-span-2 xl:col-span-3 text-sm text-muted">
        Noch kein Gerät hat sich gemeldet. Ein Client erscheint hier, sobald er diesen Server als ID-Server
        nutzt und im Client unter Netzwerk ein API-Server eingetragen ist.
      </div>
    </section>

    <section v-if="recent.length" class="panel mt-8" aria-label="Letzte Verbindungen">
      <div class="flex items-center justify-between px-5 pt-4 pb-3">
        <h2 class="font-medium">Letzte Verbindungen</h2>
        <RouterLink to="/verbindungen" class="text-sm text-muted hover:text-accent">Alle {{ connTotal }} ansehen</RouterLink>
      </div>
      <ul class="text-sm">
        <li v-for="c in recent" :key="c.guid" class="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2.5 border-t border-line">
          <StatusDot :online="!c.ended_at" />
          <RouterLink
            v-if="c.device_id"
            :to="{ name: 'devices', query: { id: c.device_id } }"
            class="font-medium hover:text-accent min-w-36"
          >
            {{ c.device_name ?? groupId(c.device_id) }}
          </RouterLink>
          <span class="text-muted flex-1 min-w-32 truncate">
            {{ c.user ?? c.controller_name ? `von ${c.user ?? c.controller_name}` : cleanIp(c.ip) ? `von ${cleanIp(c.ip)}` : '' }}
          </span>
          <span :class="['tabular-nums', c.ended_at ? 'text-muted' : 'text-online']">{{ c.ended_at ? span(c) : `läuft · ${span(c)}` }}</span>
          <span class="text-muted w-32 text-right" :title="absolute(c.started_at)">{{ relative(c.started_at, now) }}</span>
        </li>
      </ul>
    </section>

    <div class="grid gap-3 mt-3 lg:grid-cols-[2fr_1fr]">
      <section class="panel p-5">
        <h2 class="font-medium">Plattformen</h2>
        <div class="flex h-2.5 mt-4 overflow-hidden rounded-full bg-raised" role="img" aria-label="Verteilung nach Plattform">
          <div
            v-for="[k, n] in platforms"
            :key="k"
            :class="barColor[k]"
            :style="{ width: `${(n / peers.length) * 100}%` }"
          />
        </div>
        <ul class="flex flex-wrap gap-x-6 gap-y-2 mt-4 text-sm">
          <li v-for="[k, n] in platforms" :key="k" class="inline-flex items-center gap-2">
            <span :class="['size-2.5 rounded-sm', barColor[k]]" />
            {{ platformName[k] }}
            <span class="text-muted tabular-nums">{{ n }}</span>
          </li>
        </ul>
        <h2 class="font-medium mt-6">RustDesk-Versionen</h2>
        <ul class="flex flex-wrap gap-2 mt-3">
          <li v-for="[v, n] in clientVersions" :key="v" class="chip h-7 px-2.5">
            <span class="font-mono">{{ v }}</span>
            <span class="text-muted tabular-nums">{{ n }} {{ n === 1 ? 'Gerät' : 'Geräte' }}</span>
          </li>
        </ul>
      </section>

      <section class="panel p-5 text-sm">
        <h2 class="font-medium mb-3">Server</h2>
        <dl class="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2">
          <dt class="text-muted">SCTGDesk</dt>
          <dd class="font-mono text-right">{{ versions.server || '–' }}</dd>
          <dt class="text-muted">SCTGDesk-Client</dt>
          <dd class="font-mono text-right">{{ versions.client || '–' }}</dd>
          <template v-if="session.user?.admin">
            <dt class="text-muted">Benutzer</dt>
            <dd class="text-right"><RouterLink to="/benutzer" class="hover:text-accent tabular-nums">{{ counts.users }}</RouterLink></dd>
            <dt class="text-muted">Gruppen</dt>
            <dd class="text-right"><RouterLink to="/gruppen" class="hover:text-accent tabular-nums">{{ counts.groups }}</RouterLink></dd>
          </template>
          <dt class="text-muted">Adressbücher</dt>
          <dd class="text-right"><RouterLink to="/adressbuecher" class="hover:text-accent tabular-nums">{{ counts.books }}</RouterLink></dd>
        </dl>
      </section>
    </div>
  </div>
</template>
