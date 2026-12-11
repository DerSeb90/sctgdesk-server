<script setup lang="ts">
import { computed } from 'vue'
import { Laptop, Monitor, Smartphone, Terminal, HelpCircle } from 'lucide-vue-next'
import type { Platform } from '../lib/format'

const props = defineProps<{ platform: Platform }>()
const icon = computed(
  () =>
    ({
      windows: Monitor,
      linux: Terminal,
      mac: Laptop,
      android: Smartphone,
      ios: Smartphone,
      unknown: HelpCircle,
    })[props.platform],
)
</script>

<template>
  <component :is="icon" class="size-4 text-muted shrink-0" />
</template>
