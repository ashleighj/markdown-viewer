<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

export interface MenuItem {
  label: string
  run: () => void
  danger?: boolean
}

const props = defineProps<{ x: number; y: number; items: MenuItem[] }>()
const emit = defineEmits<{ close: [] }>()

const menuEl = ref<HTMLElement | null>(null)
const position = ref({ left: props.x, top: props.y })
const opener = document.activeElement as HTMLElement | null

onMounted(async () => {
  const { width, height } = menuEl.value!.getBoundingClientRect()
  position.value = {
    left: Math.max(4, Math.min(props.x, window.innerWidth - width - 4)),
    top: Math.max(4, Math.min(props.y, window.innerHeight - height - 4)),
  }
  await nextTick()
  buttons()[0]?.focus()
})
// Back to the file or folder, unless the choice moved focus somewhere else
onBeforeUnmount(() => {
  if (menuEl.value?.contains(document.activeElement)) opener?.focus()
})

const buttons = () => [...(menuEl.value?.querySelectorAll('button') ?? [])]

function onKeydown(e: KeyboardEvent) {
  const all = buttons()
  const at = all.indexOf(document.activeElement as HTMLButtonElement)
  const moves: Record<string, () => void> = {
    ArrowDown: () => all[(at + 1) % all.length].focus(),
    ArrowUp: () => all.at(at - 1)?.focus(),
    Home: () => all[0].focus(),
    End: () => all.at(-1)?.focus(),
    Escape: () => emit('close'),
    Tab: () => emit('close'),
  }
  const move = moves[e.key]
  e.stopPropagation()
  if (!move) return
  e.preventDefault()
  move()
}

function choose(item: MenuItem) {
  emit('close')
  item.run()
}
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-50" @click="emit('close')" @contextmenu.prevent="emit('close')">
      <div
        ref="menuEl"
        role="menu"
        class="absolute min-w-[140px] py-1 bg-white border border-gray-200 rounded-lg shadow-lg"
        :style="{ left: `${position.left}px`, top: `${position.top}px` }"
        @click.stop
        @keydown="onKeydown"
      >
        <button
          v-for="item in items"
          :key="item.label"
          role="menuitem"
          tabindex="-1"
          class="block w-full px-3 py-1.5 text-sm text-left hover:bg-gray-100 focus:bg-gray-100 focus:outline-none"
          :class="item.danger ? 'text-red-600' : 'text-gray-700'"
          @click="choose(item)"
        >
          {{ item.label }}
        </button>
      </div>
    </div>
  </Teleport>
</template>
