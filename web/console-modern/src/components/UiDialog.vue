<script setup lang="ts">
// Native <dialog>: focus trap, Escape and backdrop come for free.
import { onMounted, ref } from 'vue'
import { X } from 'lucide-vue-next'

const props = withDefaults(defineProps<{ title: string; wide?: boolean }>(), { wide: false })
const emit = defineEmits<{ close: [] }>()
const el = ref<HTMLDialogElement>()

onMounted(() => el.value?.showModal())

function onClick(e: MouseEvent) {
  if (e.target === el.value) emit('close')
}
</script>

<template>
  <dialog
    ref="el"
    :class="[
      'm-auto w-[calc(100%-2rem)] rounded-xl border border-line bg-panel text-ink p-0 shadow-2xl backdrop:bg-black/50 backdrop:backdrop-blur-[2px]',
      props.wide ? 'max-w-2xl' : 'max-w-md',
    ]"
    @cancel.prevent="emit('close')"
    @click="onClick"
  >
    <div class="flex items-center justify-between gap-4 px-5 pt-4 pb-3">
      <h2 class="text-base font-semibold">{{ props.title }}</h2>
      <button class="icon-btn -mr-2" aria-label="Schließen" @click="emit('close')">
        <X class="size-4" />
      </button>
    </div>
    <div class="px-5 pb-5">
      <slot />
    </div>
    <div v-if="$slots.actions" class="flex flex-wrap justify-end gap-2 px-5 py-3.5 border-t border-line bg-raised/50 rounded-b-xl">
      <slot name="actions" />
    </div>
  </dialog>
</template>
