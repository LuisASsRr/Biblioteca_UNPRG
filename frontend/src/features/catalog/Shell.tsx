import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Navigate, NavLink, Outlet, useNavigate, useOutletContext } from 'react-router';
import book from '../../assets/figma/book.svg';
import card from '../../assets/figma/card.svg';
import clock from '../../assets/figma/clock.svg';
import exit from '../../assets/figma/exit.svg';
import search from '../../assets/figma/search.svg';
import users from '../../assets/figma/users.svg';
import { ApiError } from '../../services/api';
import { auth, type Cuenta } from '../../services/auth';
import './catalog.css';

const labels = { alumno: 'Alumno', administrador: 'Administración', bibliotecario: 'Personal' };
const readerLinks = [
  { to: '/mis-prestamos', label: 'Mis préstamos', icon: book },
  { to: '/mis-reservas', label: 'Mis reservas', icon: clock },
  { to: '/mis-sanciones', label: 'Mis sanciones', icon: card },
  { to: '/mi-perfil', label: 'Mi perfil', icon: users },
];

export function useAccount() {
  return useOutletContext<Cuenta>();
}

export function SessionShell() {
  const navigate = useNavigate();
  const query = useQueryClient();
  const session = useQuery({ queryKey: ['sesion'], queryFn: auth.sesion, retry: false });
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
        <NavLink to="/catalogo" className="catalog-nav__brand">
          <span>U</span><div><strong>Biblioteca</strong><small>UNPRG · {labels[account.rol]}</small></div>
        </NavLink>
        <nav aria-label="Biblioteca">
          <p>MI BIBLIOTECA</p>
          <NavLink to="/catalogo"><img src={search} width={20} height={20} alt="" />Explorar catálogo</NavLink>
          {account.rol === 'alumno' && readerLinks.map((link) => (
            <NavLink key={link.to} to={link.to}><img src={link.icon} width={20} height={20} alt="" />{link.label}</NavLink>
          ))}
          <p>SESIÓN INSTITUCIONAL</p>
          <button type="button" onClick={() => logout.mutate()} disabled={logout.isPending}>
            <img src={exit} width={20} height={20} alt="" />Cerrar sesión
          </button>
          {logout.isError && <p role="alert">No se pudo cerrar la sesión.</p>}
        </nav>
      </aside>
      <main className="catalog-main">
        <header className="catalog-top">
          <span>Biblioteca Central / {labels[account.rol]}</span>
          <span className="catalog-avatar" title={account.email}>{account.email.charAt(0).toUpperCase()}</span>
        </header>
        <Outlet context={account} />
      </main>
    </div>
  );
}
