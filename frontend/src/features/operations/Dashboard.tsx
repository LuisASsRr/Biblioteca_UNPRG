import { useQuery } from '@tanstack/react-query';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Link } from 'react-router';
import arrow from '../../assets/figma/arrow.svg';
import book from '../../assets/figma/book.svg';
import chart from '../../assets/figma/chart.svg';
import clock from '../../assets/figma/clock.svg';
import plus from '../../assets/figma/plus.svg';
import swap from '../../assets/figma/swap.svg';
import users from '../../assets/figma/users.svg';
import { request } from '../../services/api';
import { useAccount } from '../catalog/Shell';
import { Heading, formatCell } from './Forms';

type Activity = { id: number; titulo: string; fecha: string };
type Day = { fecha: string; prestamos: number; devoluciones: number };
type Summary = {
  libros: number; lectores: number; prestamos_activos: number; reservas_pendientes: number;
  prestamos_hoy: number; devoluciones_hoy: number; por_vencer: number;
  circulacion_semanal: Day[]; actividad: Activity[]; atenciones: Activity[];
};
const weekday = new Intl.DateTimeFormat('es-PE', { weekday: 'short', timeZone: 'America/Lima' });
const number = new Intl.NumberFormat('es-PE');
const common = [
  { label: 'Registrar préstamo', to: '/operaciones/prestamos/nuevo', icon: plus },
  { label: 'Registrar devolución', to: '/operaciones/devoluciones', icon: swap },
  { label: 'Renovar préstamo', to: '/operaciones/renovaciones/nuevo', icon: clock },
  { label: 'Buscar lector', to: '/gestion/lectores', icon: users },
];
const adminActions = [
  { label: 'Registrar libro', to: '/gestion/libros/nuevo', icon: book },
  { label: 'Registrar lector', to: '/gestion/lectores/nuevo', icon: users },
  { label: 'Nuevo préstamo', to: '/operaciones/prestamos/nuevo', icon: swap },
  { label: 'Generar reporte', to: '/administracion/reportes', icon: chart },
];

export default function OperationsDashboard() {
  const account = useAccount();
  const admin = account.rol === 'administrador';
  const stats = useQuery({ queryKey: ['resumen-operativo'], queryFn: () => request<Summary>('/administracion/resumen'), retry: false });
  const metrics: { label: string; key: keyof Summary; detail: string }[] = admin ? [
    { label: 'Lectores registrados', key: 'lectores', detail: 'Comunidad universitaria' },
    { label: 'Títulos registrados', key: 'libros', detail: 'Catálogo general' },
    { label: 'Préstamos activos', key: 'prestamos_activos', detail: 'En circulación' },
    { label: 'Reservas pendientes', key: 'reservas_pendientes', detail: 'Por atender' },
  ] : [
    { label: 'Préstamos del día', key: 'prestamos_hoy', detail: 'Registrados hoy' },
    { label: 'Devoluciones', key: 'devoluciones_hoy', detail: 'Recepción del día' },
    { label: 'Por vencer', key: 'por_vencer', detail: 'Próximas 48 horas' },
    { label: 'Reservas por atender', key: 'reservas_pendientes', detail: 'Pendientes de entrega' },
  ];
  return <>
    <Heading
      eyebrow={admin ? 'GESTIÓN INSTITUCIONAL' : 'CIRCULACIÓN · TURNO ACTUAL'}
      title={admin ? 'Resumen de biblioteca' : 'Centro de operaciones'}
      description={admin ? 'Supervisa los recursos y servicios de la comunidad universitaria.' : 'Gestiona la atención de lectores y la circulación de ejemplares.'}
      action={<Link className="catalog-button" to={admin ? '/administracion/reportes' : '/operaciones/prestamos/nuevo'}>{admin ? 'Ver reportes' : 'Nuevo préstamo'}</Link>}
    />
    {stats.isPending && <p role="status">Cargando indicadores…</p>}
    {stats.error && <p role="alert">{stats.error.message} <button onClick={() => stats.refetch()}>Reintentar</button></p>}
    <div className="ops-metrics">{metrics.map((item) => {
      const value = stats.data?.[item.key];
      return <section className="catalog-card ops-metric" key={item.key}>
        <span>{item.label}{admin && <img src={chart} width={20} height={20} alt="" />}</span>
        <strong>{typeof value === 'number' ? number.format(value) : '—'}</strong>
        <small>{item.detail}</small>
      </section>;
    })}</div>
    <div className={admin ? 'ops-dashboard' : 'ops-dashboard ops-dashboard--staff'}>
      {admin && <section className="catalog-card">
        <div className="ops-table-heading"><h2>Circulación semanal</h2><span>Últimos 7 días</span></div>
        <div className="ops-legend"><span>Préstamos</span><span>Devoluciones</span></div>
        {stats.data && <div className="ops-chart" aria-label="Gráfico de préstamos y devoluciones de los últimos siete días">
          <ResponsiveContainer width="100%" height={178}>
            <BarChart data={stats.data.circulacion_semanal} barGap={5} maxBarSize={15}>
              <XAxis dataKey="fecha" tickFormatter={(date: string) => weekday.format(new Date(`${date}T12:00:00Z`))}
                axisLine={false} tickLine={false} tick={{ fontSize: 11 }} />
              <YAxis hide allowDecimals={false} />
              <Tooltip labelFormatter={(value) => String(value)} />
              <Bar name="Préstamos" dataKey="prestamos" fill="#153b56" radius={[4, 4, 0, 0]} />
              <Bar name="Devoluciones" dataKey="devoluciones" fill="#8ebcc6" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>}
      </section>}
      <section className="catalog-card">
        <h2>{admin ? 'Acciones rápidas' : 'Atención rápida'}</h2>
        <div className="ops-shortcuts">{(admin ? adminActions : common).map((entry) => <Link key={entry.to} to={entry.to}>
          <img src={entry.icon} width={20} height={20} alt="" />{entry.label}{admin && <img src={arrow} width={20} height={20} alt="" />}
        </Link>)}</div>
      </section>
      <section className="catalog-card">
        <div className="ops-table-heading"><h2>{admin ? 'Actividad reciente' : 'Próximas atenciones'}</h2>
          {!admin && <Link className="catalog-button catalog-button--soft" to="/operaciones/reservas">Ver reservas</Link>}
        </div>
        {stats.data && <ActivityList data={admin ? stats.data.actividad : stats.data.atenciones} recent={admin} />}
      </section>
      {admin && <section className="catalog-card">
        <h2>Requiere atención</h2>
        {stats.data && <p>{stats.data.por_vencer} préstamos por vencer en las próximas 48 horas.</p>}
        <Link className="catalog-button catalog-button--soft" to="/operaciones/prestamos">Ver circulación</Link>
      </section>}
    </div>
  </>;
}

function ActivityList({ data, recent }: { data: Activity[]; recent: boolean }) {
  if (!data.length) return <p>{recent ? 'Todavía no se registraron préstamos.' : 'No hay préstamos activos.'}</p>;
  return <ul className="ops-activity">{data.map((row) => <li key={row.id}>
    <div><strong>{recent ? 'Préstamo registrado' : `Préstamo ${row.id}`}</strong><p>{row.titulo}</p></div>
    <time dateTime={row.fecha}>{formatCell(row.fecha)}</time>
  </li>)}</ul>;
}
