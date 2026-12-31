import React from 'react'
import { useNavigate } from 'react-router-dom'
import HERO_IMAGE from '../../assets/guidance.jpg'
import counsellingImage from '../../assets/guidance-library-pexels.webp'

// Kampus Production / Pexels License. See assets/IMAGE_LICENSES.md.

const solutions = [
  'Application Submission',
  'Tests & Exams',
  'Career Pathways',
  'Scholarships',
  'Stream Selection',
  'Abroad Study',
  'Study + Work',
  'Internships',
  'Placements',
  'Education Loan',
  'Abroad Work Permit',
]

/* Brand palette taken from the Guidance design — fixed across light/dark
   mode, same as the other branded service pages. */
const BG_TOP = '#02307a'
const BG_BOTTOM = '#003a96'
const PANEL = '#004dbf'
const YELLOW = '#f4c20d'
const RED = '#e8110f'

/* Design font (geometric sans). Loaded in index.html; Inter is the
   project-wide fallback. */
const FONT = "'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif"

export default function Guidance({ embedded = false }) {
  const navigate = useNavigate()
  const Container = embedded ? 'section' : 'div'

  return (
    <Container
      id={embedded ? 'online-guidance' : undefined}
      aria-label={embedded ? 'Guidance' : undefined}
      className={embedded ? 'mt-6 scroll-mt-20 overflow-hidden rounded-2xl border border-blue-200 sm:mt-8' : 'page-enter min-h-screen'}
      style={{
        fontFamily: FONT,
        background: `linear-gradient(180deg, ${BG_TOP} 0%, ${BG_BOTTOM} 100%)`,
      }}
    >
      {/* Narrow poster on phones, wider on tablets / desktops */}
      <div className={embedded ? 'w-full' : 'w-full max-w-xl md:max-w-3xl lg:max-w-4xl mx-auto'}>

        {/* Heading + intro over background image */}
        {embedded ? <>
          <header className="relative isolate overflow-hidden bg-blue-950 px-5 py-6 text-white sm:px-8 sm:py-8 lg:px-10 lg:py-10">
            <img src={counsellingImage} alt="" aria-hidden="true" loading="lazy" decoding="async"
              className="absolute inset-0 -z-20 h-full w-full object-cover object-[center_38%]" />
            <div aria-hidden="true" className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950/95 via-blue-950/85 to-blue-950/55" />
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">GUIDANCE</h2>
            <span className="mt-3 inline-block rounded-md bg-blue-600 px-3 py-1.5 text-xs font-bold tracking-widest text-white">FIND YOUR RIGHT PATH</span>
            <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-white/95 sm:text-lg">
              A specialised structured process of understanding abilities, interests and choices with deeper emotional, behavioural &amp; social challenges to fix goals, which could make informed academic, career &amp; personal decisions.
            </p>
            <p className="mt-4 text-sm font-bold leading-relaxed tracking-wide text-blue-100">EDUCATION | CAREERS | ADMISSIONS | EXAMS</p>
          </header>
        </> : <div className="relative overflow-hidden px-5 sm:px-8 md:px-10 pt-8 sm:pt-10 md:pt-14 pb-8 md:pb-12">
          <img
            src={HERO_IMAGE}
            alt=""
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div
            className="absolute inset-0"
            style={{
              background: `linear-gradient(180deg, ${BG_TOP}b3 0%, ${BG_TOP}d9 90%, ${BG_TOP} 100%)`,
            }}
          />
          <div className="relative">
            <h1
              className="font-bold tracking-tight leading-tight mb-2 sm:mb-3 text-3xl sm:text-3xl md:text-5xl"
              style={{ color: YELLOW }}
            >
              Get Right Path
            </h1>
            <p className="text-white font-medium leading-relaxed text-[15px] sm:text-base md:text-lg lg:text-xl max-w-prose">
              A specialised structured process of understanding abilities, interests and
              choices with deeper emotional, behavioural &amp; social challenges to fix
              goals, which could make informed academic, career &amp; personal decisions.
            </p>
          </div>
        </div>}

        <div className="px-5 sm:px-8 md:px-10 pt-6 md:pt-8 pb-10 md:pb-14">

          {/* Find the best solutions */}
          <div
            className="rounded-xl md:rounded-2xl px-4 py-4 sm:px-6 sm:py-6 md:px-8 md:py-8 mb-8 md:mb-10"
            style={{ backgroundColor: PANEL }}
          >
            <h2
              className="font-extrabold uppercase tracking-wide mb-3 md:mb-5 text-base sm:text-lg md:text-2xl"
              style={{ color: YELLOW }}
            >
              Find the best solutions
            </h2>
            {/* One column on phones, two on tablets and up */}
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5 md:gap-y-3.5">
              {solutions.map(item => (
                <li
                  key={item}
                  className="flex items-baseline gap-3 text-white font-medium text-[15px] sm:text-base md:text-lg"
                >
                  <span aria-hidden="true">&bull;</span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Enquiry button */}
          <button
            onClick={() => navigate('/contact')}
            className="w-full sm:w-auto px-8 py-3.5 md:px-12 md:py-4 rounded-xl font-bold text-lg md:text-xl text-white transition hover:opacity-90 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            style={{ backgroundColor: RED }}
          >
            Enquiry Now!
          </button>
        </div>
      </div>
    </Container>
  )
}
