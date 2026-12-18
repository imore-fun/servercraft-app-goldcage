<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BaseModal from './BaseModal.vue'
import type {
  CreateWorkstationRequest,
  HostServerInfo,
  RelayEgressNetwork,
  StackProgress
} from '@/types/host'
import { hostPlatformLabel } from '@/lib/host'
import {
  validateBuildProxy,
  validatePort,
  validateSocksHost,
  validateWorkstationName
} from '@/lib/stack'

const props = defineProps<{
  modelValue: boolean
  server?: HostServerInfo
  relayNetworks: RelayEgressNetwork[]
  relayLoading: boolean
  relayError?: string
  busy: boolean
  busyLabel?: string
  progress: StackProgress[]
  errorText?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  submit: [input: CreateWorkstationRequest]
  openRelayApp: []
}>()

const name = ref('')
const mode = ref<'relay' | 'socks5'>('relay')
const controlServerId = ref('')
const nodeId = ref('')
const socksHost = ref('host.docker.internal')
const socksPort = ref<number | string>(7890)
const memoryLimit = ref('6g')
const displayScale = ref<1 | 2>(1)
const resolution = ref('1600x900')
const buildProxy = ref('')
const localError = ref('')

const networks = computed(() =>
  props.relayNetworks.filter((network) => network.nodes.length > 0)
)
const hasRelay = computed(() => networks.value.some((network) => network.nodes.some((node) => node.online)))
const selectedNetwork = computed(() =>
  networks.value.find((network) => network.controlServerId === controlServerId.value)
)
const selectedNode = computed(() =>
  selectedNetwork.value?.nodes.find((node) => node.id === nodeId.value)
)

const stepNames: Record<string, string> = {
  preflight: '检查服务器',
  fetch: '获取构建源',
  verify: '校验来源',
  upload: '上传构建源',
  pull: '准备镜像',
  build: '构建桌面镜像',
  configure: '写入配置',
  up: '启动服务',
  start: '启动服务',
  install: '安装服务',
  health: '等待桌面响应',
  record: '保存状态'
}

const stepRows = computed(() => {
  const latest = new Map<string, StackProgress>()
  for (const event of props.progress) {
    latest.set(`${event.service ?? ''}:${event.step}`, event)
  }
  return Array.from(latest.values())
})

function stepLabel(step: string): string {
  return stepNames[step] ?? step
}

function reset(): void {
  name.value = ''
  localError.value = ''
  memoryLimit.value = '6g'
  displayScale.value = 1
  resolution.value = '1600x900'
  buildProxy.value = ''
  socksHost.value = 'host.docker.internal'
  socksPort.value = 7890
  const first = networks.value.find((network) =>
    network.nodes.some((node) => node.online)
  ) ?? networks.value[0]
  controlServerId.value = first?.controlServerId ?? ''
  nodeId.value = first?.nodes.find((node) => node.online)?.id ?? first?.nodes[0]?.id ?? ''
  mode.value = hasRelay.value ? 'relay' : 'socks5'
}

function initializeIfNeeded(): void {
  if (networks.value.length === 0) return
  const current = networks.value.find((network) => network.controlServerId === controlServerId.value)
  if (!current) {
    controlServerId.value = networks.value.find((network) =>
      network.nodes.some((node) => node.online)
    )?.controlServerId ?? networks.value[0].controlServerId
  }
  syncNode()
  if (mode.value === 'relay' || !hasRelay.value) {
    mode.value = hasRelay.value ? 'relay' : 'socks5'
  }
}

function syncNode(): void {
  const network = selectedNetwork.value
  if (!network) {
    nodeId.value = ''
    return
  }
  if (!network.nodes.some((node) => node.id === nodeId.value && node.online)) {
    nodeId.value = network.nodes.find((node) => node.online)?.id ?? network.nodes[0]?.id ?? ''
  }
}

watch(
  () => props.modelValue,
  (open) => {
    if (open) reset()
  }
)

watch(networks, () => initializeIfNeeded(), { deep: true })
watch(controlServerId, syncNode)

function close(): void {
  if (props.busy) return
  emit('update:modelValue', false)
}

function resolutionValue(): { width: number; height: number } | null {
  const match = /^(\d+)x(\d+)$/.exec(resolution.value)
  if (!match) return null
  return { width: Number(match[1]), height: Number(match[2]) }
}

function submit(): void {
  localError.value = ''
  const nameError = validateWorkstationName(name.value)
  if (nameError) {
    localError.value = nameError
    return
  }
  const proxyError = validateBuildProxy(buildProxy.value)
  if (proxyError) {
    localError.value = proxyError
    return
  }

  if (mode.value === 'relay') {
    if (!selectedNetwork.value || !selectedNode.value) {
      localError.value = '先选择一个 Relay 出口节点'
      return
    }
    if (!selectedNode.value.online) {
      localError.value = '这个 Relay 节点当前不在线，请换一个在线节点或先修好节点'
      return
    }
    emit('submit', {
      name: name.value.trim(),
      egress: {
        mode: 'relay',
        controlServerId: selectedNetwork.value.controlServerId,
        nodeId: selectedNode.value.id,
        nodeName: selectedNode.value.name
      },
      memoryLimit: memoryLimit.value,
      displayScale: displayScale.value,
      resolution: resolutionValue(),
      buildProxy: buildProxy.value.trim()
    })
    return
  }

  const hostError = validateSocksHost(socksHost.value)
  if (hostError) {
    localError.value = hostError
    return
  }
  const port = Number(socksPort.value)
  const portError = validatePort(port)
  if (portError) {
    localError.value = portError
    return
  }
  emit('submit', {
    name: name.value.trim(),
    egress: { mode: 'socks5', host: socksHost.value.trim(), port },
    memoryLimit: memoryLimit.value,
    displayScale: displayScale.value,
    resolution: resolutionValue(),
    buildProxy: buildProxy.value.trim()
  })
}
</script>

<template>
  <BaseModal
    :open="modelValue"
    title="新建工作机"
    :subtitle="server ? `将在「${server.name}」（${hostPlatformLabel(server)}）上创建一台隔离的 Claude 工作机` : '先选择一台服务器'"
    size="lg"
    :close-disabled="busy"
    @close="close"
  >
    <form class="create-form" @submit.prevent="submit">
      <fieldset class="form-fieldset" :disabled="busy">
        <div class="form-field">
          <label class="field-label" for="workstation-name">工作机名字</label>
          <input
            id="workstation-name"
            v-model="name"
            class="text-input"
            type="text"
            maxlength="60"
            autocomplete="off"
            placeholder="例如：日常写作、项目 A"
          />
          <p class="field-help">只用于你在 ServerCraft 里辨认它。数据和身份由系统另外生成。</p>
        </div>

        <div class="form-section-head">
          <div>
            <div class="section-kicker">出口</div>
            <h3>这台工作机从哪里上网</h3>
          </div>
          <span class="section-tag">整台桌面共用</span>
        </div>

        <div class="egress-picker" role="radiogroup" aria-label="出口类型">
          <button
            type="button"
            class="egress-option"
            :class="{ active: mode === 'relay' }"
            role="radio"
            :aria-checked="mode === 'relay'"
            @click="mode = 'relay'"
          >
            <span class="egress-option-title">RelayCraft 固定出口</span>
            <span class="egress-option-desc">选一个节点，以后只从这个节点出去</span>
          </button>
          <button
            type="button"
            class="egress-option"
            :class="{ active: mode === 'socks5' }"
            role="radio"
            :aria-checked="mode === 'socks5'"
            @click="mode = 'socks5'"
          >
            <span class="egress-option-title">已有 SOCKS5</span>
            <span class="egress-option-desc">使用服务器上已能连到的代理</span>
          </button>
        </div>

        <div v-if="mode === 'relay'" class="egress-panel">
          <div v-if="relayLoading" class="inline-loading">正在读取 Relay 出口…</div>
          <template v-else-if="networks.length">
            <div v-if="networks.length > 1" class="form-field">
              <label class="field-label" for="relay-network">Relay 网络</label>
              <select id="relay-network" v-model="controlServerId" class="text-input select-input">
                <option
                  v-for="network in networks"
                  :key="network.controlServerId"
                  :value="network.controlServerId"
                >
                  {{ network.serverName }} · {{ network.publicUrl || network.controlServerId }}
                </option>
              </select>
            </div>
            <div class="form-field">
              <label class="field-label" for="relay-node">固定节点</label>
              <select id="relay-node" v-model="nodeId" class="text-input select-input">
                <option
                  v-for="node in selectedNetwork?.nodes ?? []"
                  :key="node.id"
                  :value="node.id"
                  :disabled="!node.online"
                >
                  {{ node.name }}{{ node.region ? ` · ${node.region}` : '' }}{{ node.online ? '' : '（离线）' }}
                </option>
              </select>
              <p class="field-help">
                工作机永远只用这个出口节点。节点不可用时会断网，不会自动换到其他节点。
              </p>
            </div>
            <div v-if="selectedNetwork?.error" class="inline-warn">
              {{ selectedNetwork.error }}
            </div>
          </template>
          <div v-else class="relay-empty">
            <p>还没有可用的 Relay 出口网络。</p>
            <p v-if="relayError" class="inline-warn">读取出口列表失败：{{ relayError }}</p>
            <p class="field-help">
              请先在 ServerCraft 的 RelayCraft 里部署控制面，并至少让一个出口节点上线。
            </p>
            <button class="btn btn-quiet" type="button" @click="emit('openRelayApp')">
              打开 RelayCraft
            </button>
          </div>
        </div>

        <div v-else class="egress-panel">
          <div class="field-row">
            <div class="form-field grow">
              <label class="field-label" for="socks-host">SOCKS5 主机</label>
              <input
                id="socks-host"
                v-model="socksHost"
                class="text-input"
                type="text"
                placeholder="host.docker.internal"
                autocomplete="off"
              />
            </div>
            <div class="form-field port-field">
              <label class="field-label" for="socks-port">端口</label>
              <input
                id="socks-port"
                v-model.number="socksPort"
                class="text-input"
                type="number"
                min="1"
                max="65535"
                placeholder="7890"
              />
            </div>
          </div>
          <p class="field-help">
            工作机的所有流量都会经过这个 SOCKS5。它必须能从 Docker 容器网络访问；
            代理在本机时常用 <code>host.docker.internal</code>，代理在局域网时填它的地址。
          </p>
        </div>

        <details class="advanced">
          <summary>资源与构建</summary>
          <div class="advanced-grid">
            <div class="form-field">
              <label class="field-label" for="memory-limit">内存上限</label>
              <select id="memory-limit" v-model="memoryLimit" class="text-input select-input">
                <option value="4g">4 GB</option>
                <option value="6g">6 GB（建议）</option>
                <option value="8g">8 GB</option>
                <option value="12g">12 GB</option>
                <option value="16g">16 GB</option>
              </select>
            </div>
            <div class="form-field">
              <label class="field-label" for="display-scale">显示倍率</label>
              <select id="display-scale" v-model.number="displayScale" class="text-input select-input">
                <option :value="1">1×（推荐，性能更稳）</option>
                <option :value="2">2×（更清晰，但更耗带宽）</option>
              </select>
            </div>
            <div class="form-field">
              <label class="field-label" for="workstation-resolution">桌面分辨率</label>
              <select id="workstation-resolution" v-model="resolution" class="text-input select-input">
                <option value="auto">跟随窗口（自动）</option>
                <option value="1280x720">1280 × 720</option>
                <option value="1600x900">1600 × 900（推荐）</option>
                <option value="1920x1080">1920 × 1080</option>
                <option value="2560x1440">2560 × 1440</option>
              </select>
            </div>
          </div>
          <div class="form-field">
            <label class="field-label" for="build-proxy">构建代理 <span class="optional">可选</span></label>
            <input
              id="build-proxy"
              v-model="buildProxy"
              class="text-input"
              type="text"
              placeholder="http://主机:端口"
              autocomplete="off"
            />
            <p class="field-help">只用于首次构建镜像让服务器下载依赖，不会写进 Claude 桌面环境。</p>
          </div>
        </details>

        <div class="create-note">
          <span class="note-mark" aria-hidden="true">i</span>
          <span>
            服务器需要 Docker Compose、<code>/dev/net/tun</code> 和足够的内存与磁盘。第一次会构建 Workstation
            桌面镜像，可能下载数 GB，耗时较长；同服务器上的后续工作机可复用镜像。
          </span>
        </div>
      </fieldset>

      <div v-if="localError" class="form-error" role="alert">{{ localError }}</div>
      <div v-if="errorText" class="form-error" role="alert">{{ errorText }}</div>

      <div v-if="busy || progress.length > 0" class="progress-panel" aria-live="polite">
        <div class="progress-head">
          <span class="progress-pulse" :class="{ done: !busy }" aria-hidden="true" />
          {{ busy ? (busyLabel || '正在准备工作机…') : '准备进度' }}
        </div>
        <ul v-if="stepRows.length" class="progress-list">
          <li v-for="row in stepRows" :key="`${row.service}-${row.step}`" :class="`progress-${row.status}`">
            <span class="progress-icon" aria-hidden="true">
              {{ row.status === 'ok' ? '✓' : row.status === 'failed' ? '✕' : '·' }}
            </span>
            <span class="progress-name">{{ stepLabel(row.step) }}</span>
            <span class="progress-message">{{ row.message }}</span>
          </li>
        </ul>
        <p v-else-if="busy" class="progress-wait">{{ busyLabel || '正在检查服务器…' }}</p>
      </div>
    </form>

    <template #footer>
      <button class="btn btn-quiet" type="button" :disabled="busy" @click="close">取消</button>
      <button class="btn btn-primary" type="button" :disabled="busy || !server" @click="submit">
        {{ busy ? (busyLabel || '正在创建…') : '创建并启动' }}
      </button>
    </template>
  </BaseModal>
</template>
