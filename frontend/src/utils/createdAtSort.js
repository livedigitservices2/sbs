const creationTime = value => {
  if (value == null || value === '') return -Infinity
  const time = new Date(value).getTime()
  return Number.isFinite(time) ? time : -Infinity
}

// Undated legacy entries follow dated entries. IDs keep equal dates stable.
export function newestFirst(a, b) {
  const first = creationTime(a.createdAt)
  const second = creationTime(b.createdAt)
  if (first !== second) return first > second ? -1 : 1
  const aId = String(a._id ?? '')
  const bId = String(b._id ?? '')
  return aId === bId ? 0 : aId > bId ? -1 : 1
}
