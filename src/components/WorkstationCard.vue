<script setup lang="ts">
import { computed } from 'vue'
import type { StackStatus, StackSummary } from '@/types/host'
import type { StoredBinding } from '@/types/host'

const props = defineProps<{
  summary: StackSummary
  status?: StackStatus
  binding?: StoredBinding
  busy?: string | null
  highlighted?: boolean
}>()

const emit = defineEmits<{
  open: []
  action: [action: 'start' | 'stop' | 'restart']
  logs: []
  remove: []
}>()

const name = computed(
  () =>
    props.summary.description?.trim() ||
    props.summary.title.replace(/^Workstation\s*[·:：-]\s*/, '').trim() ||
    props.summary.id
)

const state = computed(() => props.status?.state ?? 'unknown')

const stateLabel = computed(() => {
  switch (state.value) {
    case 'running':
      return '运行中'
    case 'degraded':
      return '需要检查'
    case 'stopped':
      return '已停止'
    case 'missing':
      return '未就绪'
    default:
      return props.status ? '未知' : '检查中'
  }
})

const running = computed(() => state.value === 'running' || state.value === 'degraded')
const canOpen = computed(
  () =>
    Boolean(props.status?.installed) &&
    running.value &&
    Boolean(props.status?.endpoints?.some((endpoint) => endpoint.name === 'desktop'))
)

const serviceSummary = computed(() => {
  const services = props.status?.services ?? []
  if (!services.length) return ''
  const healthy = services.filter((service) => service.state === 'running').length
  return `${healthy}/${services.length} 个服务在运行`
})

const egressLabel = computed(() => {
  if (props.binding?.mode === 'relay') {
    return props.binding.nodeName ? `Relay · ${props.binding.nodeName}` : 'Relay 固定出口'
  }
  if (props.binding?.mode === 'socks5') return '已有 SOCKS5'
  return '出口信息未记录'
})

const isFixedRelay = computed(() => props.binding?.mode === 'relay')

function run(action: 'start' | 'stop' | 'restart'): void {
  if (props.busy) return
  emit('action', action)
}
</script>

<template>
  <article class="workstation-card" :class="{ highlighted, 'is-busy': Boolean(busy) }">
    <div class="card-topline">
      <span class="state-pill" :class="`state-${state}`">
        <i class="state-dot" aria-hidden="true" />
        {{ stateLabel }}
      </span>
      <span class="version-tag">v{{ summary.version }}</span>
    </div>

    <div class="card-title-row">
      <h3 class="card-title">{{ name }}</h3>
      <span class="machine-mark" aria-hidden="true">
        <svg viewBox="0 0 32 32" width="22" height="22">
          <rect x="5" y="7" width="22" height="15" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.6" />
          <path d="M10 26h12M16 22v4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          <path d="M12 12.5h8M12 16.5h5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        </svg>
      </span>
    </div>

    <div class="card-meta">
      <span class="meta-chip egress-chip" :title="isFixedRelay ? '这台工作机固定使用此节点，不自动切换' : '创建时填写的上游代理'">
        <span class="chip-key">出口</span>
        <span class="chip-value">{{ egressLabel }}</span>
        <span v-if="isFixedRelay" class="fixed-badge">固定</span>
      </span>
    </div>

    <div class="service-row" v-if="status?.services?.length">
      <span class="service-summary">{{ serviceSummary }}</span>
      <div class="service-dots" aria-hidden="true">
        <span
          v-for="service in status.services"
          :key="service.id"
          class="service-dot"
          :class="service.state === 'running' ? 'up' : 'down'"
          :title="`${service.id}: ${service.state}`"
        />
      </div>
    </div>
    <p v-else-if="status && !status.installed" class="card-note">
      这台工作机还没有完成安装。进入后可以查看计划或删除重建。
    </p>
    <p v-else-if="!status" class="card-note muted">正在检查工作机状态…</p>

    <p v-if="status?.state === 'degraded'" class="card-warning">
      有服务没有正常运行，先看日志，别急着继续任务。
    </p>

    <div class="card-actions">
      <button
        class="btn btn-primary btn-card-main"
        type="button"
        :disabled="!canOpen || Boolean(busy)"
        :title="canOpen ? '通过 ServerCraft 的本机入口打开桌面' : '先启动工作机'"
        @click="emit('open')"
      >
        {{ busy === 'open' ? '正在打开…' : '打开桌面' }}
        <span aria-hidden="true">↗</span>
      </button>
      <div class="card-actions-small">
        <button
          v-if="running"
          class="btn btn-quiet"
          type="button"
          :disabled="Boolean(busy)"
          @click="run('stop')"
        >
          {{ busy === 'stop' ? '停止中…' : '停止' }}
        </button>
        <button
          v-else
          class="btn btn-quiet"
          type="button"
          :disabled="Boolean(busy)"
          @click="run('start')"
        >
          {{ busy === 'start' ? '启动中…' : '启动' }}
        </button>
        <button class="btn btn-quiet" type="button" :disabled="Boolean(busy)" @click="run('restart')">
          {{ busy === 'restart' ? '重启中…' : '重启' }}
        </button>
        <button class="btn btn-quiet" type="button" :disabled="Boolean(busy)" @click="emit('logs')">
          日志
        </button>
        <button class="btn btn-quiet danger-text" type="button" :disabled="Boolean(busy)" @click="emit('remove')">
          删除
        </button>
      </div>
    </div>
  </article>
</template>
