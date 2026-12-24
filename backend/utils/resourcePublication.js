// Legacy records keep their original visibility. A pending, rejected or draft
// record becomes public only after its owner explicitly publishes it.
const publicFilter = () => ({
  isActive: true, archivedAt: null,
  $or: [
    { publicationMode: 'instant', reviewStatus: null },
    { reviewStatus: 'approved' },
    { submittedBy: null, reviewStatus: null },
  ],
})

function isPublished(doc) {
  return doc.isActive === true && !doc.archivedAt && (
    doc.reviewStatus === 'approved' ||
    (!doc.reviewStatus && (doc.publicationMode === 'instant' || !doc.submittedBy))
  )
}

function safeDisplayUrl(value) {
  try {
    const url = new URL(value)
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null
  } catch { return null }
}

function publicView(doc) {
  const url = safeDisplayUrl(doc.url)
  if (!url) return null
  const instant = doc.publicationMode === 'instant'
  return {
    _id: doc._id, type: doc.type, url,
    title: instant ? '' : doc.title || '',
    description: instant ? '' : doc.description || '',
    platform: instant ? '' : doc.platform || '',
    uploader: doc.submittedBy?.name || (doc.submittedBy ? 'Associate' : 'SBS'),
    createdAt: doc.createdAt, updatedAt: doc.updatedAt,
  }
}

module.exports = { publicFilter, isPublished, safeDisplayUrl, publicView }
