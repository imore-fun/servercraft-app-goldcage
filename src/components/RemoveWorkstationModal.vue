<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BaseModal from './BaseModal.vue'
import type { StoredBinding } from '@/types/host'

const props = defineProps<{
  open: boolean
  title: string
  name: string
  stackId: string
  binding?: StoredBinding
  busy: boolean
  errorText?: string
}>()

const emit = defineEmits<{
  close: []
  submit: [deleteData: boolean]
}>()

const deleteData = ref(false)
const confirmName = ref('')
const localError = ref('')

const egressLabel = computed(() => {
  if (props.binding?.mode === 'relay') {
    return `Relay 固定出口${props.binding.nodeName ? ` · ${props.binding.nodeName}` : ''}`
  }
  if (props.binding?.mode === 'socks5') return '已配置的 SOCKS5'
  return '未记录的出口'
})

watch(
  () => props.open,
  (open) => {
    if (open) {
      deleteData.value = false
      confirmName.value = ''
      localError.value = ''
    }
  }
)

function close(): void {
  if (props.busy) return
  emit('close')
}

function submit(): void {
  localError.value = ''
  if (deleteData.value && confirmName.value.trim() !== props.name) {
    localError.value = `请输入完整名称「${props.name}」以确认删除数据`
    return
  }
  emit('submit', deleteData.value)
}
</script>

<template>
  <BaseModal
    :open="open"
    title="删除工作机"
    :subtitle="`「${name}」将从服务器上移除。这个操作不会自动备份。`"
    :close-disabled="busy"
    @close="close"
  >
    <div class="remove-summary">
      <div>
        <span class="summary-key">工作机</span>
        <span class="summary-value">{{ name }}</span>
      </div>
      <div>
        <span class="summary-key">当前出口</span>
        <span class="summary-value">{{ egressLabel }}</span>
      </div>
    </div>

    <div class="data-choice" role="radiogroup" aria-label="如何处理数据">
      <button
        type="button"
        class="data-option"
        :class="{ active: !deleteData }"
        role="radio"
        :aria-checked="!deleteData"
        @click="deleteData = false"
      >
        <span class="radio-mark" aria-hidden="true" />
        <span>
          <strong>只删除工作机和出口</strong>
          <small>保留登录状态、Chrome 资料和工作目录。之后可以用同一套数据恢复。</small>
        </span>
      </button>
      <button
        type="button"
        class="data-option danger"
        :class="{ active: deleteData }"
        role="radio"
        :aria-checked="deleteData"
        @click="deleteData = true"
      >
        <span class="radio-mark" aria-hidden="true" />
        <span>
          <strong>同时永久删除数据</strong>
          <small>Claude 登录状态、Chrome 资料、工作目录和 Relay 连接器数据都不可恢复。</small>
        </span>
      </button>
    </div>

    <div v-if="deleteData" class="danger-confirm">
      <label class="field-label" :for="`confirm-name-${stackId}`">
        输入「{{ name }}」确认永久删除
      </label>
      <input
        :id="`confirm-name-${stackId}`"
        v-model="confirmName"
        class="text-input"
        type="text"
        autocomplete="off"
        :placeholder="name"
        :disabled="busy"
      />
    </div>

    <p class="field-help remove-footnote">
      删除后会同时吊销这台工作机专属的 Relay 固定出口；不会影响其他工作机或 Relay 普通用户。
    </p>
    <div v-if="localError" class="form-error" role="alert">{{ localError }}</div>
    <div v-if="errorText" class="form-error" role="alert">{{ errorText }}</div>

    <template #footer>
      <button class="btn btn-quiet" type="button" :disabled="busy" @click="close">取消</button>
      <button class="btn btn-danger" type="button" :disabled="busy" @click="submit">
        {{ busy ? '正在删除…' : deleteData ? '永久删除工作机和数据' : '删除工作机，保留数据' }}
      </button>
    </template>
  </BaseModal>
</template>
