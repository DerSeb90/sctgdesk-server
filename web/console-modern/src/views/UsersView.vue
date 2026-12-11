<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Pencil, Plus, Search, Trash2 } from 'lucide-vue-next'
import type { Group, UserListResponse } from '@api'
import { ALL, api, call, session } from '../lib/api'
import { toast } from '../lib/toast'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import PageHeader from '../components/PageHeader.vue'
import UiDialog from '../components/UiDialog.vue'

const users = ref<UserListResponse[]>([])
const groups = ref<Group[]>([])
const loading = ref(true)
const q = ref('')

async function load() {
  loading.value = true
  try {
    const [u, g] = await Promise.all([call(api.user.users(1, ALL), 'Benutzer laden'), call(api.group.groups(1, ALL), 'Gruppen laden')])
    users.value = u.data
    groups.value = g.data
  } finally {
    loading.value = false
  }
}
onMounted(load)

const rows = computed(() => {
  const n = q.value.trim().toLowerCase()
  return users.value.filter((u) => !n || [u.name, u.email, u.group_name, u.note].some((v) => (v ?? '').toLowerCase().includes(n)))
})

// create / edit
type Form = { guid: string; name: string; email: string; password: string; confirm: string; group: string; admin: boolean; note: string; active: boolean }
const form = ref<Form | null>(null)
const busy = ref(false)
const mismatch = ref(false)

function create() {
  form.value = { guid: '', name: '', email: '', password: '', confirm: '', group: groups.value[0]?.name ?? 'Default', admin: false, note: '', active: true }
}
function edit(u: UserListResponse) {
  form.value = {
    guid: u.guid,
    name: u.name,
    email: u.email,
    password: '',
    confirm: '',
    group: u.group_name,
    admin: u.is_admin,
    note: u.note ?? '',
    active: u.status === 1,
  }
}

async function save() {
  const f = form.value
  if (!f) return
  if (f.password !== f.confirm) {
    mismatch.value = true
    return
  }
  busy.value = true
  try {
    if (!f.guid) {
      await call(
        api.user.userAdd({
          name: f.name.trim(),
          email: f.email.trim(),
          password: f.password,
          'confirm-password': f.confirm,
          is_admin: f.admin,
          group_name: f.group,
        }),
        'Benutzer anlegen',
      )
      toast(`Benutzer ${f.name} angelegt`)
    } else {
      await call(
        api.user.userUpdate({
          uuid: f.guid,
          name: f.name.trim(),
          email: f.email.trim(),
          password: f.password || null,
          'confirm-password': f.password ? f.confirm : null,
          is_admin: f.admin,
          group_name: f.group,
          note: f.note,
          status: f.active ? 1 : 0,
        }),
        'Benutzer speichern',
      )
      toast(`Benutzer ${f.name} gespeichert`)
    }
    form.value = null
    await load()
  } catch {
    /* toast shown */
  } finally {
    busy.value = false
  }
}

async function toggle(u: UserListResponse) {
  const disable = u.status === 1
  await call(api.user.userEnable({ rows: [u.guid], disable }), disable ? 'Deaktivieren' : 'Aktivieren')
  toast(`${u.name} ${disable ? 'deaktiviert' : 'aktiviert'}`)
  await load()
}

const removing = ref<UserListResponse | null>(null)
async function remove() {
  const u = removing.value!
  await call(api.user.userDelete({ rows: [u.guid] }), 'Benutzer löschen')
  toast(`Benutzer ${u.name} gelöscht`)
  await load()
}

const isSelf = (u: UserListResponse) => u.name === session.user?.name
</script>

<template>
  <div class="max-w-6xl">
    <PageHeader title="Benutzer" sub="Konten für die Anmeldung im Client und in dieser Konsole">
      <button class="btn-primary" @click="create"><Plus class="size-4" /> Benutzer anlegen</button>
    </PageHeader>

    <label class="relative block max-w-md mb-4">
      <span class="sr-only">Benutzer durchsuchen</span>
      <Search class="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted" />
      <input v-model="q" class="field pl-9" placeholder="Name, E-Mail, Gruppe …" />
    </label>

    <div class="panel overflow-x-auto">
      <table class="data-table">
        <thead>
          <tr>
            <th>Name</th>
            <th class="hidden md:table-cell">Gruppe</th>
            <th>Status</th>
            <th class="w-0"><span class="sr-only">Aktionen</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="u in rows" :key="u.guid">
            <td>
              <div class="flex items-center gap-3">
                <div class="size-8 rounded-full bg-raised border border-line grid place-items-center text-sm font-medium uppercase shrink-0">
                  {{ u.name[0] }}
                </div>
                <div class="min-w-0">
                  <div class="font-medium flex items-center gap-2">
                    {{ u.name }}
                    <span v-if="u.is_admin" class="chip text-accent bg-accent-soft border-transparent">Admin</span>
                    <span v-if="isSelf(u)" class="text-xs text-muted">(du)</span>
                  </div>
                  <div class="text-xs text-muted truncate">{{ u.email || 'Keine E-Mail' }}</div>
                </div>
              </div>
            </td>
            <td class="hidden md:table-cell">{{ u.group_name }}</td>
            <td>
              <button
                :class="[
                  'inline-flex items-center gap-2 text-sm cursor-pointer disabled:cursor-default',
                  u.status === 1 ? 'text-ink' : 'text-muted',
                ]"
                :disabled="isSelf(u)"
                :title="isSelf(u) ? 'Eigenes Konto' : u.status === 1 ? 'Deaktivieren' : 'Aktivieren'"
                @click="toggle(u)"
              >
                <span
                  :class="[
                    'relative inline-flex h-5 w-9 rounded-full transition-colors',
                    u.status === 1 ? 'bg-online' : 'bg-line',
                  ]"
                >
                  <span
                    :class="[
                      'absolute top-0.5 size-4 rounded-full bg-white shadow transition-transform',
                      u.status === 1 ? 'translate-x-4.5' : 'translate-x-0.5',
                    ]"
                  />
                </span>
                {{ u.status === 1 ? 'Aktiv' : 'Deaktiviert' }}
              </button>
            </td>
            <td class="whitespace-nowrap text-right">
              <button class="icon-btn" title="Bearbeiten" aria-label="Bearbeiten" @click="edit(u)"><Pencil class="size-4" /></button>
              <button
                class="icon-btn hover:text-danger disabled:opacity-30 disabled:pointer-events-none"
                title="Löschen"
                aria-label="Löschen"
                :disabled="isSelf(u)"
                @click="removing = u"
              >
                <Trash2 class="size-4" />
              </button>
            </td>
          </tr>
          <tr v-if="!loading && !rows.length">
            <td colspan="4" class="text-center text-muted py-10">Kein Benutzer passt zur Suche.</td>
          </tr>
        </tbody>
      </table>
    </div>

    <UiDialog v-if="form" :title="form.guid ? `${form.name} bearbeiten` : 'Benutzer anlegen'" @close="form = null">
      <form id="user-form" class="space-y-4" @submit.prevent="save">
        <div>
          <label class="label" for="u-name">Benutzername</label>
          <input id="u-name" v-model="form.name" class="field" required autocomplete="off" />
        </div>
        <div>
          <label class="label" for="u-mail">E-Mail</label>
          <input id="u-mail" v-model="form.email" class="field" type="email" :required="!form.guid" autocomplete="off" />
        </div>
        <div>
          <label class="label" for="u-pw">
            {{ form.guid ? 'Neues Passwort' : 'Passwort' }}
            <span v-if="form.guid" class="text-muted font-normal">(leer lassen = unverändert)</span>
          </label>
          <input id="u-pw" v-model="form.password" class="field" type="password" :required="!form.guid" minlength="8" autocomplete="new-password" @input="mismatch = false" />
        </div>
        <div v-if="form.password">
          <label class="label" for="u-pw2">Passwort wiederholen</label>
          <input id="u-pw2" v-model="form.confirm" class="field" type="password" required autocomplete="new-password" @input="mismatch = false" />
          <p v-if="mismatch" class="text-sm text-danger mt-1.5" role="alert">Die Passwörter stimmen nicht überein.</p>
        </div>
        <div>
          <label class="label" for="u-group">Gruppe</label>
          <select id="u-group" v-model="form.group" class="field">
            <option v-for="g in groups" :key="g.guid" :value="g.name">{{ g.name }}</option>
          </select>
        </div>
        <div v-if="form.guid">
          <label class="label" for="u-note">Notiz</label>
          <input id="u-note" v-model="form.note" class="field" />
        </div>
        <label class="flex items-start gap-3 text-sm cursor-pointer">
          <input v-model="form.admin" type="checkbox" class="mt-0.5 size-4 accent-[var(--c-accent)]" />
          <span>
            <span class="font-medium">Administrator</span>
            <span class="block text-muted">Darf Benutzer, Gruppen und alle Adressbücher verwalten.</span>
          </span>
        </label>
      </form>
      <template #actions>
        <button class="btn-quiet" @click="form = null">Abbrechen</button>
        <button class="btn-primary" form="user-form" :disabled="busy">{{ form.guid ? 'Speichern' : 'Anlegen' }}</button>
      </template>
    </UiDialog>

    <ConfirmDialog v-if="removing" title="Benutzer löschen" action="Löschen" :run="remove" @close="removing = null">
      <strong class="text-ink">{{ removing.name }}</strong> wird gelöscht. Clients, die mit diesem Konto angemeldet sind,
      verlieren den Zugriff auf ihr Adressbuch.
    </ConfirmDialog>
  </div>
</template>
