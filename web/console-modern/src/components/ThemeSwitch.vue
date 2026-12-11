<script setup lang="ts">
import { Monitor, Moon, Sun } from 'lucide-vue-next'
import { theme, type Theme } from '../lib/theme'

withDefaults(defineProps<{ compact?: boolean }>(), { compact: false })

const options: { value: Theme; label: string; icon: unknown }[] = [
  { value: 'light', label: 'Hell', icon: Sun },
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'dark', label: 'Dunkel', icon: Moon },
]
</script>

<template>
  <div role="radiogroup" aria-label="Darstellung" :class="['grid grid-cols-3 gap-1 rounded-lg bg-raised p-1', compact && 'w-28']">
    <button
      v-for="o in options"
      :key="o.value"
      role="radio"
      :aria-checked="theme === o.value"
      :title="o.label"
      :class="[
        'flex items-center justify-center gap-1.5 h-7 rounded-md text-xs transition-colors cursor-pointer',
        theme === o.value ? 'bg-panel text-ink shadow-sm' : 'text-muted hover:text-ink',
      ]"
      @click="theme = o.value"
    >
      <component :is="o.icon" class="size-3.5" />
      <span :class="compact ? 'sr-only' : 'sr-only sm:not-sr-only'">{{ o.label }}</span>
    </button>
  </div>
</template>
