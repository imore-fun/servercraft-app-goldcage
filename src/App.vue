<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import sc from '@/api/sdk'
import {
  applyStack,
  bindRelayEgress,
  errorMessage,
  getStackStatus,
  listHosts,
  listRelayEgresses,
  listStacks,
  openStackEndpoint,
  openDesktopWindow,
  planStack,
  readPluginStorage,
  removeStack,
  revokeRelayEgress,
  stackAction,
  subscribeStackProgress,
  writePluginStorage
} from '@/api/host'
import { hostPlatformLabel } from '@/lib/host'
import CreateWorkstationModal from '@/components/CreateWorkstationModal.vue'
import LogsModal from '@/components/LogsModal.vue'
import RemoveWorkstationModal from '@/components/RemoveWorkstationModal.vue'
import WorkstationCard from '@/components/WorkstationCard.vue'
import {
  buildWorkstationStack,
  makeStackId,
  pickHostPort
} from '@/lib/stack'
import { APP_VERSION, WORKSTATION_APP_ID, WORKSTATION_ENDPOINT } from '@/lib/release'
import type {
  CreateWorkstationRequest,
  HostReadyInfo,
  HostServerInfo,
  RelayEgressBinding,
  RelayEgressNetwork,
  StackPlan,
  StackProgress,
  StackSpec,
  StackStatus,
  StackSummary,
  StoredBinding,
  UnlistenFn
} from '@/types/host'

const BINDINGS_KEY = 'bindings.v1'
const LAST_SERVER_KEY = 'lastServer.v1'

const bootstrapped = ref(false)
const bootError = ref('')
const hostInfo = ref<HostReadyInfo | null>(null)
const servers = ref<HostServerInfo[]>([])
const serverId = ref('')
const stacks = ref<StackSummary[]>([])
const statusMap = reactive<Record<string, StackStatus | undefined>>({})
const statusErrorMap = reactive<Record<string, string | undefined>>({})
const busyMap = reactive<Record<string, string | null | undefined>>({})
const bindings = ref<Record<string, StoredBinding>>({})
const loadingStacks = ref(false)
const stacksError = ref('')

const relayNetworks = ref<RelayEgressNetwork[]>([])
const relayLoading = ref(false)
const relayError = ref('')

const banner = ref<{ kind: 'info' | 'error' | 'success'; text: string; url?: string; href?: string } | null>(null)
const highlightedId = ref('')
let highlightTimer: number | undefined
let bannerTimer: number | undefined

const createOpen = ref(false)
const createBusy = ref(false)
const createBusyLabel = ref('')
const createError = ref('')
const createProgress = ref<StackProgress[]>([])
let activeCreateStackId = ''
let activeCreateServerId = ''

const logsOpen = ref(false)
const logsTarget = ref<{ summary: StackSummary; status?: StackStatus } | null>(null)

const removeOpen = ref(false)
const removeTarget = ref<{ summary: StackSummary; binding?: StoredBinding } | null>(null)
const removeBusy = ref(false)
const removeError = ref('')

const selectedServer = computed(() => servers.value.find((server) => server.id === serverId.value))
const workstations = computed(() =>
  stacks.value
    .filter((item) => item.app === WORKSTATION_APP_ID || item.id.startsWith('workstation-') || item.id.startsWith('goldcage-'))
    .slice()
    .sort((a, b) => {
      if (a.id === highlightedId.value) return -1
      if (b.id === highlightedId.value) return 1
      return 0
    })
)
const runningCount = computed(
  () =>
    workstations.value.filter((item) => ['running', 'degraded'].includes(statusMap[item.id]?.state ?? ''))
      .length
)
const statusFailures = computed(() =>
  workstations.value
    .map((item) => ({ title: item.title, error: statusErrorMap[item.id] }))
    .filter((item): item is { title: string; error: string } => Boolean(item.error))
)
const logServices = computed(() => {
  const services = logsTarget.value?.status?.services
  if (services?.length) return services.map((service) => ({ id: service.id, state: service.state }))
  return ['desktop', 'net', 'relay-gateway'].map((id) => ({ id, state: 'unknown' }))
})

let unlisten: UnlistenFn | null = null
let loadSeq = 0

function announce(
  kind: 'info' | 'error' | 'success',
  text: string,
  extra: { url?: string; href?: string } = {}
): void {
  banner.value = { kind, text, ...extra }
  if (bannerTimer) window.clearTimeout(bannerTimer)
  if (kind !== 'error') {
    bannerTimer = window.setTimeout(() => {
      if (banner.value?.text === text) banner.value = null
    }, 10000)
  }
}

function applyTheme(theme: string | undefined): void {
  const next = theme === 'light' ? 'light' : 'dark'
  document.documentElement.dataset.theme = next
}

async function saveBindings(next: Record<string, StoredBinding>): Promise<void> {
  bindings.value = next
  await writePluginStorage(BINDINGS_KEY, next)
}

async function setBinding(stackId: string, value: StoredBinding | null): Promise<void> {
  const next = { ...bindings.value }
  if (value) next[stackId] = value
  else delete next[stackId]
  await saveBindings(next)
}

async function refreshRelayOptions(): Promise<void> {
  relayLoading.value = true
  relayError.value = ''
  try {
    relayNetworks.value = await listRelayEgresses()
  } catch (caught) {
    relayNetworks.value = []
    relayError.value = errorMessage(caught)
  } finally {
    relayLoading.value = false
  }
}

async function refreshStatus(summary: StackSummary): Promise<void> {
  const requestedServer = serverId.value
  try {
    const status = await getStackStatus(requestedServer, summary.id)
    if (serverId.value !== requestedServer) return
    statusMap[summary.id] = status
    statusErrorMap[summary.id] = undefined
  } catch (caught) {
    if (serverId.value !== requestedServer) return
    statusErrorMap[summary.id] = errorMessage(caught)
  }
}

async function loadServerData(): Promise<void> {
  if (!serverId.value) return
  const seq = ++loadSeq
  const requestedServer = serverId.value
  loadingStacks.value = true
  stacksError.value = ''
  try {
    const list = await listStacks(requestedServer)
    if (seq !== loadSeq) return
    stacks.value = list.filter(
      (item) => item.app === WORKSTATION_APP_ID || item.id.startsWith('workstation-') || item.id.startsWith('goldcage-')
    )
    for (const key of Object.keys(statusMap)) delete statusMap[key]
    for (const key of Object.keys(statusErrorMap)) delete statusErrorMap[key]
    await Promise.all(stacks.value.map((summary) => refreshStatus(summary)))
  } catch (caught) {
    if (seq !== loadSeq) return
    stacks.value = []
    stacksError.value = errorMessage(caught)
  } finally {
    if (seq === loadSeq) loadingStacks.value = false
  }
}

async function chooseServer(nextServerId: string): Promise<void> {
  if (!nextServerId || nextServerId === serverId.value) return
  serverId.value = nextServerId
  await writePluginStorage(LAST_SERVER_KEY, nextServerId)
  stacks.value = []
  banner.value = null
  await loadServerData()
}

async function bootstrap(): Promise<void> {
  try {
    const info = await sc.ready.catch(() => null)
    hostInfo.value = info
    applyTheme(info?.theme)
    const hostServers = await listHosts()
    servers.value = Array.isArray(hostServers) ? hostServers : []
    bindings.value = await readPluginStorage<Record<string, StoredBinding>>(BINDINGS_KEY, {})
    const remembered = await readPluginStorage<string>(LAST_SERVER_KEY, '')
    const initial =
      servers.value.find((server) => server.id === remembered)?.id ??
      servers.value.find((server) => server.id === info?.currentServerId)?.id ??
      servers.value[0]?.id ??
      ''
    serverId.value = initial
    if (initial) await loadServerData()
  } catch (caught) {
    bootError.value = errorMessage(caught)
  } finally {
    bootstrapped.value = true
  }
}

function openCreate(): void {
  if (!selectedServer.value) return
  createError.value = ''
  createProgress.value = []
  createBusyLabel.value = ''
  createBusy.value = false
  createOpen.value = true
  void refreshRelayOptions()
}

function occupiedPorts(): number[] {
  const ports: number[] = []
  for (const status of Object.values(statusMap)) {
    for (const endpoint of status?.endpoints ?? []) {
      if (Number.isInteger(endpoint.hostPort) && endpoint.hostPort > 0) ports.push(endpoint.hostPort)
    }
  }
  return ports
}

function placeholderBinding(): RelayEgressBinding {
  return {
    workloadId: 'pending',
    workloadName: 'pending',
    controlServerId: 'pending',
    nodeId: 'pending',
    nodeName: 'pending',
    controlUrl: 'https://pending.invalid',
    caPem: 'PENDING',
    enrollmentToken: 'PENDING',
    enrollmentExpiresAt: 0
  }
}

async function createWorkstation(input: CreateWorkstationRequest): Promise<void> {
  if (!selectedServer.value || createBusy.value) return
  const server = selectedServer.value
  const stackId = makeStackId(stacks.value.map((item) => item.id))
  const hostPort = pickHostPort(stackId, occupiedPorts())
  const caAt = Date.now()
  createBusy.value = true
  createError.value = ''
  createProgress.value = []
  createBusyLabel.value = '正在检查服务器…'
  activeCreateStackId = stackId
  activeCreateServerId = server.id

  let bound: RelayEgressBinding | null = null
  let bindingSaved = false
  let applied = false
  try {
    const base = {
      stackId,
      name: input.name,
      serverName: server.name,
      hostPort,
      memoryLimit: input.memoryLimit,
      displayScale: input.displayScale,
      resolution: input.resolution,
      buildProxy: input.buildProxy || undefined
    }
    const preflightSpec =
      input.egress.mode === 'relay'
        ? buildWorkstationStack({ ...base, egress: { kind: 'relay', binding: placeholderBinding() } })
        : buildWorkstationStack({ ...base, egress: { kind: 'socks5', ...input.egress } })

    const plan: StackPlan = await planStack(server.id, preflightSpec)
    if (!plan.ok) {
      const detail = plan.checks
        .filter((check) => !check.ok)
        .map((check) => `${check.title}${check.detail ? `：${check.detail}` : ''}`)
      createError.value = [...(detail.length ? detail : []), ...(plan.errors ?? [])].join('；') || '这台服务器还不满足创建条件'
      return
    }

    let finalSpec: StackSpec = preflightSpec
    if (input.egress.mode === 'relay') {
      createBusyLabel.value = '正在创建工作机出口…'
      bound = await bindRelayEgress({
        controlServerId: input.egress.controlServerId,
        nodeId: input.egress.nodeId,
        name: `Workstation · ${input.name}`.slice(0, 100),
        ownerLabel: `${server.name} / ${input.name} · ${stackId}`.slice(0, 220)
      })
      await setBinding(stackId, {
        mode: 'relay',
        controlServerId: bound.controlServerId,
        workloadId: bound.workloadId,
        nodeId: bound.nodeId,
        nodeName: bound.nodeName,
        createdAt: caAt
      })
      bindingSaved = true
      finalSpec = buildWorkstationStack({ ...base, egress: { kind: 'relay', binding: bound } })
    }

    createBusyLabel.value = '正在准备工作机（首次构建可能较久）…'
    const report = await applyStack(server.id, finalSpec)
    if (!report.ok) {
      const lastFailed = [...(report.steps ?? [])].reverse().find((step) => step.status === 'failed')
      throw new Error(
        report.error ||
          lastFailed?.message ||
          '工作机没有创建成功，请查看计划阶段或服务器 Docker 日志'
      )
    }
    applied = true
    if (input.egress.mode === 'socks5') {
      await setBinding(stackId, { mode: 'socks5', createdAt: caAt })
    }
    createOpen.value = false
    highlightedId.value = stackId
    if (highlightTimer) window.clearTimeout(highlightTimer)
    highlightTimer = window.setTimeout(() => (highlightedId.value = ''), 7000)
    announce('success', `工作机「${input.name}」已经准备好，可以打开桌面。`)
    await loadServerData()
  } catch (caught) {
    let message = errorMessage(caught)
    if (bound) {
      try {
        await revokeRelayEgress({
          controlServerId: bound.controlServerId,
          workloadId: bound.workloadId
        })
        if (bindingSaved) await setBinding(stackId, null)
      } catch (cleanupError) {
        message += `；Relay 出口未能自动撤销（${bound.workloadId}）：${errorMessage(cleanupError)}`
      }
    }
    createError.value = message
    if (!applied) await loadServerData().catch(() => undefined)
  } finally {
    createBusy.value = false
    createBusyLabel.value = ''
    activeCreateStackId = ''
    activeCreateServerId = ''
  }
}

async function openWorkstation(summary: StackSummary): Promise<void> {
  if (busyMap[summary.id]) return
  const server = selectedServer.value
  if (!server) return
  busyMap[summary.id] = 'open'
  try {
    const result = await openStackEndpoint(server.id, summary.id, WORKSTATION_ENDPOINT)
    try {
      await openDesktopWindow({
        serverId: server.id,
        title: `${summary.title} · 桌面`,
        url: result.url
      })
      announce(
        'success',
        `已在 ServerCraft 的窗口中打开「${summary.title}」。如果看不到，请从底部任务栏或 Mission Control 切过去。`
      )
    } catch (windowError) {
      announce(
        'info',
        `桌面入口已准备好，但宿主无法打开内嵌窗口（${errorMessage(windowError)}）。可点这里在新浏览器标签打开。`,
        { url: result.url, href: result.url }
      )
    }
  } catch (caught) {
    announce('error', `打开桌面失败：${errorMessage(caught)}`)
  } finally {
    busyMap[summary.id] = null
  }
}

async function runAction(summary: StackSummary, action: 'start' | 'stop' | 'restart'): Promise<void> {
  if (busyMap[summary.id]) return
  busyMap[summary.id] = action
  try {
    const report = await stackAction(serverId.value, summary.id, action)
    if (!report.ok) throw new Error(report.error || '操作没有成功，请查看日志')
    const verb = action === 'start' ? '已启动' : action === 'stop' ? '已停止' : '已重启'
    announce('success', `${summary.title}${verb}。`)
    await refreshStatus(summary)
  } catch (caught) {
    announce('error', `操作失败：${errorMessage(caught)}`)
  } finally {
    busyMap[summary.id] = null
  }
}

function openLogs(summary: StackSummary): void {
  logsTarget.value = { summary, status: statusMap[summary.id] }
  logsOpen.value = true
}

function openRemove(summary: StackSummary): void {
  removeTarget.value = { summary, binding: bindings.value[summary.id] }
  removeError.value = ''
  removeOpen.value = true
}

async function removeWorkstation(deleteData: boolean): Promise<void> {
  const target = removeTarget.value
  if (!target || removeBusy.value) return
  removeBusy.value = true
  removeError.value = ''
  const server = selectedServer.value
  try {
    if (!server) throw new Error('当前服务器已不在列表中')
    const report = await removeStack(server.id, target.summary.id, deleteData)
    if (!report.ok) throw new Error(report.error || '删除工作机失败，请查看服务器状态')
    const binding = target.binding
    let relayWarning = ''
    if (binding?.mode === 'relay' && binding.controlServerId && binding.workloadId) {
      try {
        await revokeRelayEgress({
          controlServerId: binding.controlServerId,
          workloadId: binding.workloadId
        })
        await setBinding(target.summary.id, null)
      } catch (caught) {
        relayWarning = `工作机已删除，但 Relay 出口（${binding.workloadId}）没有撤销：${errorMessage(caught)}。请到 RelayCraft 里手动吊销。`
      }
    } else {
      await setBinding(target.summary.id, null)
    }
    removeOpen.value = false
    removeTarget.value = null
    announce(
      relayWarning ? 'error' : 'success',
      relayWarning ||
        (deleteData
          ? '工作机、出口和登录数据已删除。'
          : '工作机已删除，登录数据保留在服务器的数据卷里。')
    )
    await loadServerData()
  } catch (caught) {
    removeError.value = errorMessage(caught)
  } finally {
    removeBusy.value = false
  }
}

async function openRelayApp(): Promise<void> {
  try {
    await sc.request('apps.open', { appId: 'relay' })
  } catch (caught) {
    announce('error', `打不开 RelayCraft：${errorMessage(caught)}`)
  }
}

onMounted(() => {
  applyTheme('dark')
  unlisten = subscribeStackProgress((event) => {
    if (
      createBusy.value &&
      activeCreateServerId === serverId.value &&
      event.stackId === activeCreateStackId
    ) {
      createProgress.value = [...createProgress.value, event].slice(-120)
      if (event.status === 'running') createBusyLabel.value = event.message || '正在准备工作机…'
    }
  })
  void bootstrap()
})

onUnmounted(() => {
  unlisten?.()
  if (highlightTimer) window.clearTimeout(highlightTimer)
  if (bannerTimer) window.clearTimeout(bannerTimer)
})
</script>

<template>
  <div class="app-shell">
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 64 64" width="46" height="46" role="presentation">
            <defs>
              <radialGradient id="goldenHalo" cx="50%" cy="40%" r="65%">
                <stop offset="0%" stop-color="#f6d38d" stop-opacity=".34" />
                <stop offset="100%" stop-color="#e7a843" stop-opacity="0" />
              </radialGradient>
            </defs>
            <circle cx="32" cy="32" r="31" fill="url(#goldenHalo)" />
            <circle cx="32" cy="13" r="5.2" fill="none" stroke="currentColor" stroke-width="2.2" />
            <path
              d="M17 24c0-6.2 6.7-11 15-11s15 4.8 15 11v24H17z"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linejoin="round"
            />
            <path
              d="M23.5 24v24M32 24v24M40.5 24v24M14 48h36"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
            />
            <path d="M28 34c2.3 2 5.7 2 8 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
        </div>
        <div>
          <div class="brand-line">
            <h1>Workstation</h1>
            <span class="brand-tag">工作机</span>
          </div>
          <p class="brand-sub">在自己的服务器上，给 Claude 一台独立的电脑。</p>
        </div>
      </div>

      <div class="topbar-actions">
        <label class="server-picker" :title="'选择要在哪台服务器上管理工作机'">
          <span class="server-picker-label">服务器</span>
          <select
            :value="serverId"
            :disabled="!servers.length || createOpen || loadingStacks"
            @change="chooseServer(($event.target as HTMLSelectElement).value)"
          >
            <option v-if="!servers.length" value="">还没有服务器</option>
            <option v-for="server in servers" :key="server.id" :value="server.id">
              {{ server.name }} · {{ hostPlatformLabel(server) }}
            </option>
          </select>
        </label>
        <button
          class="btn btn-primary new-btn"
          type="button"
          :disabled="!selectedServer || loadingStacks"
          @click="openCreate"
        >
          <span aria-hidden="true">＋</span>
          新建工作机
        </button>
      </div>
    </header>

    <main class="main-area">
      <div v-if="!bootstrapped" class="page-state">
        <span class="spinner" aria-hidden="true" />
        <p>正在连接 ServerCraft…</p>
      </div>
      <div v-else-if="bootError" class="page-state error-state">
        <div class="state-symbol">!</div>
        <h2>Workstation 还没有连上 ServerCraft</h2>
        <p>{{ bootError }}</p>
        <p class="muted">请从 ServerCraft 的应用市场打开这个应用；需要 ServerCraft 0.2.0 或更高版本。</p>
      </div>
      <div v-else-if="!servers.length" class="page-state">
        <div class="state-symbol">＋</div>
        <h2>先在 ServerCraft 里添加一台服务器</h2>
        <p>Workstation 需要一台装有 Linux、Docker Compose 和 <code>/dev/net/tun</code> 的服务器来承载工作机。</p>
      </div>
      <template v-else>
        <section class="lede">
          <div>
            <p class="eyebrow">隔离的 Claude 桌面</p>
            <h2>一台工作机，就是一个<br /><em>只属于 Claude 的房间。</em></h2>
            <p class="lede-copy">
              选择服务器和出口，创建、打开、停止都在这里。每台工作机有自己的登录数据、身份和固定出口；
              ServerCraft 通过 SSH 为你打开桌面，不把它暴露到公网。
            </p>
          </div>
          <div class="lede-aside" aria-hidden="true">
            <div class="orbit-ring ring-one" />
            <div class="orbit-ring ring-two" />
            <div class="orbit-core">
              <span>03</span>
              <small>独立边界</small>
            </div>
            <span class="orbit-caption">固定出口 · 独立身份 · 独立数据</span>
          </div>
        </section>

        <Transition name="banner">
          <div v-if="banner" class="banner" :class="`banner-${banner.kind}`" role="status">
            <span class="banner-mark" aria-hidden="true">
              {{ banner.kind === 'error' ? '!' : banner.kind === 'success' ? '✓' : 'i' }}
            </span>
            <span class="banner-text">
              {{ banner.text }}
              <a
                v-if="banner.href"
                class="banner-link"
                :href="banner.href"
                target="_blank"
                rel="noopener noreferrer"
              >打开桌面 ↗</a>
            </span>
            <button class="banner-close" type="button" aria-label="关闭提示" @click="banner = null">✕</button>
          </div>
        </Transition>
        <div v-if="stacksError" class="banner banner-error" role="alert">
          <span class="banner-mark" aria-hidden="true">!</span>
          <span class="banner-text">{{ stacksError }}</span>
        </div>
        <div v-if="statusFailures.length" class="banner banner-warn" role="status">
          <span class="banner-mark" aria-hidden="true">!</span>
          <span class="banner-text">
            {{ statusFailures[0].title }} 的状态暂时读不到：{{ statusFailures[0].error }}
            <span v-if="statusFailures.length > 1">（另外 {{ statusFailures.length - 1 }} 台也有同样问题）</span>
          </span>
        </div>

        <div class="section-bar">
          <div class="section-title-line">
            <h3>工作机</h3>
            <span v-if="workstations.length" class="count-pill">{{ workstations.length }}</span>
            <span v-if="workstations.length" class="running-count">{{ runningCount }} 台运行中</span>
          </div>
          <button class="refresh-btn" type="button" :disabled="loadingStacks" @click="loadServerData">
            <span class="refresh-glyph" :class="{ spinning: loadingStacks }" aria-hidden="true">↻</span>
            刷新
          </button>
        </div>

        <div v-if="loadingStacks && !workstations.length" class="skeleton-grid" aria-label="正在加载">
          <div v-for="n in 2" :key="n" class="skeleton-card">
            <span class="skeleton-line w30" />
            <span class="skeleton-line w55 tall" />
            <span class="skeleton-line w75" />
            <span class="skeleton-line w45" />
          </div>
        </div>

        <div v-else-if="!workstations.length" class="empty-state">
          <div class="empty-cage" aria-hidden="true">
            <svg viewBox="0 0 64 64" width="58" height="58">
              <circle cx="32" cy="12" r="5" fill="none" stroke="currentColor" stroke-width="2" />
              <path d="M17 23c0-6 6.7-11 15-11s15 5 15 11v27H17zM23.5 23v27M32 23v27M40.5 23v27M14 50h36" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </div>
          <h3>这里还没有工作机</h3>
          <p>
            先准备一个固定出口（RelayCraft 节点或已有的 SOCKS5），然后创建第一台 Workstation 工作机。
            第一次构建桌面镜像需要一些时间。
          </p>
          <button class="btn btn-primary" type="button" @click="openCreate">＋ 新建第一台工作机</button>
          <p v-if="relayError" class="empty-hint">Relay 出口列表未读取：{{ relayError }}</p>
        </div>

        <div v-else class="card-grid">
          <WorkstationCard
            v-for="summary in workstations"
            :key="summary.id"
            :summary="summary"
            :status="statusMap[summary.id]"
            :binding="bindings[summary.id]"
            :busy="busyMap[summary.id]"
            :highlighted="summary.id === highlightedId"
            @open="openWorkstation(summary)"
            @action="(action) => runAction(summary, action)"
            @logs="openLogs(summary)"
            @remove="openRemove(summary)"
          />
        </div>

        <p class="footnote">
          工作机隔离的是 Claude 看到的电脑环境，不是防恶意代码的沙箱；请遵守 Claude 的使用条款，
          不要把它当成“防封号”或匿名保证。
          <span class="footnote-version">插件 v{{ APP_VERSION }} · 宿主 {{ hostInfo?.hostVersion || '未知' }}</span>
        </p>
      </template>
    </main>

    <CreateWorkstationModal
      v-model="createOpen"
      :server="selectedServer"
      :relay-networks="relayNetworks"
      :relay-loading="relayLoading"
      :relay-error="relayError"
      :busy="createBusy"
      :busy-label="createBusyLabel"
      :progress="createProgress"
      :error-text="createError"
      @submit="createWorkstation"
      @open-relay-app="openRelayApp"
    />

    <LogsModal
      v-if="logsTarget"
      :open="logsOpen"
      :server-id="serverId"
      :stack-id="logsTarget.summary.id"
      :title="logsTarget.summary.title"
      :services="logServices"
      @close="logsOpen = false"
    />

    <RemoveWorkstationModal
      v-if="removeTarget"
      :open="removeOpen"
      :title="removeTarget.summary.title"
      :name="removeTarget.summary.title.replace(/^Workstation\s*[·:：-]\s*/, '').trim() || removeTarget.summary.id"
      :stack-id="removeTarget.summary.id"
      :binding="removeTarget.binding"
      :busy="removeBusy"
      :error-text="removeError"
      @close="removeOpen = false"
      @submit="removeWorkstation"
    />
  </div>
</template>
