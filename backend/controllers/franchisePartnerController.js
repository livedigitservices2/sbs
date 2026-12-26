const { createHash } = require('node:crypto')
const Partner = require('../models/FranchisePartner')
const cloudinary = require('cloudinary').v2

const fields = {
  name: 120, business: 160, category: 100, services: 600, state: 100, district: 100,
  city: 100, location: 200, address: 400, whatsapp: 24, email: 254, image: 500,
}
const fail = (message, status = 400) => { throw Object.assign(new Error(message), { clientStatus: status }) }
const wrap = handler => async (req, res) => {
  try { await handler(req, res) }
  catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: 'Matching provider. Review existing records.' })
    res.status(err.clientStatus || 500).json({ message: err.clientStatus ? err.message : 'Provider request failed' })
  }
}
function text(value, max) {
  if (typeof value !== 'string' || value.length > max || /[<>\x00-\x1f]/.test(value)) fail('Invalid text or length')
  return value.trim()
}
function order(value) {
  if (typeof value === 'string' && /^-?\d+$/.test(value)) value = Number(value)
  if (!Number.isSafeInteger(value) || Math.abs(value) > 1000000) fail('Invalid display order')
  return value
}
const digits = n => n.replace(/\D/g, '')
const numbers = p => p.phones?.length ? p.phones : p.phone ? [p.phone] : []
function clean(input, old = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('Invalid provider')
  const p = { ...old, updatedAt: new Date() }
  if (!old.name) p.createdAt = p.updatedAt
  for (const [key, max] of Object.entries(fields)) {
    if (Object.hasOwn(input, key) && input[key] !== old[key]) p[key] = text(input[key], max)
  }
  for (const key of ['verified', 'active']) {
    if (Object.hasOwn(input, key)) {
      if (typeof input[key] !== 'boolean') fail('Invalid status')
      p[key] = input[key]
    }
  }
  if (input.order !== undefined) p.order = order(input.order)
  if (!p.name) fail('Name is required')
  if (p.email !== old.email && p.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email)) fail('Invalid email')
  if (p.whatsapp !== old.whatsapp && p.whatsapp && !/^\+?[1-9]\d{7,14}$/.test(p.whatsapp)) fail('Include country code and digits only for WhatsApp')
  if (p.image !== old.image && p.image && !/^https:\/\/res\.cloudinary\.com\/[\w-]+\/image\/upload\/[\w./-]+\.(png|jpe?g|webp)$/i.test(p.image)) fail('Invalid Cloudinary image')
  if ((input.phones !== undefined || input.phone !== undefined) && JSON.stringify(input.phones) !== JSON.stringify(numbers(old))) {
    const list = input.phones === undefined ? [input.phone] : input.phones
    if (!Array.isArray(list) || !list.length || list.length > 15) fail('Supply 1 to 15 numbers')
    p.phones = list.map(n => {
      n = text(n, 32)
      if (!/^\+?[\d ().-]+$/.test(n) || !/^\d{7,15}$/.test(digits(n))) fail('Invalid phone number')
      return n
    })
    if (new Set(p.phones.map(digits)).size !== list.length) fail('Repeated phone number')
  }
  if (!numbers(p).length) fail('Phone number required')
  return p
}
function present(card, admin = false) {
  const persons = []
  card.persons.forEach((p, index) => {
    if (p.archivedAt || (!admin && p.active === false)) return
    const person = { phones: numbers(p), verified: !!p.verified, order: p.order ?? card.order ?? 0,
      createdAt: p.createdAt || card.createdAt }
    for (const key of Object.keys(fields)) {
      if (admin || key !== 'email') person[key] = p[key] || ''
    }
    if (admin) Object.assign(person, { index, active: p.active !== false, updatedAt: p.updatedAt || card.updatedAt })
    persons.push(person)
  })
  return { _id: card._id, state: card.state, order: card.order, createdAt: card.createdAt,
    updatedAt: card.updatedAt, revision: card.__v ?? 0, persons }
}
const visible = { archivedAt: null }
const cards = (filter = {}, newest = false) => Partner.find({ ...visible, ...filter })
  .sort(newest ? { createdAt: -1, _id: -1 } : { order: 1, createdAt: -1, _id: -1 }).lean()
async function read(req) {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) fail('Invalid card ID')
  const card = await Partner.findOne({ ...visible, _id: req.params.id }).lean()
  if (!card) fail('Provider not found', 404)
  return card
}
const conflict = () => fail('Record changed. Refresh before editing.', 409)
async function save(card, changes) {
  // Compare and swap, including legacy cards without a version. Preserve unmodeled fields.
  const update = { $set: { ...changes, updatedAt: new Date() }, $inc: { __v: 1 } }
  if (changes.persons || changes.archivedAt) {
    const keys = identityKeys(changes.persons || [])
    if (keys.length) update.$set.identityKeys = keys
    else update.$unset = { identityKeys: 1 }
  }
  const result = await Partner.collection.updateOne(
    { _id: card._id, ...visible, __v: card.__v ?? { $exists: false } },
    update)
  if (!result.matchedCount) conflict()
  return Partner.findById(card._id).lean()
}
const norm = s => s.trim().toLowerCase().replace(/\s+/g, ' ')
// Treat an Indian country prefix consistently without rewriting stored contact details.
const contactKey = n => digits(n).replace(/^91(?=\d{10}$)/, '')
function identityKeys(list) {
  return list.filter(p => !p.archivedAt).flatMap(p => numbers(p).map(n =>
    createHash('sha256').update(JSON.stringify([norm(p.name), contactKey(n)])).digest('hex')))
}
function same(a, b) {
  return norm(a.name) === norm(b.name) && numbers(a).some(n => numbers(b).some(m => contactKey(n) === contactKey(m)))
}
async function checkDuplicates(list, skip) {
  const existing = (await cards()).filter(c => !c._id.equals(skip)).flatMap(c => c.persons)
  for (const p of list.filter(p => !p.archivedAt)) {
    if (existing.some(q => !q.archivedAt && same(p, q))) fail('Matching name and phone. Review existing providers.', 409)
    existing.push(p)
  }
}

exports.identityKeys = identityKeys
exports.checkDuplicates = checkDuplicates

exports.list = admin => wrap(async (req, res) => {
  const filter = admin ? {} : { $or: [
    { submittedBy: null, reviewStatus: null },
    { reviewStatus: 'approved' },
    { publicationMode: 'instant', reviewStatus: null },
  ] }
  res.set('Cache-Control', 'no-store')
  res.json((await cards(filter, !admin)).map(c => ({
    ...present(c, admin), ...(c.submittedBy ? { associateSubmission: true } : {})
  })).filter(c => c.persons.length))
})
exports.one = wrap(async (req, res) => res.json(present(await read(req), true)))
exports.create = wrap(async (req, res) => {
  const { state = '', order: rank = 0, persons } = req.body || {}
  if (!Array.isArray(persons) || !persons.length || persons.length > 100) fail('Supply provider details')
  const list = persons.map(p => clean(p))
  await checkDuplicates(list)
  const card = await Partner.create({ state: text(state, 100), order: order(rank), persons: list, identityKeys: identityKeys(list) })
  res.status(201).json(present(card.toObject(), true))
})

// Legacy card updates can prepend people. Never infer a removal or reorder from a shorter payload.
exports.update = wrap(async (req, res) => {
  const card = await read(req)
  const { state, order: rank, persons, revision } = req.body || {}
  if (revision !== undefined && revision !== (card.__v ?? 0)) conflict()
  const changes = {}
  if (state !== undefined) changes.state = text(state, 100)
  if (rank !== undefined) changes.order = order(rank)
  if (persons !== undefined) {
    if (!Array.isArray(persons) || persons.length > 100 || persons.length < card.persons.length ||
        card.persons.some(p => p.archivedAt)) conflict()
    const offset = persons.length - card.persons.length
    changes.persons = persons.map((p, i) => {
      const old = card.persons[i - offset]
      if (old && card.persons.length > 1 && p?.index !== i - offset &&
          (!p || typeof p.name !== 'string' || norm(p.name) !== norm(old.name))) conflict()
      return clean(p, old)
    })
    await checkDuplicates(changes.persons, card._id)
  }
  if (!Object.keys(changes).length) fail('No changes')
  res.json(present(await save(card, changes), true))
})
exports.person = wrap(async (req, res) => {
  const card = await read(req)
  const { index } = req.params
  if (!/^(0|[1-9]\d*)$/.test(index) || !card.persons[index] || card.persons[index].archivedAt) fail('Provider not found', 404)
  if (req.body?.revision !== (card.__v ?? 0)) conflict()
  const old = card.persons[index]
  if (req.method === 'DELETE') {
    card.persons[index] = { ...old, archivedAt: new Date() }
  } else {
    const input = req.body.person
    if (!input || !Object.keys(input).some(k => Object.hasOwn(fields, k) || ['active','verified','order','phones','phone'].includes(k))) fail('No changes')
    const p = clean(input, old)
    card.persons[index] = p
    if (p.name !== old.name || JSON.stringify(numbers(p)) !== JSON.stringify(numbers(old))) await checkDuplicates(card.persons, card._id)
  }
  res.json(present(await save(card, { persons: card.persons }), true))
})
exports.archive = wrap(async (req, res) => {
  const card = await read(req)
  await save(card, { archivedAt: new Date() })
  res.json({ message: 'Archived' })
})
exports.image = wrap(async (req, res) => {
  const b = req.body
  if (!Buffer.isBuffer(b) || !b.length || !(
    (req.is('image/png') && b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a') ||
    (req.is('image/jpeg') && b.subarray(0, 3).toString('hex') === 'ffd8ff') ||
    (req.is('image/webp') && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP')
  )) fail('Use a JPEG, PNG or WebP image')
  if (!process.env.CLOUDINARY_API_SECRET) fail('Image storage unavailable', 503)
  const result = await new Promise((resolve, reject) => {
    cloudinary.uploader.upload_stream({ folder: 'sbs-providers', resource_type: 'image',
      allowed_formats: ['jpg', 'jpeg', 'png', 'webp'], transformation: [{ width: 512, height: 512, crop: 'limit' }] },
    (err, data) => err ? reject(err) : resolve(data)).end(b)
  })
  res.json({ image: result.secure_url })
})
