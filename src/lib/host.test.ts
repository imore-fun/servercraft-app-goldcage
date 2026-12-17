import { describe, expect, it } from 'vitest'
import { hostPlatform, hostPlatformLabel } from './host'

describe('hostPlatform', () => {
  it('defaults to linux when platform is missing or unknown', () => {
    expect(hostPlatform(undefined)).toBe('linux')
    expect(hostPlatform({})).toBe('linux')
    expect(hostPlatform({ platform: '' })).toBe('linux')
    expect(hostPlatform({ platform: 'freebsd' })).toBe('linux')
  })

  it('maps the documented platform values', () => {
    expect(hostPlatform({ platform: 'linux' })).toBe('linux')
    expect(hostPlatform({ platform: 'macos' })).toBe('macos')
    expect(hostPlatform({ platform: 'windows' })).toBe('windows')
    expect(hostPlatform({ platform: 'Windows' })).toBe('windows')
  })

  it('renders short labels for the host picker and wizard', () => {
    expect(hostPlatformLabel({ platform: 'linux' })).toBe('Linux')
    expect(hostPlatformLabel({ platform: 'macos' })).toBe('macOS')
    expect(hostPlatformLabel({ platform: 'windows' })).toBe('Windows')
    expect(hostPlatformLabel(undefined)).toBe('Linux')
  })
})
