<script setup lang="ts">
import { useViewerStore } from '../stores/viewerStore'

useViewerStore().clearContent()
</script>

<template>
  <div class="flex-1 flex items-center justify-center text-center">
    <div>
      <h1 class="text-lg font-semibold text-gray-800 mb-2">Page not found</h1>
      <router-link to="/" class="text-sm text-blue-600 hover:underline">Go to Home</router-link>
    </div>
  </div>
</template>
