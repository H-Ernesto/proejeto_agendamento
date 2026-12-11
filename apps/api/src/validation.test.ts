import assert from 'node:assert/strict'
import test from 'node:test'
import { isValidCpf, normalizeCpf } from './validation.js'

test('normalizes CPF formatting', () => {
  assert.equal(normalizeCpf('123.456.789-09'), '12345678909')
})

test('rejects repeated CPF digits', () => {
  assert.equal(isValidCpf('000.000.000-00'), false)
  assert.equal(isValidCpf('111.111.111-11'), false)
})

test('accepts a valid CPF', () => {
  assert.equal(isValidCpf('529.982.247-25'), true)
})
