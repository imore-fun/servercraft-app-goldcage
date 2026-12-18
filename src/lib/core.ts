/**
 * Inline wasm adapter for the clean-room Rust core.
 *
 * The ServerCraft plugin is loaded as a single app.js in an opaque sandbox, so
 * the wasm module is embedded as base64 and instantiated synchronously. This
 * module exposes only pure planning functions; all host I/O stays in the SDK.
 */
import {
  initSync,
  appId,
  appVersion,
  buildWorkstationStack as wasmBuildWorkstationStack,
  defaultDisplayScale,
  defaultMemoryLimit,
  endpointName,
  makeHostname as wasmMakeHostname,
  makeSingBoxConfig as wasmMakeSingBoxConfig,
  makeStackId as wasmMakeStackId,
  pickHostPort as wasmPickHostPort,
  validateBuildProxy as wasmValidateBuildProxy,
  validatePort as wasmValidatePort,
  validateSocksHost as wasmValidateSocksHost,
  validateWorkstationName as wasmValidateWorkstationName
} from './wasm/workstation_core_wasm.js'
import { WASM_BASE64 } from './wasm/wasm-base64'

function decodeBase64(value: string): Uint8Array {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

initSync({ module: decodeBase64(WASM_BASE64) })

export const APP_ID = appId()
export const APP_VERSION = appVersion()
export const ENDPOINT_NAME = endpointName()
export const DEFAULT_DISPLAY_SCALE = defaultDisplayScale()
export const DEFAULT_MEMORY_LIMIT = defaultMemoryLimit()

export const validateWorkstationName = (name: string): string | null =>
  wasmValidateWorkstationName(name) ?? null
export const validateBuildProxy = (value: string): string | null =>
  wasmValidateBuildProxy(value) ?? null
export const validateSocksHost = (host: string): string | null =>
  wasmValidateSocksHost(host) ?? null
export const validatePort = (port: number): string | null =>
  wasmValidatePort(port) ?? null
export const makeStackId = (taken: string[]): string => wasmMakeStackId(taken)
export const pickHostPort = (stackId: string, occupied: number[]): number =>
  wasmPickHostPort(stackId, occupied)
export const makeHostname = (): string => wasmMakeHostname()
export const makeSingBoxConfig = (
  server: string,
  port: number,
  allowHostDockerInternal = false
): string => wasmMakeSingBoxConfig(server, port, allowHostDockerInternal)
export const buildWorkstationStack = (input: unknown): unknown =>
  wasmBuildWorkstationStack(input)
