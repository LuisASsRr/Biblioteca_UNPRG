import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { ActivatedScreen, LoginScreen, MailRequestScreen, PasswordScreen } from './features/auth/Screens';
import { BookScreen, CatalogScreen } from './features/catalog/Catalog';
import { LoansScreen, ProfileScreen, ReaderOnly, ReservationsScreen, SanctionsScreen } from './features/catalog/Reader';
import { SessionShell } from './features/catalog/Shell';
import '@fontsource-variable/inter';
import './styles/index.css';

const root = document.getElementById('root');
if (!root) throw new Error('No se encontró el contenedor de la aplicación.');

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
          <Route path="catalogo" element={<CatalogScreen />} />
          <Route path="catalogo/:id" element={<BookScreen />} />
          <Route path="mis-prestamos" element={<ReaderOnly Screen={LoansScreen} />} />
          <Route path="mis-reservas" element={<ReaderOnly Screen={ReservationsScreen} />} />
          <Route path="mis-sanciones" element={<ReaderOnly Screen={SanctionsScreen} />} />
          <Route path="mi-perfil" element={<ReaderOnly Screen={ProfileScreen} />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  </QueryClientProvider>,
);
