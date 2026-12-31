import SubmissionPanel from './components/SubmissionPanel'
import AssociateResourcePanel from './components/AssociateResourcePanel'
import { Routes, Route, Navigate } from 'react-router-dom'
import PublicLayout from './components/PublicLayout'
import AdminLayout from './components/admin/AdminLayout'
import AdminRoute from './components/admin/AdminRoute'
import AssociateLayout from './components/associate/AssociateLayout'
import AssociateRoute from './components/associate/AssociateRoute'

import Home from './pages/public/Home'
import RealEstateFinancialSolutions from './pages/public/RealEstateFinancialSolutions'
import OnlineDegrees from './pages/public/OnlineDegrees'
import PhdAdmissions from './pages/public/PhdAdmissions'
import Guidance from './pages/public/Guidance'
import Contact from './pages/public/Contact'
import AssociateResources from './pages/public/AssociateResources'
import OnlineReseller from './pages/public/OnlineReseller'
import OnlineAdmissions from './pages/public/OnlineAdmissions'
import EducationAdmissions from './pages/public/EducationAdmissions'
import Tutors from './pages/public/Tutors'

import AdminLogin from './pages/admin/AdminLogin'
import AdminDashboard from './pages/admin/AdminDashboard'
import AdminResources from './pages/admin/AdminResources'
import AdminQRCode from './pages/admin/AdminQRCode'
import AdminSettings from './pages/admin/AdminSettings'
import AdminContacts from './pages/admin/AdminContacts'
import AdminFranchisePartners from './pages/admin/AdminFranchisePartners'
import AdminAssociates from './pages/admin/AdminAssociates'
import AdminFreelancePosters from './pages/admin/AdminFreelancePosters'
import AdminRegistrationLinks from './pages/admin/AdminRegistrationLinks'
import AdminTutors from './pages/admin/AdminTutors'

import AssociateLogin from './pages/associate/AssociateLogin'
import AssociateRegister from './pages/associate/AssociateRegister'
import AssociateLeads from './pages/associate/AssociateLeads'
import AssociateTutors from './pages/associate/AssociateTutors'
import AdminNotices from './pages/admin/AdminNotices'
export default function App() {
  return (
    <Routes>
      {/* Public */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/real-estate-financial-solutions" element={<RealEstateFinancialSolutions />} />
        <Route path="/online-degrees" element={<OnlineDegrees />} />
        <Route path="/phd-admissions" element={<PhdAdmissions />} />
        <Route path="/guidance" element={<Guidance />} />
        <Route path="/associate-resources" element={<AssociateResources />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/associate/login" element={<AssociateLogin />} />
        <Route path="/associate/register" element={<AssociateRegister />} />
        <Route path="/associate/register/:token" element={<AssociateRegister />} />
        <Route path="/tutors" element={<Tutors />} />
        <Route path="/online-reseller" element={<OnlineReseller />} />
        <Route path="/online-admissions" element={<OnlineAdmissions />} />
        <Route path="/education-admissions" element={<EducationAdmissions />} />

        {/* Associate protected — same navbar/footer chrome as the rest of the public site */}
        <Route path="/associate" element={<AssociateRoute><AssociateLayout /></AssociateRoute>}>
          <Route index element={<Navigate to="tutors" replace />} />
          <Route path="tutors" element={<AssociateTutors />} />
          <Route path="resources" element={<AssociateResourcePanel />} />
          <Route path="providers" element={<SubmissionPanel key="providers" kind="providers" />} />
          <Route path="leads" element={<AssociateLeads />} />
        </Route>
      </Route>

      {/* Admin auth */}
      <Route path="/admin/login" element={<AdminLogin />} />

      {/* Admin protected */}
      <Route path="/admin" element={<AdminRoute><AdminLayout /></AdminRoute>}>
        <Route index element={<AdminDashboard />} />
        <Route path="resources" element={<AdminResources />} />
        <Route path="contacts" element={<AdminContacts />} />
        <Route path="franchise-partners" element={<AdminFranchisePartners />} />
        <Route path="associates" element={<AdminAssociates />} />
        <Route path="registration-links" element={<AdminRegistrationLinks />} />
        <Route path="qr" element={<AdminQRCode />} />
        <Route path="settings" element={<AdminSettings />} />
        <Route path="tutors" element={<AdminTutors />} />
        <Route path="notices" element={<AdminNotices />} />
        <Route path="freelance-posters" element={<AdminFreelancePosters />} />
      </Route>

      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  )
}
