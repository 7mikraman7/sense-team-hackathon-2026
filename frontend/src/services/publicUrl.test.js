import { describe, expect, it } from 'vitest'
import { APPROVED_PUBLIC_EVENT_URL, resolvePublicEventUrl } from './publicUrl.js'

describe('resolvePublicEventUrl', () => {
  it('falls back to the approved production URL when nothing is configured', () => {
    expect(resolvePublicEventUrl(undefined)).toEqual({
      url: APPROVED_PUBLIC_EVENT_URL,
      error: null,
    })
    expect(resolvePublicEventUrl('')).toEqual({ url: APPROVED_PUBLIC_EVENT_URL, error: null })
    expect(resolvePublicEventUrl('   ')).toEqual({ url: APPROVED_PUBLIC_EVENT_URL, error: null })
    expect(resolvePublicEventUrl(null).url).toBe(APPROVED_PUBLIC_EVENT_URL)
  })

  it('points the QR code at the public homepage, not the API or admin console', () => {
    const { url } = resolvePublicEventUrl(undefined)
    expect(url).toBe('https://luminous-perfection-production-c60f74d6.up.railway.app/')
    expect(url).not.toContain('/admin')
    expect(url).not.toContain('/api')
  })

  it('accepts http and https deployments', () => {
    expect(resolvePublicEventUrl('https://events.example.org/').url).toBe(
      'https://events.example.org/',
    )
    expect(resolvePublicEventUrl('http://192.168.1.20:5173/')).toEqual({
      url: 'http://192.168.1.20:5173/',
      error: null,
    })
  })

  it('trims surrounding whitespace', () => {
    expect(resolvePublicEventUrl('  https://events.example.org/  ').url).toBe(
      'https://events.example.org/',
    )
  })

  it('strips query strings and hashes so no tracking data reaches the QR code', () => {
    expect(resolvePublicEventUrl('https://events.example.org/?utm_source=qr#top').url).toBe(
      'https://events.example.org/',
    )
  })

  it('keeps a subpath deployment', () => {
    expect(resolvePublicEventUrl('https://example.org/conference/').url).toBe(
      'https://example.org/conference/',
    )
  })

  it('rejects the admin console and the display screen', () => {
    expect(resolvePublicEventUrl('https://example.org/admin').url).toBeNull()
    expect(resolvePublicEventUrl('https://example.org/admin/events').url).toBeNull()
    expect(resolvePublicEventUrl('https://example.org/display').url).toBeNull()
    expect(resolvePublicEventUrl('https://example.org/ADMIN').url).toBeNull()
  })

  it('rejects non-http protocols', () => {
    expect(resolvePublicEventUrl('javascript:alert(1)')).toEqual({
      url: null,
      error: 'VITE_PUBLIC_EVENT_URL must use http:// or https://.',
    })
    expect(resolvePublicEventUrl('ftp://example.org/').url).toBeNull()
  })

  it('rejects embedded credentials', () => {
    expect(resolvePublicEventUrl('https://user:pass@example.org/')).toEqual({
      url: null,
      error: 'VITE_PUBLIC_EVENT_URL must not contain credentials.',
    })
  })

  it('rejects values that are not absolute URLs', () => {
    expect(resolvePublicEventUrl('/relative/path').error).toBe(
      'VITE_PUBLIC_EVENT_URL is not a valid absolute URL.',
    )
    expect(resolvePublicEventUrl('example.org').error).toBe(
      'VITE_PUBLIC_EVENT_URL is not a valid absolute URL.',
    )
  })
})
