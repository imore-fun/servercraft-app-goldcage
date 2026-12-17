import type { HostServerInfo } from '@/types/host'

/** 归一化主机平台：缺省/未知按 Linux（与宿主的 platform_or_default 约定一致）。 */
export function hostPlatform(
  host: Pick<HostServerInfo, 'platform'> | null | undefined
): 'linux' | 'macos' | 'windows' {
  switch (String(host?.platform ?? '').trim().toLowerCase()) {
    case 'windows':
      return 'windows'
    case 'macos':
      return 'macos'
    default:
      return 'linux'
  }
}

/** 主机平台短标签，用于主机选择器与新建向导。 */
export function hostPlatformLabel(
  host: Pick<HostServerInfo, 'platform'> | null | undefined
): string {
  switch (hostPlatform(host)) {
    case 'windows':
      return 'Windows'
    case 'macos':
      return 'macOS'
    default:
      return 'Linux'
  }
}
