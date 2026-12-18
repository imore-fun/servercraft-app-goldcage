import sc from './sdk'
import type {
  HostServerInfo,
  RelayEgressBinding,
  RelayEgressNetwork,
  StackEndpointOpened,
  StackPlan,
  StackProgress,
  StackActionReport,
  StackRemoveReport,
  StackReport,
  StackSpec,
  StackStatus,
  StackSummary,
  UnlistenFn
} from '@/types/host'

const LONG = { timeoutMs: 0 }

/**
 * 受管主机目录（SDK 1.3+）：包含 platform/access/arch/wslDistro/capabilities。
 * 旧宿主没有 hosts.list 时回退到 servers.list（缺少平台字段，界面按 Linux 展示）。
 */
export async function listHosts(): Promise<HostServerInfo[]> {
  const hosts = sc.hosts
  if (hosts && typeof hosts.list === 'function') {
    return await hosts.list()
  }
  return await sc.servers()
}

export function errorMessage(error: unknown): string {
  if (typeof error === 'string') return error
  if (error instanceof Error) return error.message
  if (error && typeof error === 'object' && 'message' in error) {
    const message = (error as { message?: unknown }).message
    if (typeof message === 'string' && message) return message
  }
  try {
    const text = JSON.stringify(error)
    if (text && text !== '{}') return text
  } catch {
    // ignore unserializable values
  }
  return String(error)
}

export function listRelayEgresses(): Promise<RelayEgressNetwork[]> {
  return sc.request('egress.relayOptions') as Promise<RelayEgressNetwork[]>
}

export function bindRelayEgress(input: {
  controlServerId: string
  nodeId: string
  name: string
  ownerLabel: string
}): Promise<RelayEgressBinding> {
  return sc.request('egress.bindRelay', input) as Promise<RelayEgressBinding>
}

export function revokeRelayEgress(input: {
  controlServerId: string
  workloadId: string
}): Promise<void> {
  return sc.request('egress.revokeRelay', input) as Promise<void>
}

export function listStacks(serverId: string): Promise<StackSummary[]> {
  return sc.request('stacks.list', { serverId }) as Promise<StackSummary[]>
}

export function planStack(serverId: string, spec: StackSpec): Promise<StackPlan> {
  return sc.request('stacks.plan', { serverId, spec }, LONG) as Promise<StackPlan>
}

export function applyStack(serverId: string, spec: StackSpec): Promise<StackReport> {
  return sc.request('stacks.apply', { serverId, spec }, LONG) as Promise<StackReport>
}

export function getStackStatus(serverId: string, stackId: string): Promise<StackStatus> {
  return sc.request('stacks.status', { serverId, stackId }, LONG) as Promise<StackStatus>
}

export function stackAction(
  serverId: string,
  stackId: string,
  action: 'start' | 'stop' | 'restart'
): Promise<StackActionReport> {
  return sc.request(
    'stacks.action',
    { serverId, stackId, action },
    LONG
  ) as Promise<StackActionReport>
}

export function getStackLogs(
  serverId: string,
  stackId: string,
  service?: string,
  tail = 200
): Promise<string> {
  return sc.request('stacks.logs', {
    serverId,
    stackId,
    ...(service ? { service } : {}),
    tail
  }, LONG).then((result) => (typeof result === 'string' ? result : JSON.stringify(result ?? '')))
}

export function removeStack(
  serverId: string,
  stackId: string,
  deleteData = false
): Promise<StackRemoveReport> {
  return sc.request(
    'stacks.remove',
    { serverId, stackId, deleteData },
    LONG
  ) as Promise<StackRemoveReport>
}

export function openStackEndpoint(
  serverId: string,
  stackId: string,
  endpoint: string
): Promise<StackEndpointOpened> {
  return sc.request('stacks.openEndpoint', {
    serverId,
    stackId,
    endpoint
  }, LONG) as Promise<StackEndpointOpened>
}

/** 在 ServerCraft 桌面的内置窗口里显示本机 Workstation 入口。 */
export function openDesktopWindow(input: {
  serverId: string
  title: string
  url: string
}): Promise<{ windowId: string }> {
  return sc.request('apps.open', {
    appId: 'workstation-desktop',
    params: input
  }) as Promise<{ windowId: string }>
}

export function subscribeStackProgress(
  handler: (event: StackProgress) => void
): UnlistenFn {
  return sc.on('stacks.progress', (payload) => {
    if (payload && typeof payload === 'object') handler(payload as StackProgress)
  })
}

export async function copyText(text: string): Promise<boolean> {
  if (sc.copyText) {
    try {
      const result = await sc.copyText(text)
      return Boolean(result?.copied)
    } catch {
      // fall through to the browser API (opaque sandbox often blocks it)
    }
  }
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

export async function readPluginStorage<T>(key: string, fallback: T): Promise<T> {
  try {
    const value = sc.storageGet ? await sc.storageGet(key) : null
    return (value as T | null) ?? fallback
  } catch {
    return fallback
  }
}

export async function writePluginStorage(key: string, value: unknown): Promise<void> {
  try {
    if (sc.storageSet) await sc.storageSet(key, value)
  } catch {
    // UI preferences/binding cache are best-effort; host state stays authoritative
  }
}
