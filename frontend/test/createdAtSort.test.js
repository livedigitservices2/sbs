import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newestFirst } from '../src/utils/createdAtSort.js'

test('newest dates come first, with undated and invalid legacy dates last', () => {
  const items = [
    { _id: 'a' },
    { _id: 'b', createdAt: '2024-01-01T00:00:00Z' },
    { _id: 'c', createdAt: 'invalid' },
    { _id: 'd', createdAt: '2025-01-01T00:00:00Z' },
    { _id: 'e', createdAt: '2024-01-01T00:00:00Z' },
  ]
  assert.deepEqual(items.sort(newestFirst).map(item => item._id), ['d', 'e', 'b', 'c', 'a'])
  assert.deepEqual([...items].reverse().sort(newestFirst).map(item => item._id), ['d', 'e', 'b', 'c', 'a'])
})
