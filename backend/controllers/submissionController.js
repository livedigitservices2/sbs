const cloudinary = require('cloudinary').v2
const Associate = require('../models/Associate')
const Resource = require('../models/Resource')
const Partner = require('../models/FranchisePartner')
const { identityKeys, checkDuplicates } = require('./franchisePartnerController')

function fail(message, clientStatus = 400) {
  throw Object.assign(new Error(message), { clientStatus })
}
const guard = fn => async (req, res, next) => {
  res.set('Cache-Control', 'private, no-store')
  try { await fn(req, res, next) }
  catch (err) {
    if (err.code === 11000) return res.status(409).json({ message: 'Matching provider already exists.' })
    res.status(err.clientStatus || 500).json({ message: err.clientStatus ? err.message : 'Could not process submission.' })
  }
}
const validId = id => typeof id === 'string' && /^[a-f\d]{24}$/i.test(id)
exports.active = guard(async (req, res, next) => {
  if (!validId(req.associate.id) || !await Associate.exists({ _id: req.associate.id, isActive: true }))
    fail('Active associate account required.', 403)
  next()
})

function field(value, max, required = true) {
  if (typeof value !== 'string' || (required && !value.trim()) || value.length > max || /[<>\x00-\x08\x0b-\x1f]/.test(value))
    fail('Check text fields and their length.')
  return value.trim()
}
function contact(value) {
  const number = field(value, 32).replace(/[ ().-]/g, '')
  if (!/^\+?[1-9]\d{7,14}$/.test(number)) fail('Enter a valid contact number with 8–15 digits.')
  return number.replace(/^\+?91(?=\d{10}$)/, '')
}
async function upload(file) {
  const hex = file.buffer.subarray(0, 12).toString('hex')
  const types = { 'image/jpeg': /^ffd8ff/, 'image/png': /^89504e470d0a1a0a/, 'image/webp': /^52494646.{8}57454250/ }
  if (!Object.hasOwn(types, file.mimetype) || !types[file.mimetype].test(hex))
    fail('Choose a valid JPEG, PNG or WebP image.')
  const config = cloudinary.config()
  if (![config.cloud_name, config.api_key, config.api_secret].every(v => typeof v === 'string' && v.trim()))
    fail('Image storage is unavailable.', 503)
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
      disable_promises: true, timeout: 30000,
      resource_type: 'image', allowed_formats: ['jpg','jpeg','png','webp'],
      folder: 'sbs-resources/associates', overwrite: false,
    }, (err, result) => {
      if (err || typeof result?.secure_url !== 'string' ||
          !result.secure_url.startsWith('https://res.cloudinary.com/' + config.cloud_name + '/image/upload/')) {
        reject(Object.assign(new Error('Image storage failed. Please retry.'), { clientStatus: 502 }))
      } else resolve(result.secure_url)
    })
    stream.on('error', reject)
    stream.end(file.buffer)
  })
}
function target(req, filter) {
  if (!validId(req.params.id)) fail('Invalid submission ID.')
  const version = req.body?.version
  if (!['number','string'].includes(typeof version) || !/^(0|[1-9]\d{0,9})$/.test(String(version))) fail('Revision required.')
  return { ...filter, _id: req.params.id, __v: Number(version) }
}
const missing = () => fail('Submission unavailable or changed. Refresh the list.', 404)
exports.forKind = kind => {
  const resource = kind === 'resources'
  const Model = resource ? Resource : Partner
  const own = req => ({ submittedBy: req.associate.id, archivedAt: null })
  const submitted = { submittedBy: { $ne: null }, archivedAt: null }
  const view = doc => ({
    _id: doc._id, version: doc.__v, status: doc.reviewStatus, updatedAt: doc.updatedAt,
    ...(resource ? { title: doc.title, description: doc.description, url: doc.url } : {
      name: doc.persons[0].name, location: doc.persons[0].location,
      services: doc.persons[0].services, contact: doc.persons[0].phones?.[0] || doc.persons[0].phone,
    }),
  })
  const list = async filter => (await Model.find(filter).sort({ updatedAt: -1 }).lean())
    .filter(doc => resource || doc.persons?.length).map(view)
  async function update(filter, changes, unset = {}) {
    const doc = await Model.findOneAndUpdate(filter, { $set: changes, $inc: { __v: 1 }, $unset: unset },
      { new: true, runValidators: true })
    if (!doc) missing()
    return doc
  }
  return {
    mine: guard(async (req, res) => {
      if (!resource && req.query.scope !== 'gallery') {
        const docs = await Partner.find(own(req)).sort({ updatedAt: -1 }).lean()
        return res.json(docs.filter(doc => doc.persons?.length && !doc.persons[0].archivedAt).map(doc => ({
          ...view(doc), isOwner: true,
          status: doc.publicationMode === 'instant' && !doc.reviewStatus ? 'published' : doc.reviewStatus
        })))
      }
      if (!resource && req.query.scope === 'gallery') {
        const docs = await Partner.find({ archivedAt: null, $or: [
          { submittedBy: null, reviewStatus: null },
          { reviewStatus: 'approved' },
          { publicationMode: 'instant', reviewStatus: null },
        ] }).sort({ createdAt: -1, _id: -1 }).lean()
        return res.json(docs.flatMap(doc => (doc.persons || [])
          .filter(p => !p.archivedAt && p.active !== false)
          .map(p => {
            const isOwner = String(doc.submittedBy || '') === req.associate.id
            return { _id: doc._id, name: p.name, location: p.location, services: p.services,
              contact: p.phones?.[0] || p.phone, status: 'published', isOwner,
              ...(isOwner ? { version: doc.__v ?? 0 } : {}) }
          })))
      }
      if (!resource || req.query.scope !== 'gallery') return res.json(await list(own(req)))
      // Sharing within the dashboard is separate from public publication.
      const posters = await Resource.find({
        ...submitted, type: 'image',
        $or: [{ submittedBy: req.associate.id }, { reviewStatus: { $in: ['pending', 'approved'] } }],
      }).sort({ updatedAt: -1 }).populate('submittedBy', 'name').lean()
      res.json(posters.map(doc => {
        const isOwner = String(doc.submittedBy?._id) === req.associate.id
        const item = view(doc)
        if (!isOwner) delete item.version
        return { ...item, isOwner, uploader: doc.submittedBy?.name || 'Associate' }
      }))
    }),
    queue: guard(async (req, res) => res.json(await list({ ...submitted, reviewStatus: { $in: resource ? ['pending','approved'] : ['pending','approved','rejected'] } }))),
    save: guard(async (req, res) => {
      const body = req.body || {}
      const filter = req.params.id && target(req, own(req))
      if (filter && !await Model.exists(filter)) missing()
      const data = { reviewStatus: 'pending' }
      if (resource) {
        data.type = 'image'
        // Omitted fields preserve prior metadata on edits. An explicit blank clears it.
        if (body.title !== undefined) data.title = field(body.title, 120, false)
        if (body.description !== undefined) data.description = field(body.description, 1000, false)
        if (!['draft','pending'].includes(body.status)) fail('Choose draft or submit for approval.')
        data.reviewStatus = body.status
        data.isActive = false
        if (req.file) data.url = await upload(req.file)
        else if (!filter) fail('Choose a poster image.')
      } else {
        const existing = filter ? await Partner.findOne(filter).lean() : null
        if (existing && (existing.persons.length !== 1 || existing.persons[0].archivedAt)) missing()
        data.persons = [{ ...(existing?.persons[0] || {}), active: true, name: field(body.name, 120), location: field(body.location, 200),
          services: field(body.services, 600), phones: [contact(body.contact)] }]
        await checkDuplicates(data.persons, req.params.id)
        data.identityKeys = identityKeys(data.persons)
        data.publicationMode = 'instant'
        delete data.reviewStatus
        const doc = filter ? await update(filter, data, { reviewStatus: 1 }) :
          await Model.create({ ...data, submittedBy: req.associate.id })
        return res.status(filter ? 200 : 201).json({ ...view(doc), status: 'published', isOwner: true })
      }
      const doc = filter ? await update(filter, data) : await Model.create({ ...data, submittedBy: req.associate.id })
      res.status(filter ? 200 : 201).json(view(doc))
    }),
    archive: guard(async (req, res) => {
      await update(target(req, own(req)), { archivedAt: new Date(), ...(resource && { isActive: false }) },
        resource ? {} : { identityKeys: 1 })
      res.sendStatus(204)
    }),
    review: guard(async (req, res) => {
      const status = req.body?.status
      if (!['approved','rejected'].includes(status)) fail('Invalid decision.')
      const filter = target(req, { ...submitted, reviewStatus: { $in: resource ? ['pending','approved'] : ['pending','approved','rejected'] } })
      const changes = { reviewStatus: status }
      if (resource) changes.isActive = status === 'approved'
      else changes['persons.0.active'] = status === 'approved'
      res.json(view(await update(filter, changes)))
    }),
  }
}
