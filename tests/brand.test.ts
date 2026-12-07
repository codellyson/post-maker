import { test } from 'node:test'
import assert from 'node:assert/strict'
import { brandOf } from '../app/utils/brand.ts'

const brand = (accent: string) => brandOf({ brand: { colours: [accent, 'rgb(0, 0, 0)', 'rgb(255, 255, 255)'], fonts: [] } } as never)

test('text on the accent: dark on a light accent, light on a dark one', () => {
  assert.equal(brand('rgb(164, 230, 0)').on, 'rgb(0, 0, 0)')
  assert.equal(brand('rgb(196, 66, 26)').on, 'rgb(255, 255, 255)')
})

test('accent as text on paper: a light accent is darkened, a dark one kept', () => {
  assert.notEqual(brand('rgb(164, 230, 0)').mark, 'rgb(164, 230, 0)')
  assert.equal(brand('rgb(196, 66, 26)').mark, 'rgb(196, 66, 26)')
})
