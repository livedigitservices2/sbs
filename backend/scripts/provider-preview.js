// Offline, read-only. Accept only a BSON Extended JSON array exported from the provider collection.
const { EJSON } = require('mongoose').mongo.BSON
const fs = require('node:fs')
const key = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const phone = value => String(value).replace(/\D/g, '').slice(-10)

function preview(cards, candidates) {
  const people = cards.flatMap(c => c.persons.map((p, index) => ({ ...p, ref: c._id + '/' + index })))
  return candidates.map((p, index) => {
    const prior = [...people, ...candidates.slice(0, index)]
    const recorded = prior.filter(q => q.migrationId === p.migrationId)
    const matches = prior.filter(q => key(p.name) === key(q.name) ||
      [q.phone, ...(q.phones || [])].some(n => n && p.phones.some(m => phone(m) === phone(n))))
    const action = recorded.length === 1 ? 'skip recorded ID' :
      recorded.length || matches.length ? 'manual review' : 'propose insert'
    return { migrationId: p.migrationId, name: p.name, action,
      references: (recorded.length ? recorded : matches).map(q => q.ref || q.migrationId) }
  })
}
module.exports = preview
if (require.main === module) {
  import('../../frontend/src/data/serviceProviders.js').then(({ BUILT_IN_SERVICE_PROVIDERS }) => {
    const cards = EJSON.parse(fs.readFileSync(process.argv[2], 'utf8'), { relaxed: false })
    console.log(JSON.stringify(preview(cards, BUILT_IN_SERVICE_PROVIDERS), null, 2))
  })
}
