<script setup lang="ts">
// Connection history (server 1.1.16-sctg.4 and newer): who connected to which device, when, how long,
// with a free note per connection. Administrators can purge it.
import { computed, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import { Check, Pencil, RefreshCw, Search, Trash2, X } from 'lucide-vue-next'
import { call, raw, session } from '../lib/api'
import { CONN_TYPE, absolute, cleanIp, duration, groupId, parseUtc, relative } from '../lib/format'
import { useNow } from '../lib/now'
import { toast } from '../lib/toast'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import PageHeader from '../components/PageHeader.vue'
import StatusDot from '../components/StatusDot.vue'

type Conn = {
  guid: string
  device_id: string | null
  device_name: string | null
  controller_id: string | null
  controller_name: string | null
  user: string | null
  conn_type: number | null
  ip: string | null
  note: string | null
  started_at: string | null
  ended_at: string | null
}

const PAGE = 50
const now = useNow()
const rows = ref<Conn[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(true)
const q = ref('')
const picked = ref<Set<string>>(new Set())
const purge = ref<'picked' | 'all' | null>(null)

async function load(reset = true) {
  loading.value = true
  try {
    if (reset) page.value = 1
    const params = new URLSearchParams({ current: String(page.value), pageSize: String(PAGE) })
    if (q.value.trim()) params.set('q', q.value.trim())
    const r = await call(raw<{ total: number; data: Conn[] }>('get', `/api/audit/conn?${params}`), 'Verbindungen laden')
    total.value = r.total
    rows.value = reset ? r.data : [...rows.value, ...r.data]
    if (reset) picked.value = new Set()
  } finally {
    loading.value = false
  }
}
onMounted(() => load())

let typing: ReturnType<typeof setTimeout> | undefined
watch(q, () => {
  clearTimeout(typing)
  typing = setTimeout(() => load(), 300)
})

function more() {
  page.value += 1
  load(false)
}

const running = (c: Conn) => !c.ended_at
function span(c: Conn): string {
  const a = parseUtc(c.started_at)
  if (!a) return '–'
  const b = parseUtc(c.ended_at)
  return duration((b ? b.getTime() : now.value) - a.getTime())
}
const active = computed(() => rows.value.filter(running).length)

// note
const editing = ref('')
const draft = ref('')
function edit(c: Conn) {
  editing.value = c.guid
  draft.value = c.note ?? ''
}
async function save(c: Conn) {
  await call(raw('put', '/api/audit', { guid: c.guid, note: draft.value.trim() }), 'Notiz speichern')
  c.note = draft.value.trim()
  editing.value = ''
}

// purge
function toggle(guid: string) {
  const s = new Set(picked.value)
  if (s.has(guid)) s.delete(guid)
  else s.add(guid)
  picked.value = s
}
const allPicked = computed(() => rows.value.length > 0 && rows.value.every((c) => picked.value.has(c.guid)))
function toggleAll() {
  picked.value = allPicked.value ? new Set() : new Set(rows.value.map((c) => c.guid))
}
async function runPurge() {
  const all = purge.value === 'all'
  await call(raw('delete', '/api/audit/conn', all ? { all: true } : { guids: [...picked.value] }), 'Verlauf löschen')
  toast(all ? 'Verlauf geleert' : `${picked.value.size} Einträge gelöscht`)
  await load()
}
</script>

<template>
  <div class="max-w-6xl">
    <PageHeader
      title="Verbindungen"
      :sub="loading && !rows.length ? 'Lade …' : `${total} ${total === 1 ? 'Eintrag' : 'Einträge'}${active ? ` · ${active} laufen gerade` : ''}`"
    >
      <button v-if="session.user?.admin && picked.size" class="btn-danger" @click="purge = 'picked'">
        <Trash2 class="size-4" /> {{ picked.size }} löschen
      </button>
      <button v-if="session.user?.admin && total" class="btn-quiet" @click="purge = 'all'">
        <Trash2 class="size-4" /> Verlauf leeren
      </button>
      <button class="btn-quiet" :disabled="loading" @click="load()">
        <RefreshCw :class="['size-4', loading && 'animate-spin']" /> Aktualisieren
      </button>
    </PageHeader>

    <label class="relative block max-w-md mb-4">
      <span class="sr-only">Verbindungen durchsuchen</span>
      <Search class="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted" />
      <input v-model="q" class="field pl-9" placeholder="Gerät, ID, Benutzer, Notiz …" />
    </label>

    <div class="panel overflow-x-auto">
      <table class="data-table">
        <thead>
          <tr>
            <th v-if="session.user?.admin" class="w-10">
              <input type="checkbox" class="accent-(--c-accent)" :checked="allPicked" aria-label="Alle auswählen" @change="toggleAll" />
            </th>
            <th>Beginn</th>
            <th>Dauer</th>
            <th>Gerät</th>
            <th class="hidden md:table-cell">Von</th>
            <th class="hidden lg:table-cell">Art</th>
            <th>Notiz</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="c in rows" :key="c.guid">
            <td v-if="session.user?.admin">
              <input
                type="checkbox"
                class="accent-(--c-accent)"
                :checked="picked.has(c.guid)"
                :aria-label="`Eintrag vom ${absolute(c.started_at)} auswählen`"
                @change="toggle(c.guid)"
              />
            </td>
            <td class="whitespace-nowrap" :title="absolute(c.started_at)">{{ relative(c.started_at, now) }}</td>
            <td class="whitespace-nowrap">
              <span v-if="running(c)" class="inline-flex items-center gap-2 text-online">
                <StatusDot :online="true" /> läuft · {{ span(c) }}
              </span>
              <span v-else class="text-muted">{{ span(c) }}</span>
            </td>
            <td class="min-w-40">
              <RouterLink
                v-if="c.device_id"
                :to="{ name: 'devices', query: { id: c.device_id } }"
                class="font-medium hover:text-accent"
              >
                {{ c.device_name ?? groupId(c.device_id) }}
              </RouterLink>
              <span v-else class="text-muted">–</span>
              <div v-if="c.device_name && c.device_id" class="text-xs text-muted font-mono">{{ groupId(c.device_id) }}</div>
            </td>
            <td class="hidden md:table-cell">
              <template v-if="c.controller_id || c.user">
                <div>{{ c.user ?? c.controller_name ?? groupId(c.controller_id) }}</div>
                <div v-if="c.controller_id" class="text-xs text-muted font-mono">{{ groupId(c.controller_id) }}</div>
              </template>
              <span v-else class="text-xs text-muted font-mono">{{ cleanIp(c.ip) || '–' }}</span>
            </td>
            <td class="hidden lg:table-cell">
              <span class="chip">{{ CONN_TYPE[c.conn_type ?? 0] ?? `Typ ${c.conn_type}` }}</span>
            </td>
            <td class="min-w-48">
              <form v-if="editing === c.guid" class="flex items-center gap-1.5" @submit.prevent="save(c)">
                <input v-model="draft" v-focus class="field h-8" maxlength="200" aria-label="Notiz" @keydown.esc="editing = ''" />
                <button class="icon-btn text-online" title="Speichern" aria-label="Notiz speichern"><Check class="size-4" /></button>
                <button type="button" class="icon-btn" title="Abbrechen" aria-label="Abbrechen" @click="editing = ''">
                  <X class="size-4" />
                </button>
              </form>
              <button
                v-else
                class="group inline-flex items-center gap-2 text-left cursor-pointer hover:text-accent"
                :class="!c.note && 'text-muted'"
                @click="edit(c)"
              >
                {{ c.note || 'Notiz hinzufügen' }}
                <Pencil class="size-3.5 opacity-0 group-hover:opacity-60 group-focus-visible:opacity-60" />
              </button>
            </td>
          </tr>
          <tr v-if="!loading && !rows.length">
            <td :colspan="session.user?.admin ? 7 : 6" class="text-center text-muted py-10">
              {{ q ? 'Keine Verbindung passt zur Suche.' : 'Noch keine Verbindung aufgezeichnet.' }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <div v-if="rows.length < total" class="flex justify-center mt-4">
      <button class="btn-quiet" :disabled="loading" @click="more">Weitere laden ({{ total - rows.length }})</button>
    </div>

    <ConfirmDialog
      v-if="purge"
      :title="purge === 'all' ? 'Verlauf leeren' : 'Einträge löschen'"
      action="Löschen"
      :run="runPurge"
      @close="purge = null"
    >
      {{
        purge === 'all'
          ? `Alle ${total} Einträge des Verbindungsverlaufs werden gelöscht. Das lässt sich nicht rückgängig machen.`
          : `${picked.size} ausgewählte Einträge werden gelöscht. Das lässt sich nicht rückgängig machen.`
      }}
    </ConfirmDialog>
  </div>
</template>

<script lang="ts">
// focus the note field as soon as it appears
export default {
  directives: { focus: { mounted: (el: HTMLElement) => el.focus() } },
}
</script>
