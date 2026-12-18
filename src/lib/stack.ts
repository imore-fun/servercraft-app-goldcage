import type {
  RelayEgressBinding,
  StackBuild,
  StackSpec
} from '@/types/host'
import {
  APP_VERSION,
  RELAY_GATEWAY_IMAGE,
  SINGBOX_IMAGE,
  UPSTREAM_SOURCE_SHA256,
  UPSTREAM_SOURCE_URL,
  WORKSTATION_APP_ID,
  WORKSTATION_ENDPOINT
} from './release'

export interface BuildStackInput {
  stackId: string
  name: string
  serverName: string
  hostPort: number
  memoryLimit: string
  displayScale: 1 | 2
  buildProxy?: string
  egress:
    | { kind: 'relay'; binding: RelayEgressBinding }
    | { kind: 'socks5'; host: string; port: number }
}

export function validateWorkstationName(name: string): string | null {
  const value = name.trim()
  if (!value) return '给这台工作机起个名字'
  if (value.length > 60) return '名字不能超过 60 个字符'
  if (/[\u0000-\u001f\u007f]/.test(value)) return '名字里不能有控制字符'
  return null
}

export function validateBuildProxy(value: string): string | null {
  const v = value.trim()
  if (!v) return null
  if (!/^https?:\/\/[^\s]+$/i.test(v)) return '构建代理要写成 http://主机:端口'
  return null
}

export function validateSocksHost(host: string): string | null {
  const value = host.trim()
  if (!value) return '填写 SOCKS5 主机'
  if (!/^[A-Za-z0-9._:-]+$/.test(value)) return '主机只能是域名、IP 或 host.docker.internal'
  return null
}

export function validatePort(port: number): string | null {
  if (!Number.isInteger(port) || port < 1 || port > 65535) return '端口必须在 1 到 65535 之间'
  return null
}

export function makeStackId(taken: Iterable<string>): string {
  const used = new Set(taken)
  let attempt = 0
  while (attempt < 50) {
    const bytes = new Uint8Array(4)
    crypto.getRandomValues(bytes)
    const suffix = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
    const id = `goldcage-${suffix}`
    if (!used.has(id)) return id
    attempt += 1
  }
  // 极不可能走到这里：退化到时间戳后缀，仍保持合法的 stack id。
  const stamp = Date.now().toString(36).replace(/[^a-z0-9]/g, '').slice(-8)
  return `goldcage-${stamp}`
}

export function pickHostPort(stackId: string, occupied: Iterable<number>): number {
  const used = new Set(occupied)
  const suffix = stackId.replace(/^goldcage-/, '')
  const seed = Number.parseInt(suffix || '0', 16) || 1
  for (let i = 0; i < 900; i += 1) {
    const port = 3100 + ((seed + i) % 900)
    if (port !== 3100 && !used.has(port)) return port
  }
  return 3100
}

const HOST_NAMES = [
  'alex', 'amy', 'andrew', 'anna', 'ben', 'beth', 'brian', 'carlos', 'chris', 'claire',
  'daniel', 'david', 'diana', 'emily', 'emma', 'eric', 'ethan', 'grace', 'hannah', 'henry',
  'isaac', 'jack', 'james', 'jason', 'jenny', 'jessica', 'john', 'jordan', 'josh', 'julia',
  'kate', 'kevin', 'kyle', 'laura', 'leo', 'linda', 'lucas', 'luke', 'maria', 'mark',
  'matt', 'maya', 'megan', 'michael', 'mike', 'nate', 'nick', 'nina', 'noah', 'olivia',
  'omar', 'paul', 'peter', 'rachel', 'ryan', 'sam', 'sara', 'sean', 'sophia', 'steve',
  'tom', 'tony', 'tyler', 'victor', 'will', 'zoe', 'aaron', 'adam', 'alan', 'amber',
  'angela', 'ashley', 'austin', 'blake', 'brandon', 'caleb', 'cameron', 'chloe', 'cody',
  'colin', 'dan', 'derek', 'dylan', 'elena', 'eli', 'evan', 'felix', 'frank', 'gavin',
  'hailey', 'ian', 'ivan', 'jake', 'jared', 'jeff', 'joel', 'kai', 'karen', 'leah',
  'lily', 'logan', 'mason', 'max', 'mia', 'nathan', 'owen', 'quinn', 'ray', 'riley',
  'rob', 'ruby', 'scott', 'seth', 'simon', 'tara', 'theo', 'tim', 'tina', 'wes',
  'xavier', 'yuri', 'zack'
]

const HOST_SUFFIXES = ['desktop', 'desktop', 'desktop', 'pc', 'pc', 'workstation', 'linux', 'debian', 'dev', 'home', 'office', 'tower']

function randomIndex(length: number): number {
  const bytes = new Uint32Array(1)
  crypto.getRandomValues(bytes)
  return bytes[0] % length
}

export function makeHostname(): string {
  const first = HOST_NAMES[randomIndex(HOST_NAMES.length)]
  if (randomIndex(10) === 0) return first
  return `${first}-${HOST_SUFFIXES[randomIndex(HOST_SUFFIXES.length)]}`
}

function shortId(stackId: string): string {
  return stackId.replace(/^goldcage-/, '').replace(/[^a-z0-9]/g, '').slice(0, 8) || 'ws'
}

export function makeSingBoxConfig(
  outboundServer: string,
  outboundPort: number,
  allowHostDockerInternal = false
): string {
  return JSON.stringify(
    {
      log: { level: 'warn', timestamp: true },
      dns: {
        servers: [
          {
            tag: 'remote',
            type: 'https',
            server: '1.1.1.1',
            detour: 'upstream-proxy'
          },
          { tag: 'local', type: 'local' }
        ],
        rules: allowHostDockerInternal
          ? [{ domain: ['host.docker.internal'], server: 'local' }]
          : [],
        final: 'remote',
        strategy: 'ipv4_only',
        optimistic: { enabled: true, timeout: '1h' }
      },
      inbounds: [
        {
          type: 'tun',
          tag: 'tun-in',
          interface_name: 'tun0',
          address: ['172.19.0.1/30'],
          auto_route: true,
          strict_route: true,
          stack: 'gvisor',
          route_exclude_address: ['127.0.0.0/8', '172.16.0.0/12', '192.168.65.0/24']
        }
      ],
      outbounds: [
        {
          type: 'socks',
          tag: 'upstream-proxy',
          server: outboundServer,
          server_port: outboundPort,
          version: '5'
        }
      ],
      route: {
        auto_detect_interface: true,
        default_domain_resolver: 'local',
        rules: [{ action: 'sniff' }, { protocol: 'dns', action: 'hijack-dns' }],
        final: 'upstream-proxy'
      }
    },
    null,
    2
  )
}

function buildArgs(buildProxy?: string): Record<string, string> | undefined {
  const proxy = buildProxy?.trim()
  if (!proxy) return undefined
  return {
    HTTP_PROXY: proxy,
    HTTPS_PROXY: proxy,
    http_proxy: proxy,
    https_proxy: proxy,
    NO_PROXY: 'localhost,127.0.0.1,::1',
    no_proxy: 'localhost,127.0.0.1,::1'
  }
}

function desktopEnvironment(scale: 1 | 2): Record<string, string> {
  return {
    PUID: '1000',
    PGID: '1000',
    TZ: 'America/Los_Angeles',
    LANG: 'en_US.UTF-8',
    LC_ALL: 'en_US.UTF-8',
    LANGUAGE: 'en_US:en',
    SELKIES_USE_CSS_SCALING: 'false',
    SELKIES_SCALING_DPI: '96',
    GDK_SCALE: String(scale),
    QT_SCALE_FACTOR: String(scale),
    SELKIES_USE_BROWSER_CURSORS: 'true',
    SELKIES_ENCODER: 'h264enc,jpeg',
    SELKIES_VIDEO_CRF: '20,5-50',
    SELKIES_VIDEO_PAINTOVER_CRF: '12,5-50',
    SELKIES_VIDEO_FULLCOLOR: 'true',
    SELKIES_JPEG_QUALITY: '92,1-100',
    SELKIES_PAINT_OVER_JPEG_QUALITY: '100,1-100',
    SELKIES_CPU_ENCODE_THREADING: 'true',
    SELKIES_FRAMERATE: '60,8-120',
    SELKIES_MAC_CMD_AS_CTRL: 'true',
    TITLE: 'Desktop'
  }
}

export function buildGoldCageStack(input: BuildStackInput): StackSpec {
  const sid = shortId(input.stackId)
  const dataVol = `desktop-${sid}-config`
  const gatewayVol = `desktop-${sid}-gateway`
  const scratch = (name: string): string => `desktop-${sid}-${name}`
  const egress = input.egress
  const outboundHost = egress.kind === 'relay' ? 'relay-gateway' : egress.host.trim()
  const outboundPort = egress.kind === 'relay' ? 1080 : egress.port

  const files = [
    {
      name: 'sing-box.json',
      content: makeSingBoxConfig(outboundHost, outboundPort, egress.kind === 'socks5')
    },
    { name: 'resolv.conf', content: 'nameserver 1.1.1.1\nnameserver 8.8.8.8\n' }
  ]
  if (egress.kind === 'relay') {
    files.push({ name: 'relay-ca.pem', content: egress.binding.caPem })
  }

  const args = buildArgs(input.buildProxy)
  const builds: StackBuild[] = [
    {
      id: 'desktop',
      sourceUrl: UPSTREAM_SOURCE_URL,
      sourceSha256: UPSTREAM_SOURCE_SHA256,
      // 归档根目录就是上游 desktop/ 的构建上下文（Dockerfile 里的 COPY keysync/、COPY root/ 以此为准）
      dockerfile: 'Dockerfile',
      ...(args ? { args } : {})
    }
  ]

  const desktop = {
    id: 'desktop',
    build: 'desktop',
    networkMode: 'service:net',
    dependsOn: ['net'],
    env: desktopEnvironment(input.displayScale),
    shmSize: '2gb',
    memLimit: input.memoryLimit,
    // 上游只在 Docker Desktop（Mac/Windows 的桌面引擎）里按需启用 DMI tmpfs；
    // ServerCraft 当前支持的是原生 Docker Engine（hhomedev、Windows WSL2），
    // runc 无法在 /sys/devices/virtual/dmi/id 上创建 tmpfs 挂载点（镜像里该路径不在
    // overlay rootfs 中）。不伪造 DMI 不影响 GoldCage 桌面，因此这里不生成该挂载。
    fileMounts: [{ file: 'resolv.conf', target: '/etc/resolv.conf', readOnly: true }],
    volumeMounts: [
      { volume: dataVol, target: '/config' },
      { volume: scratch('skills'), target: '/skills' },
      { volume: scratch('desktop'), target: '/workspace/Desktop' },
      { volume: scratch('downloads'), target: '/workspace/Downloads' },
      { volume: scratch('code'), target: '/workspace/code' }
    ]
  }

  const net = {
    id: 'net',
    image: SINGBOX_IMAGE,
    hostname: makeHostname(),
    command: ['run', '-c', '/etc/sing-box/config.json'],
    ports: [{ hostPort: input.hostPort, containerPort: 3000 }],
    fileMounts: [{ file: 'sing-box.json', target: '/etc/sing-box/config.json', readOnly: true }],
    capAdd: ['NET_ADMIN'],
    devices: ['/dev/net/tun'],
    extraHosts: ['host.docker.internal:host-gateway'],
    ...(egress.kind === 'relay' ? { dependsOn: ['relay-gateway'] } : {}),
    health: {
      kind: 'http' as const,
      url: `http://127.0.0.1:${input.hostPort}/`,
      expect: 200,
      timeoutSeconds: 300
    }
  }

  const services = []
  if (egress.kind === 'relay') {
    services.push({
      id: 'relay-gateway',
      image: RELAY_GATEWAY_IMAGE,
      env: {
        RELAY_CONTROL_URL: egress.binding.controlUrl,
        RELAY_CA_PEM_PATH: '/run/servercraft/relay-ca.pem',
        RELAY_ENROLLMENT_TOKEN: egress.binding.enrollmentToken,
        RELAY_DATA_DIR: '/var/lib/relay-gateway',
        RELAY_SOCKS_PORT: '1080',
        RELAY_ENGINE_LOCAL_BIND: '0.0.0.0',
        RELAY_HEALTH_BIND: '127.0.0.1:8787',
        RELAY_ENGINE_BIN: '/usr/local/bin/relay-engine',
        RELAY_WS_PLUGIN_BIN: '/usr/local/bin/relay-ws-plugin'
      },
      fileMounts: [{ file: 'relay-ca.pem', target: '/run/servercraft/relay-ca.pem', readOnly: true }],
      volumeMounts: [{ volume: gatewayVol, target: '/var/lib/relay-gateway' }]
    })
  }
  services.push(net, desktop)

  return {
    schema: 'servercraft.stack/1',
    id: input.stackId,
    app: WORKSTATION_APP_ID,
    title: `GoldCage · ${input.name.trim()}`,
    version: APP_VERSION,
    description: input.name.trim(),
    files,
    builds,
    services,
    endpoints: [{ name: WORKSTATION_ENDPOINT, hostPort: input.hostPort }]
  }
}
