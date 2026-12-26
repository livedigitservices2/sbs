import { downloadResource, shareResource } from '../utils/resourceActions'
import React, { useEffect, useState } from 'react'
import { Plus, RefreshCw } from 'lucide-react'
import toast from 'react-hot-toast'
import api, { associateApi } from '../api'

const button = 'rounded-xl border border-blue-200 px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50'
const primary = 'rounded-xl bg-blue-600 text-white font-semibold text-sm px-4 py-2 hover:bg-blue-700 disabled:opacity-50 inline-flex items-center justify-center gap-2'
const labels = { draft: 'Unpublished draft', pending: 'Pending review', approved: 'Published', rejected: 'Changes requested', published: 'Published' }
const posterFields = [['title','Poster title',120], ['description','Description',1000]]
const providerFields = [['name','Name',120], ['location','Location',200], ['services','Business / Services',600], ['contact','Contact Number',32]]

function SubmissionForm({ poster, initial, onClose, onSave, busy, progress }) {
  const [form, setForm] = useState(initial)
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!file) { setPreview(''); return }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  function choose(e) {
    const image = e.target.files[0]
    if (image && (!image.size || image.size > 2097152 || !['image/jpeg','image/png','image/webp'].includes(image.type))) {
      e.target.value = ''
      setFile(null)
      return toast.error('Select a JPEG, PNG or WebP up to 2 MB.')
    }
    setFile(image)
  }
  function submit(e) {
    e.preventDefault()
    const payload = new FormData(e.currentTarget)
    for (const [name, label] of poster ? posterFields : providerFields) {
      const value = payload.get(name).trim()
      if (!poster && !value) return toast.error(label + ' is required.')
      if (/[<>\x00-\x08\x0b-\x1f]/.test(value)) return toast.error('Check the characters in ' + label + '.')
      if (name === 'contact' && !/^\+?[1-9]\d{7,14}$/.test(value.replace(/[ ().-]/g, '')))
        return toast.error('Enter a valid contact number with 8–15 digits.')
      payload.set(name, value)
    }
    if (poster && !file) payload.delete('image')
    if (initial._id) payload.set('version', initial.version)
    onSave(initial._id, poster ? payload : Object.fromEntries(payload))
  }
  return <form onSubmit={submit} className="rounded-2xl border border-blue-100 p-4 bg-white text-slate-800">
    <fieldset disabled={busy} className="grid min-w-0 gap-4 sm:grid-cols-2">
      {(poster ? posterFields : providerFields).map(([name,label,max]) => {
        const Field = ['description','services'].includes(name) ? 'textarea' : 'input'
        return <label key={name} className="text-sm font-semibold">{label}{poster && ' (optional)'}
          <Field required={!poster} name={name} maxLength={max} inputMode={name==='contact' ? 'tel' : undefined}
            value={form[name] || ''} onChange={e => setForm({...form,[name]:e.target.value})}
            className="mt-1 block rounded-xl border border-slate-300 bg-white p-3 w-full font-normal focus:border-blue-600"/>
        </label>
      })}
      {poster && <>
        <label className="text-sm font-semibold">Poster image · JPG, JPEG, PNG or WebP up to 2 MB
          <input name="image" className="block my-2 w-full text-xs" type="file" required={!initial._id}
            accept="image/jpeg,image/png,image/webp" onChange={choose}/>
          {(preview || initial.url) && <img className="max-h-48 rounded-xl object-contain" src={preview || initial.url} alt="Poster preview"/>}
        </label>
        <label className="text-sm font-semibold">Publication
          <select name="status" defaultValue={initial.status === 'draft' ? 'draft' : 'pending'} className="block w-full mt-1 border rounded-xl p-3 w-full bg-white">
            <option value="pending">Share with associates and submit for review</option><option value="draft">Save private draft</option>
          </select>
        </label>
      </>}
      {initial.status==='approved' && <p className="sm:col-span-2 text-sm text-amber-800">Saving will hide this listing until it is approved again.</p>}
      <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
        <button className={primary}>Save {poster ? 'poster' : 'provider'}</button>
        <button type="button" className={button} onClick={onClose}>Cancel</button>
        {busy && <span role="status">{file && progress < 100 ? 'Uploading ' + progress + '%' : 'Saving…'}</span>}
      </div>
    </fieldset>
  </form>
}

export default function SubmissionPanel({ kind, review = false }) {
  const poster = kind === 'resources'
  const submissionOnly = !review && !poster
  const gallery = !review
  const [onlyMine, setOnlyMine] = useState(false)
  const client = review ? api : associateApi
  const path = '/submissions/' + kind + (review ? '/review' : '')
  const [rows, setRows] = useState([])
  const visible = gallery && onlyMine ? rows.filter(row => row.isOwner) : rows
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState(0)
  const [form, setForm] = useState(null)
  const [refresh, setRefresh] = useState(0)
  const reload = () => setRefresh(n => n+1)
  useEffect(() => {
    if (submissionOnly) return
    let live = true
    setLoading(true)
    setError('')
    client.get(path, { timeout: 15000, params: gallery ? { scope: onlyMine && !poster ? 'mine' : 'gallery' } : undefined }).then(({data}) => {
      if (!Array.isArray(data)) throw Error()
      if (live) setRows(data)
    }).catch(() => { if (live) setError('Could not load submissions. Please refresh.') })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [client,path,refresh,gallery,onlyMine,poster,submissionOnly])

  async function run(request, success) {
    setBusy(true)
    setProgress(0)
    try {
      await request()
      setForm(null)
      toast.success(success)
      reload()
    } catch (e) {
      toast.error(e.response?.data?.message || 'Unable to save. Please try again.')
    } finally { setBusy(false) }
  }
  function save(id, data) {
    run(() => client.request({ method: id ? 'put' : 'post', url: id ? path+'/'+id : path, data,
      onUploadProgress: e => setProgress(Math.round((e.progress || 0)*100)) }), submissionOnly ? 'Provider published' : 'Submission saved')
  }
  function decide(row, status) {
    run(() => client.patch(path+'/'+row._id, {version:row.version,status}), status==='approved' ? 'Published' : 'Returned to associate')
  }
  function remove(row) {
    if (window.confirm('Remove this submission from your list and the public website?'))
      run(() => client.delete(path+'/'+row._id,{data:{version:row.version}}), 'Submission removed')
  }
  if (submissionOnly) return <section className="mb-6 space-y-4">
    <div className="flex items-center flex-wrap gap-3">
      <h2 className="font-bold text-lg text-theme-primary mr-auto">Service Providers</h2>
      {!form && <button className={primary} onClick={() => setForm({})}><Plus size={16}/>Add Provider</button>}
    </div>
    {form && <SubmissionForm poster={false} initial={form} busy={busy} progress={progress}
      onClose={() => setForm(null)} onSave={save}/>}
  </section>
  return <section className="mb-6 space-y-4">
    <div className="flex items-center flex-wrap gap-3">
      <h2 className="font-bold text-lg text-theme-primary mr-auto">{review ? 'Associate submissions' : poster ? 'Associate Resources' : 'Service Providers'}</h2>
      <button className={button} disabled={busy || loading} onClick={reload} aria-label="Refresh submissions"><RefreshCw size={16}/></button>
      {!review && !form && <button className={primary} onClick={() => setForm({})}><Plus size={16}/>Add {poster ? 'poster' : 'provider'}</button>}
    </div>
    {gallery && <>
      <p className="text-sm text-theme-muted">{poster ? 'Submitted posters are shared with associates immediately. Only approved posters appear publicly. Drafts and returned posters are private.' : 'Valid provider submissions publish immediately on the public Support page.'}</p>
      <div className="flex flex-wrap gap-2">
        {[false, true].map(mine => <button key={String(mine)} type="button"
          aria-pressed={onlyMine === mine} className={onlyMine === mine ? primary : button}
          onClick={() => setOnlyMine(mine)}>{mine ? (poster ? 'My posters' : 'My providers') : (poster ? 'All posters' : 'All providers')}</button>)}
      </div>
    </>}
    {form && <SubmissionForm {...{poster,busy,progress}} initial={form} onClose={() => setForm(null)} onSave={save}/>}
    {loading ? <p role="status">Loading submissions…</p> : error ? <p role="alert" className="text-red-600">{error}</p> :
      !visible.length ? <p className="text-sm text-theme-muted">{review ? 'No pending or published submissions.' : 'No submissions yet.'}</p> :
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {visible.map((row, index) => <article key={row._id + '-' + index} className="rounded-2xl border border-blue-100 bg-white p-4 text-slate-800 space-y-2 shadow-sm break-words min-w-0">
          <span className="inline-block text-xs font-bold text-blue-700 bg-blue-50 rounded-full px-3 py-1">{labels[row.status]}</span>
          {poster && <a href={row.url} target="_blank" rel="noopener noreferrer" className="block"><img loading="lazy" className="w-full h-48 object-contain rounded-xl bg-slate-50" src={row.url} alt={row.title || 'Promotional poster'}/></a>}
          <h3 className="font-bold">{poster ? row.title || 'Untitled poster' : row.name}</h3>
          {gallery && <p className="text-sm text-slate-600">Uploaded by {row.isOwner ? 'you' : row.uploader}</p>}
          {!poster && <p className="text-sm">{row.location} · {row.contact}</p>}
          {(row.description || row.services) && <p className="text-sm whitespace-pre-wrap">{row.description || row.services}</p>}
          {poster && !review && <div className="flex flex-wrap gap-2">
            <button type="button" className={primary} onClick={() => downloadResource(row)}>Download</button>
            <button type="button" className={button} onClick={() => shareResource(row)}>Share</button>
          </div>}
          {(!gallery || row.isOwner) && <fieldset disabled={busy || !!form} className="flex flex-wrap gap-2 pt-2">
            {review ? <>
              {(row.status==='pending' || (!poster && row.status==='rejected')) && <button className={primary} onClick={() => decide(row,'approved')}>Approve</button>}
              {row.status !== 'rejected' && <button className={button} onClick={() => decide(row,'rejected')}>{row.status==='pending' ? 'Return for changes' : 'Unpublish'}</button>}
            </> : <>
              <button className={button} onClick={() => { setForm(row); window.scrollTo(0,0) }}>Edit</button>
              <button className={button} onClick={() => remove(row)}>Delete</button>
            </>}
          </fieldset>}
        </article>)}
      </div>}
  </section>
}
