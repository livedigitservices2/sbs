const { randomUUID } = require('node:crypto')
const { isIP } = require('node:net')
const { v2: cloudinary } = require('cloudinary')
const Resource = require('../models/Resource')
const { publicFilter, isPublished, safeDisplayUrl } = require('../utils/resourcePublication')

const formats = { image: ['jpg', 'jpeg', 'png', 'webp'], video: ['mp4', 'webm'] }
const limits = { image: 5 * 1024 * 1024, video: 95 * 1024 * 1024 }
const idPattern = /^[a-f\d]{24}$/i
const uuidPattern = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i
const fail = (status, message) => { throw Object.assign(new Error(message), { clientStatus: status }) }
const guard = fn => async (req, res) => {
  res.set('Cache-Control', 'private, no-store')
  try { await fn(req, res) }
  catch (err) {
    res.status(err.clientStatus || 500).json({ message: err.clientStatus ? err.message : 'Could not process resource.' })
  }
}
const owner = req => {
  if (!idPattern.test(req.associate?.id || '')) fail(401, 'Invalid associate session.')
  return req.associate.id
}
const config = () => {
  const c = cloudinary.config()
  if (![c.cloud_name, c.api_key, c.api_secret].every(v => typeof v === 'string' && v.trim()))
    fail(503, 'Media storage is unavailable.')
  return c
}
const prefix = req => 'sbs-resources/associates/' + owner(req) + '/'

function externalUrl(value) {
  if (typeof value !== 'string' || value.length > 2048 || /[\x00-\x20\x7f]/.test(value.trim()))
    fail(400, 'Enter a valid public HTTPS URL.')
  let url
  try { url = new URL(value.trim()) } catch { fail(400, 'Enter a valid public HTTPS URL.') }
  const host = url.hostname.toLowerCase().replace(/\.$/, '')
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !host.includes('.') ||
      isIP(host.replace(/^\[|\]$/g, '')) || host.startsWith('[') ||
      /(^|\.)(localhost|local|internal|lan|home|test|invalid|example|onion)$/.test(host))
    fail(400, 'Enter a valid public HTTPS URL.')
  return url.href
}

exports.signature = guard(async (req, res) => {
  const type = req.query.type
  if (!Object.hasOwn(formats, type)) fail(400, 'Choose image or video.')
  const c = config()
  const params = {
    timestamp: Math.floor(Date.now() / 1000),
    public_id: prefix(req) + randomUUID(),
    allowed_formats: formats[type].join(','),
    overwrite: 'false',
  }
  res.json({ ...params, signature: cloudinary.utils.api_sign_request(params, c.api_secret),
    apiKey: c.api_key, cloudName: c.cloud_name, maxBytes: limits[type] })
})

async function verifiedMedia(req, type, publicId) {
  const start = prefix(req)
  if (typeof publicId !== 'string' || !publicId.startsWith(start) || !uuidPattern.test(publicId.slice(start.length)))
    fail(400, 'Upload the media using the resource form.')
  const c = config()
  let asset
  try { asset = await cloudinary.api.resource(publicId, { resource_type: type, type: 'upload' }) }
  catch { fail(400, 'Uploaded media could not be verified. Please upload it again.') }
  const expected = 'https://res.cloudinary.com/' + c.cloud_name + '/' + type + '/upload/'
  if (asset.public_id !== publicId || asset.resource_type !== type || asset.type !== 'upload' ||
      !formats[type].includes(String(asset.format).toLowerCase()) ||
      !Number.isSafeInteger(asset.bytes) || asset.bytes <= 0 || asset.bytes > limits[type] ||
      typeof asset.secure_url !== 'string' || !asset.secure_url.startsWith(expected))
    fail(400, 'Uploaded media has an invalid type, size or location.')
  return asset.secure_url
}

function target(req) {
  if (!idPattern.test(req.params.id || '') || !Number.isSafeInteger(req.body?.version) || req.body.version < 0)
    fail(400, 'Resource ID and revision are required.')
  return { _id: req.params.id, submittedBy: owner(req), archivedAt: null, __v: req.body.version }
}
const unavailable = () => fail(404, 'Resource unavailable or changed. Refresh the list.')
function view(doc, id) {
  const own = String(doc.submittedBy?._id || doc.submittedBy || '') === String(id)
  return {
    _id: doc._id, type: doc.type, url: safeDisplayUrl(doc.url),
    status: isPublished(doc) ? 'published' : doc.reviewStatus || 'private',
    uploader: doc.submittedBy?.name || (doc.submittedBy ? 'Associate' : 'SBS'),
    isOwner: own, ...(own ? { version: doc.__v } : {}),
    updatedAt: doc.updatedAt,
  }
}

exports.list = guard(async (req, res) => {
  const id = owner(req)
  const filter = req.query.scope === 'mine' ? { submittedBy: id, archivedAt: null } : publicFilter()
  const docs = await Resource.find(filter).populate('submittedBy', 'name').sort({ createdAt: -1, _id: -1 }).lean()
  res.json(docs.map(doc => view(doc, id)).filter(doc => doc.url))
})

exports.save = guard(async (req, res) => {
  const id = owner(req)
  const filter = req.params.id ? target(req) : null
  const existing = filter ? await Resource.findOne(filter).lean() : null
  if (filter && !existing) unavailable()
  const { type, publicId, url } = req.body || {}
  if (!['image', 'video', 'link'].includes(type)) fail(400, 'Choose a resource type.')
  let location
  if (type === 'link') location = externalUrl(url)
  else if (publicId) location = await verifiedMedia(req, type, publicId)
  else if (existing?.type === type && safeDisplayUrl(existing.url)?.startsWith('https://')) location = existing.url
  else fail(400, 'Upload a valid media file.')

  const changes = { type, url: location, isActive: true, publicationMode: 'instant' }
  let doc
  if (filter) {
    doc = await Resource.findOneAndUpdate(filter, { $set: changes, $unset: { reviewStatus: 1 }, $inc: { __v: 1 } },
      { new: true, runValidators: true })
    if (!doc) unavailable()
  } else doc = await Resource.create({ ...changes, submittedBy: id })
  res.status(filter ? 200 : 201).json(view(doc, id))
})

exports.archive = guard(async (req, res) => {
  const doc = await Resource.findOneAndUpdate(target(req), {
    $set: { archivedAt: new Date(), isActive: false }, $inc: { __v: 1 },
  }, { new: true })
  if (!doc) unavailable()
  res.sendStatus(204)
})
