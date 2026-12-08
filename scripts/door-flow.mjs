#!/usr/bin/env node
/**
 * Asks the running door four things: a public question, an account question
 * while signed out, a sign-in, and an order that waits for approval.
 *
 *   BASE_URL=http://127.0.0.1:3000 node scripts/door-flow.mjs
 */

const base = (process.env.BASE_URL || 'http://127.0.0.1:3000').replace(/\/$/, '')
const from = 'agent:test-agent'
const capHeaders = {
  'cap-version': '1.0',
  'cap-from': from,
}

function fail(message) {
  console.error(`✗ ${message}`)
  process.exit(1)
}

async function ask(message, token) {
  const headers = { ...capHeaders, 'content-type': 'application/json' }
  if (token) headers.authorization = `Bearer ${token}`
  let res = await fetch(`${base}/cap/v1/messages`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ message, accept: ['items'] }),
  })
  let body = await res.json()
  const deadline = Date.now() + 120_000
  while (body.status === 'working' && body.id && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 1000))
    res = await fetch(`${base}/cap/v1/messages/${body.id}?accept=items`, { headers })
    body = await res.json()
  }
  if (body.status === 'working') fail(`Timed out waiting for: ${message}`)
  return body
}

async function signIn() {
  const clientId = `${base}/test-client.json`
  const start = await fetch(`${base}/oauth/device`, {
    method: 'POST',
    headers: { ...capHeaders, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, scope: 'write' }),
  })
  const device = await start.json()
  if (!device.device_code || !device.user_code) {
    fail(`Device login did not start: ${JSON.stringify(device)}`)
  }

  const approved = await fetch(`${base}/oauth/device/approve`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      user_code: device.user_code,
      username: 'alex',
      password: 'alex',
      decision: 'allow_write',
    }),
  })
  const page = await approved.text()
  if (!page.includes('logged in')) fail(`Sign-in page did not approve alex: ${approved.status}`)

  const tokenRes = await fetch(`${base}/oauth/token`, {
    method: 'POST',
    headers: { ...capHeaders, 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
      device_code: device.device_code,
      client_id: clientId,
    }),
  })
  const token = await tokenRes.json()
  if (!token.access_token) fail(`No access token: ${JSON.stringify(token)}`)
  if (!String(token.scope || '').includes('write')) fail(`Token is not a write grant: ${token.scope}`)
  return token.access_token
}

async function approve(confirmation, token) {
  const approved = await fetch(`${base}/oauth/confirm`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      id: confirmation.id,
      username: 'alex',
      password: 'alex',
      decision: 'approve',
    }),
  })
  const page = await approved.text()
  if (!page.includes('Done') && !page.includes('running')) {
    fail(`Confirmation was not approved: ${approved.status} ${page.slice(0, 180)}`)
  }

  const deadline = Date.now() + 30_000
  let status = confirmation
  while (status.status !== 'done' && status.status !== 'failed' && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 500))
    const res = await fetch(`${base}/cap/v1/confirmations/${confirmation.id}`, {
      headers: { ...capHeaders, authorization: `Bearer ${token}` },
    })
    status = await res.json()
  }
  if (status.status !== 'done') fail(`Order did not finish: ${JSON.stringify(status)}`)
  return status
}

const shipping = await ask('What is your shipping policy?')
if (shipping.error) fail(`Public question failed: ${JSON.stringify(shipping.error)}`)
if (!/\$75|free shipping/i.test(shipping.reply || '')) fail(`Public reply did not mention shipping: ${shipping.reply}`)
console.log('✓ public question')

const locked = await ask('Show me my recent orders')
if (locked.error?.code !== 'login_required') {
  fail(`Account question did not require login: ${JSON.stringify(locked)}`)
}
console.log('✓ login required')

const token = await signIn()
console.log('✓ signed in')

const orders = await ask('Show me my recent orders', token)
if (orders.error) fail(`Orders failed after login: ${JSON.stringify(orders.error)}`)
if (!/ORD-/i.test(orders.reply || '')) fail(`Signed-in reply did not list an order: ${orders.reply}`)
console.log('✓ account question')

const purchase = await ask('Add the Trail Runner Pro in size 10 to my cart and place the order', token)
if (!purchase.confirmation?.id) fail(`Order was not held for approval: ${JSON.stringify(purchase)}`)
const finished = await approve(purchase.confirmation, token)
if (!/placed/i.test(JSON.stringify(finished.result || ''))) {
  fail(`Approved order did not place: ${JSON.stringify(finished)}`)
}
console.log('✓ order confirmed')
console.log('\nDoor flow passed.')
