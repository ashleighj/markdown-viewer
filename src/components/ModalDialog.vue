<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, useId } from 'vue'

// Show with v-if. The browser keeps focus inside, closes on Escape, and returns focus
// to where it was.

defineProps<{ title: string }>()
const emit = defineEmits<{ close: [] }>()

const el = ref<HTMLDialogElement | null>(null)
const titleId = useId()

onMounted(() => el.value?.showModal())
onBeforeUnmount(() => el.value?.close())

// A press that starts inside and ends on the backdrop, such as selecting text, stays.
let pressedOutside = false
const isOutside = (e: MouseEvent) => e.target === el.value
function onPointerDown(e: PointerEvent) {
  pressedOutside = isOutside(e)
}
function onClick(e: MouseEvent) {
  if (pressedOutside && isOutside(e)) emit('close')
}
</script>

<template>
  <dialog
    ref="el"
    :aria-labelledby="titleId"
    class="mx-auto mt-32 w-[32rem] max-w-[90vw] max-h-[70vh] rounded-xl bg-white text-gray-700 shadow-2xl backdrop:bg-black/40"
    @cancel.prevent="emit('close')"
    @pointerdown="onPointerDown"
    @click="onClick"
  >
    <div class="p-6 space-y-3">
      <h2 :id="titleId" class="text-lg font-semibold text-gray-800">{{ title }}</h2>
      <slot />
    </div>
  </dialog>
</template>
