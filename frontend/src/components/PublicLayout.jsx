import React from 'react'
import { Outlet, Link, useNavigate } from 'react-router-dom'
import { Headset, Home, Phone } from 'lucide-react'
import { associateLogout } from '../api'

const NAVY_BLUE = '#2563EB'

const WhatsAppIcon = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
    <path fill="#25D366" d="M12 2a9.8 9.8 0 0 0-8.5 14.7L2 22l5.5-1.4A9.8 9.8 0 1 0 12 2Z" />
    <path fill="#fff" d="M8.1 6.9c-.4 0-1.5 1.1-1.5 2.4 0 2.8 3.7 6.7 6.8 7.6 1.5.4 3.2-.4 3.7-1.4.2-.4.3-1 .2-1.2-.2-.2-2.4-1.3-2.8-1.4-.3-.1-.5.1-.8.5l-.8 1c-1.8-.7-3.2-2-4-3.7l.9-1c.2-.3.3-.5.2-.8l-1.2-2.7c-.1-.3-.4-.3-.7-.3Z" />
  </svg>
)

export default function PublicLayout() {
  const navigate = useNavigate()

  // If an associate is signed in, clicking Home should securely end that
  // session before returning to the public site — not just navigate away
  // while the session is still live.
  const handleHomeClick = async (e) => {
    const associateToken = localStorage.getItem('sbs_associate_token')
    if (!associateToken) return
    e.preventDefault()
    await associateLogout(navigate)
  }

  // Navbar is always blue with white text/icons; the page body is a plain
  // white/off-white background.
  const iconBtn = 'text-white hover:bg-white/15'

  return (
    <div
      className="min-h-screen flex flex-col bg-[#F8F7F2]"
      style={{ paddingTop: 0, paddingBottom: 0 }}
    >
      {/* ── NAVBAR ── */}
      <nav
        className="fixed top-0 left-0 right-0 z-50 backdrop-blur transition-colors duration-300"
        style={{ backgroundColor: NAVY_BLUE }}
      >
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-3">
          <div className="flex flex-col items-center leading-tight">
            <span className="text-[10px] sm:text-xs font-semibold uppercase tracking-widest text-amber-50/80">
              SAI BUSINESS SERVICES
            </span>
            <p className="font-extrabold text-2xl sm:text-3xl text-amber-50">
              www.sbs.ind.in
            </p>
          </div>

          <div className="flex items-center gap-2">
            {/* Home */}
            <Link
              to="/"
              onClick={handleHomeClick}
              title="Home"
              aria-label="Home"
              className={`flex items-center gap-1.5 p-2 rounded-lg text-sm font-semibold transition-all duration-200 ${iconBtn}`}
            >
              <Home size={18} aria-hidden="true" />
              <span>Home</span>
            </Link>

          </div>
        </div>
      </nav>

      {/* ── PAGE CONTENT ── */}
      {/* pt-16 = navbar height, pb-12 = footer height */}
      <main className="flex-1 pt-16 pb-12">
        <Outlet />
      </main>

      {/* ── FOOTER (sticky at bottom) ── */}
      <footer className="fixed bottom-0 left-0 right-0 z-50 flex flex-wrap items-center justify-center bg-[#2563EB] text-white text-sm font-semibold">
        <Link to="/#service-providers-network" aria-label="Go to Service Providers Network" className="flex h-12 w-12 items-center justify-center transition-colors hover:bg-[#1D4ED8] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white">
          <Headset size={24} aria-hidden="true" />
        </Link>
        <a
          href="https://wa.me/917702670278"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat on WhatsApp"
          className="flex h-12 w-12 items-center justify-center transition-colors hover:bg-[#1D4ED8] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white"
        >
          <WhatsAppIcon />
        </a>
        <a href="tel:7702670278" aria-label="Call service at 7702670278" className="flex h-12 items-center justify-center gap-2 px-3 transition-colors hover:bg-[#1D4ED8] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white">
          <Phone size={24} aria-hidden="true" />
          <span>7702670278</span>
        </a>
      </footer>
    </div>
  )
}
