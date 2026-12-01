import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, Navigate } from 'react-router';
import { request } from '../../services/api';
import { PageTitle } from './Catalog';
import { useAccount } from './Shell';

type Loan = { PrestamoID: number; LibroTitulo: string; FechaDevolucionPrevista: string; EstadoPrestamo: string };
type Reservation = { ReservaID: number; LibroID: number; LibroTitulo: string; FechaVencimiento: string; EstadoReserva: string };
type Sanction = { SancionID: number; Descripcion: string; FechaReporte: string; FechaResolucion: string | null; EstadoIncidencia: string; EstadoPago: string };
type Profile = {
  UsuarioID: number; CodigoUniversitario: string | null; DNI: string; Nombres: string;
  ApellidoPaterno: string; ApellidoMaterno: string; escuela: string | null; tipo_lector: string | null;
  email: string; Celular: string | null; Direccion: string | null; foto: string | null;
};

const dateFormatter = new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeZone: 'America/Lima' });
function formatDate(value: string) {
  return dateFormatter.format(new Date(`${value}Z`));
}

function Pagination({ page, size, setPage }: { page: number; size: number; setPage: (page: number) => void }) {
  return (
    <div className="catalog-pagination">
      <button className="catalog-button catalog-button--soft" disabled={page === 1} onClick={() => setPage(page - 1)}>Anterior</button>
      <span>Página {page}</span>
      <button className="catalog-button catalog-button--soft" disabled={size < 50} onClick={() => setPage(page + 1)}>Siguiente</button>
    </div>
  );
}

function Tabs({ labels, active, onChange }: { labels: Record<string, string>; active: string; onChange: (value: string) => void }) {
  return <div className="catalog-tabs">{Object.entries(labels).map(([key, label]) => <button key={key} aria-pressed={key === active} onClick={() => onChange(key)}>{label}</button>)}</div>;
}

export function LoansScreen() {
  const [state, setState] = useState('activos');
  const [page, setPage] = useState(1);
  const data = useQuery({
    queryKey: ['prestamos', state, page],
    queryFn: () => request<Loan[]>(`/circulacion/prestamos?estado=${state}&pagina=${page}`),
    retry: false,
  });
  return <>
    <PageTitle title="Mis préstamos" description="Consulta tus ejemplares, fechas de devolución y renovaciones." />
    <Tabs labels={{ activos: 'Activos', historial: 'Historial' }} active={state} onChange={(value) => { setState(value); setPage(1); }} />
    <section className="catalog-card">
      <h2>{state === 'activos' ? 'Préstamos vigentes' : 'Historial de préstamos'}</h2>
      {data.isPending && <p role="status">Cargando préstamos…</p>}
      {data.error && <p role="alert">{data.error.message}</p>}
      <div className="catalog-table-scroll"><table className="catalog-table"><thead><tr><th>Préstamo</th><th>Ejemplar</th><th>Devolución prevista</th><th>Estado</th></tr></thead>
        <tbody>{data.data?.map((row) => <tr key={row.PrestamoID}><td>{row.PrestamoID}</td><td>{row.LibroTitulo}</td><td>{formatDate(row.FechaDevolucionPrevista)}</td><td>{row.EstadoPrestamo}</td></tr>)}</tbody>
      </table></div>
      {data.data?.length === 0 && <p>No hay préstamos en esta vista.</p>}
      {data.data && (page > 1 || data.data.length === 50) && <Pagination page={page} size={data.data.length} setPage={setPage} />}
    </section>
    <aside className="catalog-card"><h2>¿Necesitas más tiempo?</h2><p>Consulta con el personal de la biblioteca las condiciones de renovación de tu préstamo.</p></aside>
  </>;
}

export function ReservationsScreen() {
  const [state, setState] = useState('pendientes');
  const [page, setPage] = useState(1);
  const client = useQueryClient();
  const data = useQuery({
    queryKey: ['reservas', state, page],
    queryFn: () => request<Reservation[]>(`/circulacion/reservas?estado=${state}&pagina=${page}`),
    retry: false,
  });
  const cancel = useMutation({
    mutationFn: (id: number) => request(`/circulacion/reservas/${id}/cancelar`, { method: 'POST' }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['reservas'] }),
  });
  return <>
    <PageTitle title="Mis reservas" description="Consulta el estado de tus solicitudes y la fecha límite de recojo." action={<Link className="catalog-button" to="/catalogo">Nueva búsqueda</Link>} />
    <Tabs labels={{ pendientes: 'Pendientes', atendidas: 'Atendidas', vencidas: 'Vencidas', canceladas: 'Canceladas' }} active={state} onChange={(value) => { setState(value); setPage(1); }} />
    <section className="catalog-card">
      <h2>Reservas</h2>
      {data.isPending && <p role="status">Cargando reservas…</p>}
      {data.error && <p role="alert">{data.error.message}</p>}
      {cancel.error && <p role="alert">{cancel.error.message}</p>}
      <div className="catalog-table-scroll"><table className="catalog-table"><thead><tr><th>Reserva</th><th>Libro</th><th>Vencimiento</th><th>Estado</th>{state === 'pendientes' && <th>Acción</th>}</tr></thead>
        <tbody>{data.data?.map((row) => <tr key={row.ReservaID}>
          <td>{row.ReservaID}</td><td><Link to={`/catalogo/${row.LibroID}`}>{row.LibroTitulo}</Link></td>
          <td>{formatDate(row.FechaVencimiento)}</td><td>{state === 'vencidas' ? 'Vencida' : row.EstadoReserva}</td>
          {state === 'pendientes' && <td><button className="catalog-button catalog-button--soft" disabled={cancel.isPending} onClick={() => cancel.mutate(row.ReservaID)}>Cancelar</button></td>}
        </tr>)}</tbody>
      </table></div>
      {data.data?.length === 0 && <p>No hay reservas en esta vista.</p>}
      {data.data && (page > 1 || data.data.length === 50) && <Pagination page={page} size={data.data.length} setPage={setPage} />}
    </section>
    <aside className="catalog-card"><h2>Presenta tu carnet en Biblioteca Central</h2><p>Recoge tu ejemplar antes de la fecha de vencimiento indicada.</p></aside>
  </>;
}

export function SanctionsScreen() {
  const [page, setPage] = useState(1);
  const data = useQuery({
    queryKey: ['sanciones', page],
    queryFn: () => request<Sanction[]>(`/circulacion/sanciones?pagina=${page}`),
    retry: false,
  });
  return <>
    <PageTitle title="Mi situación bibliotecaria" description="Consulta tu estado e historial de sanciones." />
    <section className="catalog-card">
      <h2>Historial de incidencias</h2>
      {data.isPending && <p role="status">Cargando incidencias…</p>}
      {data.error && <p role="alert">{data.error.message}</p>}
      {page === 1 && data.data?.length === 0 && <div className="catalog-empty"><h3>No hay incidencias registradas</h3><p>Aquí aparecerán las sanciones y su estado de resolución.</p></div>}
      {data.data && data.data.length > 0 && <div className="catalog-table-scroll"><table className="catalog-table">
        <thead><tr><th>Incidencia</th><th>Fecha</th><th>Estado</th><th>Pago</th><th>Resolución</th></tr></thead>
        <tbody>{data.data.map((row) => <tr key={row.SancionID}><td>{row.Descripcion}</td><td>{formatDate(row.FechaReporte)}</td><td>{row.EstadoIncidencia}</td><td>{row.EstadoPago}</td><td>{row.FechaResolucion ? formatDate(row.FechaResolucion) : 'Pendiente'}</td></tr>)}</tbody>
      </table></div>}
      {data.data && (page > 1 || data.data.length === 50) && <Pagination page={page} size={data.data.length} setPage={setPage} />}
    </section>
  </>;
}

export function ProfileScreen() {
  const client = useQueryClient();
  const data = useQuery({ queryKey: ['perfil'], queryFn: () => request<Profile>('/perfil'), retry: false });
  const update = useMutation({
    mutationFn: (body: { Celular: string; Direccion: string }) => request<Profile>('/perfil', { method: 'PATCH', body: JSON.stringify(body) }),
    onSuccess: (profile) => client.setQueryData(['perfil'], profile),
  });
  const photo = useMutation({
    mutationFn: ({ file, readerId }: { file: File; readerId: number }) =>
      request<void>(`/imagenes/fotos/lectores/${readerId}`, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['perfil'] }),
  });
  const profile = data.data;
  return <>
    <PageTitle title="Mi perfil" description="Gestiona tu identidad institucional y datos de contacto." />
    {data.isPending && <p role="status">Cargando perfil…</p>}
    {data.error && <p role="alert">{data.error.message}</p>}
    {profile && <div className="reader-profile">
      <aside className="catalog-card reader-profile__photo">
        {profile.foto ? <img className="reader-profile__avatar" src={`${profile.foto}?v=${photo.submittedAt}`} alt="Fotografía de perfil" /> : <span className="reader-profile__avatar">{profile.Nombres.charAt(0)}</span>}
        <h2>{profile.Nombres} {profile.ApellidoPaterno}</h2>
        <span className="catalog-pill catalog-pill--green">Cuenta activa</span>
        <label className="catalog-button catalog-button--soft">Cambiar fotografía
          <input type="file" className="sr-only" accept="image/jpeg,image/png,image/webp" disabled={photo.isPending} onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) photo.mutate({ file, readerId: profile.UsuarioID });
            event.target.value = '';
          }} />
        </label>
        {photo.isPending && <p role="status">Subiendo fotografía…</p>}
        {photo.error && <p role="alert">{photo.error.message}</p>}
      </aside>
      <form className="catalog-card reader-profile__data" onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        update.mutate({ Celular: String(form.get('celular') ?? ''), Direccion: String(form.get('direccion') ?? '') });
      }}>
        <h2>Información institucional</h2>
        <div className="reader-profile__fields">
          {[
            ['Código universitario', profile.CodigoUniversitario], ['DNI', profile.DNI],
            ['Nombres', profile.Nombres], ['Apellidos', `${profile.ApellidoPaterno} ${profile.ApellidoMaterno}`],
            ['Escuela profesional', profile.escuela], ['Tipo de lector', profile.tipo_lector],
          ].map(([label, value]) => <label key={label}>{label}<input readOnly value={value ?? 'Sin registrar'} /></label>)}
        </div>
        <h2>Contacto</h2>
        <div className="reader-profile__fields">
          <label>Correo institucional<input readOnly value={profile.email} /></label>
          <label>Celular<input name="celular" type="tel" maxLength={24} defaultValue={profile.Celular ?? ''} placeholder="Número de contacto" /></label>
          <label className="reader-profile__address">Dirección<input name="direccion" maxLength={240} defaultValue={profile.Direccion ?? ''} placeholder="Dirección opcional" /></label>
        </div>
        {update.error && <p role="alert">{update.error.message}</p>}
        {update.isSuccess && <p role="status">Cambios guardados.</p>}
        <button className="catalog-button" disabled={update.isPending}>Guardar cambios</button>
      </form>
    </div>}
  </>;
}

export function ReaderOnly({ Screen }: { Screen: typeof LoansScreen }) {
  return useAccount().rol === 'alumno' ? <Screen /> : <Navigate to="/catalogo" replace />;
}
