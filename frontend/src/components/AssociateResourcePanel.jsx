import React, { useEffect, useState } from 'react'
import axios from 'axios'
import { Plus } from 'lucide-react'
import toast from 'react-hot-toast'
import { associateApi } from '../api'
import { safeResourceUrl } from '../utils/resourceActions'

const button = 'rounded-xl border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50'
const primary = 'rounded-xl bg-blue-600 text-white font-semibold text-sm px-4 py-2 hover:bg-blue-700 disabled:opacity-50'
const limits = { image: 5 * 1024 * 1024, video: 95 * 1024 * 1024 }
const mimeTypes = { image: ['image/jpeg', 'image/png', 'image/webp'], video: ['video/mp4', 'video/webm'] }
const accept = { image: 'image/jpeg,image/png,image/webp', video: 'video/mp4,video/webm' }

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
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)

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
    } catch (err) { toast.error(err.response?.data?.message || 'Could not publish resource. Please retry.') }
    finally { setBusy(false) }
  }
  return <section className="mb-6 space-y-4">
    <div className="flex flex-wrap items-center gap-3">
      <h2 className="font-bold text-lg text-theme-primary mr-auto">Associate Resources</h2>
      {!form && <button className={primary + ' inline-flex items-center gap-2'} onClick={() => setForm({})}><Plus size={16}/>Add Resource</button>}
    </div>
    <p className="text-sm text-theme-muted">Published resources are immediately available to everyone.</p>
    {form && <ResourceForm initial={form} busy={busy} progress={progress} onCancel={() => setForm(null)} onSave={save}/>}
  </section>
}
