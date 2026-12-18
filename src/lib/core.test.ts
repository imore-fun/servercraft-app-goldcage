import { describe, expect, it } from 'vitest'
import {
  APP_ID,
  DEFAULT_DISPLAY_SCALE,
  buildWorkstationStack,
  makeStackId,
  pickHostPort,
  validateWorkstationName
} from './core'

const binding = {
  workloadId: 'w_test',
  workloadName: 'Workstation · 研发',
  controlServerId: 'server-control',
  nodeId: 'n_tokyo',
  nodeName: '东京-1',
  controlUrl: 'https://relay.example.com:8443',
  caPem: '-----BEGIN CERTIFICATE-----\ntest\n-----END CERTIFICATE-----\n',
  enrollmentToken: 'one-time-token',
  enrollmentExpiresAt: 1_800_000_000
}

describe('inlined wasm core', () => {
  it('instantiates synchronously and builds a relay spec as plain JS objects', () => {
    const spec = buildWorkstationStack({
      stackId: 'workstation-1234abcd',
      name: '研发',
      serverName: '机房 A',
      hostPort: 3123,
      memoryLimit: '6g',
      displayScale: 1,
      egress: { kind: 'relay', binding },
      source: {
        sourceUrl: 'https://example.invalid/workstation-desktop.tar.gz',
        sourceSha256: 'a'.repeat(64),
        dockerfile: 'Dockerfile'
      }
    }) as {
      id: string
      app: string
      services: Array<{
        id: string
        env?: Record<string, string>
        ports?: Array<{ hostPort: number; containerPort: number }>
      }>
    }
    expect(spec.id).toBe('workstation-1234abcd')
    expect(spec.app).toBe(APP_ID)
    expect(spec.services.map((service) => service.id)).toEqual([
      'relay-gateway',
      'net',
      'desktop'
    ])
    const desktop = spec.services.find((service) => service.id === 'desktop')!
    expect(desktop.env).toBeTypeOf('object')
    expect(desktop.env?.GDK_SCALE).toBe('1')
    expect(spec.services.find((service) => service.id === 'net')!.ports).toEqual([
      { hostPort: 3123, containerPort: 3000 }
    ])
  })

  it('exposes validators and allocators from the Rust core', () => {
    expect(DEFAULT_DISPLAY_SCALE).toBe(1)
    expect(validateWorkstationName('   ')).toBeTruthy()
    expect(makeStackId(['workstation-00000000'])).toMatch(/^workstation-[a-f0-9]{8}$/)
    expect(pickHostPort('workstation-1234abcd', [])).toBeGreaterThanOrEqual(3101)
  })
})
