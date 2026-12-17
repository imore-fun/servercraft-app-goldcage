<script setup lang="ts">
defineProps<{
  open: boolean
  title?: string
  subtitle?: string
  size?: 'md' | 'lg'
  closeDisabled?: boolean
}>()

const emit = defineEmits<{ close: [] }>()

function close(): void {
  emit('close')
}
</script>

<template>
  <Teleport to="body">
    <Transition name="modal">
      <div
        v-if="open"
        class="modal-scrim"
        role="presentation"
        @mousedown.self="!closeDisabled && close()"
      >
        <section
          class="modal-panel"
          :class="size === 'lg' ? 'modal-lg' : 'modal-md'"
          role="dialog"
          aria-modal="true"
          :aria-label="title || '工作机对话框'"
        >
          <header v-if="title" class="modal-head">
            <div>
              <h2>{{ title }}</h2>
              <p v-if="subtitle" class="modal-sub">{{ subtitle }}</p>
            </div>
            <button
              class="icon-btn"
              type="button"
              aria-label="关闭"
              :disabled="closeDisabled"
              @click="close"
            >
              <span aria-hidden="true">✕</span>
            </button>
          </header>
          <div class="modal-body">
            <slot />
          </div>
          <footer v-if="$slots.footer" class="modal-foot">
            <slot name="footer" />
          </footer>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>
