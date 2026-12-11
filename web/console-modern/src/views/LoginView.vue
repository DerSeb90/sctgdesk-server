<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { AxiosError } from 'axios'
import { LoaderCircle } from 'lucide-vue-next'
import { api, setSession } from '../lib/api'
import ThemeSwitch from '../components/ThemeSwitch.vue'

const router = useRouter()
const route = useRoute()
const name = ref('')
const password = ref('')
const error = ref('')
const busy = ref(false)
const version = ref('')

onMounted(async () => {
  try {
    version.value = (await api.software.softwareVersion()).data.server ?? ''
  } catch {
    /* only cosmetic */
  }
})

async function login() {
  error.value = ''
  busy.value = true
  try {
    const { data } = await api.login.login({ username: name.value.trim(), password: password.value, id: '', uuid: '' })
    setSession(String(data.access_token), data.user)
    const next = typeof route.query.next === 'string' && route.query.next.startsWith('/') ? route.query.next : '/'
    router.replace(next)
  } catch (e) {
    const status = (e as AxiosError).response?.status
    error.value =
      status === 401 || status === 403 || status === 404
        ? 'Benutzername oder Passwort stimmt nicht.'
        : 'Server nicht erreichbar. Läuft NetBird?'
    password.value = ''
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="min-h-dvh grid place-items-center px-4 py-10">
    <div class="w-full max-w-sm">
      <div class="flex items-center gap-3 mb-8">
        <img src="/favicon.svg" alt="" class="size-10" />
        <div>
          <h1 class="text-xl font-semibold tracking-tight">RustDesk Verwaltung</h1>
          <p class="text-sm text-muted">Geräte, Benutzer und Adressbücher</p>
        </div>
      </div>

      <form class="panel p-6 space-y-4" @submit.prevent="login">
        <div>
          <label class="label" for="name">Benutzername</label>
          <input id="name" v-model="name" class="field" autocomplete="username" autofocus required />
        </div>
        <div>
          <label class="label" for="pw">Passwort</label>
          <input id="pw" v-model="password" class="field" type="password" autocomplete="current-password" required />
        </div>
        <p v-if="error" class="text-sm text-danger" role="alert">{{ error }}</p>
        <button class="btn-primary w-full h-10" :disabled="busy">
          <LoaderCircle v-if="busy" class="size-4 animate-spin" />
          Anmelden
        </button>
      </form>

      <div class="flex items-center justify-between mt-6 text-xs text-muted">
        <span>SCTGDesk {{ version }}</span>
        <ThemeSwitch compact />
      </div>
    </div>
  </div>
</template>
