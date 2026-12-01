import { describe, expect, it } from 'vitest'
import { unionBox } from './tourPlacement'

describe('unionBox', () => {
  it('spans both boxes', () => {
    const box = unionBox(new DOMRect(340, 720, 900, 56), new DOMRect(330, 680, 130, 28))
    expect([box.left, box.top, box.right, box.bottom]).toEqual([330, 680, 1240, 776])
  })

  it('keeps the first box without a second one or with one that has no layout', () => {
    const first = new DOMRect(10, 20, 30, 40)
    expect(unionBox(first)).toBe(first)
    expect(unionBox(first, new DOMRect(0, 0, 0, 0))).toBe(first)
  })
})
