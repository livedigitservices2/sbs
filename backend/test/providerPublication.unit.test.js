const { test, mock } = require('node:test')
const assert = require('node:assert/strict')
const express = require('express')
const jwt = require('jsonwebtoken')
const mongoose = require('mongoose')
const Associate = require('../models/Associate')
const Partner = require('../models/FranchisePartner')

test('provider publication and ownership with isolated in-memory persistence', async t => {
  const secret = process.env.JWT_SECRET
  process.env.JWT_SECRET = 'local-provider-unit-test'
  t.after(() => { if (secret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = secret; mock.restoreAll() })
  const alice = '111111111111111111111111', bob = '222222222222222222222222'
  const records = []
  const match = (doc, filter) => Object.entries(filter).every(([key, value]) => {
    if (key === '$or') return value.some(f => match(doc, f))
    if (value === null) return doc[key] == null
    if (value && typeof value === 'object' && '$ne' in value) return String(doc[key]) !== String(value.$ne)
    return String(doc[key]) === String(value)
  })
  const query = value => ({ sort() { return this }, lean: async () => value })
  mock.method(Associate, 'exists', async f => [alice, bob].includes(f._id))
  mock.method(Partner, 'find', f => query(records.filter(d => match(d, f))))
  mock.method(Partner, 'exists', async f => records.some(d => match(d, f)))
  mock.method(Partner, 'findOne', f => query(records.find(d => match(d, f)) || null))
  mock.method(Partner, 'create', async data => {
    const doc = { ...data, _id: new mongoose.Types.ObjectId(), __v: 0 }
    records.push(doc)
    return doc
  })
  mock.method(Partner, 'findOneAndUpdate', async (filter, update) => {
    const doc = records.find(d => match(d, filter))
    if (!doc) return null
    Object.assign(doc, update.$set)
    for (const key of Object.keys(update.$unset || {})) delete doc[key]
    doc.__v += update.$inc?.__v || 0
    return doc
  })
  const app = express()
  app.use(express.json(), require('../routes/submissionRoutes'))
  app.use('/public', require('../routes/franchisePartnerRoutes'))
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)) })
  t.after(() => server.close())
  const call = async (method, path, id, body) => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + path, {
      method, headers: { 'Content-Type': 'application/json',
        ...(id ? { Authorization: 'Bearer ' + jwt.sign({ id, role: 'associate' }, process.env.JWT_SECRET) } : {}) },
      body: body && JSON.stringify(body),
    })
    return [response.status, response.status === 204 ? null : await response.json()]
  }
  const data = { name: 'Test Provider', location: 'Test City', services: 'Design', contact: '5551234567' }
  const [created, row] = await call('POST', '/providers', alice, data)
  assert.equal(created, 201)
  assert.equal(row.status, 'published')
  assert.equal((await call('GET', '/public'))[1][0].persons[0].name, data.name)
  const shared = (await call('GET', '/providers?scope=gallery', bob))[1][0]
  assert.equal(shared.isOwner, false)
  assert.equal(shared.version, undefined)
  const path = '/providers/' + row._id
  assert.equal((await call('PUT', path, bob, { ...data, version: 0 }))[0], 404)
  assert.equal((await call('DELETE', path, bob, { version: 0 }))[0], 404)
  assert.equal((await call('PUT', path, alice, { ...data, location: 'Updated', version: 0 }))[0], 200)
  assert.equal((await call('DELETE', path, alice, { version: 1 }))[0], 204)
  assert.deepEqual((await call('GET', '/public'))[1], [])
  assert.equal((await call('POST', '/providers', null, data))[0], 401)
  assert.equal((await call('POST', '/providers', alice, { ...data, contact: 'invalid' }))[0], 400)
})
