import type {
  HostReadyInfo,
  ServerCraftPluginClient,
  ServerCraftPluginGlobal
} from '@/types/host'

function unavailable(reason: string): ServerCraftPluginClient {
  const fail = (method: string): Promise<never> =>
    Promise.reject(new Error(`${reason}：${method} 不可用`))
  return {
    ready: Promise.resolve({
      appId: 'workstation',
      theme: 'dark',
      locale: 'zhCN',
      permissions: []
    } satisfies HostReadyInfo),
    request: (method) => fail(method),
    hostInfo: () => fail('host.info'),
    capabilities: () => Promise.resolve([]),
    servers: () => fail('servers.list'),
    currentServer: () => fail('servers.current'),
    hosts: {
      list: () => fail('hosts.list')
    },
    copyText: () => fail('copyText'),
    storageGet: () => fail('storage.get'),
    storageSet: () => fail('storage.set'),
    on: () => () => undefined
  }
}

const factory =
  typeof window !== 'undefined'
    ? (window as unknown as { ServerCraftPlugin?: ServerCraftPluginGlobal }).ServerCraftPlugin
    : undefined

const sc: ServerCraftPluginClient =
  factory && typeof factory.createClient === 'function'
    ? factory.createClient({ timeoutMs: 30000 })
    : unavailable('未检测到 ServerCraft 宿主')

export default sc
