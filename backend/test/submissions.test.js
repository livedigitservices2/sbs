const {test,before,after,mock} = require('node:test')
const assert = require('node:assert/strict')
const {randomBytes} = require('node:crypto')
const {Readable, Writable} = require('node:stream')
const {spawn} = require('node:child_process')
const path = require('node:path')
const express = require('express')
const createCors = require('../config/cors')
const mongoose = require('mongoose')
const bcrypt = require('bcryptjs')
const Associate = require('../models/Associate')
const Resource = require('../models/Resource')
const Partner = require('../models/FranchisePartner')
const cloudinary = require('cloudinary').v2
const random = () => randomBytes(24).toString('hex')
const password = random()
const stored = {secure_url:'https://res.cloudinary.com/sbs-local-test/image/upload/v1/sbs-resources/associates/poster.png'}
let storageResponse = stored, outbound
let assetOverride = {}
let server, base, admin, alice, bob, original
let stagingServer, stagingBase
const stagingOrigin = 'https://sbs-preview.example.org'
const posterPath = '/submissions/resources'
const providerPath = '/submissions/providers'
const sample = { name:'Example Office', location:'Sample City', services:'Design', contact:'+91 98765 43210' }

async function request(method, route, token, data, status = 200) {
  const multipart = data instanceof FormData
  const response = await fetch(base+'/api'+route, {method, headers:{
    ...(token && {Authorization:'Bearer '+token}),
    ...(!multipart && {'Content-Type':'application/json'}),
  },body:multipart ? data : JSON.stringify(data)})
  assert.equal(response.status,status,method+' '+route+' returned '+response.status)
  if (status!==204) return response.json()
}
before(async () => {
  process.env.JWT_SECRET=random()
  process.env.ADMIN_EMAIL='owner@example.invalid'
  process.env.ADMIN_PASSWORD=random()
  await mongoose.connect('mongodb://127.0.0.1:27017/sbs_phase2_'+random(),{directConnection:true,serverSelectionTimeoutMS:3000})
  await Partner.init()
  const app = express()
  app.use(express.json())
  for(const [route,file] of Object.entries({admin:'admin',associate:'associate','associate/leads':'lead',
    tutors:'tutor',resources:'resource','franchise-partners':'franchisePartner',submissions:'submission',contacts:'contact'}))
    app.use('/api/'+route,require('../routes/'+file+'Routes'))
  cloudinary.config({cloud_name:'sbs-local-test',api_key:random(),api_secret:random()})
  mock.method(cloudinary.api, 'resource', async (publicId, options) => ({
    public_id: publicId, resource_type: options.resource_type, type: 'upload',
    format: options.resource_type === 'video' ? 'mp4' : 'png', bytes: 1024,
    secure_url: 'https://res.cloudinary.com/sbs-local-test/' + options.resource_type + '/upload/v1/' + publicId,
    ...assetOverride,
  }))
  // Keep the real SDK's signing, multipart serialization and response parsing.
  // No request can reach a remote account from this test process.
  mock.method(require('node:https'), 'request', (options, callback) => {
    const chunks = []
    const request = new Writable({
      write(chunk, encoding, cb) { chunks.push(chunk); cb() },
      final(cb) {
        outbound = { path: options.path, host: options.hostname, body: Buffer.concat(chunks) }
        const reply = Readable.from([JSON.stringify(storageResponse)])
        reply.headers = {}
        reply.statusCode = storageResponse.error ? 400 : 200
        callback(reply)
        cb()
      }
    })
    request.setTimeout = () => request
    return request
  })
  app.get('/poster.png',(req,res)=>res.type('png').send(png))
  const dist=path.resolve(__dirname,'../../frontend/dist')
  app.use(express.static(dist))
  app.get('*',(req,res)=>res.sendFile(path.join(dist,'index.html')))
  await new Promise(resolve=>{server=app.listen(0,'127.0.0.1',resolve)})
  base='http://127.0.0.1:'+server.address().port
  // Exercise the same routes behind the Render policy on a separate listener.
  // The browser fixture above serves the Vite build and API on one local port.
  const staging = express()
  staging.use(createCors({SBS_ENV:'staging', STAGING_FRONTEND_ORIGIN:stagingOrigin}), app)
  await new Promise(resolve=>{stagingServer=staging.listen(0,'127.0.0.1',resolve)})
  stagingBase='http://127.0.0.1:'+stagingServer.address().port
  for(const associateId of ['alice','bob','cara']) {
    await Associate.create({associateId,name:associateId,mobile:random(),password:await bcrypt.hash(password,4)})
  }
  await Resource.create({type:'link',url:'https://example.invalid/',title:'Legacy'})
  await Partner.create({state:'Region',persons:Array.from({length:8},(_,i)=>({
    name:'Existing '+i,location:'Old Town',services:'Service '+i,phones:['555123456'+i]
  }))})
  original = await Partner.findOne().lean()
})
after(async()=>{mock.restoreAll();stagingServer?.close();server?.close();await mongoose.disconnect()})
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64')
function image(bytes=png,mime='image/png',filename='image.png') {
  const form=new FormData()
  form.append('image',new Blob([bytes],{type:mime}),filename)
  form.append('title','Test poster')
  form.append('description','Example')
  form.append('status','draft')
  return form
}
test('existing login flows, Tutors and Leads',async()=>{
  admin=(await request('POST','/admin/login',null,{email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD})).token
  const login=async associateId=>(await request('POST','/associate/login',null,{associateId,password})).token
  alice=await login('alice')
  bob=await login('bob')
  assert.ok(alice && bob && admin)
  await request('POST','/tutors',alice,{name:'Tutor A'},201)
  assert.equal((await request('GET','/tutors/all',alice))[0].name,'Tutor A')
  await request('POST','/associate/leads',alice,{clientName:'Test',mobile:'5551112222',leadFor:'Lessons'},201)
  assert.equal((await request('GET','/associate/leads',alice)).totalCount,1)
  assert.equal((await request('GET','/associate/leads',bob)).totalCount,0)
})
test('staging CORS preserves admin and associate login, role checks and missing-token errors', async()=>{
  async function call(route, expected, {body, token, origin = stagingOrigin} = {}) {
    const response = await fetch(stagingBase+'/api/'+route, {
      method: body ? 'POST' : 'GET',
      headers: {
        ...(origin && {Origin:origin}),
        ...(body && {'Content-Type':'application/json'}),
        ...(token && {Authorization:'Bearer '+token}),
      },
      body: JSON.stringify(body),
    })
    assert.equal(response.status,expected,route)
    if (origin === stagingOrigin) {
      assert.equal(response.headers.get('access-control-allow-origin'),origin)
      assert.equal(response.headers.get('access-control-allow-credentials'),'true')
    } else {
      assert.equal(response.headers.has('access-control-allow-origin'),false)
    }
    return response.json()
  }
  const owner = await call('admin/login',200,{body:{email:process.env.ADMIN_EMAIL,password:process.env.ADMIN_PASSWORD}})
  const member = await call('associate/login',200,{body:{associateId:'alice',password}})
  await call('admin/dashboard/stats',200,{token:owner.token})
  await call('associate/profile',200,{token:member.token})
  await call('admin/dashboard/stats',403,{token:member.token})
  await call('associate/profile',403,{token:owner.token})
  await call('admin/dashboard/stats',401)
  await call('associate/profile',401,{origin:null})
  await call('admin/dashboard/stats',403,{origin:'https://other.example.org',token:owner.token})
  await call('associate/profile',403,{origin:'https://other.example.org',token:member.token})
})
test('providers publish immediately and only their owner can change them', async () => {
  await request('POST',providerPath,alice,{...sample,contact:'x'},400)
  for (const key of Object.keys(sample)) await request('POST',providerPath,alice,{...sample,[key]:'  '},400)
  const first=await request('POST',providerPath,alice,{...sample,reviewStatus:'approved',submittedBy:original._id},201)
  const item=providerPath+'/'+first._id
  const review=providerPath+'/review/'+first._id
  const visible=async()=> (await request('GET','/franchise-partners')).some(x=>x._id===first._id)
  assert.equal(await visible(),true)
  assert.equal(first.status,'published')
  const shared=(await request('GET',providerPath+'?scope=gallery',bob)).find(x=>x._id===first._id)
  assert.equal(shared.isOwner,false)
  assert.equal(shared.version,undefined)
  assert.equal((await request('GET',providerPath,bob)).length,0)
  await request('POST',providerPath,bob,sample,409)
  await request('PUT',item,bob,{...sample,version:0},404)
  await request('DELETE',item,bob,{version:0},404)
  await request('PATCH',review,alice,{status:'approved',version:0},403)
  const edited=await request('PUT',item,alice,{...sample,location:'New City',version:0})
  assert.equal(edited.status,'published')
  await request('PATCH',review,admin,{status:'approved',version:1},404)
  assert.equal(await visible(),true)
  await request('PUT',item,alice,{...sample,version:0},404)
  await request('DELETE',item,alice,{version:1},204)
  assert.equal(await visible(),false)
  assert.ok((await Partner.findById(first._id)).archivedAt)
  assert.deepEqual(await Partner.findById(original._id).lean(),original)
})

test('legacy provider moderation remains unchanged and private', async () => {
  const owner = await Associate.findOne({associateId:'alice'})
  const fixtures = await Partner.create(['draft','pending','approved','rejected'].map((reviewStatus,i) => ({
    submittedBy:owner._id, reviewStatus,
    persons:[{name:'Legacy '+reviewStatus,location:'Test',services:'Test',phones:['555000000'+i],active:true}]
  })))
  const ids = fixtures.map(doc=>doc._id)
  const before = await Partner.find({_id:{$in:ids}}).sort({_id:1}).lean()
  const publicIds = new Set((await request('GET','/franchise-partners')).map(doc=>doc._id))
  const sharedIds = new Set((await request('GET',providerPath+'?scope=gallery',bob)).map(doc=>doc._id))
  for (let i=0;i<ids.length;i++) {
    assert.equal(publicIds.has(String(ids[i])),i===2)
    assert.equal(sharedIds.has(String(ids[i])),i===2)
  }
  assert.deepEqual(await Partner.find({_id:{$in:ids}}).sort({_id:1}).lean(),before)
})

test('resources publish immediately, with verified media and owner-only changes', async () => {
  const gallery = posterPath + '?scope=gallery'
  const publicRows = () => request('GET','/resources')
  await request('GET',gallery,null,undefined,401)
  await request('GET',gallery,admin,undefined,403)
  for (const type of ['image','video']) {
    const signature = await request('GET',posterPath+'/upload-signature?type='+type,alice)
    assert.ok(signature.public_id.includes('/associates/'))
    assert.ok(!JSON.stringify(signature).includes(cloudinary.config().api_secret))
    const row = await request('POST',posterPath,alice,{type,publicId:signature.public_id},201)
    assert.equal(row.status,'published')
    assert.ok((await publicRows()).some(r=>r._id===row._id && r.type===type))
    const shared = (await request('GET',gallery,bob)).find(r=>r._id===row._id)
    assert.equal(shared.isOwner,false)
    assert.equal(shared.version,undefined)
    const item = posterPath+'/'+row._id
    await request('PUT',item,bob,{type:'link',url:'https://example.com/',version:0},404)
    await request('DELETE',item,bob,{version:0},404)
    const edited = await request('PUT',item,alice,{type,version:0})
    assert.equal(edited.status,'published')
    await request('DELETE',item,alice,{version:0},404)
    await request('DELETE',item,alice,{version:1},204)
    assert.ok(!(await publicRows()).some(r=>r._id===row._id))
  }
  const link = await request('POST',posterPath,alice,{type:'link',url:'https://example.com/article'},201)
  assert.ok((await publicRows()).some(r=>r._id===link._id))
  assert.ok((await request('GET',gallery,bob)).some(r=>r._id===link._id))
  assert.ok((await request('GET',posterPath+'?scope=mine',alice)).some(r=>r._id===link._id && r.isOwner))
  await request('DELETE',posterPath+'/'+link._id,alice,{version:0},204)
})

test('resource validation rejects unsafe URLs and unverified or oversized media', async () => {
  const before = await Resource.countDocuments()
  for (const url of ['javascript:alert(1)','http://example.com','https://localhost/',
    'https://127.0.0.1/','https://[::1]/','https://user:pass@example.com/',
    'https://internal.local/','https://example.com:444/','not a URL']) {
    await request('POST',posterPath,alice,{type:'link',url},400)
  }
  await request('POST',posterPath,null,{type:'link',url:'https://example.com'},401)
  await request('POST',posterPath,admin,{type:'link',url:'https://example.com'},403)
  await request('POST',posterPath,alice,{type:'image',url:'https://example.com/file.png'},400)
  const signed = await request('GET',posterPath+'/upload-signature?type=video',alice)
  await request('POST',posterPath,bob,{type:'video',publicId:signed.public_id},400)
  try {
    for (const override of [{bytes:95*1024*1024+1},{format:'exe'},{resource_type:'image'},
      {secure_url:'https://evil.example/video.mp4'},{type:'private'}]) {
      assetOverride = override
      await request('POST',posterPath,alice,{type:'video',publicId:signed.public_id},400)
    }
  } finally { assetOverride = {} }
  assert.equal(await Resource.countDocuments(),before)
})

test('legacy visibility remains explicit and private records are never promoted in bulk', async () => {
  const owner = await Associate.findOne({associateId:'alice'})
  const fixtures = await Resource.create([
    ...['draft','pending','approved','rejected'].map(reviewStatus => ({
      type:'link',url:'https://example.com/'+reviewStatus,submittedBy:owner._id,reviewStatus,isActive:true,
    })),
    {type:'link',url:'https://example.com/inactive',isActive:false},
    {type:'link',url:'https://example.com/archived',isActive:true,archivedAt:new Date()},
    {type:'link',url:'https://example.com/admin',isActive:true},
    {type:'link',url:'https://example.com/unowned-draft',isActive:true,reviewStatus:'draft'},
  ])
  const before = await Resource.find({_id:{$in:fixtures.map(f=>f._id)}}).sort({_id:1}).lean()
  const visible = async path => new Set((await request('GET',path,path==='/resources' ? null : bob)).map(r=>r._id))
  const publicIds = await visible('/resources')
  const sharedIds = await visible(posterPath+'?scope=gallery')
  for (let i=0;i<fixtures.length;i++) {
    const id = String(fixtures[i]._id)
    assert.equal(publicIds.has(id),[2,6].includes(i))
    assert.equal(sharedIds.has(id),[2,6].includes(i))
  }
  assert.deepEqual(await Resource.find({_id:{$in:fixtures.map(f=>f._id)}}).sort({_id:1}).lean(),before)
  const draft = fixtures[0]
  await request('PUT',posterPath+'/'+draft._id,alice,{type:'link',url:'https://example.com/published',version:0})
  assert.ok((await request('GET','/resources')).some(r=>r._id===String(draft._id)))
})

test('deactivated account cannot reuse a session for new submissions',async()=>{
  await Associate.updateOne({associateId:'bob'},{$set:{isActive:false}})
  await request('POST',providerPath,bob,sample,403)
  await request('GET',posterPath+'?scope=gallery',bob,undefined,403)
})

test('admins manage providers across associates and review historical submissions', async () => {
  const data = { name:'Admin managed', location:'Town', services:'Arts', contact:'5551237777' }
  const row = await request('POST',providerPath,alice,data,201)
  const path = '/franchise-partners/' + row._id + '/persons/0'
  const all = await request('GET','/franchise-partners/all',admin)
  assert.ok(all.some(card => card._id === row._id))
  await request('PATCH',path,alice,{revision:0,person:{location:'Other'}},403)
  await request('PATCH',path,admin,{revision:0,person:{location:'Other'}})
  assert.ok((await request('GET','/franchise-partners')).some(card => card._id === row._id && card.persons[0].location === 'Other'))
  await request('DELETE',path,admin,{revision:1})
  assert.ok(!(await request('GET',providerPath,alice)).some(card => card._id === row._id))
  const owner = await Associate.findOne({ associateId:'alice' })
  const old = await Partner.create({ submittedBy:owner._id, reviewStatus:'rejected', persons:[{
    name:'Historical admin review', location:'Town', services:'Arts', phones:['5551237778'], active:false,
  }] })
  await request('PATCH',providerPath+'/review/'+old._id,admin,{status:'approved',version:0})
  assert.ok((await request('GET','/franchise-partners')).some(card => card._id === String(old._id)))
  await request('PATCH',providerPath+'/review/'+old._id,admin,{status:'rejected',version:1})
  assert.ok(!(await request('GET','/franchise-partners')).some(card => card._id === String(old._id)))
})
test('public listings return newest records first regardless of provider display order', async () => {
  const dates = ['2020-01-01T00:00:00Z', '2030-01-01T00:00:00Z']
  const resources = await Resource.create(dates.map((createdAt, i) => ({
    type: 'link', url: 'https://example.com/sort-' + i, createdAt: new Date(createdAt), isActive: true,
  })))
  const providers = await Partner.create(dates.map((createdAt, i) => ({
    createdAt: new Date(createdAt), order: i ? 100 : -100,
    persons: [{ name: 'Sort provider ' + i, phones: ['555555000' + i], createdAt: new Date(createdAt) }],
  })))
  for (let refresh = 0; refresh < 2; refresh++) {
    const resourceIds = (await request('GET', '/resources')).map(row => row._id)
    const cards = await request('GET', '/franchise-partners')
    const providerIds = cards.map(row => row._id)
    for (const row of resources) assert.ok(resourceIds.includes(String(row._id)))
    for (const row of providers) assert.ok(providerIds.includes(String(row._id)))
    assert.ok(resourceIds.indexOf(String(resources[1]._id)) < resourceIds.indexOf(String(resources[0]._id)))
    assert.ok(providerIds.indexOf(String(providers[1]._id)) < providerIds.indexOf(String(providers[0]._id)))
    assert.equal(cards.find(row => row._id === String(providers[1]._id)).persons[0].createdAt,
      new Date(dates[1]).toISOString())
  }
})

if(process.env.SBS_BROWSER_TEST==='1') test('Chromium end-to-end',async()=>{
  const child=spawn('python',[path.resolve(__dirname,'../../frontend/test/submissions.py')],{stdio:['pipe','inherit','inherit']})
  child.stdin.end(JSON.stringify({base,password,adminPassword:process.env.ADMIN_PASSWORD}))
  const code=await new Promise(resolve=>child.once('close',resolve))
  assert.equal(code,0)
})
