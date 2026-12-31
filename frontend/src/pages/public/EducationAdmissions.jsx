import React, { useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { BriefcaseBusiness, CheckCircle2, GraduationCap, Plane, ShieldCheck } from 'lucide-react'
import campusImage from '../../assets/education-ranchi-campus.webp'
import airportImage from '../../assets/visa-airport-terminal.webp'
import flightImage from '../../assets/visa-flight-hero.webp'
import studyImage from '../../assets/financial-education-loans.webp'
import cityImage from '../../assets/visa-residency-city.webp'
import OnlineDegrees from './OnlineDegrees'
import PhdAdmissions from './PhdAdmissions'
import Guidance from './Guidance'
import Tutors from './Tutors'

// Ranchi University, Campus of Ranchi University.jpg, CC0 1.0.
// https://commons.wikimedia.org/wiki/File:Campus_of_Ranchi_University.jpg
// Delhi airport Terminal 3, CC0 1.0, resized to WebP.
// https://commons.wikimedia.org/wiki/File:Inside_Terminal_3_at_Indira_Gandhi_International_Airport.JPG
// Flight: Gary Houston, CC0 1.0.
// https://commons.wikimedia.org/wiki/File:Boeing-737-800-wing-20060527-001.jpg
// City: New York City skyline from ferry, CC0 1.0.
// https://commons.wikimedia.org/wiki/File:New_York_City_skyline_from_ferry.jpg
// Study uses the existing financial-education-loans.webp photograph.

const benefits = ['NO DONATION', '100% PLACEMENTS', 'LOW FEE', 'LOAN SUPPORT']

const sections = [
  { id: 'admissions', label: 'Admissions' },
  { id: 'visa-services', label: 'Visa Services' },
  { id: 'online-degrees', label: 'Online Degrees' },
  { id: 'online-phd', label: 'P.H.D' },
  { id: 'online-guidance', label: 'Guidance' },
  { id: 'online-tutors', label: 'Tutors' },
]

function scrollToSection(id) {
  const section = document.getElementById(id)
  if (!section) return
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  // Leave room for the fixed website header, including for embedded sections.
  window.scrollTo({ top: section.getBoundingClientRect().top + window.scrollY - 80, behavior: reducedMotion ? 'auto' : 'smooth' })
}

const courses = [
  'B.Tech - CSE AI - ML',
  'B.Tech - Quantum Technology',
  'B.Tech - ECE, Civil, Electrical - All Branches',
  'B.Sc Agriculture - ICAR Accredited',
  'B.P.T Physiotherapy',
  'Paramedical Courses',
  'B.Tech Mining',
  'B.Tech Agriculture',
  'B.Tech BioTechnology',
  'B.Tech Food Technology',
  'B.Tech Cement Technology',
  'M.Sc Agriculture',
  'MBA - Agri Business',
  'BBA - Digital Marketing',
  'BCA - Artificial Intelligence',
  'MBA - All Branches',
  'ALL PG Courses & Ph.D. All Subjects',
]

const visaCategories = [
  { title: 'Visitor VISA', icon: Plane, image: airportImage, position: 'center 55%' },
  { title: 'Study / Work VISA', icon: BriefcaseBusiness, image: studyImage, position: 'center 42%' },
  { title: 'PR', icon: ShieldCheck, image: cityImage, position: 'center 52%' },
]

// Local demonstration only. Replace with the client's confirmed list before deployment.
const demoCountries = [
  { name: 'USA', code: 'us' },
  { name: 'UK', code: 'gb' },
  { name: 'Canada', code: 'ca' },
  { name: 'Australia', code: 'au' },
  { name: 'Germany', code: 'de' },
  { name: 'France', code: 'fr' },
  { name: 'New Zealand', code: 'nz' },
  { name: 'UAE', code: 'ae' },
]

// Circular flag artwork from https://github.com/HatScripts/circle-flags (MIT).
// License: ../../assets/flags/LICENSE.md
const flagImages = import.meta.glob('../../assets/flags/*.svg', { eager: true, import: 'default' })

function VisaServices() {
  const showDemoCountries = typeof window !== 'undefined' && ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)
  return (
    <section id="visa-services" aria-labelledby="visa-heading" className="mt-6 scroll-mt-20 rounded-2xl bg-gradient-to-b from-[#032b72] to-[#0649bd] p-3 text-white sm:mt-8 sm:p-6 lg:p-8">
      <div className="relative isolate overflow-hidden rounded-xl bg-blue-900">
        <img src={flightImage} alt="" aria-hidden="true" loading="lazy" decoding="async"
          className="absolute inset-0 -z-20 h-full w-full object-cover object-[center_42%]" />
        <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-blue-950/95 via-blue-950/80 to-blue-950/45" />
        <div className="px-5 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-10">
          <h2 id="visa-heading" className="max-w-lg text-3xl font-extrabold tracking-tight sm:text-4xl">Go Abroad Journey Starts Here!</h2>
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-white/95 sm:text-lg">
            Get expert guidance for your international travel, overseas education and immigration journey. We assist individuals with visa guidance, documentation and application support for their overseas plans.
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-3 sm:mt-5 sm:space-y-4">
        {visaCategories.map(({ title, icon: Icon, image, position }, index) => (
          <div key={title} className={`group relative isolate overflow-hidden rounded-xl border border-white/15 ${index === 1 ? 'bg-[#0649bd]' : 'bg-[#167edb]'}`}>
            <img src={image} alt="" aria-hidden="true" loading="lazy" decoding="async" style={{ objectPosition: position }}
              className="absolute inset-0 -z-20 h-full w-full object-cover transition-transform duration-500 motion-safe:group-hover:scale-[1.03]" />
            <div aria-hidden="true" className={`absolute inset-0 -z-10 bg-gradient-to-r ${index === 1 ? 'from-[#06378e]/95 via-[#0649bd]/80' : 'from-[#0755a4]/95 via-[#126ac0]/80'} to-blue-950/25`} />
            <div className="flex min-h-24 items-center gap-3 px-4 py-4 sm:min-h-32 sm:gap-4 sm:px-7 sm:py-5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/15 sm:h-12 sm:w-12">
                <Icon size={24} className="text-white" aria-hidden="true" />
              </span>
              <h3 className="text-xl font-bold tracking-tight sm:text-2xl">{title}</h3>
            </div>
          </div>
        ))}
      </div>

      <section aria-labelledby="countries-heading" className="mt-5 px-2 py-4 text-center sm:mt-6 sm:px-6 sm:py-5">
        <h3 id="countries-heading" className="text-lg font-bold tracking-wide text-white sm:text-xl">COUNTRIES</h3>
        <p className="mt-1 text-sm text-blue-100">{showDemoCountries ? 'Local demonstration only. Country list pending confirmation.' : 'Country list pending confirmation.'}</p>
        {showDemoCountries && <ul className="mx-auto mt-5 grid max-w-3xl grid-cols-2 justify-items-center gap-x-4 gap-y-6 sm:mt-6 sm:grid-cols-4 sm:gap-x-6 sm:gap-y-8">
          {demoCountries.map(({ name, code }) => (
            <li key={code} className="flex flex-col items-center gap-2.5 text-center font-semibold text-white">
              <span className="block h-20 w-20 overflow-hidden rounded-full shadow-md ring-2 ring-white/25 sm:h-28 sm:w-28">
                <img src={flagImages[`../../assets/flags/${code}.svg`]} alt="" aria-hidden="true" className="h-full w-full object-cover object-center" />
              </span>
              <span className="text-sm leading-tight sm:text-base">{name}</span>
            </li>
          ))}
        </ul>}
      </section>
    </section>
  )
}

export default function EducationAdmissions() {
  const { hash } = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    const id = hash.slice(1)
    if (!sections.some(section => section.id === id)) return
    const frame = window.requestAnimationFrame(() => scrollToSection(id))
    return () => window.cancelAnimationFrame(frame)
  }, [hash])

  function jumpToSection(event, id) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    if (hash === `#${id}`) {
      scrollToSection(id)
    } else {
      navigate(`#${id}`, { preventScrollReset: true })
    }
  }

  return (
    <div className="page-enter bg-[#eef4ff] text-[#102d62]">
      <div className="mx-auto w-full max-w-6xl px-4 py-5 sm:px-6 sm:py-8 lg:px-8">
        <nav aria-label="Page sections" className="mb-4 flex max-w-full flex-nowrap gap-2 overflow-x-auto py-1">
          {sections.map(({ id, label }) => (
            <a key={id} href={`#${id}`} onClick={event => jumpToSection(event, id)}
              className="shrink-0 whitespace-nowrap rounded-full border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-blue-600">
              {label}
            </a>
          ))}
        </nav>
        <section id="admissions" className="relative isolate overflow-hidden rounded-2xl bg-blue-950 text-white shadow-sm">
          <img src={campusImage} alt="" aria-hidden="true" fetchPriority="high"
            className="absolute inset-0 -z-20 h-full w-full object-cover object-center" />
          <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-blue-950/95 via-blue-950/80 to-blue-950/55" />
          <div className="flex min-h-[18rem] flex-col justify-center px-5 py-8 sm:min-h-[21rem] sm:px-9 sm:py-10 lg:px-12">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-blue-200">
              <GraduationCap size={22} aria-hidden="true" /> Education &amp; Admissions
            </div>
            <h1 className="max-w-3xl text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">Top Rated Colleges Admissions</h1>
            <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-white/95 sm:text-lg">
              Find the right college for bright future. We provide admissions in India&apos;s Top Rated University Colleges. We are having 25+ years of experience in guiding students &amp; parents to obtain admissions in reputed institutions.
            </p>
          </div>
        </section>

        <ul aria-label="Admissions benefits" className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
          {benefits.map(benefit => (
            <li key={benefit} className="flex items-center gap-2 rounded-xl border border-blue-200 bg-white px-3 py-3 text-xs font-bold text-blue-900 sm:text-sm">
              <CheckCircle2 size={19} className="shrink-0 text-blue-600" aria-hidden="true" /> {benefit}
            </li>
          ))}
        </ul>

        <section className="mt-5 rounded-2xl border border-blue-200 bg-white p-5 shadow-sm sm:mt-7 sm:p-8">
          <h2 className="max-w-3xl text-xl font-extrabold leading-snug text-blue-900 sm:text-2xl">
            GET ADMISSIONS - WE GUIDE YOU TO JOIN IN TOP RATED COLLEGE - TOP COURSES
          </h2>
          <ul className="mt-5 grid grid-cols-1 gap-x-6 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map(course => (
              <li key={course} className="flex items-start gap-2.5 border-b border-blue-100 py-3 text-sm font-medium leading-relaxed sm:text-base">
                <span aria-hidden="true" className="mt-2 h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                {course}
              </li>
            ))}
          </ul>
          <Link to="/contact" className="mt-6 inline-flex w-full items-center justify-center rounded-xl bg-red-600 px-8 py-3.5 text-base font-bold text-white transition hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 sm:w-auto">
            Enquiry Now
          </Link>
        </section>
        <nav aria-label="Visa services" className="mt-4 text-right">
          <a href="#visa-services" onClick={event => jumpToSection(event, 'visa-services')} className="text-sm font-semibold text-blue-700 underline underline-offset-4 hover:text-blue-900">Explore Visa Services</a>
        </nav>
        <VisaServices />
        <OnlineDegrees embedded />
        <PhdAdmissions embedded />
        <Guidance embedded />
        <Tutors embedded />
      </div>
    </div>
  )
}
