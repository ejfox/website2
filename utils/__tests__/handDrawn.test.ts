import { describe, expect, it } from 'vitest'
import {
  buildDrawMaskPath,
  circledNumberAsset,
  findHandDrawnAsset,
  magnitudeBadgeAsset,
  resolveDrawGesture,
  stippleMark,
  wordNumberAsset,
} from '../handDrawn'

describe('circledNumberAsset', () => {
  it('resolves every number 1..12 to a real manifest asset in both weights', () => {
    for (let n = 1; n <= 12; n++) {
      const thin = circledNumberAsset(n, false)
      const bold = circledNumberAsset(n, true)
      expect(thin).not.toBeNull()
      expect(bold).not.toBeNull()
      expect(findHandDrawnAsset(thin!)).toBeDefined()
      expect(findHandDrawnAsset(bold!)).toBeDefined()
    }
  })

  it('bridges missing thin 12 and bold 11 cleanly', () => {
    expect(circledNumberAsset(12, false)).toBe('circled-bold-12')
    expect(circledNumberAsset(11, true)).toBe('circled-11')
  })

  it('returns null outside 1..12 or for non-integers', () => {
    expect(circledNumberAsset(0)).toBeNull()
    expect(circledNumberAsset(13)).toBeNull()
    expect(circledNumberAsset(2.5)).toBeNull()
  })
})

describe('wordNumberAsset', () => {
  it('resolves 1..10 to existing manifest assets and returns null otherwise', () => {
    expect(wordNumberAsset(1)).toBe('word-one')
    expect(wordNumberAsset(10)).toBe('word-ten')
    for (let n = 1; n <= 10; n++) {
      const name = wordNumberAsset(n)
      expect(name).not.toBeNull()
      expect(findHandDrawnAsset(name!)).toBeDefined()
    }
    expect(wordNumberAsset(0)).toBeNull()
    expect(wordNumberAsset(11)).toBeNull()
  })
})

describe('magnitudeBadgeAsset', () => {
  it('picks the highest magnitude badge for a figure', () => {
    expect(magnitudeBadgeAsset(999)).toBeNull()
    expect(magnitudeBadgeAsset(1000)).toBe('badge-1k')
    expect(magnitudeBadgeAsset(9999)).toBe('badge-1k')
    expect(magnitudeBadgeAsset(10000)).toBe('badge-10k')
    expect(magnitudeBadgeAsset(100000)).toBe('badge-100k')
    expect(findHandDrawnAsset(magnitudeBadgeAsset(1000)!)).toBeDefined()
    expect(findHandDrawnAsset(magnitudeBadgeAsset(10000)!)).toBeDefined()
    expect(findHandDrawnAsset(magnitudeBadgeAsset(100000)!)).toBeDefined()
  })
})

describe('stippleMark', () => {
  it('is deterministic per index and always returns a real stipple asset', () => {
    const first = stippleMark(7)
    const second = stippleMark(7)
    expect(first).toEqual(second)
    for (let i = 1; i <= 25; i++) {
      const m = stippleMark(i)
      expect(findHandDrawnAsset(m.name)).toBeDefined()
      expect(m.rot).toBeGreaterThanOrEqual(-20)
      expect(m.rot).toBeLessThanOrEqual(20)
      expect(m.scale).toBeGreaterThanOrEqual(0.8)
      expect(m.scale).toBeLessThanOrEqual(1.25)
    }
  })
})

describe('resolveDrawGesture & buildDrawMaskPath', () => {
  it('picks natural gestures from asset group and name', () => {
    expect(resolveDrawGesture(findHandDrawnAsset('circle-md')!)).toBe('loop')
    expect(resolveDrawGesture(findHandDrawnAsset('circled-3')!)).toBe('loop')
    expect(resolveDrawGesture(findHandDrawnAsset('badge-10k')!)).toBe('loop')
    expect(resolveDrawGesture(findHandDrawnAsset('box-xl')!)).toBe('box')
    expect(resolveDrawGesture(findHandDrawnAsset('arrow-left')!)).toBe('rtl')
    expect(resolveDrawGesture(findHandDrawnAsset('arrow-up-thick')!)).toBe(
      'btt'
    )
    expect(resolveDrawGesture(findHandDrawnAsset('arrow-down-curve')!)).toBe(
      'ttb'
    )
    expect(resolveDrawGesture(findHandDrawnAsset('scribble')!)).toBe('ltr')
    expect(resolveDrawGesture(findHandDrawnAsset('scribble')!, 'loop')).toBe(
      'loop'
    )
  })

  it('produces valid SVG path strings and positive stroke widths for every gesture', () => {
    const asset = findHandDrawnAsset('box-xl')!
    const gestures = ['loop', 'box', 'ltr', 'rtl', 'ttb', 'btt'] as const
    for (const gesture of gestures) {
      const spec = buildDrawMaskPath(asset, gesture)
      expect(spec.d.startsWith('M ')).toBe(true)
      expect(spec.strokeWidth).toBeGreaterThan(0)
    }
  })
})
