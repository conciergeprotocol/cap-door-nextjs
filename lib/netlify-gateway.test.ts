import assert from 'node:assert/strict'
import test from 'node:test'
import { modelSetupReply, versionedBase } from './netlify-gateway.ts'

test('a Netlify host gets the version the AI SDK expects', () => {
  assert.equal(versionedBase('https://gateway.example/anthropic/', 'v1'), 'https://gateway.example/anthropic/v1')
  assert.equal(versionedBase('https://gateway.example/anthropic/v1', 'v1'), 'https://gateway.example/anthropic/v1')
  assert.equal(versionedBase('https://gateway.example/gemini', 'v1beta'), 'https://gateway.example/gemini/v1beta')
  assert.equal(versionedBase('  ', 'v1'), undefined)
  assert.equal(versionedBase(undefined, 'v1'), undefined)
})

test('a model failure names the setup and the provider, without a key', () => {
  const reply = modelSetupReply('401 invalid sk-ant-secretvalue extra')
  assert.match(reply, /^The model is not set up\./)
  assert.match(reply, /add credits to AI Gateway/)
  assert.match(reply, /do not set ANTHROPIC_API_KEY/)
  assert.match(reply, /Provider said: 401 invalid \[redacted\] extra/)
  assert.doesNotMatch(reply, /sk-ant/)
})
