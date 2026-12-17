<script setup lang="ts">
import { ref, watch } from 'vue'
import BaseModal from './BaseModal.vue'
import { copyText, errorMessage, getStackLogs } from '@/api/host'

const props = defineProps<{
  open: boolean
  serverId: string
  stackId: string
  title: string
  services: Array<{ id: string; state: string }>
}>()

const emit = defineEmits<{ close: [] }>()

const service = ref('')
const logs = ref('')
const loading = ref(false)
const error = ref('')
const copied = ref<'idle' | 'ok' | 'fail'>('idle')
let requestSeq = 0

function chooseService(): void {
  const ids = props.services.map((item) => item.id)
  if (!ids.includes(service.value)) {
    service.value = ids.includes('desktop') ? 'desktop' : ids[0] ?? ''
  }
}

async function load(): Promise<void> {
  if (!props.open || !props.serverId || !props.stackId) return
  chooseService()
  const seq = ++requestSeq
  loading.value = true
  error.value = ''
  copied.value = 'idle'
  try {
    const text = await getStackLogs(props.serverId, props.stackId, service.value || undefined, 300)
    if (seq !== requestSeq) return
    logs.value = text || '（没有日志）'
  } catch (caught) {
    if (seq !== requestSeq) return
    logs.value = ''
    error.value = errorMessage(caught)
  } finally {
    if (seq === requestSeq) loading.value = false
  }
}

async function copy(): Promise<void> {
  copied.value = (await copyText(logs.value)) ? 'ok' : 'fail'
  window.setTimeout(() => (copied.value = 'idle'), 1800)
}

watch(
  () => props.open,
  (open) => {
    if (open) void load()
  }
)

watch(service, () => {
  if (props.open) void load()
})

watch(
  () => props.services,
  () => {
    if (props.open) chooseService()
  },
  { deep: true }
)
</script>

<template>
  <BaseModal
    :open="open"
    :title="`${title} · 日志`"
    subtitle="日志来自这台工作机在服务器上的容器，不包含 Relay 节点私钥"
    size="lg"
    @close="emit('close')"
  >
    <div class="logs-toolbar">
      <label class="logs-select-wrap">
        <span class="field-label">服务</span>
        <select v-model="service" class="text-input select-input compact">
          <option v-for="item in services" :key="item.id" :value="item.id">
            {{ item.id }}
          </option>
        </select>
      </label>
      <span class="logs-tail">最近 300 行</span>
      <span class="toolbar-spacer" />
      <button class="btn btn-quiet" type="button" :disabled="!logs || loading" @click="copy">
        {{ copied === 'ok' ? '已复制' : copied === 'fail' ? '复制失败' : '复制日志' }}
      </button>
      <button class="btn btn-quiet" type="button" :disabled="loading" @click="load">
        {{ loading ? '读取中…' : '刷新' }}
      </button>
    </div>

    <div v-if="error" class="form-error" role="alert">{{ error }}</div>
    <pre class="logs-view" aria-live="polite">{{ loading && !logs ? '正在读取日志…' : logs || '（没有可显示的日志）' }}</pre>
  </BaseModal>
</template>
