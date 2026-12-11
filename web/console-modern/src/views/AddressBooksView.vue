<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { BookUser, Pencil, Plus, Search, ShieldCheck, Tags, Trash2, Users } from 'lucide-vue-next'
import type { AbPeer, AbRule, AbTag, AbTagRenameRequest, Group, Peer, UserListResponse } from '@api'
import { ALL, api, call, session } from '../lib/api'
import { loadBooks, type Book } from '../lib/books'
import { hexToTag, isOnline, RIGHTS, TAG_COLORS, tagHex } from '../lib/format'
import { useNow } from '../lib/now'
import { toast } from '../lib/toast'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import DeviceId from '../components/DeviceId.vue'
import PageHeader from '../components/PageHeader.vue'
import StatusDot from '../components/StatusDot.vue'
import UiDialog from '../components/UiDialog.vue'

const route = useRoute()
const router = useRouter()
const now = useNow()
const admin = computed(() => !!session.user?.admin)

const books = ref<Book[]>([])
const known = ref<Peer[]>([])
const current = computed(() => books.value.find((b) => b.guid === route.params.ab) ?? books.value[0] ?? null)
const canWrite = computed(() => (current.value?.rule ?? 0) >= 2)

async function loadAll() {
  books.value = await loadBooks()
  known.value = (await api.peer.peers().catch(() => null))?.data.data ?? []
}

// peers and tags of the selected book
const peers = ref<AbPeer[]>([])
const tags = ref<AbTag[]>([])
const loading = ref(false)
async function loadBook() {
  const b = current.value
  if (!b) return
  loading.value = true
  try {
    const [p, t] = await Promise.all([call(api.ab.abPeers(1, ALL, b.guid), 'Einträge laden'), call(api.ab.abTags(b.guid), 'Tags laden')])
    peers.value = p.data
    tags.value = t
  } finally {
    loading.value = false
  }
}
onMounted(async () => {
  await loadAll()
  await loadBook()
})
watch(() => current.value?.guid, () => {
  tagFilter.value = ''
  q.value = ''
  loadBook()
})

const q = ref('')
const tagFilter = ref('')
const rows = computed(() => {
  const n = q.value.trim().toLowerCase().replace(/\s+/g, '')
  return peers.value.filter((p) => {
    if (tagFilter.value && !(p.tags ?? []).includes(tagFilter.value)) return false
    if (!n) return true
    return [p.id, p.alias, p.hostname, p.username, p.platform].some((v) => (v ?? '').toLowerCase().replace(/\s+/g, '').includes(n))
  })
})
const tagColor = (name: string) => tagHex(tags.value.find((t) => t.name === name)?.color ?? 0xff64748b)
const knownPeer = (id: string) => known.value.find((k) => k.id === id)
// the server does not return hostname/username for book entries; take them from the device list
const hostOf = (p: AbPeer) => p.hostname || knownPeer(p.id)?.info.hostname || ''

// add / edit entry
type EntryForm = { editing: boolean; id: string; alias: string; tags: string[]; original?: AbPeer }
const entry = ref<EntryForm | null>(null)
const busy = ref(false)
const suggestions = computed(() => known.value.filter((k) => !peers.value.some((p) => p.id === k.id)))

async function saveEntry() {
  const f = entry.value!
  const b = current.value!
  const id = f.id.replace(/\s+/g, '')
  const k = knownPeer(id)
  const body: AbPeer = {
    ...(f.original ?? {}),
    id,
    alias: f.alias.trim() || null,
    tags: f.tags,
    hostname: f.original?.hostname ?? k?.info.hostname ?? null,
    username: f.original?.username ?? k?.info.username ?? null,
  }
  busy.value = true
  try {
    if (f.editing) await call(api.ab.abPeerUpdate(body, b.guid), 'Eintrag speichern')
    else await call(api.ab.abPeerAdd(body, b.guid), 'Eintrag hinzufügen')
    toast(f.editing ? 'Eintrag gespeichert' : 'Eintrag hinzugefügt')
    entry.value = null
    await loadBook()
  } catch {
    /* toast shown */
  } finally {
    busy.value = false
  }
}
const removingPeer = ref<AbPeer | null>(null)
async function removePeer() {
  await call(api.ab.abPeerDelete([removingPeer.value!.id], current.value!.guid), 'Eintrag entfernen')
  toast('Eintrag entfernt')
  await loadBook()
}

// tags
const tagDialog = ref(false)
const newTag = ref({ name: '', color: TAG_COLORS[0] })
const renaming = ref<{ old: string; name: string } | null>(null)
async function addTag() {
  const name = newTag.value.name.trim()
  if (!name) return
  await call(api.ab.abTagAdd({ name, color: hexToTag(newTag.value.color) }, current.value!.guid), 'Tag anlegen')
  newTag.value = { name: '', color: TAG_COLORS[(tags.value.length + 1) % TAG_COLORS.length] }
  await loadBook()
}
async function recolor(t: AbTag, hex: string) {
  await call(api.ab.abTagUpdate({ name: t.name, color: hexToTag(hex) }, current.value!.guid), 'Farbe ändern')
  await loadBook()
}
async function rename() {
  const r = renaming.value
  if (!r) return // submit and blur both land here
  renaming.value = null
  const name = r.name.trim()
  if (name && name !== r.old) {
    // the generated client names the field `_new`, the server expects `new`
    const body = { old: r.old, new: name } as unknown as AbTagRenameRequest
    await call(api.ab.abTagRename(body, current.value!.guid), 'Tag umbenennen')
    if (tagFilter.value === r.old) tagFilter.value = name
    await loadBook()
  }
}
async function deleteTag(t: AbTag) {
  await call(api.ab.abTagDelete([t.name], current.value!.guid), 'Tag löschen')
  if (tagFilter.value === t.name) tagFilter.value = ''
  await loadBook()
}

// shared books (admin)
const bookForm = ref<{ guid: string; name: string; note: string } | null>(null)
async function saveBook() {
  const f = bookForm.value!
  busy.value = true
  try {
    if (f.guid) await call(api.ab.abSharedName({ guid: f.guid, name: f.name.trim(), note: f.note }), 'Adressbuch speichern')
    else await call(api.ab.abSharedAdd({ name: f.name.trim(), note: f.note }), 'Adressbuch anlegen')
    toast(f.guid ? 'Adressbuch gespeichert' : `Adressbuch ${f.name} angelegt`)
    bookForm.value = null
    await loadAll()
  } catch {
    /* toast shown */
  } finally {
    busy.value = false
  }
}
const removingBook = ref<Book | null>(null)
async function removeBook() {
  await call(api.ab.abSharedDelete([removingBook.value!.guid]), 'Adressbuch löschen')
  toast('Adressbuch gelöscht')
  await loadAll()
  router.replace({ name: 'books' })
}

// rules (admin)
const rulesOpen = ref(false)
const rules = ref<AbRule[]>([])
const users = ref<UserListResponse[]>([])
const groups = ref<Group[]>([])
const ruleForm = ref({ kind: 'group' as 'user' | 'group', target: '', rule: 1 })
async function openRules() {
  const [r, u, g] = await Promise.all([
    call(api.ab.abRules(1, ALL, current.value!.guid), 'Regeln laden'),
    call(api.user.users(1, ALL), 'Benutzer laden'),
    call(api.group.groups(1, ALL), 'Gruppen laden'),
  ])
  rules.value = r.data
  users.value = u.data
  groups.value = g.data
  ruleForm.value = { kind: 'group', target: groups.value[0]?.guid ?? '', rule: 1 }
  rulesOpen.value = true
}
async function addRule() {
  const f = ruleForm.value
  if (!f.target) return
  await call(
    api.ab.abRuleAdd({
      guid: current.value!.guid,
      user: f.kind === 'user' ? f.target : null,
      group: f.kind === 'group' ? f.target : null,
      rule: f.rule,
    }),
    'Regel anlegen',
  )
  rules.value = (await call(api.ab.abRules(1, ALL, current.value!.guid))).data
}
async function deleteRule(r: AbRule) {
  await call(api.ab.abRuleDelete({ guid: r.guid }), 'Regel löschen')
  rules.value = rules.value.filter((x) => x.guid !== r.guid)
}
watch(() => ruleForm.value.kind, (k) => {
  ruleForm.value.target = (k === 'user' ? users.value[0]?.guid : groups.value[0]?.guid) ?? ''
})
</script>

<template>
  <div class="max-w-6xl">
    <PageHeader title="Adressbücher" sub="Was die Clients unter Adressbuch anzeigen">
      <button v-if="admin" class="btn-quiet" @click="bookForm = { guid: '', name: '', note: '' }">
        <Plus class="size-4" /> Neues Adressbuch
      </button>
    </PageHeader>

    <div class="grid gap-6 lg:grid-cols-[14rem_1fr]">
      <nav aria-label="Adressbücher" class="flex lg:flex-col gap-1 overflow-x-auto -mx-1 px-1 pb-1">
        <button
          v-for="b in books"
          :key="b.guid"
          :class="[
            'flex items-center gap-2.5 rounded-lg px-3 h-10 text-sm text-left whitespace-nowrap cursor-pointer transition-colors',
            current?.guid === b.guid ? 'bg-panel border border-line font-medium' : 'text-muted hover:text-ink border border-transparent',
          ]"
          @click="router.replace({ name: 'books', params: { ab: b.guid } })"
        >
          <BookUser v-if="b.personal" class="size-4 shrink-0" />
          <Users v-else class="size-4 shrink-0" />
          <span class="truncate" :title="b.name">{{ b.name }}</span>
        </button>
      </nav>

      <section v-if="current" class="min-w-0">
        <div class="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <h2 class="text-lg font-semibold">{{ current.name }}</h2>
            <p class="text-sm text-muted">
              {{ current.personal ? 'Nur für dein Konto sichtbar' : current.note || `Geteilt, dein Recht: ${RIGHTS[current.rule] ?? 'keins'}` }}
            </p>
          </div>
          <div class="flex flex-wrap gap-2">
            <template v-if="admin && !current.personal">
              <button class="btn-quiet" @click="openRules"><ShieldCheck class="size-4" /> Freigaben</button>
              <button class="icon-btn" title="Umbenennen" aria-label="Umbenennen" @click="bookForm = { guid: current.guid, name: current.name, note: current.note }">
                <Pencil class="size-4" />
              </button>
              <button class="icon-btn hover:text-danger" title="Löschen" aria-label="Löschen" @click="removingBook = current">
                <Trash2 class="size-4" />
              </button>
            </template>
            <button v-if="canWrite" class="btn-quiet" @click="tagDialog = true"><Tags class="size-4" /> Tags</button>
            <button v-if="canWrite" class="btn-primary" @click="entry = { editing: false, id: '', alias: '', tags: [] }">
              <Plus class="size-4" /> Eintrag
            </button>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2 mb-4">
          <label class="relative flex-1 min-w-48 max-w-sm">
            <span class="sr-only">Einträge durchsuchen</span>
            <Search class="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted" />
            <input v-model="q" class="field pl-9" placeholder="Suchen …" />
          </label>
          <button
            v-for="t in tags"
            :key="t.name"
            :aria-pressed="tagFilter === t.name"
            :class="['chip cursor-pointer transition-colors', tagFilter === t.name ? 'border-accent bg-accent-soft' : 'hover:border-muted/50']"
            @click="tagFilter = tagFilter === t.name ? '' : t.name"
          >
            <span class="size-2 rounded-full" :style="{ background: tagHex(t.color) }" />{{ t.name }}
          </button>
        </div>

        <div class="panel overflow-x-auto">
          <table class="data-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th class="hidden md:table-cell">Tags</th>
                <th class="w-0"><span class="sr-only">Aktionen</span></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="p in rows" :key="p.id">
                <td class="whitespace-nowrap">
                  <span class="inline-flex items-center gap-3">
                    <StatusDot :online="!!knownPeer(p.id) && isOnline(knownPeer(p.id)!, now)" />
                    <DeviceId :id="p.id" />
                  </span>
                </td>
                <td class="min-w-40">
                  <div class="font-medium">{{ p.alias || hostOf(p) || '–' }}</div>
                  <div class="text-xs text-muted">
                    {{ [p.alias ? hostOf(p) : null, p.username ?? knownPeer(p.id)?.info.username, p.platform].filter(Boolean).join(', ') }}
                  </div>
                </td>
                <td class="hidden md:table-cell">
                  <div class="flex flex-wrap gap-1">
                    <span v-for="t in p.tags ?? []" :key="t" class="chip">
                      <span class="size-2 rounded-full" :style="{ background: tagColor(t) }" />{{ t }}
                    </span>
                  </div>
                </td>
                <td class="whitespace-nowrap text-right">
                  <template v-if="canWrite">
                    <button
                      class="icon-btn"
                      title="Bearbeiten"
                      aria-label="Bearbeiten"
                      @click="entry = { editing: true, id: p.id, alias: p.alias ?? '', tags: [...(p.tags ?? [])], original: p }"
                    >
                      <Pencil class="size-4" />
                    </button>
                    <button class="icon-btn hover:text-danger" title="Entfernen" aria-label="Entfernen" @click="removingPeer = p">
                      <Trash2 class="size-4" />
                    </button>
                  </template>
                </td>
              </tr>
              <tr v-if="!loading && !rows.length">
                <td colspan="4" class="text-center text-muted py-10">
                  <template v-if="peers.length">Kein Eintrag passt zur Suche.</template>
                  <template v-else-if="canWrite">
                    Leer. Füge Geräte über <strong class="text-ink font-medium">Eintrag</strong> hinzu oder direkt aus der Geräteliste.
                  </template>
                  <template v-else>Dieses Adressbuch ist leer.</template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <!-- entry -->
    <UiDialog v-if="entry" :title="entry.editing ? 'Eintrag bearbeiten' : 'Eintrag hinzufügen'" @close="entry = null">
      <form id="entry-form" class="space-y-4" @submit.prevent="saveEntry">
        <div>
          <label class="label" for="e-id">RustDesk-ID</label>
          <input
            id="e-id"
            v-model="entry.id"
            class="field font-mono"
            list="known-ids"
            inputmode="numeric"
            required
            :readonly="entry.editing"
            placeholder="123 456 789"
          />
          <datalist id="known-ids">
            <option v-for="k in suggestions" :key="k.id" :value="k.id">{{ k.info.hostname }}</option>
          </datalist>
        </div>
        <div>
          <label class="label" for="e-alias">Anzeigename <span class="text-muted font-normal">(optional)</span></label>
          <input id="e-alias" v-model="entry.alias" class="field" :placeholder="knownPeer(entry.id.replace(/\s+/g, ''))?.info.hostname ?? ''" />
        </div>
        <fieldset v-if="tags.length">
          <legend class="label">Tags</legend>
          <div class="flex flex-wrap gap-1.5">
            <label
              v-for="t in tags"
              :key="t.name"
              :class="['chip cursor-pointer', entry.tags.includes(t.name) ? 'border-accent bg-accent-soft' : '']"
            >
              <input v-model="entry.tags" type="checkbox" :value="t.name" class="sr-only" />
              <span class="size-2 rounded-full" :style="{ background: tagHex(t.color) }" />{{ t.name }}
            </label>
          </div>
        </fieldset>
      </form>
      <template #actions>
        <button class="btn-quiet" @click="entry = null">Abbrechen</button>
        <button class="btn-primary" form="entry-form" :disabled="busy">{{ entry.editing ? 'Speichern' : 'Hinzufügen' }}</button>
      </template>
    </UiDialog>

    <!-- tags -->
    <UiDialog v-if="tagDialog" title="Tags" @close="tagDialog = false">
      <ul class="divide-y divide-line -mt-1 mb-4">
        <li v-for="t in tags" :key="t.name" class="flex items-center gap-3 py-2.5">
          <div class="flex gap-1">
            <button
              v-for="c in TAG_COLORS"
              :key="c"
              :aria-label="`Farbe ${c}`"
              :class="['size-4 rounded-full cursor-pointer ring-offset-2 ring-offset-panel', tagHex(t.color) === c && 'ring-2 ring-ink/60']"
              :style="{ background: c }"
              @click="recolor(t, c)"
            />
          </div>
          <form v-if="renaming?.old === t.name" class="flex-1" @submit.prevent="rename">
            <input v-model="renaming.name" class="field h-8" autofocus @blur="rename" @keydown.escape.stop="renaming = null" />
          </form>
          <button v-else class="flex-1 text-left text-sm cursor-text" title="Umbenennen" @click="renaming = { old: t.name, name: t.name }">
            {{ t.name }}
          </button>
          <button class="icon-btn hover:text-danger" :aria-label="`${t.name} löschen`" @click="deleteTag(t)"><Trash2 class="size-4" /></button>
        </li>
        <li v-if="!tags.length" class="py-3 text-sm text-muted">Noch keine Tags in diesem Adressbuch.</li>
      </ul>
      <form class="flex gap-2" @submit.prevent="addTag">
        <input v-model="newTag.name" class="field" placeholder="Neuer Tag" aria-label="Neuer Tag" />
        <input v-model="newTag.color" type="color" aria-label="Farbe" class="h-10 w-12 rounded-lg border border-line bg-panel p-1 cursor-pointer" />
        <button class="btn-primary h-10" :disabled="!newTag.name.trim()">Anlegen</button>
      </form>
    </UiDialog>

    <!-- shared book -->
    <UiDialog v-if="bookForm" :title="bookForm.guid ? 'Adressbuch bearbeiten' : 'Neues geteiltes Adressbuch'" @close="bookForm = null">
      <form id="book-form" class="space-y-4" @submit.prevent="saveBook">
        <div>
          <label class="label" for="b-name">Name</label>
          <input id="b-name" v-model="bookForm.name" class="field" required />
        </div>
        <div>
          <label class="label" for="b-note">Beschreibung</label>
          <input id="b-note" v-model="bookForm.note" class="field" />
        </div>
        <p v-if="!bookForm.guid" class="text-sm text-muted">Wer es sehen darf, legst du danach unter Freigaben fest.</p>
      </form>
      <template #actions>
        <button class="btn-quiet" @click="bookForm = null">Abbrechen</button>
        <button class="btn-primary" form="book-form" :disabled="busy">{{ bookForm.guid ? 'Speichern' : 'Anlegen' }}</button>
      </template>
    </UiDialog>

    <!-- rules -->
    <UiDialog v-if="rulesOpen && current" :title="`Freigaben für ${current.name}`" wide @close="rulesOpen = false">
      <ul class="divide-y divide-line -mt-1 mb-5">
        <li v-for="r in rules" :key="r.guid" class="flex items-center gap-3 py-2.5 text-sm">
          <component :is="r.group ? Users : BookUser" class="size-4 text-muted shrink-0" />
          <span class="flex-1">
            <span class="font-medium">{{ r.group ?? r.user }}</span>
            <span class="text-muted"> {{ r.group ? '(Gruppe)' : '(Benutzer)' }}</span>
          </span>
          <span class="chip">{{ RIGHTS[r.rule] ?? r.rule }}</span>
          <button class="icon-btn hover:text-danger" aria-label="Freigabe entfernen" @click="deleteRule(r)"><Trash2 class="size-4" /></button>
        </li>
        <li v-if="!rules.length" class="py-3 text-sm text-muted">Nur Administratoren sehen dieses Adressbuch.</li>
      </ul>
      <form class="grid gap-2 sm:grid-cols-[8rem_1fr_11rem_auto]" @submit.prevent="addRule">
        <select v-model="ruleForm.kind" class="field" aria-label="Art">
          <option value="group">Gruppe</option>
          <option value="user">Benutzer</option>
        </select>
        <select v-model="ruleForm.target" class="field" aria-label="Für wen">
          <template v-if="ruleForm.kind === 'group'">
            <option v-for="g in groups" :key="g.guid" :value="g.guid">{{ g.name }}</option>
          </template>
          <template v-else>
            <option v-for="u in users" :key="u.guid" :value="u.guid">{{ u.name }}</option>
          </template>
        </select>
        <select v-model.number="ruleForm.rule" class="field" aria-label="Recht">
          <option v-for="(label, k) in RIGHTS" :key="k" :value="Number(k)">{{ label }}</option>
        </select>
        <button class="btn-primary h-10">Freigeben</button>
      </form>
    </UiDialog>

    <ConfirmDialog v-if="removingPeer" title="Eintrag entfernen" action="Entfernen" :run="removePeer" @close="removingPeer = null">
      <span class="font-mono text-ink">{{ removingPeer.id }}</span> wird aus {{ current?.name }} entfernt. Das Gerät selbst bleibt
      unberührt.
    </ConfirmDialog>
    <ConfirmDialog v-if="removingBook" title="Adressbuch löschen" action="Löschen" :run="removeBook" @close="removingBook = null">
      <strong class="text-ink">{{ removingBook.name }}</strong> wird mit allen Einträgen und Freigaben gelöscht.
    </ConfirmDialog>
  </div>
</template>
