import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router';
import bell from '../../assets/figma/bell.svg';
import book from '../../assets/figma/book.svg';
import card from '../../assets/figma/card.svg';
import chart from '../../assets/figma/chart.svg';
import clock from '../../assets/figma/clock.svg';
import exit from '../../assets/figma/exit.svg';
import home from '../../assets/figma/home.svg';
import search from '../../assets/figma/search.svg';
import settings from '../../assets/figma/settings.svg';
import swap from '../../assets/figma/swap.svg';
import users from '../../assets/figma/users.svg';
import { ApiError, request } from '../../services/api';
import { auth, homeFor, type Cuenta, type Rol } from '../../services/auth';
import './catalog.css';

const labels = { alumno: 'Alumno', administrador: 'Administración', bibliotecario: 'Personal' };
type NavEntry = [to: string, label: string, icon: string];
const menus: Record<Rol, { title: string; links: NavEntry[] }[]> = {
  alumno: [
    { title: 'MI BIBLIOTECA', links: [
      ['/inicio', 'Inicio', home], ['/catalogo', 'Explorar catálogo', search], ['/mis-prestamos', 'Mis préstamos', book],
      ['/mis-reservas', 'Mis reservas', clock], ['/mis-sanciones', 'Mis sanciones', card],
    ] },
  ],
  administrador: [
    { title: 'GENERAL', links: [
      ['/resumen', 'Resumen', home], ['/administracion/cuentas', 'Usuarios y permisos', users],
      ['/gestion/libros', 'Gestión de libros', book], ['/administracion/reportes', 'Reportes', chart],
    ] },
    { title: 'CONFIGURACIÓN', links: [
      ['/administracion/academica', 'Estructura académica', book], ['/administracion/configuracion', 'Configuración', settings],
    ] },
  ],
  bibliotecario: [
    { title: 'OPERACIONES', links: [
      ['/resumen', 'Resumen', home], ['/operaciones/prestamos', 'Préstamos', swap],
      ['/operaciones/devoluciones', 'Devoluciones', clock], ['/operaciones/reservas', 'Reservas', book],
      ['/gestion/lectores', 'Lectores', users],
    ] },
    { title: 'CATÁLOGO', links: [
      ['/gestion/libros', 'Gestión de libros', book], ['/operaciones/sanciones', 'Sanciones', card], ['/gestion/hemeroteca', 'Hemeroteca', book],
    ] },
  ],
};

export function useAccount() {
  return useOutletContext<Cuenta>();
}

export function RoleGate({ roles, children }: { roles: readonly Rol[]; children: ReactNode }) {
  const account = useAccount();
  return roles.includes(account.rol) ? children : <Navigate to={homeFor(account.rol)} replace />;
}

export function SessionShell() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const query = useQueryClient();
  const session = useQuery({ queryKey: ['sesion'], queryFn: auth.sesion, retry: false });
  const identity = useQuery({
    queryKey: ['biblioteca'], queryFn: () => request<{ nombre: string; correo_soporte: string | null; horario: string | null }>('/administracion/biblioteca'),
    enabled: session.isSuccess, retry: false,
  });
  const logout = useMutation({
    mutationFn: auth.logout,
    onSuccess: () => {
      query.clear();
      navigate('/', { replace: true });
    },
  });
  if (session.isPending) return <p className="session-message" role="status">Comprobando la sesión…</p>;
  if (session.error instanceof ApiError && session.error.status === 401) return <Navigate to="/" replace />;
  if (session.isError) return <p className="session-message" role="alert">No se pudo comprobar la sesión. <button onClick={() => session.refetch()}>Reintentar</button></p>;
  const account = session.data;
  return (
    <div className="catalog-shell">
      <aside className="catalog-nav">
        <NavLink to={homeFor(account.rol)} className="catalog-nav__brand">
          <span>U</span><div><strong>Biblioteca</strong><small>UNPRG · {labels[account.rol]}</small></div>
        </NavLink>
        <nav aria-label="Biblioteca">
          {menus[account.rol].map((group) => <div className="catalog-nav__group" key={group.title}>
            <p>{group.title}</p>
            {group.links.map(([to, label, icon]) => <NavLink key={to} to={to}><img src={icon} width={20} height={20} alt="" />{label}</NavLink>)}
          </div>)}
          <p>SESIÓN INSTITUCIONAL</p>
          <NavLink to="/mi-perfil"><img src={users} width={20} height={20} alt="" />Mi perfil</NavLink>
          <button type="button" onClick={() => logout.mutate()} disabled={logout.isPending}>
            <img src={exit} width={20} height={20} alt="" />Cerrar sesión
          </button>
          {logout.isError && <p role="alert">No se pudo cerrar la sesión.</p>}
        </nav>
      </aside>
      <main className="catalog-main">
        <header className="catalog-top">
          <span>{identity.data?.nombre ?? 'Biblioteca Central'} / {labels[account.rol]}</span>
          <div className="catalog-top__tools">
            {['/inicio', '/resumen'].includes(pathname) && <form className="catalog-top__search" onSubmit={(event) => {
              event.preventDefault();
              const term = String(new FormData(event.currentTarget).get('buscar') ?? '').trim();
              const list = account.rol === 'alumno' ? '/catalogo' : '/gestion/libros';
              navigate(term ? `${list}?${new URLSearchParams({ q: term })}` : list);
            }}>
              <img src={search} width={20} height={20} alt="" />
              <input type="search" name="buscar" placeholder="Buscar libros" aria-label="Buscar libros" maxLength={100} />
            </form>}
            <AccountAlerts role={account.rol} />
            <NavLink to="/mi-perfil" className="catalog-avatar" title={account.email} aria-label="Mi perfil">{account.email.charAt(0).toUpperCase()}</NavLink>
          </div>
        </header>
        <Outlet context={account} />
      </main>
    </div>
  );
}

function AccountAlerts({ role }: { role: Rol }) {
  const [opened, setOpened] = useState(false);
  const student = role === 'alumno';
  const alerts = useQuery({
    queryKey: ['avisos', role],
    queryFn: () => request<{ por_vencer: number }>(student ? '/circulacion/mis-indicadores' : '/administracion/resumen'),
    enabled: opened, retry: false,
  });
  return <details className="catalog-alerts" onToggle={(event) => setOpened(event.currentTarget.open)}>
    <summary aria-label="Avisos"><img src={bell} width={20} height={20} alt="" /></summary>
    <div className="catalog-card">
      <h2>Avisos</h2>
      {alerts.isPending && <p role="status">Consultando avisos…</p>}
      {alerts.error && <p role="alert">No se pudieron consultar los avisos.</p>}
      {alerts.data && <p>{alerts.data.por_vencer ? `${alerts.data.por_vencer} préstamos vencen en las próximas 48 horas.` : 'No hay préstamos por vencer en las próximas 48 horas.'}</p>}
      <NavLink to={student ? '/mis-prestamos' : '/operaciones/prestamos'}>Ver préstamos</NavLink>
    </div>
  </details>;
}
