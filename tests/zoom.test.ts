import { test } from 'node:test'
import assert from 'node:assert/strict'
import { zoomOf } from '../shared/zoom.ts'

const screen = { w: 1440, h: 900 }

test('a wide crop is zoomed in around the ring so it can be read', () => {
  const z = zoomOf(screen, [0, 20, 100, 30], [60, 30, 10, 5])
  assert.ok(z.crop![2] <= 0.4 + 1e-9)
  const [x, , w] = z.crop!
  assert.ok(x <= 0.6 && x + w >= 0.7, 'ring stays inside the crop')
  assert.ok(z.ring, 'ring kept')
})

test('a tall crop is widened to at least square', () => {
  const z = zoomOf(screen, [10, 10, 15, 60], [])
  assert.ok(z.aspect! >= 1 - 1e-9)
})

test('no screen size or a bad crop gives nothing', () => {
  assert.deepEqual(zoomOf(undefined, [0, 0, 50, 50], []), {})
  assert.deepEqual(zoomOf(screen, [1, 2], []), {})
})
