import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LanguageProvider } from './contexts/LanguageContext';
import { AuthProvider } from './contexts/AuthContext';
import { SystemStatusProvider } from './contexts/SystemStatusContext';
import { Navbar } from './layouts/Navbar';
import { Footer } from './layouts/Footer';
import { RoleRoute } from './components/RoleRoute';

// Public & Beneficiary Pages
import { LandingPage } from './pages/LandingPage';
import { BeneficiaryLoginPage } from './pages/BeneficiaryLoginPage';
import { BeneficiaryDashboardPage } from './pages/BeneficiaryDashboardPage';
import { RationAvailabilityPage } from './pages/RationAvailabilityPage';
import { BookRationPage } from './pages/BookRationPage';
import { BookingConfirmationPage } from './pages/BookingConfirmationPage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { VoiceAssistantPage } from './pages/VoiceAssistantPage';
import { HelpContactPage } from './pages/HelpContactPage';

// Admin & Staff Pages
import { AdminLoginPage } from './pages/AdminLoginPage';
import { AdminDashboard } from './pages/AdminDashboard';
import { PickupVerificationPage } from './pages/PickupVerificationPage';
import { InventoryManagementPage } from './pages/InventoryManagementPage';
import { SlotManagementPage } from './pages/SlotManagementPage';
import { BookingManagementPage } from './pages/BookingManagementPage';
import { BeneficiaryManagementPage } from './pages/BeneficiaryManagementPage';
import { ReportsAnalyticsPage } from './pages/ReportsAnalyticsPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { SystemSettingsPage } from './pages/SystemSettingsPage';

export const App: React.FC = () => {
  return (
    <LanguageProvider>
      <SystemStatusProvider>
        <AuthProvider>
          <BrowserRouter>
            <div className="flex flex-col min-h-screen bg-stone-50 text-stone-900">
              <Navbar />
              <main className="flex-1">
                <Routes>
                  {/* Public / Beneficiary Routes */}
                  <Route path="/" element={<LandingPage />} />
                  <Route path="/login" element={<BeneficiaryLoginPage />} />
                  <Route
                    path="/dashboard"
                    element={
                      <RoleRoute allowedRoles={['beneficiary']} redirectTo="/login">
                        <BeneficiaryDashboardPage />
                      </RoleRoute>
                    }
                  />
                  <Route path="/stock" element={<RationAvailabilityPage />} />
                  <Route path="/book" element={<BookRationPage />} />
                  <Route path="/booking-confirmation" element={<BookingConfirmationPage />} />
                  <Route path="/my-bookings" element={<MyBookingsPage />} />
                  <Route path="/notifications" element={<NotificationsPage />} />
                  <Route path="/voice" element={<VoiceAssistantPage />} />
                  <Route path="/help" element={<HelpContactPage />} />

                  {/* Staff & Admin Routes (Role-Protected) */}
                  <Route path="/admin/login" element={<AdminLoginPage />} />
                  <Route
                    path="/admin"
                    element={
                      <RoleRoute allowedRoles={['staff', 'manager', 'district_officer', 'admin', 'auditor']}>
                        <AdminDashboard />
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="/admin/pickup"
                    element={
                      <RoleRoute allowedRoles={['staff', 'manager', 'admin']}>
                        <PickupVerificationPage />
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="/admin/inventory"
                    element={
                      <RoleRoute allowedRoles={['staff', 'manager', 'admin']}>
                        <InventoryManagementPage />
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="/admin/slots"
                    element={
                      <RoleRoute allowedRoles={['staff', 'manager', 'admin']}>
                        <SlotManagementPage />
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="/admin/bookings"
                    element={
                      <RoleRoute allowedRoles={['staff', 'manager', 'admin']}>
                        <BookingManagementPage />
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="/admin/beneficiaries"
                    element={
                      <RoleRoute allowedRoles={['staff', 'manager', 'district_officer', 'admin']}>
                        <BeneficiaryManagementPage />
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="/admin/reports"
                    element={
                      <RoleRoute allowedRoles={['manager', 'district_officer', 'admin', 'auditor']}>
                        <ReportsAnalyticsPage />
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="/admin/audit"
                    element={
                      <RoleRoute allowedRoles={['admin', 'auditor']}>
                        <AuditLogsPage />
                      </RoleRoute>
                    }
                  />
                  <Route
                    path="/admin/settings"
                    element={
                      <RoleRoute allowedRoles={['staff', 'manager', 'district_officer', 'admin', 'auditor', 'developer']}>
                        <SystemSettingsPage />
                      </RoleRoute>
                    }
                  />

                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </main>
              <Footer />
            </div>
          </BrowserRouter>
        </AuthProvider>
      </SystemStatusProvider>
    </LanguageProvider>
  );
};

export default App;
