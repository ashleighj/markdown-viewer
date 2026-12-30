<script setup lang="ts">
import { useUiStore } from '../stores/uiStore'
import { keysOf, LOCAL_SHORTCUTS, SHORTCUTS } from '../composables/shortcuts'
import ModalDialog from './ModalDialog.vue'

const ui = useUiStore()
const groups = [
  { title: 'Anywhere', items: SHORTCUTS.map((s) => ({ keys: keysOf(s), label: s.label })) },
  ...LOCAL_SHORTCUTS,
]
</script>

<template>
  <ModalDialog v-if="ui.showShortcutOverlay" title="Keyboard shortcuts" @close="ui.showShortcutOverlay = false">
    <section v-for="group in groups" :key="group.title">
      <h3 class="mb-1 text-xs font-semibold text-gray-500">{{ group.title }}</h3>
      <dl class="space-y-1.5">
        <div v-for="item in group.items" :key="item.label" class="flex items-center justify-between text-sm">
          <dt>{{ item.label }}</dt>
          <dd class="flex gap-1">
            <kbd
              v-for="key in item.keys"
              :key="key"
              class="px-1.5 py-0.5 text-xs font-mono bg-gray-100 border border-gray-300 rounded"
            >{{ key }}</kbd>
          </dd>
        </div>
      </dl>
    </section>
    <button
      class="w-full py-2 text-sm bg-gray-100 rounded-md hover:bg-gray-200"
      @click="ui.showShortcutOverlay = false"
    >
      Close
    </button>
  </ModalDialog>
</template>
