import { describe, expect, it } from 'vitest'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { UPSTREAM_SOURCE_SHA256 } from './release'
import {
  buildGoldCageStack,
  makeStackId,
  pickHostPort,
  validateBuildProxy,
  validateWorkstationName,
  type BuildStackInput
} from './stack'
import type { RelayEgressBinding } from '@/types/host'

const binding: RelayEgressBinding = {
  workloadId: 'w_test',
  workloadName: 'GoldCage · 研发',
  controlServerId: 'server-control',
  nodeId: 'n_tokyo',
  nodeName: '东京-1',
  controlUrl: 'https://relay.example.com:8443',
  caPem: '-----BEGIN CERTIFICATE-----\ntest\n-----END CERTIFICATE-----\n',
  enrollmentToken: 'one-time-token',
  enrollmentExpiresAt: 1_800_000_000
}

function input(overrides: Partial<BuildStackInput> = {}): BuildStackInput {
  return {
    stackId: 'goldcage-1234abcd',
    name: '研发',
    serverName: '机房 A',
    hostPort: 3123,
    memoryLimit: '6g',
    displayScale: 2,
    egress: { kind: 'relay', binding },
    ...overrides
  }
}

describe('buildGoldCageStack', () => {
  it('builds a relay stack pinned to the one supplied node without exposing a host gateway port', () => {
    const spec = buildGoldCageStack(input())

    expect(spec.schema).toBe('servercraft.stack/1')
    expect(spec.id).toBe('goldcage-1234abcd')
    expect(spec.app).toBe('goldcage')
    expect(spec.services.map((service) => service.id)).toEqual([
      'relay-gateway',
      'net',
      'desktop'
    ])

    const gateway = spec.services.find((service) => service.id === 'relay-gateway')!
    expect(gateway.image).toBe('ghcr.io/imorefun/relay-gateway:0.4.0')
    expect(gateway.ports).toBeUndefined()
    expect(gateway.env?.RELAY_CONTROL_URL).toBe(binding.controlUrl)
    expect(gateway.env?.RELAY_ENROLLMENT_TOKEN).toBe(binding.enrollmentToken)
    expect(gateway.env?.RELAY_ENGINE_LOCAL_BIND).toBe('0.0.0.0')
    expect(gateway.volumeMounts?.[0]).toMatchObject({ target: '/var/lib/relay-gateway' })

    const net = spec.services.find((service) => service.id === 'net')!
    expect(net.capAdd).toEqual(['NET_ADMIN'])
    expect(net.devices).toEqual(['/dev/net/tun'])
    expect(net.ports).toEqual([{ hostPort: 3123, containerPort: 3000 }])
    expect(net.dependsOn).toEqual(['relay-gateway'])
    expect(net.fileMounts?.some((mount) => mount.file === 'sing-box.json')).toBe(true)

    const config = spec.files?.find((file) => file.name === 'sing-box.json')?.content ?? ''
    expect(JSON.parse(config).outbounds[0]).toMatchObject({
      type: 'socks',
      server: 'relay-gateway',
      server_port: 1080
    })
    expect(config).not.toContain('host.docker.internal')

    const desktop = spec.services.find((service) => service.id === 'desktop')!
    expect(desktop.build).toBe('desktop')
    expect(desktop.networkMode).toBe('service:net')
    expect(desktop.capAdd).toBeUndefined()
    expect(desktop.devices).toBeUndefined()
    expect(desktop.memLimit).toBe('6g')
    expect(desktop.shmSize).toBe('2gb')
    expect(desktop.volumeMounts?.find((mount) => mount.target === '/config')).toBeTruthy()

    expect(spec.endpoints).toEqual([{ name: 'desktop', hostPort: 3123 }])
    expect(spec.builds?.[0]).toMatchObject({
      id: 'desktop',
      dockerfile: 'Dockerfile'
    })
    expect(spec.builds?.[0].sourceSha256).toHaveLength(64)
  })

  it('uses the manual upstream address and omits the relay gateway when egress is socks5', () => {
    const spec = buildGoldCageStack(
      input({ egress: { kind: 'socks5', host: '192.168.1.20', port: 7890 } })
    )
    expect(spec.services.map((service) => service.id)).toEqual(['net', 'desktop'])
    expect(spec.files?.some((file) => file.name === 'relay-ca.pem')).toBe(false)
    const net = spec.services.find((service) => service.id === 'net')!
    expect(net.dependsOn).toBeUndefined()
    const config = JSON.parse(
      spec.files?.find((file) => file.name === 'sing-box.json')?.content ?? '{}'
    )
    expect(config.outbounds[0]).toMatchObject({ server: '192.168.1.20', server_port: 7890 })
  })

  it('only passes build-time proxy args when explicitly configured', () => {
    expect(buildGoldCageStack(input()).builds?.[0].args).toBeUndefined()
    const withProxy = buildGoldCageStack(
      input({ buildProxy: 'http://10.0.0.2:8080' })
    )
    expect(withProxy.builds?.[0].args).toEqual({
      HTTP_PROXY: 'http://10.0.0.2:8080',
      HTTPS_PROXY: 'http://10.0.0.2:8080',
      http_proxy: 'http://10.0.0.2:8080',
      https_proxy: 'http://10.0.0.2:8080',
      NO_PROXY: 'localhost,127.0.0.1,::1',
      no_proxy: 'localhost,127.0.0.1,::1'
    })
    const desktop = withProxy.services.find((service) => service.id === 'desktop')!
    expect(JSON.stringify(desktop.env)).not.toContain('10.0.0.2')
  })

  it('keeps the isolation-relevant desktop environment and does not expose a runtime proxy URL', () => {
    const desktop = buildGoldCageStack(input()).services.find(
      (service) => service.id === 'desktop'
    )!
    expect(desktop.env).toMatchObject({
      TZ: 'America/Los_Angeles',
      LANG: 'en_US.UTF-8',
      SELKIES_ENCODER: 'h264enc,jpeg',
      TITLE: 'Desktop'
    })
    expect(desktop.env?.HTTP_PROXY).toBeUndefined()
    expect(desktop.env?.HTTPS_PROXY).toBeUndefined()
    expect(desktop.env?.PROXY_URL).toBeUndefined()
  })
})

describe('identifiers and validation helpers', () => {
  it('always produces a legal and unused stack id', () => {
    const id = makeStackId(['goldcage-aaaaaaaa'])
    expect(id).toMatch(/^goldcage-[a-f0-9]{8}$/)
    expect(id).not.toBe('goldcage-aaaaaaaa')
  })

  it('allocates a loopback host port while avoiding known endpoints', () => {
    const first = pickHostPort('goldcage-1234abcd', [])
    expect(first).toBeGreaterThanOrEqual(3101)
    expect(first).toBeLessThan(4000)
    const second = pickHostPort('goldcage-1234abcd', [first])
    expect(second).not.toBe(first)
  })

  it('rejects blank names and malformed build proxy values', () => {
    expect(validateWorkstationName('')).toBeTruthy()
    expect(validateWorkstationName('  ')).toBeTruthy()
    expect(validateWorkstationName('研发一台')).toBeNull()
    expect(validateBuildProxy('')).toBeNull()
    expect(validateBuildProxy('http://127.0.0.1:7890')).toBeNull()
    expect(validateBuildProxy('socks5://127.0.0.1:7890')).toBeTruthy()
  })
})

describe('pinned upstream artifact', () => {
  it('matches the checksum pinned by the plugin', () => {
    const archive = readFileSync('assets/upstream/goldcage-01632c7c1931.tar.gz')
    expect(createHash('sha256').update(archive).digest('hex')).toBe(UPSTREAM_SOURCE_SHA256)
  })
})
