/** Pure workstation planning, backed by the inlined clean-room Rust core. */
import type { RelayEgressBinding, StackSpec } from '@/types/host'
import {
  DESKTOP_DOCKERFILE,
  DESKTOP_SOURCE_SHA256,
  DESKTOP_SOURCE_URL
} from './release'
import {
  buildWorkstationStack as wasmBuildWorkstationStack,
  makeHostname as wasmMakeHostname,
  makeSingBoxConfig as wasmMakeSingBoxConfig,
  makeStackId as wasmMakeStackId,
  pickHostPort as wasmPickHostPort,
  validateBuildProxy as wasmValidateBuildProxy,
  validatePort as wasmValidatePort,
  validateSocksHost as wasmValidateSocksHost,
  validateWorkstationName as wasmValidateWorkstationName
} from './core'

export interface BuildStackInput {
  stackId: string
  name: string
  serverName: string
  hostPort: number
  memoryLimit: string
  displayScale: 1 | 2
  resolution?: { width: number; height: number } | null
  buildProxy?: string
  egress:
    | { kind: 'relay'; binding: RelayEgressBinding }
    | { kind: 'socks5'; host: string; port: number }
}

export const validateWorkstationName = (name: string): string | null =>
  wasmValidateWorkstationName(name)
export const validateBuildProxy = (value: string): string | null =>
  wasmValidateBuildProxy(value)
export const validateSocksHost = (host: string): string | null =>
  wasmValidateSocksHost(host)
export const validatePort = (port: number): string | null => wasmValidatePort(port)

export function makeStackId(taken: Iterable<string>): string {
  return wasmMakeStackId(Array.from(taken))
}

export function pickHostPort(stackId: string, occupied: Iterable<number>): number {
  return wasmPickHostPort(stackId, Array.from(occupied))
}

export function makeHostname(): string {
  return wasmMakeHostname()
}

export function makeSingBoxConfig(
  outboundServer: string,
  outboundPort: number,
  allowHostDockerInternal = false
): string {
  return wasmMakeSingBoxConfig(outboundServer, outboundPort, allowHostDockerInternal)
}

export function buildWorkstationStack(input: BuildStackInput): StackSpec {
  return wasmBuildWorkstationStack({
    ...input,
    source: {
      sourceUrl: DESKTOP_SOURCE_URL,
      sourceSha256: DESKTOP_SOURCE_SHA256,
      dockerfile: DESKTOP_DOCKERFILE
    }
  }) as StackSpec
}
