export const BUILT_IN_SERVICE_PROVIDERS = [
  {
    migrationId: 'sbs-phase1-01',
    name: 'Dasari Chandrasekar',
    location: 'Rehmath Nagar, Yousufguda, Hyderabad 500045',
    services: 'Admissions, Medical, Bulk Resellers',
    phones: ['9866120587'],
  },
  {
    migrationId: 'sbs-phase1-02',
    name: 'Namitha',
    location: 'Chennai',
    services: 'Digital Mind Hub - AI with Digital Marketing Business',
    phones: ['9150795790'],
  },
  {
    migrationId: 'sbs-phase1-03',
    name: 'Gopinath Reddy',
    location: 'Hyderabad & Nellore',
    services: 'IT Trainings, Non-IT Trainings, Job Placements, Visas, Projects',
    phones: ['9440760007'],
  },
  {
    migrationId: 'sbs-phase1-04',
    name: 'K Sravan Reddy',
    location: 'Office No. 320, LB Nagar, LPT Market, Hyderabad',
    services: 'Finance, All Types of Insurance, Passport Applications, All Types of Visa Processing',
    phones: ['8184855237'],
  },
  {
    migrationId: 'sbs-phase1-05',
    name: 'Gopal Reddy',
    location: 'KPHB, Hyderabad',
    services: 'Loans, Finance, Visa Processing, Admissions, Abroad Immigration Services, Medical & Health Consultation',
    phones: ['8688946607'],
  },
]

// Transitional display only. Never infer identity from a shared phone number.
const normalize = value => value.trim().toLowerCase().replace(/\s+/g, ' ')
const digits = value => value.replace(/\D/g, '')
export const withBuiltInServiceProviders = (cards = []) => {
  const existing = cards.flatMap(c => c.persons)
  const persons = BUILT_IN_SERVICE_PROVIDERS.filter(p => !existing.some(q =>
    normalize(p.name) === normalize(q.name) &&
    p.phones.some(a => q.phones.some(b => digits(a) === digits(b)))))
  return persons.length ? [{ _id: 'built-in-service-providers', order: -1, persons }, ...cards] : cards
}
