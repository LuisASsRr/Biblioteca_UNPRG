import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { ActivatedScreen, LoginScreen, MailRequestScreen, PasswordScreen } from './features/auth/Screens';
import { AccountProfile } from './features/catalog/AccountProfile';
import { BookScreen, CatalogScreen } from './features/catalog/Catalog';
import { ReaderHome } from './features/catalog/Home';
import { LoansScreen, ReaderOnly, ReservationsScreen, SanctionsScreen } from './features/catalog/Reader';
import { RoleGate, SessionShell } from './features/catalog/Shell';
import { AccountEntry, AccountsPage, AcademicPage, ReportsPage, SettingsPage } from './features/operations/Admin';
import { WorkEntry, WorkPage } from './features/operations/Circulation';
import { CardIssuePage, ResourceFormPage, ResourcePage } from './features/operations/Forms';
import '@fontsource-variable/inter';
import './styles/index.css';
import './features/operations/operations.css';

const root = document.getElementById('root');
if (!root) throw new Error('No se encontró el contenedor de la aplicación.');

const staff = ['administrador', 'bibliotecario'] as const;
const administrator = ['administrador'] as const;
const OperationsDashboard = lazy(() => import('./features/operations/Dashboard'));
const StudentsImport = lazy(() => import('./features/operations/StudentsImport'));

createRoot(root).render(
  <QueryClientProvider client={new QueryClient()}>
    <BrowserRouter>
      <Routes>
        <Route index element={<LoginScreen />} />
        <Route path="crear-cuenta" element={<MailRequestScreen key="registro" registration />} />
        <Route path="cuenta-activada" element={<ActivatedScreen />} />
        <Route path="verificar-correo" element={<PasswordScreen key="registro" registration />} />
        <Route path="recuperar-contrasena" element={<MailRequestScreen key="recuperacion" />} />
        <Route path="restablecer-contrasena" element={<PasswordScreen key="recuperacion" />} />
        <Route element={<SessionShell />}>
          <Route path="mi-cuenta/contrasena" element={<Navigate to="/mi-perfil" replace />} />
          <Route path="inicio" element={<ReaderOnly Screen={ReaderHome} />} />
          <Route path="catalogo" element={<CatalogScreen />} />
          <Route path="catalogo/:id" element={<BookScreen />} />
          <Route path="mis-prestamos" element={<ReaderOnly Screen={LoansScreen} />} />
          <Route path="mis-reservas" element={<ReaderOnly Screen={ReservationsScreen} />} />
          <Route path="mis-sanciones" element={<ReaderOnly Screen={SanctionsScreen} />} />
          <Route path="mi-perfil" element={<AccountProfile />} />
          <Route path="resumen" element={<RoleGate roles={staff}><Suspense fallback={<p role="status">Cargando resumen…</p>}><OperationsDashboard /></Suspense></RoleGate>} />
          <Route path="gestion/:resource" element={<RoleGate roles={staff}><ResourcePage /></RoleGate>} />
          <Route path="gestion/emitir-carnet" element={<RoleGate roles={staff}><CardIssuePage /></RoleGate>} />
          <Route path="gestion/:resource/nuevo" element={<RoleGate roles={staff}><ResourceFormPage /></RoleGate>} />
          <Route path="gestion/:resource/:key" element={<RoleGate roles={staff}><ResourceFormPage /></RoleGate>} />
          <Route path="operaciones/:activity" element={<RoleGate roles={staff}><WorkPage /></RoleGate>} />
          <Route path="operaciones/:activity/nuevo" element={<RoleGate roles={staff}><WorkEntry /></RoleGate>} />
          <Route path="administracion/cuentas" element={<RoleGate roles={administrator}><AccountsPage /></RoleGate>} />
          <Route path="administracion/cuentas/nueva" element={<RoleGate roles={administrator}><AccountEntry /></RoleGate>} />
          <Route path="administracion/academica" element={<RoleGate roles={administrator}><AcademicPage /></RoleGate>} />
          <Route path="administracion/importar" element={<RoleGate roles={administrator}><Suspense fallback={<p role="status">Cargando importación…</p>}><StudentsImport /></Suspense></RoleGate>} />
          <Route path="administracion/configuracion" element={<RoleGate roles={administrator}><SettingsPage /></RoleGate>} />
          <Route path="administracion/reportes" element={<RoleGate roles={administrator}><ReportsPage /></RoleGate>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </QueryClientProvider>,
);
