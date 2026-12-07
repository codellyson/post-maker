import { test } from 'node:test'
import assert from 'node:assert/strict'
import { similar } from '../shared/similar.ts'

test('catches the repeats from real use', () => {
  assert.ok(similar('why not a shared inbox', 'why not a shared inbox'))
  assert.ok(similar('done is a claim', 'done is a word'))
  assert.ok(similar('docs that keep up', 'documents that keep up'))
  assert.ok(similar('send the screenshot', 'screenshot it, send it in'))
  assert.ok(similar('agents ask, people decide', 'the agent asks, a person decides'))
})

test('leaves different ideas alone', () => {
  assert.ok(!similar('box six at 22:52', 'the form does change'))
  assert.ok(!similar('stop pasting bug reports', 'one request, one owner'))
  assert.ok(!similar('it fills, you submit', 'starts filled in'))
})
