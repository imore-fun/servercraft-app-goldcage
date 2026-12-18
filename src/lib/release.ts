/** Release configuration. The pure identity constants come from the Rust core. */
import { APP_ID, APP_VERSION as CORE_APP_VERSION, ENDPOINT_NAME } from './core'

export const APP_VERSION = CORE_APP_VERSION
export const WORKSTATION_APP_ID = APP_ID
export const WORKSTATION_ENDPOINT = ENDPOINT_NAME

/** Image and core contract pinned for this plugin release. */
export const SINGBOX_IMAGE =
  'ghcr.io/sagernet/sing-box:v1.14.9@sha256:50b11435f399d25940b5e78abd313a0b6b5a53a7e2ad0394180c8bdef1fa742f'
export const RELAY_GATEWAY_IMAGE = 'ghcr.io/imorefun/relay-gateway:0.4.0'

/**
 * Deterministic archive of the clean-room `desktop/` build context.
 * Keep the URL pinned to an immutable tag/commit whenever this hash changes.
 */
export const DESKTOP_SOURCE_URL =
  'https://cdn.jsdelivr.net/gh/imore-fun/servercraft-app-goldcage@workstation-v0.1.0/assets/workstation-desktop.tar.gz'
export const DESKTOP_SOURCE_SHA256 =
  'ecd5e562b2d3f6aeac5a0caeb8153c6d60a41436d21b557ef62f7d52641a6fc1'

export const DESKTOP_DOCKERFILE = 'Dockerfile'
