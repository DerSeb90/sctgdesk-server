<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Pencil, Plus, Trash2 } from 'lucide-vue-next'
import type { Group, UserListResponse } from '@api'
import { ALL, api, call } from '../lib/api'
import { absolute } from '../lib/format'
import { toast } from '../lib/toast'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import PageHeader from '../components/PageHeader.vue'
import UiDialog from '../components/UiDialog.vue'

const groups = ref<Group[]>([])
const users = ref<UserListResponse[]>([])
const loading = ref(true)

async function load() {
  loading.value = true
  try {
    const [g, u] = await Promise.all([call(api.group.groups(1, ALL), 'Gruppen laden'), call(api.user.users(1, ALL), 'Benutzer laden')])
    groups.value = g.data
    users.value = u.data
  } finally {
    loading.value = false
  }
}
onMounted(load)

const members = computed(() => {
  const m = new Map<string, string[]>()
  for (const u of users.value) m.set(u.group_name, [...(m.get(u.group_name) ?? []), u.name])
  return m
})
const nameOf = (guid: string) => groups.value.find((g) => g.guid === guid)?.name ?? guid

const form = ref<{ guid: string; name: string; note: string } | null>(null)
const busy = ref(false)

async function save() {
  const f = form.value!
  busy.value = true
  try {
    // allowed_incomings/outgoings are part of the schema but the server ignores them so far
    if (f.guid) {
      await call(
        api.group.groupUpdate({ guid: f.guid, name: f.name.trim(), note: f.note, allowed_incomings: [], allowed_outgoings: [] }),
        'Gruppe speichern',
      )
    } else {
      await call(api.group.groupAdd({ name: f.name.trim(), note: f.note, allowed_incomings: [], allowed_outgoings: [] }), 'Gruppe anlegen')
    }
    toast(`Gruppe ${f.name} ${f.guid ? 'gespeichert' : 'angelegt'}`)
    form.value = null
    await load()
  } catch {
    /* toast shown */
  } finally {
    busy.value = false
  }
}

const removing = ref<Group | null>(null)
async function remove() {
  const g = removing.value!
  await call(api.group.groupDelete([], g.guid), 'Gruppe löschen')
  toast(`Gruppe ${g.name} gelöscht`)
  await load()
}
</script>

<template>
  <div class="max-w-6xl">
    <PageHeader title="Gruppen" sub="Benutzer gehören zu genau einer Gruppe; Regeln in Adressbüchern können ganze Gruppen berechtigen">
      <button class="btn-primary" @click="form = { guid: '', name: '', note: '' }"><Plus class="size-4" /> Gruppe anlegen</button>
    </PageHeader>

    <div class="grid gap-3 md:grid-cols-2">
      <article v-for="g in groups" :key="g.guid" class="panel p-5">
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h2 class="font-semibold">{{ g.name }}</h2>
            <p class="text-sm text-muted mt-0.5">{{ g.note || 'Keine Beschreibung' }}</p>
          </div>
          <div class="flex -mr-2 -mt-1">
            <button class="icon-btn" aria-label="Bearbeiten" title="Bearbeiten" @click="form = { guid: g.guid, name: g.name, note: g.note ?? '' }">
              <Pencil class="size-4" />
            </button>
            <button
              class="icon-btn hover:text-danger disabled:opacity-30 disabled:pointer-events-none"
              aria-label="Löschen"
              :title="members.get(g.name)?.length ? 'Gruppe hat noch Mitglieder' : 'Löschen'"
              :disabled="!!members.get(g.name)?.length"
              @click="removing = g"
            >
              <Trash2 class="size-4" />
            </button>
          </div>
        </div>
        <div class="mt-4 flex flex-wrap gap-1.5">
          <span v-for="m in members.get(g.name) ?? []" :key="m" class="chip">{{ m }}</span>
          <span v-if="!members.get(g.name)?.length" class="text-sm text-muted">Keine Mitglieder</span>
        </div>
        <div v-if="g.access_to.length || g.accessed_from.length" class="mt-4 text-xs text-muted space-y-1">
          <div v-if="g.access_to.length">Darf zugreifen auf: {{ g.access_to.map(nameOf).join(', ') }}</div>
          <div v-if="g.accessed_from.length">Zugriff von: {{ g.accessed_from.map(nameOf).join(', ') }}</div>
        </div>
        <div class="mt-4 pt-3 border-t border-line text-xs text-muted">Geändert {{ absolute(g.created_at) }}</div>
      </article>
    </div>

    <UiDialog v-if="form" :title="form.guid ? 'Gruppe bearbeiten' : 'Gruppe anlegen'" @close="form = null">
      <form id="group-form" class="space-y-4" @submit.prevent="save">
        <div>
          <label class="label" for="g-name">Name</label>
          <input id="g-name" v-model="form.name" class="field" required />
        </div>
        <div>
          <label class="label" for="g-note">Beschreibung</label>
          <input id="g-note" v-model="form.note" class="field" />
        </div>
      </form>
      <template #actions>
        <button class="btn-quiet" @click="form = null">Abbrechen</button>
        <button class="btn-primary" form="group-form" :disabled="busy">{{ form.guid ? 'Speichern' : 'Anlegen' }}</button>
      </template>
    </UiDialog>

    <ConfirmDialog v-if="removing" title="Gruppe löschen" action="Löschen" :run="remove" @close="removing = null">
      Die Gruppe <strong class="text-ink">{{ removing.name }}</strong> wird gelöscht. Regeln in Adressbüchern, die auf sie
      verweisen, greifen danach nicht mehr.
    </ConfirmDialog>
  </div>
</template>
