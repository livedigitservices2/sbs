import SubmissionPanel from '../../components/SubmissionPanel'
import React, { useEffect, useState } from 'react'
import { Plus, X } from "lucide-react"
import api from '../../api'
import toast from 'react-hot-toast'
import { normalizeCards } from '../../utils/franchise'

const inputClass = "w-full input-bg border border-theme rounded-xl px-4 py-3 text-theme-primary text-sm placeholder-[var(--text-muted)] focus:border-[#2563EB]/60"
const smallInputClass = "w-full input-bg border border-theme rounded-lg px-3 py-2 text-theme-primary text-sm placeholder-[var(--text-muted)] focus:border-[#2563EB]/60"
const labelClass = "text-theme-muted text-xs font-semibold uppercase tracking-wide"
const addBtnClass = "flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition"
const removeBtnClass = "p-2 rounded-lg text-theme-muted hover:text-red-400 hover:bg-red-500/10 transition shrink-0"

const base = '/franchise-partners'
const fields = {
  name: 'Provider name', business: 'Business name', category: 'Service category',
  services: 'Services offered', location: 'Location', state: 'State', district: 'District',
  city: 'City', address: 'Complete address', whatsapp: 'WhatsApp with country code',
  email: 'Email', order: 'Display order',
}
const button = 'px-3 py-2 rounded-lg border border-theme text-sm font-semibold hover:text-[#2563EB] disabled:opacity-40'
const primary = 'inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-white font-semibold text-sm disabled:opacity-50'
const blank = () => ({ phones: [''], active: true, verified: false, order: 0 })
const message = e => e.response?.data?.message || 'Request failed. Please try again.'

export default function AdminFranchisePartners() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(1)

  async function load() {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get(base + '/all')
      if (!Array.isArray(data)) throw Error()
      setRows(normalizeCards(data).flatMap(c => c.persons.map(p => ({
        ...p, state: p.state || c.state || '', id: c._id, revision: c.revision,
      }))).sort((a, b) => a.order - b.order))
    } catch (e) { setError(message(e)) }
    finally { setLoading(false) }
  }
  useEffect(() => { load() }, [])
  const categories = [...new Set(rows.map(p => p.category).filter(Boolean))].sort()
  const filtered = rows.filter(p =>
    (!status || p.active === (status === 'active')) && (!category || p.category === category) &&
    [...Object.keys(fields).map(k => p[k]), ...p.phones].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  const pages = Math.max(1, Math.ceil(filtered.length / 10))
  const current = Math.min(page, pages)
  const patch = changes => setForm(f => ({ ...f, ...changes }))

  async function change(p, action) {
    if (action === 'delete' && !window.confirm('Delete ' + p.name + ' from the directory? The record will be archived.')) return
    setBusy(true)
    try {
      const url = base + '/' + p.id + '/persons/' + p.index
      const revision = p.revision
      if (action === 'delete') await api.delete(url, { data: { revision } })
      else if (action === 'toggle') await api.patch(url, { revision, person: { active: !p.active } })
      else {
        const person = Object.fromEntries(Object.keys(fields).map(key => [key, p[key]]))
        Object.assign(person, { active: p.active, verified: p.verified, image: p.image,
          order: Number(p.order), phones: p.phones.filter(n => n.trim()) })
        if (p.id) await api.patch(url, { revision, person })
        else await api.post(base, { persons: [person], order: person.order })
      }
      toast.success(action === 'delete' ? 'Provider archived' : 'Provider saved')
      setForm(null)
      setCategory('')
      await load()
    } catch (e) { toast.error(message(e)) }
    finally { setBusy(false) }
  }
  async function upload(file) {
    if (!file) return
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 2097152)
      return toast.error('Choose a JPEG, PNG or WebP up to 2 MB')
    setBusy(true)
    try {
      const { data } = await api.post(base + '/image', file, { headers: { 'Content-Type': file.type } })
      patch({ image: data.image })
      toast.success('Image uploaded. Save to apply.')
    } catch (e) { toast.error(message(e)) }
    finally { setBusy(false) }
  }
  return <div className="space-y-5 text-theme-primary">
    <div className="flex flex-wrap justify-between items-center gap-3">
      <div><h1 className="text-2xl font-bold">Service Providers</h1>
        <p className="text-sm text-theme-muted">{filtered.length} database providers · Lower numbers appear first</p></div>
      <button className={primary} onClick={() => setForm(blank())}><Plus size={16}/>Add provider</button>
    </div>
    <SubmissionPanel review kind="providers" />
    <div className="grid gap-3 md:grid-cols-3" onChange={() => setPage(1)}>
      <input className={inputClass} placeholder="Search providers…" value={search} onChange={e => setSearch(e.target.value)}/>
      <select aria-label="Category" className={inputClass} value={category} onChange={e => setCategory(e.target.value)}>
        <option value="">All categories</option>{categories.map(c => <option key={c}>{c}</option>)}
      </select>
      <select aria-label="Status" className={inputClass} value={status} onChange={e => setStatus(e.target.value)}>
        <option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option>
      </select>
    </div>
    {loading ? <p>Loading providers…</p> : error ? <p role="alert">{error} <button className={button} onClick={load}>Retry</button></p> :
      !filtered.length ? <p>No matching database providers.</p> :
      filtered.slice((current-1)*10, current*10).map(p =>
        <div key={p.id + '-' + p.index} className="bg-theme-card border border-theme rounded-2xl p-4 space-y-3 break-words">
          <div className="flex flex-wrap gap-3 items-center">
            {p.image && <img src={p.image} alt="" className="w-12 h-12 rounded-full object-cover"/>}
            <div className="flex-1 min-w-0"><strong>{p.name}</strong>
              <p className="text-sm text-theme-muted">{[p.category,p.location,p.phones[0]].filter(Boolean).join(' · ')}</p></div>
            <span className="text-xs font-semibold">{p.active ? 'Active' : 'Inactive'} {p.verified && '· Verified'} · #{p.order}</span>
          </div>
          <details className="text-sm"><summary className="cursor-pointer text-[#2563EB]">View details</summary>
            {Object.entries(fields).map(([k,label]) => p[k] !== '' && <p key={k}>{label}: {p[k]}</p>)}
            <p>Numbers: {p.phones.join(', ')}</p>
            <p>Created: {p.createdAt || '—'} · Updated: {p.updatedAt || '—'}</p>
          </details>
          <div className="flex flex-wrap gap-2">
            <button disabled={busy} className={button} onClick={() => setForm(p)}>Edit</button>
            <button disabled={busy} className={button} onClick={() => change(p,'toggle')}>{p.active ? 'Deactivate' : 'Activate'}</button>
            <button disabled={busy} className={button + ' text-red-500'} onClick={() => change(p,'delete')}>Delete</button>
          </div>
        </div>)}
    {pages > 1 && <div className="flex items-center justify-center gap-3">
      <button className={button} disabled={current===1} onClick={() => setPage(current-1)}>Previous</button>
      {current} / {pages}
      <button className={button} disabled={current===pages} onClick={() => setPage(current+1)}>Next</button>
    </div>}
    {form && <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3">
      <form role="dialog" aria-modal="true" aria-label="Provider details" className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-theme-card p-5 space-y-4"
        onSubmit={e => { e.preventDefault(); change(form,'save') }}>
        <h2 className="font-bold text-xl">{form.id ? 'Edit' : 'Add'} provider</h2>
        <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2">
          {Object.entries(fields).map(([k,label]) => <label key={k} className={labelClass}>{label}
            <input className={smallInputClass} required={['name','order'].includes(k)}
              list={k==='category' ? 'categories' : undefined}
              type={k==='order' ? 'number' : k==='email' ? 'email' : 'text'}
              value={form[k] ?? ''} onChange={e => patch({ [k]: e.target.value })}/>
          </label>)}
          <datalist id="categories">{categories.map(c => <option key={c} value={c}/>)}</datalist>
          <div className="sm:col-span-2 space-y-2">
            {form.phones.map((n,i) => <div key={i} className="flex gap-2">
              <label className={labelClass + ' flex-1'}>{i ? 'Additional number' : 'Primary number'}
                <input className={smallInputClass} type="tel" required value={n}
                  onChange={e => patch({ phones: form.phones.map((v,j) => j===i ? e.target.value : v) })}/>
              </label>
              {form.phones.length>1 && <button className={removeBtnClass} type="button" aria-label="Remove number"
                onClick={() => patch({ phones: form.phones.filter((_,j) => j!==i) })}><X size={16}/></button>}
            </div>)}
            <button className={addBtnClass} type="button" onClick={() => patch({ phones: [...form.phones,''] })}>+ Add number</button>
          </div>
          {['active','verified'].map(k => <label key={k} className="capitalize text-sm">
            <input type="checkbox" checked={form[k]} onChange={e => patch({ [k]: e.target.checked })}/> {k}</label>)}
          <label className="sm:col-span-2 text-sm">Profile image (2 MB maximum)
            <input type="file" className={smallInputClass} accept="image/png,image/jpeg,image/webp" onChange={e => upload(e.target.files[0])}/>
          </label>
          {form.image && <button type="button" className={button} onClick={() => patch({ image: '' })}>Remove image</button>}
        </fieldset>
        <div className="flex gap-2 justify-end">
          <button type="button" disabled={busy} className={button} onClick={() => setForm(null)}>Cancel</button>
          <button className={primary} disabled={busy}>Save provider</button>
        </div>
      </form>
    </div>}
  </div>
}
