import React, { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Image as ImageIcon, Search } from 'lucide-react'
import realEstateImage from '../../assets/home-real-estate.webp'
import businessLoansImage from '../../assets/financial-business-loans.webp'
import projectFinanceImage from '../../assets/financial-project-finance.webp'
import personalLoansImage from '../../assets/financial-personal-loans.webp'
import educationLoansImage from '../../assets/financial-education-loans.webp'
import financialBannerImage from '../../assets/financial-consulting-banner.webp'
import mediaBannerImage from '../../assets/media-banner.webp'
import preProductionImage from '../../assets/media-pre-production.webp'
import productionImage from '../../assets/media-production-pexels.webp'
import postProductionImage from '../../assets/media-post-production.webp'
import ottImage from '../../assets/media-ott.webp'

const sections = [
  { id: 'real-estate', label: 'Real Estate' },
  { id: 'financial-solutions', label: 'Financial Solutions' },
  { id: 'youtube-movie-ott', label: 'YouTube – Movie – OTT' },
]

const propertySections = [
  { id: 'for-sale', title: 'For Sale' },
  { id: 'wanted', title: 'Wanted' },
  { id: 'service-providers', title: 'Service Providers' },
]
const financialCards = ['Business Loans', 'Project Finance & Pvt Finance', 'Personal Loans', 'Education Loans']
const mediaCards = ['Pre-Production', 'Production', 'Post-Production', 'YouTube, Movie, OTT']

// Unsplash License, https://unsplash.com/license
// Indian locations: cW4lLTavU80 (Bengaluru), kNzqXxlvmE4 (Pune), LCwo5opgr9M (Delhi).
// Business and personal loan consultation images are AI-generated.
const financialImages = {
  'Business Loans': { src: businessLoansImage, position: 'center 42%' },
  'Project Finance & Pvt Finance': { src: projectFinanceImage, position: 'center 46%' },
  'Personal Loans': { src: personalLoansImage, position: 'center 42%' },
  'Education Loans': { src: educationLoansImage, position: 'center 62%' },
}

// Banner: Hadwt / Unsplash License (j2w3xPVZKLI).
// Production: Emanuel Pedro / Pexels License. See assets/IMAGE_LICENSES.md.
// The other three scenes are AI-generated editorial illustrations.
const mediaImages = {
  'Pre-Production': { src: preProductionImage, position: 'center 45%' },
  'Production': { src: productionImage, position: 'center 42%' },
  'Post-Production': { src: postProductionImage, position: 'center 45%' },
  'YouTube, Movie, OTT': { src: ottImage, position: 'center 43%' },
}

function scrollToSection(id, smooth = true) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: smooth && !reducedMotion ? 'smooth' : 'auto' })
}

function PropertySection({ id, title }) {
  const [query, setQuery] = useState('')
  const [submittedQuery, setSubmittedQuery] = useState('')

  const searchForm = (
    <form className={`flex min-w-0 flex-1 items-center rounded-full border border-blue-200 bg-white focus-within:ring-2 focus-within:ring-blue-500 ${id === 'for-sale' ? '' : 'mt-4'}`}
      onSubmit={event => { event.preventDefault(); setSubmittedQuery(query.trim()) }}>
      <label className="sr-only" htmlFor={`${id}-search`}>Search {title}</label>
      <input id={`${id}-search`} type="search" placeholder="properties" value={query}
        onChange={event => { setQuery(event.target.value); setSubmittedQuery('') }}
        className="min-w-0 flex-1 rounded-full bg-transparent px-4 py-2.5 text-sm text-slate-900 outline-none" />
      <button type="submit" aria-label={`Search ${title}`} className="flex h-10 w-11 shrink-0 items-center justify-center rounded-full text-blue-700 hover:bg-blue-50">
        <Search size={19} aria-hidden="true" />
      </button>
    </form>
  )

  return (
    <section aria-labelledby={`${id}-heading`} className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm sm:p-6">
      <h2 id={`${id}-heading`} className="text-xl font-bold text-blue-800">{title}</h2>
      {id === 'for-sale' ? (
        <div className="mt-4 flex items-center gap-2">
          {searchForm}
          <button type="button" disabled title="Property posting is not available yet"
            className="h-10 shrink-0 cursor-not-allowed whitespace-nowrap rounded-full bg-blue-600 px-2.5 text-xs font-semibold text-white sm:px-4 sm:text-sm">
            + Post Property
          </button>
        </div>
      ) : searchForm}
      {submittedQuery && <p role="status" className="mt-3 text-sm text-blue-800">No matching listings available for “{submittedQuery}”.</p>}
      <div aria-hidden="true" className="mt-4 space-y-3">
        {[0, 1, 2].map(item => <div key={item} className="h-32 rounded-xl bg-slate-100" />)}
      </div>
    </section>
  )
}

function PropertyBrowser() {
  return (
    <div className="space-y-4">
      {propertySections.map(section => <PropertySection key={section.id} {...section} />)}
    </div>
  )
}

function SolutionCards({ cards, images }) {
  return (
    <div className={`grid sm:grid-cols-2 ${images ? 'gap-4' : 'gap-3'}`}>
      {cards.map((title, index) => (
        <article key={title} className={`overflow-hidden rounded-2xl border border-blue-200 shadow-sm ${index % 2 ? 'bg-blue-800' : 'bg-blue-600'}`}>
          <div aria-hidden="true" className={`relative flex items-center justify-center bg-white/10 text-blue-100/75 ${images?.[title] ? 'aspect-video w-full' : 'h-24'}`}>
            {images?.[title] ? <>
              <img src={images[title].src} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover"
                style={{ objectPosition: images[title].position }} />
              <div className="absolute inset-0 bg-gradient-to-t from-blue-950/20 to-transparent" />
            </> : <ImageIcon size={28} strokeWidth={1.5} />}
          </div>
          <h3 className={images?.[title] ? 'flex min-h-12 items-center px-4 py-2 text-sm font-semibold text-white sm:text-base' : 'px-4 py-3 font-semibold text-white'}>{title}</h3>
        </article>
      ))}
    </div>
  )
}

export default function RealEstateFinancialSolutions() {
  const { hash, key } = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    const id = hash.slice(1)
    const frame = window.requestAnimationFrame(() => {
      if (sections.some(section => section.id === id)) scrollToSection(id)
      else window.scrollTo({ top: 0, behavior: 'auto' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [hash, key])

  function jumpTo(event, id) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    navigate({ hash: `#${id}` }, { replace: false, preventScrollReset: true })
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-10 px-4 py-6 sm:px-6 sm:py-8">
      <nav aria-label="Page sections" className="flex flex-wrap gap-2">
        {sections.map(({ id, label }) => <a key={id} href={`#${id}`} onClick={event => jumpTo(event, id)}
          className="rounded-full border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-600">
          {label}
        </a>)}
      </nav>

      <section id="real-estate" className="scroll-mt-20 space-y-4">
        <div className="relative overflow-hidden rounded-2xl bg-blue-950 px-5 py-8 text-white sm:px-8 sm:py-10">
          <img src={realEstateImage} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-blue-950/95 via-blue-950/80 to-blue-900/45" />
          <div className="relative max-w-xl">
            <h1 className="text-2xl font-bold sm:text-3xl">Real Estate</h1>
            <p className="mt-3 text-sm leading-relaxed text-blue-50 sm:text-base">
              Real estate gives us security and long-term wealth. Investing in real estate is safe, secure and offers appreciation of wealth.
            </p>
          </div>
        </div>
        <PropertyBrowser />
      </section>

      <section id="financial-solutions" className="scroll-mt-20 space-y-4">
        <div className="relative overflow-hidden rounded-2xl bg-blue-700 px-5 py-7 text-white sm:px-6 sm:py-8">
          <img src={financialBannerImage} alt="" aria-hidden="true" loading="lazy" decoding="async"
            className="absolute inset-0 h-full w-full object-cover object-[center_35%]" />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-blue-950/90 via-blue-950/75 to-blue-950/45" />
          <div className="relative">
            <p className="mb-2 text-sm font-semibold text-blue-100">Financial Solutions</p>
            <h2 className="text-xl font-bold sm:text-2xl">Making Your Strategic Financial Growth Plans Supported</h2>
          </div>
        </div>
        <SolutionCards cards={financialCards} images={financialImages} />
      </section>

      <section id="youtube-movie-ott" className="scroll-mt-20 space-y-4">
        <div className="relative overflow-hidden rounded-2xl bg-blue-950 px-5 py-7 text-white sm:px-6 sm:py-8">
          <img src={mediaBannerImage} alt="" aria-hidden="true" loading="lazy" decoding="async"
            className="absolute inset-0 h-full w-full object-cover object-[center_38%]" />
          <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-blue-950/90 via-blue-950/75 to-blue-950/45" />
          <div className="relative">
            <p className="mb-2 text-sm font-semibold text-blue-100">YouTube – Movie – OTT</p>
            <h2 className="text-xl font-bold sm:text-2xl">Turn Your Creativity into Creation</h2>
          </div>
        </div>
        <SolutionCards cards={mediaCards} images={mediaImages} />
      </section>
    </div>
  )
}
