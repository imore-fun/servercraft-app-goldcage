/** 宿主 Plugin SDK 与 ServerCraft 工作机/出口命令的契约类型。 */

export type UnlistenFn = () => void

export interface HostServerInfo {
  id: string
  name: string
  host: string
  port?: number
  group?: string
  status?: string
  agentAvailable?: boolean
  /** 主机平台：linux | macos | windows（缺省按 linux） */
  platform?: 'linux' | 'macos' | 'windows' | string
  /** 访问方式：ssh | local（缺省按 ssh） */
  access?: 'ssh' | 'local' | string
  /** CPU 架构（如 x86_64 / arm64） */
  arch?: string
  /** Windows 主机的 WSL2 发行版 */
  wslDistro?: string
  /** 宿主推导的能力标签（hosts.list 返回）：server | workstation */
  capabilities?: string[]
}

export interface HostReadyInfo {
  protocolVersion?: number
  sdkVersion?: string
  hostVersion?: string | null
  capabilities?: string[]
  appId?: string
  appVersion?: string | null
  permissions?: string[]
  theme?: string
  locale?: string
  currentServerId?: string | null
}

export interface ServerCraftPluginClient {
  ready: Promise<HostReadyInfo>
  request(
    method: string,
    params?: Record<string, unknown>,
    opts?: { timeoutMs?: number }
  ): Promise<unknown>
  hostInfo(): Promise<HostReadyInfo>
  capabilities(): Promise<string[]>
  servers(): Promise<HostServerInfo[]>
  currentServer(): Promise<HostServerInfo | null>
  /** 受管主机目录（SDK 1.3+）：比 servers() 多 platform/access/arch/wslDistro/capabilities */
  hosts: {
    list(): Promise<HostServerInfo[]>
  }
  copyText?(text: string): Promise<{ copied: boolean }>
  storageGet?(key: string): Promise<unknown>
  storageSet?(key: string, value: unknown): Promise<unknown>
  on(topic: string, handler: (data: unknown) => void): UnlistenFn
}

export interface ServerCraftPluginGlobal {
  protocolVersion?: number
  sdkVersion?: string
  createClient(options?: {
    timeoutMs?: number
    onReady?: (info: HostReadyInfo) => void
  }): ServerCraftPluginClient
}

export interface StackFile {
  name: string
  content: string
}

export interface StackBuild {
  id: string
  sourceUrl: string
  sourceSha256: string
  dockerfile: string
  args?: Record<string, string>
}

export interface StackHealthHttp {
  kind: 'http'
  url: string
  expect?: number
  timeoutSeconds?: number
}

export interface StackHealthTcp {
  kind: 'tcp'
  host: string
  port: number
  timeoutSeconds?: number
}

export type StackHealth = StackHealthHttp | StackHealthTcp

export interface StackService {
  id: string
  image?: string
  build?: string
  hostname?: string
  command?: string[]
  env?: Record<string, string>
  ports?: Array<{ hostPort: number; containerPort: number }>
  fileMounts?: Array<{ file: string; target: string; readOnly?: boolean }>
  volumeMounts?: Array<{ volume: string; target: string; readOnly?: boolean }>
  networkMode?: string
  dependsOn?: string[]
  capAdd?: string[]
  devices?: string[]
  tmpfs?: string[]
  shmSize?: string
  memLimit?: string
  extraHosts?: string[]
  health?: StackHealth
}

export interface StackSpec {
  schema: 'servercraft.stack/1'
  id: string
  app: string
  title: string
  version: string
  description?: string
  files?: StackFile[]
  builds?: StackBuild[]
  services: StackService[]
  endpoints?: Array<{ name: string; hostPort: number }>
}

export interface StackProgress {
  stackId: string
  service?: string
  step: string
  status: 'running' | 'ok' | 'failed'
  message: string
}

export interface StackReportService {
  id: string
  status: string
  health: string
  error?: string
}

export interface StackReport {
  ok: boolean
  stackId: string
  action?: string
  app?: string
  title?: string
  version?: string
  status?: string
  services: StackReportService[]
  steps: StackProgress[]
  warnings: string[]
  error?: string | null
}

export interface StackActionReport {
  ok: boolean
  stackId: string
  action: string
  outcome?: string
  status?: StackStatus
  steps?: StackProgress[]
  warnings?: string[]
  error?: string | null
}

export interface StackRemoveReport {
  ok: boolean
  stackId: string
  status?: string
  deletedVolumes?: string[]
  retainedVolumes?: string[]
  steps?: StackProgress[]
  warnings?: string[]
  error?: string | null
}

export interface StackSummary {
  id: string
  app: string
  title: string
  version: string
  serverId: string
  description?: string
  status?: string
  specSha256?: string
  updatedAt?: number
  services?: string[]
  volumes?: string[]
  endpoints?: Array<{ name: string; hostPort: number }>
}

export interface StackStatusService {
  id: string
  state: string
  health: string
  error?: string
  image?: string
  container?: string
  ports?: Array<{ hostPort: number; containerPort: number }>
}

export interface StackEndpointStatus {
  name: string
  hostPort: number
  url?: string
  reachable?: boolean
}

export interface StackStatus {
  stackId: string
  app: string
  title: string
  version: string
  installed: boolean
  state: string
  services: StackStatusService[]
  endpoints: StackEndpointStatus[]
  updatedAt?: number
  specSha256?: string
  warnings?: string[]
}

export interface StackPlanCheck {
  id: string
  title: string
  ok: boolean
  detail?: string
  hint?: string
  blocking?: boolean
}

export interface StackPlan {
  ok: boolean
  errors: string[]
  warnings: string[]
  checks: StackPlanCheck[]
  imageBuilds?: Array<{
    id: string
    tag: string
    alreadyExists?: boolean
    dockerfile?: string
    sourceSha256?: string
  }>
  stackId?: string
  app?: string
  title?: string
  version?: string
  action?: string
  current?: { version: string; specSha256: string; updatedAt: number }
}

export interface StackEndpointOpened {
  url: string
  endpoint: string
}

export interface RelayEgressNode {
  id: string
  name: string
  region?: string
  online: boolean
  status?: string
}

export interface RelayEgressNetwork {
  controlServerId: string
  serverName: string
  publicUrl: string
  nodes: RelayEgressNode[]
  error?: string
}

export interface RelayEgressBinding {
  workloadId: string
  workloadName: string
  controlServerId: string
  nodeId: string
  nodeName: string
  controlUrl: string
  caPem: string
  enrollmentToken: string
  enrollmentExpiresAt: number
}

export interface StoredBinding {
  mode: 'relay' | 'socks5'
  controlServerId?: string
  workloadId?: string
  nodeId?: string
  nodeName?: string
  createdAt: number
}

export type EgressDraft =
  | { mode: 'relay'; controlServerId: string; nodeId: string; nodeName: string }
  | { mode: 'socks5'; host: string; port: number }

export interface CreateWorkstationRequest {
  name: string
  egress: EgressDraft
  memoryLimit: string
  displayScale: 1 | 2
  resolution: { width: number; height: number } | null
  buildProxy: string
}
