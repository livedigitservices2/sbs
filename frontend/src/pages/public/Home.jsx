import React, { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  Users, ShieldCheck, UserPlus, LogIn, SearchX, ArrowUpRight,
  Building2, Landmark, Clapperboard, GraduationCap, BookOpen, FileSearch, Store,
} from 'lucide-react'
import SearchBar from '../../components/SearchBar'
// Photography from Unsplash, used under https://unsplash.com/license.
// Image IDs: 1486406146926-c627a92ad1ab, 1522202176988-66273c2fd55f, 1712159018726-4564d92f3ec2.
import realEstateImage from '../../assets/home-real-estate.webp'
import educationImage from '../../assets/home-education.webp'
import networkImage from '../../assets/home-network.webp'

const SERVICE_SECTIONS = [
  {
    title: 'Real Estate & Financial Solutions',
    to: '/real-estate-financial-solutions',
    image: realEstateImage,
    position: 'center 45%',
    cards: [
      { title: 'Real Estate', icon: Building2, keywords: 'property housing' },
      { title: 'Financial Solutions', icon: Landmark, keywords: 'loans insurance financial' },
      { title: 'YouTube – Movie – OTT', icon: Clapperboard, keywords: 'video media entertainment' },
    ],
  },
  {
    title: 'Education & Admissions',
    to: '/education-admissions',
    image: educationImage,
    position: 'center 42%',
    cards: [
      { title: 'Admissions – Visa', icon: GraduationCap, keywords: 'online admissions college university visa medical engineering pharma agriculture management' },
      { title: 'Online Degree', icon: BookOpen, keywords: 'online degrees BA B.Com BBA BCA MA M.Com MBA MCA study' },
      { title: 'Ph.D Guidance', icon: FileSearch, keywords: 'online ph.d phd research doctoral admissions' },
    ],
  },
  {
    title: 'Service Providers Network',
    id: 'service-providers-network',
    to: '/contact',
    image: networkImage,
    position: 'center 32%',
    heightClass: 'h-[120px] sm:h-[125px]',
    icon: Store,
    keywords: 'support directory contact business',
    cards: [],
  },
]

// Keep the previous service destinations discoverable through search.
const OTHER_SERVICES = [
  { title: 'Online Business', icon: Landmark, to: '/online-reseller', keywords: 'reseller bulk SMS WhatsApp AI ionizers agriculture' },
  { title: 'Online Tutors', icon: Users, to: '/tutors', keywords: 'teacher trainer coach mentor' },
  { title: 'Online Guidance', icon: FileSearch, to: '/guidance', keywords: 'education careers admissions exams' },
]

const matches = (card, query) => `${card.title} ${card.keywords}`.toLowerCase().includes(query)

function ServiceSection({ section }) {
  const SectionIcon = section.icon
  return (
    <section id={section.id} className={section.id ? 'scroll-mt-20' : undefined}>
      <Link to={section.to} aria-label={section.title}
        className="group relative block overflow-hidden rounded-2xl border border-blue-800 bg-blue-950 text-white shadow-sm transition hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600">
        <img src={section.image} alt="" aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: section.position }} />
        <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-blue-950/80 to-blue-950/40" />
        <div className={`relative flex flex-col justify-center p-5 sm:p-6 ${section.heightClass || 'min-h-[190px] max-[359px]:min-h-[192px] sm:min-h-[200px]'}`}>
          <div className="flex items-center gap-3">
            {SectionIcon && <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
              <SectionIcon size={22} strokeWidth={1.8} aria-hidden="true" />
            </span>}
            <h2 className="flex-1 text-lg font-bold tracking-tight sm:text-xl">{section.title}</h2>
            <ArrowUpRight size={20} className="shrink-0 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
          </div>
          {section.cards.length > 0 && <div className="mt-4 flex flex-col items-start gap-2.5">
            {section.cards.map(({ title, icon: Icon }) => (
              <span key={title} className="flex items-center gap-2.5 text-sm font-semibold sm:text-base">
                <Icon size={18} strokeWidth={1.8} className="shrink-0 text-blue-200" aria-hidden="true" />
                {title}
              </span>
            ))}
          </div>}
        </div>
      </Link>
    </section>
  )
}

function OtherServiceLink({ card }) {
  const Icon = card.icon
  return (
    <Link to={card.to} className="flex items-center gap-2 rounded-xl border border-blue-100 bg-theme-card p-3 font-semibold text-theme-primary hover:border-blue-300">
      <Icon size={20} className="shrink-0 text-blue-700" aria-hidden="true" />
      {card.title}
      <ArrowUpRight size={16} className="ml-auto shrink-0 text-blue-600" aria-hidden="true" />
    </Link>
  )
}

export default function Home() {
  const [query, setQuery] = useState('')
  const { hash, key } = useLocation()

  useEffect(() => {
    if (hash !== '#service-providers-network') return
    // The destination must be visible even if a previous search filtered it out.
    setQuery('')
    const frame = window.requestAnimationFrame(() => {
      document.getElementById('service-providers-network')?.scrollIntoView({ block: 'start' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [hash, key])

  const { sections, otherCards } = useMemo(() => {
    const q = query.trim().toLowerCase()
    return {
      sections: SERVICE_SECTIONS.filter(section => !q || matches(section, q) || section.cards.some(card => matches(card, q))),
      otherCards: q ? OTHER_SERVICES.filter(card => matches(card, q)) : [],
    }
  }, [query])

  return (
    <div className="page-enter h-full flex flex-col">
      {/* Top bar */}
      <header className="text-white">
        <div className="max-w-3xl mx-auto px-2 py-3">
          <div className="grid grid-cols-2 gap-2.5">
            <Link
              to="/associate/register"
              className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs sm:text-sm font-medium text-black bg-white/15 border border-black/30 transition-all hover:bg-white/25"
            >
              <UserPlus size={15} />
              Associate Registration
            </Link>
            <Link
              to="/associate/login"
              className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs sm:text-sm font-medium text-black bg-white/15 border border-black/30 transition-all hover:bg-white/25"
            >
              <LogIn size={15} />
              Associate Login
            </Link>
            <Link
              to="/associate-resources"
              className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs sm:text-sm font-medium text-black bg-white/15 border border-black/30 transition-all hover:bg-white/25"
            >
              <Users size={15} />
              Associate Resources
            </Link>
            <Link
              to="/admin/login"
              className="flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs sm:text-sm font-medium text-black bg-white/15 border border-black/30 transition-all hover:bg-white/25"
            >
              <ShieldCheck size={15} />
              Admin Login
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:py-6">
        {/* Service search */}
        <SearchBar
          value={query}
          onChange={setQuery}
          placeholder="Search services..."
          className="mb-4"
        />

        {/* Services */}
        {sections.length === 0 && otherCards.length === 0 ? (
          <div className="bg-theme-card border border-theme rounded-2xl py-10 px-4 flex flex-col items-center text-center gap-2">
            <SearchX size={28} className="text-theme-muted" />
            <p className="text-theme-primary font-semibold text-sm">No services found</p>
            <p className="text-theme-secondary text-xs">
              Try a different keyword like "degree", "tutor" or "admission".
            </p>
            <button
              type="button"
              onClick={() => setQuery('')}
              className="mt-1 text-xs font-semibold text-accent hover:underline"
            >
              Clear search
            </button>
          </div>
        ) : (
          <div className="space-y-4 pb-3">
            {sections.map(section => <ServiceSection key={section.title} section={section} />)}
            {otherCards.length > 0 && <section className="space-y-2">
              <h2 className="font-semibold text-theme-primary">Other services</h2>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                {otherCards.map(card => <OtherServiceLink key={card.title} card={card} />)}
              </div>
            </section>}
          </div>
        )}
      </main>
    </div>
  )
}
