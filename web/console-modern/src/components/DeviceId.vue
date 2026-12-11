<script setup lang="ts">
// The RustDesk ID is what people read out on the phone: grouped, monospace, one click to copy.
import { ref } from 'vue'
import { Check, Copy } from 'lucide-vue-next'
import { groupId } from '../lib/format'
import { copyText } from '../lib/clipboard'

const props = withDefaults(defineProps<{ id: string; size?: 'sm' | 'lg' }>(), { size: 'sm' })
const copied = ref(false)

async function copy() {
  if (await copyText(props.id)) {
    copied.value = true
    setTimeout(() => (copied.value = false), 1500)
  }
}
</script>

<template>
  <button
    type="button"
    :title="copied ? 'Kopiert' : 'ID kopieren'"
    :class="[
      'group inline-flex items-center gap-2 font-mono tabular-nums rounded-md cursor-pointer hover:text-accent transition-colors',
      props.size === 'lg' ? 'text-2xl font-medium tracking-tight' : 'text-sm',
    ]"
    @click.stop="copy"
  >
    <span class="inline-flex gap-[0.35em]" :aria-label="props.id">
      <span v-for="(g, i) in groupId(props.id).split(' ')" :key="i">{{ g }}</span>
    </span>
    <Check v-if="copied" :class="props.size === 'lg' ? 'size-4' : 'size-3.5'" class="text-online" />
    <Copy v-else :class="props.size === 'lg' ? 'size-4' : 'size-3.5'" class="opacity-0 group-hover:opacity-60 group-focus-visible:opacity-60" />
  </button>
</template>
