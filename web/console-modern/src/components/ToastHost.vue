<script setup lang="ts">
import { CircleAlert, CircleCheck, X } from 'lucide-vue-next'
import { dismiss, toasts } from '../lib/toast'
</script>

<template>
  <div class="fixed bottom-4 right-4 left-4 sm:left-auto z-[60] flex flex-col items-end gap-2" aria-live="polite">
    <TransitionGroup
      enter-from-class="opacity-0 translate-y-2"
      enter-active-class="transition duration-200"
      leave-to-class="opacity-0"
      leave-active-class="transition duration-150"
    >
      <div
        v-for="t in toasts"
        :key="t.id"
        class="flex items-start gap-3 w-full sm:w-96 rounded-lg border border-line bg-panel px-4 py-3 shadow-lg text-sm"
      >
        <CircleCheck v-if="t.kind === 'ok'" class="size-4 mt-0.5 shrink-0 text-online" />
        <CircleAlert v-else class="size-4 mt-0.5 shrink-0 text-danger" />
        <span class="flex-1">{{ t.text }}</span>
        <button class="text-muted hover:text-ink cursor-pointer" aria-label="Schließen" @click="dismiss(t.id)">
          <X class="size-4" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
