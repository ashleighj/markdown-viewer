<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useWorkspaceStore } from './stores/workspaceStore'
import { useSearchStore } from './stores/searchStore'
import { useUiStore } from './stores/uiStore'
import { useConnect } from './composables/useConnect'
import { useKeyboardShortcuts } from './composables/useKeyboardShortcuts'
import AppSidebar from './components/AppSidebar.vue'
import ShortcutOverlay from './components/ShortcutOverlay.vue'
import OpenUrlDialog from './components/OpenUrlDialog.vue'
import IgnoreSettings from './components/IgnoreSettings.vue'
import RemoveFolderDialog from './components/RemoveFolderDialog.vue'

const workspaceStore = useWorkspaceStore()
const ui = useUiStore()

const ignoreSettingsWorkspace = computed(() =>
  workspaceStore.workspaces.find((w) => w.id === ui.ignoreSettingsFor)
)

const connect = useConnect()
useSearchStore() // indexes folders even while the sidebar is hidden
useKeyboardShortcuts()

onMounted(async () => {
  await workspaceStore.loadWorkspaces()
  for (const ws of workspaceStore.workspaces) connect(ws)
})
</script>

<template>
  <div class="h-full flex bg-white text-gray-700">
    <!-- Sidebar -->
    <AppSidebar />

    <!-- Main content area -->
    <main class="flex-1 min-w-0 flex flex-col overflow-hidden">
      <router-view />
    </main>

    <!-- Shortcut overlay -->
    <ShortcutOverlay />

    <!-- Open URL dialog -->
    <OpenUrlDialog />

    <!-- Ignore rules dialog -->
    <IgnoreSettings
      v-if="ignoreSettingsWorkspace"
      :workspace="ignoreSettingsWorkspace"
      @close="ui.ignoreSettingsFor = null"
    />

    <RemoveFolderDialog />

    <!-- Problems the person should know about -->
    <div
      v-if="ui.notice"
      role="alert"
      class="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2 text-sm text-white bg-gray-800 rounded-lg shadow-lg"
    >
      {{ ui.notice }}
      <button class="font-medium hover:underline" @click="ui.notice = null">Dismiss</button>
    </div>
  </div>
</template>
