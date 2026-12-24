import React, { useEffect, useState } from 'react'
import axios from 'axios'
import { Plus, RefreshCw, ExternalLink } from 'lucide-react'
import toast from 'react-hot-toast'
import { associateApi } from '../api'
import { downloadResource, shareResource, safeResourceUrl } from '../utils/resourceActions'

const button = 'rounded-xl border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50'
const primary = 'rounded-xl bg-blue-600 text-white font-semibold text-sm px-4 py-2 hover:bg-blue-700 disabled:opacity-50'
const limits = { image: 5 * 1024 * 1024, video: 95 * 1024 * 1024 }
const mimeTypes = { image: ['image/jpeg', 'image/png', 'image/webp'], video: ['video/mp4', 'video/webm'] }
const accept = { image: 'image/jpeg,image/png,image/webp', video: 'video/mp4,video/webm' }
const labels = { published: 'Published', draft: 'Private draft', pending: 'Legacy pending', rejected: 'Changes requested', private: 'Private' }

async function uploadMedia(file, type, onProgress) {
  const { data: signed } = await associateApi.get('/submissions/resources/upload-signature', { params: { type } })
  const body = new FormData()
  body.append('file', file)
  for (const key of ['timestamp', 'public_id', 'allowed_formats', 'overwrite', 'signature']) body.append(key, signed[key])
  body.append('api_key', signed.apiKey)
  // Use a separate client so the SBS bearer token is never sent to Cloudinary.
  const { data } = await axios.post('https://api.cloudinary.com/v1_1/' + signed.cloudName + '/' + type + '/upload', body, {
    onUploadProgress: event => onProgress(event.total ? Math.round(event.loaded / event.total * 100) : 0),
  })
  if (data.public_id !== signed.public_id) throw new Error('Unexpected upload response.')
  return signed.public_id
}

function ResourceForm({ initial, busy, progress, onCancel, onSave }) {
  const [type, setType] = useState(initial.type || 'image')
  const [url, setUrl] = useState(initial.type === 'link' ? initial.url : '')
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!file) { setPreview(''); return }
    const objectUrl = URL.createObjectURL(file)
    setPreview(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [file])

  function choose(e) {
    const picked = e.target.files[0]
    if (picked && (!mimeTypes[type].includes(picked.type) || !picked.size || picked.size > limits[type])) {
      e.target.value = ''
      setFile(null)
      toast.error(type === 'image' ? 'Choose a JPEG, PNG or WebP up to 5 MB.' : 'Choose an MP4 or WebM up to 95 MB.')
      return
    }
    setFile(picked || null)
  }
  function submit(e) {
    e.preventDefault()
    if (type === 'link' && !url.trim()) return toast.error('Enter an HTTPS link.')
    if (type !== 'link' && !file && !(initial._id && initial.type === type))
      return toast.error('Choose a media file.')
    onSave({ type, url: type === 'link' ? url.trim() : undefined }, file, initial)
  }
  const current = preview || (initial.type === type ? safeResourceUrl(initial.url) : '')
  return <form onSubmit={submit} className="rounded-2xl border border-blue-100 p-4 bg-white text-slate-800 space-y-4">
    <fieldset disabled={busy} className="space-y-4">
      <label className="block text-sm font-semibold">Resource type
        <select value={type} onChange={e => { setType(e.target.value); setFile(null) }}
          className="block mt-1 w-full rounded-xl border border-slate-300 p-3 bg-white">
          <option value="image">Poster</option><option value="video">Video</option><option value="link">Link</option>
        </select>
      </label>
      {type === 'link' ? <label className="block text-sm font-semibold">External HTTPS URL
        <input type="url" required maxLength={2048} value={url} onChange={e => setUrl(e.target.value)}
          placeholder="https://example.com" className="block mt-1 w-full rounded-xl border border-slate-300 p-3"/>
      </label> : <>
        <label className="block text-sm font-semibold">{type === 'image' ? 'Poster image · JPEG, PNG or WebP, up to 5 MB' : 'Video · MP4 or WebM, up to 95 MB'}
          <input key={type} type="file" accept={accept[type]} onChange={choose} className="block mt-2 w-full text-sm"/>
        </label>
        {current && (type === 'image' ? <img src={current} alt="Poster preview" className="max-h-48 max-w-full object-contain rounded-xl"/> :
          <video src={current} controls playsInline className="max-h-48 max-w-full rounded-xl"/>)}
      </>}
      <div className="flex flex-wrap items-center gap-3">
        <button className={primary} type="submit">{initial._id ? 'Save and publish' : 'Publish resource'}</button>
        <button type="button" className={button} onClick={onCancel}>Cancel</button>
        {busy && <span role="status">{progress ? 'Uploading ' + progress + '%' : 'Saving…'}</span>}
      </div>
    </fieldset>
  </form>
}

export default function AssociateResourcePanel() {
  const [mine, setMine] = useState(false)
  const [rows, setRows] = useState([])
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const reload = () => setRefresh(n => n + 1)
  useEffect(() => {
    let live = true
    setLoading(true)
    setError('')
    associateApi.get('/submissions/resources', { params: { scope: mine ? 'mine' : 'gallery' }, timeout: 15000 })
      .then(({ data }) => { if (live) setRows(data) })
      .catch(() => { if (live) setError('Could not load resources. Please refresh.') })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [mine, refresh])

  async function save(payload, file, initial) {
    setBusy(true)
    setProgress(0)
    try {
      if (file) payload.publicId = await uploadMedia(file, payload.type, setProgress)
      if (initial._id) payload.version = initial.version
      await associateApi.request({ method: initial._id ? 'put' : 'post',
        url: '/submissions/resources' + (initial._id ? '/' + initial._id : ''), data: payload })
      setForm(null)
      toast.success('Resource published')
      reload()
    } catch (err) { toast.error(err.response?.data?.message || 'Could not publish resource. Please retry.') }
    finally { setBusy(false) }
  }
  async function remove(row) {
    if (!window.confirm('Remove this resource from the gallery and public website?')) return
    setBusy(true)
    try {
      await associateApi.delete('/submissions/resources/' + row._id, { data: { version: row.version } })
      toast.success('Resource removed')
      reload()
    } catch (err) { toast.error(err.response?.data?.message || 'Could not remove resource.') }
    finally { setBusy(false) }
  }
  return <section className="mb-6 space-y-4">
    <div className="flex flex-wrap items-center gap-3">
      <h2 className="font-bold text-lg text-theme-primary mr-auto">Associate Resources</h2>
      <button className={button} disabled={busy || loading} onClick={reload} aria-label="Refresh resources"><RefreshCw size={16}/></button>
      {!form && <button className={primary + ' inline-flex items-center gap-2'} onClick={() => setForm({})}><Plus size={16}/>Add resource</button>}
    </div>
    <p className="text-sm text-theme-muted">Published resources are immediately available to everyone.</p>
    {form && <ResourceForm initial={form} busy={busy} progress={progress} onCancel={() => setForm(null)} onSave={save}/>}
    <div className="flex flex-wrap gap-2">
      {[false, true].map(value => <button key={String(value)} type="button" aria-pressed={mine === value}
        className={mine === value ? primary : button} onClick={() => setMine(value)}>{value ? 'My resources' : 'Shared gallery'}</button>)}
    </div>
    {loading ? <p role="status">Loading resources…</p> : error ? <p role="alert">{error}</p> :
      !rows.length ? <p className="text-sm text-theme-muted">No resources yet.</p> :
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(row => {
          const url = safeResourceUrl(row.url)
          return <article key={row._id} className="rounded-2xl border border-blue-100 bg-white p-4 text-slate-800 space-y-3 min-w-0 break-words">
            <span className="text-xs font-bold text-blue-700">{labels[row.status] || 'Private'}</span>
            {url && (row.type === 'image' ? <img src={url} alt="Poster" loading="lazy" className="w-full h-48 object-contain rounded-xl"/> :
              row.type === 'video' ? <video src={url} controls playsInline preload="metadata" className="w-full max-h-48 rounded-xl"/> :
              <a href={url} target="_blank" rel="noopener noreferrer" className="text-blue-700 inline-flex gap-1 items-center"><ExternalLink size={15}/>{new URL(url).hostname}</a>)}
            <p className="text-sm">Uploaded by {row.isOwner ? 'you' : row.uploader}</p>
            <div className="flex flex-wrap gap-2">
              {url && row.status === 'published' && <>
                {row.type !== 'link' && <button className={button} onClick={() => downloadResource(row)}>Download</button>}
                <button className={button} onClick={() => shareResource(row)}>Share</button>
              </>}
              {row.isOwner && <fieldset disabled={busy || !!form} className="flex gap-2">
                <button className={button} onClick={() => setForm(row)}>Edit</button>
                <button className={button} onClick={() => remove(row)}>Delete</button>
              </fieldset>}
            </div>
          </article>
        })}
      </div>}
  </section>
}
