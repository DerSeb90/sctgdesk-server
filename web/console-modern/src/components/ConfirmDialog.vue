<script setup lang="ts">
import { ref } from 'vue'
import UiDialog from './UiDialog.vue'

const props = defineProps<{ title: string; action: string; run: () => Promise<unknown> }>()
const emit = defineEmits<{ close: [] }>()
const busy = ref(false)

async function confirm() {
  busy.value = true
  try {
    await props.run()
    emit('close')
  } catch {
    /* toast already shown */
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <UiDialog :title="props.title" @close="emit('close')">
    <div class="text-sm text-muted leading-relaxed"><slot /></div>
    <template #actions>
      <button class="btn-quiet" @click="emit('close')">Abbrechen</button>
      <button class="btn-danger" :disabled="busy" @click="confirm">{{ props.action }}</button>
    </template>
  </UiDialog>
</template>
