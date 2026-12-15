const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { randomBytes } = require('node:crypto')
const mongoose = require('mongoose')
const express = require('express')
const jwt = require('jsonwebtoken')
const Partner = require('../models/FranchisePartner')
const preview = require('../scripts/provider-preview')
let server, url, admin, associate
before(async () => {
  process.env.JWT_SECRET = randomBytes(32).toString('hex')
  admin = jwt.sign({ role: 'admin' }, process.env.JWT_SECRET)
  associate = jwt.sign({ role: 'associate' }, process.env.JWT_SECRET)
  const db = 'sbs_provider_test_' + randomBytes(12).toString('hex')
  await mongoose.connect('mongodb://127.0.0.1:27017/' + db, { directConnection: true, serverSelectionTimeoutMS: 3000 })
  await Partner.init()
  const app = express()
  app.use(express.json(), require('../routes/franchisePartnerRoutes'))
  await new Promise(resolve => { server = app.listen(0, '127.0.0.1', resolve) })
  url = 'http://127.0.0.1:' + server.address().port
})
after(async () => {
  server?.close()
  await mongoose.disconnect()
})
async function request(method, path, body, status = 200, token = admin) {
  const response = await fetch(url + path, { method, headers: {
    'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {})
  }, body: JSON.stringify(body) })
  const data = await response.json()
  assert.equal(response.status, status, JSON.stringify(data))
  return data
}
const person = { name: 'Sample A', phones: ['5551234567'], services: 'Music', city: 'Test City' }
test('anonymous and associate requests cannot read private data or change records', async () => {
  const id = '/' + new mongoose.Types.ObjectId()
  for (const [method,path] of [['GET','/all'],['GET',id],['POST','/'],['POST','/image'],['PUT',id],['DELETE',id],['PATCH',id+'/persons/0'],['DELETE',id+'/persons/0']]) {
    await request(method,path,undefined,401,null)
    await request(method,path,undefined,403,associate)
  }
})
test('reject malformed fields, bad IDs and invalid image data', async () => {
  for (const invalid of [{ name: {} }, { phones: [] }, {phones:['abc']}, { active: 'false' },
    { email: 'wrong' }, { whatsapp: '123' }, { image: 'file:///test' }, { services: '<b>' }]) {
    await request('POST','/',{ persons: [{...person,...invalid}] },400)
  }
  await request('GET','/abc',undefined,400)
  await request('POST','/image',{},400)
})
test('create, public and admin lists, detail, edit, stale writes, activation and archive', async () => {
  const card = await request('POST','/',{ persons:[person] },201)
  const path = '/' + card._id
  const item = path + '/persons/0'
  assert.equal((await request('GET',path)).persons[0].city,person.city)
  assert.equal((await request('GET','/all')).length,1)
  assert.equal((await request('GET','/',undefined,200,null)).length,1)
  await request('POST','/',{persons:[{...person,name:' sample A ',phones:['555-123-4567']}]},409)
  const saved = await request('PATCH',item,{revision:0,person:{category:'Arts',active:false}})
  assert.equal(saved.persons[0].services,'Music')
  assert.equal(saved.persons[0].category,'Arts')
  assert.equal((await request('GET','/')).length,0)
  await request('DELETE',item,{revision:0},409)
  await request('PATCH',item,{revision:1,person:{active:true}})
  assert.equal((await request('GET','/')).length,1)
  await request('DELETE',item,{revision:2})
  assert.equal((await request('GET','/all')).length,0)
  assert.ok((await Partner.findById(card._id).lean()).persons[0].archivedAt)
})
test('legacy phone, opaque fields, sibling data, document ID and card order survive edits', async () => {
  const sibling = {name:'Another',phone:'5551234567',source:'old'}
  const {insertedId} = await Partner.collection.insertOne({state:'Example', order:9,
    persons:[{name:'Original',phone:'5553334444',extra:123},sibling]})
  const path = '/' + insertedId
  const result = await request('PATCH',path+'/persons/0',{revision:0,person:{city:'City'}})
  assert.deepEqual(result.persons[0].phones,['5553334444'])
  await request('PUT',path,{persons:[]},409)
  await request('PUT',path,{order:4})
  const doc = await Partner.findById(insertedId).lean()
  assert.deepEqual(doc.persons[1],sibling)
  assert.equal(doc.persons[0].extra,123)
  assert.equal(doc.order,4)
  await request('DELETE',path)
  assert.ok((await Partner.findById(insertedId).lean()).archivedAt)
})
test('preview requires review for shared numbers and skips stable IDs', () => {
  const candidate = {...person,migrationId:'one'}
  const action = persons => preview([{persons}], [candidate])[0].action
  assert.equal(action([]),'propose insert')
  assert.equal(action([{...person,name:'Different'}]),'manual review')
  assert.equal(action([candidate]),'skip recorded ID')
})
test('concurrent creates and edits have one winner, different names may share phones', async () => {
  const people = [{ ...person, name:'Concurrent' }, {...person, name:'Shared'}]
  const send = (method,path,data) => fetch(url+path,{ method, headers: {
    Authorization:'Bearer '+admin,'Content-Type':'application/json'
  }, body:JSON.stringify(data) })
  const attempts = await Promise.all([1,2].map(() => send('POST','/',{persons:people})))
  assert.deepEqual(attempts.map(r=>r.status).sort(),[201,409])
  const card = await attempts.find(r=>r.status===201).json()
  const edits = await Promise.all(['A','B'].map(city => send('PATCH','/'+card._id+'/persons/0',
    {revision:0,person:{city}})))
  assert.deepEqual(edits.map(r=>r.status).sort(),[200,409])
  const updated = await request('GET','/'+card._id)
  assert.equal(updated.persons[1].name,'Shared')
  assert.equal(updated.persons[1].city,person.city)
})
test('missing admin configuration fails closed', async () => {
  delete process.env.ADMIN_PASSWORD
  const {login} = require('../controllers/adminController')
  let status
  await login({ body:{} }, {status(code){ status=code; return this },json(){} })
  assert.equal(status,503)
})
test('contact email is private and only explicitly selected fields are stored', async () => {
  const p = { ...person, name:'Private',email:'test@example.org',migrationId:'untrusted', active:true }
  const card = await request('POST','/',{persons:[p]},201)
  assert.equal(card.persons[0].email,p.email)
  const list = await request('GET','/',undefined,200,null)
  assert.equal(list.find(c=>c._id===card._id).persons[0].email,undefined)
  assert.equal((await Partner.findById(card._id).lean()).persons[0].migrationId,undefined)
})
