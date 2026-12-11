<script setup lang="ts">
defineProps<{ online: boolean }>()
</script>

<template>
  <span class="relative inline-flex size-2.5 shrink-0" :aria-label="online ? 'online' : 'offline'">
    <span v-if="online" class="absolute inset-0 rounded-full bg-online opacity-40 animate-ping [animation-duration:2.5s]" />
    <span :class="['relative inline-flex size-2.5 rounded-full', online ? 'bg-online' : 'bg-muted/40']" />
  </span>
</template>
