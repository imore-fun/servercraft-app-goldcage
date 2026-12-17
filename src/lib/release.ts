/** 经过验证的上游版本与发布物。更新这里必须同时更新 source 归档和 sha256。 */

export const APP_VERSION = '0.1.0'
export const UPSTREAM_COMMIT = '01632c7c19316e2a6d0ae79ee4167742060f6125'
export const UPSTREAM_RELEASE_NAME = '2026-12-15'

/**
 * 只包含构建 GoldCage desktop 镜像所需的 desktop/、许可证和说明文件的确定性归档。
 * 发布后由 jsDelivr 的不可变 tag 地址提供。
 */
export const UPSTREAM_SOURCE_URL =
  'https://cdn.jsdelivr.net/gh/imore-fun/servercraft-app-goldcage@v0.1.0/assets/upstream/goldcage-01632c7c1931.tar.gz'
export const UPSTREAM_SOURCE_SHA256 =
  '8a1f342694a304ca921c713618c87f584cdc6ce8a873309397606b680a4cd0db'

/** 固定支持 DNS optimistic 的 1.14.x，并锁定多架构 manifest digest。 */
export const SINGBOX_IMAGE =
  'ghcr.io/sagernet/sing-box:v1.14.9@sha256:50b11435f399d25940b5e78abd313a0b6b5a53a7e2ad0394180c8bdef1fa742f'

/** RelayCraft 0.4 的无人值守连接器镜像。 */
export const RELAY_GATEWAY_IMAGE = 'ghcr.io/imorefun/relay-gateway:0.4.0'

export const WORKSTATION_APP_ID = 'goldcage'
export const WORKSTATION_ENDPOINT = 'desktop'
