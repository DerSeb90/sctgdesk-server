<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ArrowDown, ArrowUp, BookPlus, ExternalLink, RefreshCw, Search, Trash2 } from 'lucide-vue-next'
import type { Peer } from '@api'
import { api, call, raw, session } from '../lib/api'
import { loadBooks, type Book } from '../lib/books'
import { absolute, cleanIp, isOnline, osLabel, platformOf, relative } from '../lib/format'
import { useNow } from '../lib/now'
import { toast } from '../lib/toast'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import DeviceId from '../components/DeviceId.vue'
import PageHeader from '../components/PageHeader.vue'
import PlatformIcon from '../components/PlatformIcon.vue'
import StatusDot from '../components/StatusDot.vue'
import UiDialog from '../components/UiDialog.vue'

const route = useRoute()
const router = useRouter()
const now = useNow()
const peers = ref<Peer[]>([])
const loading = ref(true)
const q = ref('')
const filter = ref<'all' | 'online' | 'offline'>('all')
type SortKey = 'seen' | 'name' | 'id'
const sort = ref<{ key: SortKey; desc: boolean }>({ key: 'seen', desc: true })
function sortBy(key: SortKey) {
  sort.value = sort.value.key === key ? { key, desc: !sort.value.desc } : { key, desc: key === 'seen' }
}
const sorters: Record<SortKey, (a: Peer, b: Peer) => number> = {
  seen: (a, b) => (a.last_online ?? '').localeCompare(b.last_online ?? ''),
  name: (a, b) => (a.info.hostname ?? '\uffff').localeCompare(b.info.hostname ?? '\uffff', 'de', { sensitivity: 'base' }),
  id: (a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }),
}

async function load() {
  loading.value = true
  try {
    peers.value = (await call(api.peer.peers(), 'Geräte laden')).data
  } finally {
    loading.value = false
  }
}
onMounted(load)

const rows = computed(() => {
  const needle = q.value.trim().toLowerCase().replace(/\s+/g, '')
  return [...peers.value]
    .filter((p) => {
      const on = isOnline(p, now.value)
      if (filter.value === 'online' && !on) return false
      if (filter.value === 'offline' && on) return false
      if (!needle) return true
      return [p.id, p.info.hostname, p.info.username, p.info.os, p.info.ip, p.info.version]
        .some((v) => (v ?? '').toLowerCase().replace(/\s+/g, '').includes(needle))
    })
    .sort((a, b) => sorters[sort.value.key](a, b) * (sort.value.desc ? -1 : 1))
})
const onlineCount = computed(() => peers.value.filter((p) => isOnline(p, now.value)).length)

// delete (administrators): address books and connection history keep their entries
const removing = ref<Peer | null>(null)
async function remove() {
  const p = removing.value
  if (!p) return
  await call(raw('delete', `/api/peers/${encodeURIComponent(p.id)}`), 'Gerät löschen')
  toast(`${p.info.hostname ?? p.id} gelöscht`)
  if (route.query.id === p.id) hide()
  await load()
}

const selected = computed(() => peers.value.find((p) => p.id === route.query.id) ?? null)
const show = (p: Peer) => router.replace({ query: { ...route.query, id: p.id } })
const hide = () => router.replace({ query: { ...route.query, id: undefined } })

// add to address book
const books = ref<Book[]>([])
const adding = ref(false)
const target = ref('')
const alias = ref('')
async function startAdd() {
  books.value = (await loadBooks()).filter((b) => b.rule >= 2)
  target.value = books.value[0]?.guid ?? ''
  alias.value = ''
  adding.value = true
}
async function add() {
  const p = selected.value
  if (!p || !target.value) return
  await call(
    api.ab.abPeerAdd(
      {
        id: p.id,
        alias: alias.value.trim() || null,
        hostname: p.info.hostname ?? null,
        username: p.info.username ?? null,
        platform: platformLabel(p),
        tags: [],
      },
      target.value,
    ),
    'Zum Adressbuch hinzufügen',
  )
  adding.value = false
  toast(`${p.info.hostname ?? p.id} zum Adressbuch hinzugefügt`)
}
/** RustDesk stores the platform as "Windows", "Linux", "Mac OS", "Android" */
function platformLabel(p: Peer) {
  return { windows: 'Windows', linux: 'Linux', mac: 'Mac OS', android: 'Android', ios: 'iOS', unknown: '' }[
    platformOf(p.info.os)
  ]
}

const tabs = [
  { v: 'all', label: 'Alle' },
  { v: 'online', label: 'Online' },
  { v: 'offline', label: 'Offline' },
] as const
</script>

<template>
  <div class="max-w-6xl">
    <PageHeader
      title="Geräte"
      :sub="loading && !peers.length ? 'Lade …' : `${peers.length} ${peers.length === 1 ? 'Gerät' : 'Geräte'}, ${onlineCount} online`"
    >
      <button class="btn-quiet" :disabled="loading" @click="load">
        <RefreshCw :class="['size-4', loading && 'animate-spin']" /> Aktualisieren
      </button>
    </PageHeader>

    <div class="flex flex-wrap items-center gap-3 mb-4">
      <label class="relative flex-1 min-w-56 max-w-md">
        <span class="sr-only">Geräte durchsuchen</span>
        <Search class="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted" />
        <input v-model="q" class="field pl-9" placeholder="ID, Name, Benutzer, IP …" />
      </label>
      <div class="flex rounded-lg border border-line bg-panel p-0.5" role="tablist">
        <button
          v-for="t in tabs"
          :key="t.v"
          role="tab"
          :aria-selected="filter === t.v"
          :class="[
            'px-3 h-8 rounded-md text-sm cursor-pointer transition-colors',
            filter === t.v ? 'bg-raised text-ink font-medium' : 'text-muted hover:text-ink',
          ]"
          @click="filter = t.v"
        >
          {{ t.label }}
        </button>
      </div>
    </div>

    <div class="panel overflow-x-auto">
      <table class="data-table">
        <thead>
          <tr>
            <th v-for="h in ([['id', 'ID'], ['name', 'Gerät']] as const)" :key="h[0]" :aria-sort="sort.key === h[0] ? (sort.desc ? 'descending' : 'ascending') : 'none'">
              <button class="inline-flex items-center gap-1 cursor-pointer hover:text-ink" @click="sortBy(h[0])">
                {{ h[1] }}
                <component :is="sort.desc ? ArrowDown : ArrowUp" v-if="sort.key === h[0]" class="size-3.5" />
              </button>
            </th>
            <th class="hidden md:table-cell">System</th>
            <th class="hidden lg:table-cell">IP</th>
            <th :aria-sort="sort.key === 'seen' ? (sort.desc ? 'descending' : 'ascending') : 'none'">
              <button class="inline-flex items-center gap-1 cursor-pointer hover:text-ink" @click="sortBy('seen')">
                Zuletzt gesehen
                <component :is="sort.desc ? ArrowDown : ArrowUp" v-if="sort.key === 'seen'" class="size-3.5" />
              </button>
            </th>
            <th class="w-0"><span class="sr-only">Aktionen</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in rows" :key="p.guid" class="cursor-pointer" @click="show(p)">
            <td class="whitespace-nowrap">
              <span class="inline-flex items-center gap-3">
                <StatusDot :online="isOnline(p, now)" />
                <DeviceId :id="p.id" />
              </span>
            </td>
            <td class="min-w-40">
              <button class="font-medium text-left hover:text-accent cursor-pointer" @click.stop="show(p)">
                {{ p.info.hostname ?? 'Unbenannt' }}
              </button>
              <div class="text-xs text-muted">{{ p.info.username ?? '–' }}</div>
            </td>
            <td class="hidden md:table-cell">
              <span class="inline-flex items-center gap-2">
                <PlatformIcon :platform="platformOf(p.info.os)" />
                <span class="truncate max-w-64">{{ osLabel(p.info.os) }}</span>
              </span>
              <div class="text-xs text-muted pl-6">RustDesk {{ p.info.version ?? '?' }}</div>
            </td>
            <td class="hidden lg:table-cell font-mono text-xs text-muted">{{ cleanIp(p.info.ip) }}</td>
            <td class="whitespace-nowrap text-muted" :title="absolute(p.last_online)">
              {{ isOnline(p, now) ? 'Jetzt' : relative(p.last_online, now) }}
            </td>
            <td class="whitespace-nowrap text-right">
              <a
                class="icon-btn"
                :href="`rustdesk://connection/new/${p.id}`"
                title="Im RustDesk-Client verbinden"
                :aria-label="`Mit ${p.info.hostname ?? p.id} verbinden`"
                @click.stop
              >
                <ExternalLink class="size-4" />
              </a>
              <button
                v-if="session.user?.admin"
                class="icon-btn hover:text-danger"
                title="Gerät löschen"
                :aria-label="`${p.info.hostname ?? p.id} löschen`"
                @click.stop="removing = p"
              >
                <Trash2 class="size-4" />
              </button>
            </td>
          </tr>
          <tr v-if="!loading && !rows.length">
            <td colspan="6" class="text-center text-muted py-10">
              {{ peers.length ? 'Kein Gerät passt zur Suche.' : 'Noch keine Geräte gemeldet.' }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <UiDialog v-if="selected && !adding" :title="selected.info.hostname ?? 'Gerät'" wide @close="hide">
      <div class="flex flex-wrap items-center justify-between gap-4 pb-4 mb-4 border-b border-line">
        <div>
          <DeviceId :id="selected.id" size="lg" />
          <div class="flex items-center gap-2 mt-1 text-sm text-muted">
            <StatusDot :online="isOnline(selected, now)" />
            {{ isOnline(selected, now) ? 'Online' : `Zuletzt ${relative(selected.last_online, now)}` }}
          </div>
        </div>
        <div class="flex gap-2">
          <a class="btn-quiet" :href="`rustdesk://connection/new/${selected.id}`">
            <ExternalLink class="size-4" /> Verbinden
          </a>
          <button class="btn-primary" @click="startAdd"><BookPlus class="size-4" /> Ins Adressbuch</button>
          <button v-if="session.user?.admin" class="icon-btn size-9 hover:text-danger" title="Gerät löschen" aria-label="Gerät löschen" @click="removing = selected">
            <Trash2 class="size-4" />
          </button>
        </div>
      </div>
      <dl class="grid sm:grid-cols-[9rem_1fr] gap-x-6 gap-y-2.5 text-sm">
        <dt class="text-muted">Benutzer</dt>
        <dd>{{ selected.info.username ?? '–' }}</dd>
        <dt class="text-muted">System</dt>
        <dd>{{ osLabel(selected.info.os) }}</dd>
        <dt class="text-muted">RustDesk</dt>
        <dd>{{ selected.info.version ?? '–' }}</dd>
        <dt class="text-muted">Prozessor</dt>
        <dd>{{ selected.info.cpu ?? '–' }}</dd>
        <dt class="text-muted">Arbeitsspeicher</dt>
        <dd>{{ selected.info.memory ?? '–' }}</dd>
        <dt class="text-muted">IP-Adresse</dt>
        <dd class="font-mono">{{ cleanIp(selected.info.ip) || '–' }}</dd>
        <dt class="text-muted">Zuletzt gesehen</dt>
        <dd>{{ absolute(selected.last_online) }}</dd>
        <dt class="text-muted">UUID</dt>
        <dd class="font-mono text-xs break-all text-muted">{{ selected.guid }}</dd>
      </dl>
    </UiDialog>

    <UiDialog v-if="selected && adding" title="Ins Adressbuch übernehmen" @close="adding = false">
      <form id="add-form" class="space-y-4" @submit.prevent="add">
        <div>
          <label class="label" for="book">Adressbuch</label>
          <select id="book" v-model="target" class="field" required>
            <option v-for="b in books" :key="b.guid" :value="b.guid">{{ b.name }}</option>
          </select>
          <p v-if="!books.length" class="text-sm text-muted mt-2">Kein Adressbuch mit Schreibrecht vorhanden.</p>
        </div>
        <div>
          <label class="label" for="alias">Anzeigename <span class="text-muted font-normal">(optional)</span></label>
          <input id="alias" v-model="alias" class="field" :placeholder="selected.info.hostname ?? ''" />
        </div>
      </form>
      <template #actions>
        <button class="btn-quiet" @click="adding = false">Abbrechen</button>
        <button class="btn-primary" form="add-form" :disabled="!target">Hinzufügen</button>
      </template>
    </UiDialog>

    <ConfirmDialog v-if="removing" title="Gerät löschen" action="Löschen" :run="remove" @close="removing = null">
      <strong class="text-ink">{{ removing.info.hostname ?? removing.id }}</strong> wird aus der Geräteliste entfernt.
      Einträge in Adressbüchern und der Verbindungsverlauf bleiben erhalten. Meldet sich der Client wieder beim
      Server, erscheint das Gerät erneut.
    </ConfirmDialog>
  </div>
</template>
