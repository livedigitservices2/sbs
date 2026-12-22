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
test('reject unauthorized, invalid and oversized uploads and bad phone numbers',async()=>{
  await request('POST',posterPath,null,image(),401)
  await request('POST',posterPath,admin,image(),403)
  await request('POST',posterPath,alice,image(png,'text/plain'),400)
  await request('POST',posterPath,alice,image(Buffer.from('invalid')),400)
  await request('POST',posterPath,alice,image(Buffer.alloc(2097153)),400)
  await request('POST',providerPath,alice,{...sample,contact:'x'},400)
  await request('POST',providerPath,alice,{...sample,services:''},400)
})
test('incomplete Cloudinary config and storage errors never publish or persist a broken upload',async()=>{
  const key = cloudinary.config().api_key
  const count = await Resource.countDocuments()
  try {
    cloudinary.config({api_key:''})
    await request('POST',posterPath,alice,image(),503)
    cloudinary.config({api_key:key})
    storageResponse = {error:{message:'simulated failure'}}
    const failure = await request('POST',posterPath,alice,image(),502)
    assert.equal(failure.message,'Image storage failed. Please retry.')
    storageResponse = {secure_url:'https://example.invalid/image'}
    await request('POST',posterPath,alice,image(),502)
    assert.equal(await Resource.countDocuments(),count)
  } finally {
    cloudinary.config({api_key:key})
    storageResponse = stored
  }
})
for(const poster of [false,true]){
  const route=poster?posterPath:providerPath
  const publicPath=poster?'/resources':'/franchise-partners'
  test(route+' ownership, approval, revision conflict, unpublish and archive',async()=>{
    const first=await request('POST',route,alice,poster?image():{...sample,reviewStatus:'approved',submittedBy:original._id},201)
    const item=route+'/'+first._id
    const review=route+'/review/'+first._id
    const visible=async()=> (await request('GET',publicPath)).some(x=>x._id===first._id)
    assert.equal(await visible(),false)
    assert.equal((await request('GET',route,bob)).length,0)
    assert.equal((await request('GET',route,alice))[0]._id,first._id)
    const fields=poster?{title:'Edited',description:'New description',status:'pending'}:{...sample,location:'New City'}
    if(poster) {
      assert.equal(first.status,'draft')
      assert.equal(first.url,stored.secure_url)
      assert.equal(outbound.host,'api.cloudinary.com')
      assert.equal(outbound.path,'/v1_1/sbs-local-test/image/upload')
      for (const part of [png,'name="signature"','name="api_key"','sbs-resources/associates','jpg,jpeg,png,webp'])
        assert.ok(outbound.body.includes(part))
      assert.ok(!outbound.body.includes(cloudinary.config().api_secret))
      assert.equal((await request('GET',route+'/review',admin)).length,0)
    } else {
      const owner = await Associate.findOne({associateId:'alice'})
      assert.ok((await Partner.findById(first._id)).submittedBy.equals(owner._id))
      assert.deepEqual(await request('GET',route+'?scope=gallery',bob),[])
      assert.equal(first.contact,'9876543210')
      await request('POST',route,bob,sample,409)
    }
    if (poster) {
      const prior = outbound
      const replacement = image()
      replacement.set('version','0')
      await request('PUT',item,bob,replacement,404)
      assert.ok(prior === outbound)
    }
    await request('PUT',item,bob,{...fields,version:0},404)
    await request('DELETE',item,bob,{version:0},404)
    await request('PATCH',review,alice,{status:'approved',version:0},403)
    const edited=await request('PUT',item,alice,{...fields,version:0})
    assert.equal(edited.status,'pending')
    assert.equal((await request('GET',route+'/review',admin))[0]._id,first._id)
    await request('PATCH',review,admin,{status:'approved',version:0},404)
    await request('PATCH',review,admin,{status:'approved',version:1})
    assert.equal(await visible(),true)
    await request('PUT',item,alice,{...fields,version:2})
    assert.equal(await visible(),false)
    await request('PATCH',review,admin,{status:'rejected',version:3})
    await request('DELETE',item,alice,{version:4},204)
    assert.equal((await request('GET',route,alice)).length,0)
    assert.ok((await (poster?Resource:Partner).findById(first._id)).archivedAt)
    assert.deepEqual(await Partner.findById(original._id).lean(),original)
    assert.equal((await request('GET','/resources'))[0].title,'Legacy')
  })
}
const asset = name => require('node:fs').readFileSync(path.resolve(__dirname,'../../frontend/src/assets',name))
const webp = Buffer.from('UklGRiQAAABXRUJQVlA4IBgAAAAwAQCdASoBAAEAAgA0JaQAA3AA/vuUAAA=', 'base64')
for (const [filename, bytes, mime, title, description] of [
  ['poster.jpg', asset('guidance.jpg'), 'image/jpeg', 'Title only', undefined],
  ['poster.jpeg', asset('logo-sbs.jpeg'), 'image/jpeg', undefined, 'Description only'],
  ['poster.webp', webp, 'image/webp', undefined, undefined],
  ['poster.png', png, 'image/png', ' ', ''],
]) {
  test(filename + ' accepts optional details, preserves omitted edits and clears explicit blanks',async()=>{
    const form = image(bytes,mime,filename)
    for (const [key,value] of Object.entries({title,description})) {
      if (value === undefined) form.delete(key)
      else form.set(key,value)
    }
    const row = await request('POST',posterPath,alice,form,201)
    assert.ok(outbound.body.includes(bytes))
    const item = posterPath+'/'+row._id
    const updated = await request('PUT',item,alice,{version:0,status:'draft'})
    assert.equal(updated.title || '',title?.trim() || '')
    assert.equal(updated.description || '',description || '')
    const cleared = await request('PUT',item,alice,{version:1,status:'draft',title:'',description:''})
    assert.equal(cleared.title,'')
    assert.equal(cleared.description,'')
    await request('DELETE',item,alice,{version:2},204)
  })
}
test('optional poster fields still validate and provider fields stay required',async()=>{
  for (const [key,value] of [['title','t'.repeat(121)],['description','d'.repeat(1001)],['title','<tag>']]) {
    const form = image()
    form.set(key,value)
    await request('POST',posterPath,alice,form,400)
  }
  await request('POST',posterPath,alice,{status:'draft'},400)
  for (const key of Object.keys(sample)) await request('POST',providerPath,alice,{...sample,[key]:'  '},400)
})
test('shared gallery protects drafts, returned and archived posters and all management actions', async()=>{
  const gallery = posterPath+'?scope=gallery'
  await request('GET',gallery,null,undefined,401)
  await request('GET',gallery,admin,undefined,403)
  const form = image()
  form.set('status','pending')
  const row = await request('POST',posterPath,bob,form,201)
  const draft = await request('POST',posterPath,bob,image(),201)
  const item = posterPath+'/'+row._id
  const review = posterPath+'/review/'+row._id
  const peers = () => request('GET',gallery,alice)
  assert.equal((await request('GET',gallery,bob)).filter(p=>p.isOwner).length,2)
  const shared = await peers()
  assert.equal(shared.length,1)
  assert.deepEqual(shared[0],{_id:row._id,status:'pending',title:row.title,description:row.description,
    url:row.url,updatedAt:row.updatedAt,isOwner:false,uploader:'bob'})
  assert.equal((await request('GET',posterPath,alice)).length,0)
  assert.ok(!(await request('GET','/resources')).some(p=>p._id===row._id))
  await request('PUT',item,alice,{status:'draft',version:0},404)
  await request('DELETE',item,alice,{version:0},404)
  await request('PATCH',review,alice,{status:'approved',version:0},403)
  await request('PATCH',review,admin,{status:'approved',version:0})
  assert.equal((await peers())[0].status,'approved')
  await request('PATCH',review,admin,{status:'rejected',version:1})
  assert.deepEqual(await peers(),[])
  await request('PUT',item,bob,{version:2,status:'pending'})
  await request('DELETE',item,bob,{version:3},204)
  await request('DELETE',posterPath+'/'+draft._id,bob,{version:0},204)
  assert.deepEqual(await peers(),[])
})
test('deactivated account cannot reuse a session for new submissions',async()=>{
  await Associate.updateOne({associateId:'bob'},{$set:{isActive:false}})
  await request('POST',providerPath,bob,sample,403)
  await request('GET',posterPath+'?scope=gallery',bob,undefined,403)
})
if(process.env.SBS_BROWSER_TEST==='1') test('Chromium end-to-end',async()=>{
  const child=spawn('python',[path.resolve(__dirname,'../../frontend/test/submissions.py')],{stdio:['pipe','inherit','inherit']})
  child.stdin.end(JSON.stringify({base,password,adminPassword:process.env.ADMIN_PASSWORD}))
  const code=await new Promise(resolve=>child.once('close',resolve))
  assert.equal(code,0)
})
