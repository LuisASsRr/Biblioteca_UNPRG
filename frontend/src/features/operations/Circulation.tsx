import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router';
import { request } from '../../services/api';
import { FieldInput, formValues, Heading, Pages, Table } from './Forms';
import { reference, type Field, type Row } from './resources';

type Work = 'prestamos' | 'devoluciones' | 'renovaciones' | 'reservas' | 'sanciones';
type Tab = [value: string, label: string];
type Column = [field: string, label: string];
type WorkConfig = {
  title: string; description: string; id: string; query: string; tabs: Tab[]; columns: Column[];
  create?: string; action?: { label: string; path: string };
};

const loans: Column[] = [['PrestamoID', 'Préstamo'], ['LibroTitulo', 'Título'], ['UsuarioID', 'Lector'], ['FechaDevolucionPrevista', 'Vencimiento'], ['EstadoPrestamo', 'Estado']];
const work: Record<Work, WorkConfig> = {
  prestamos: {
    title: 'Préstamos', description: 'Consulta los préstamos y registra la salida de ejemplares.',
    id: 'PrestamoID', query: 'prestamos', tabs: [['activos', 'Activos'], ['historial', 'Historial']], columns: loans,
    create: 'Registrar préstamo',
  },
  devoluciones: {
    title: 'Recepción de devoluciones', description: 'Identifica el préstamo y confirma la devolución del ejemplar.',
    id: 'PrestamoID', query: 'prestamos', tabs: [['activos', 'Por devolver'], ['historial', 'Devoluciones recientes']], columns: loans,
    action: { label: 'Confirmar devolución', path: 'devolver' },
  },
  renovaciones: {
    title: 'Renovaciones', description: 'Consulta los préstamos que pueden renovarse y el historial.',
    id: 'PrestamoID', query: 'prestamos', tabs: [['activos', 'Préstamos activos'], ['renovadas', 'Historial']], columns: loans,
    create: 'Registrar renovación', action: { label: 'Renovar', path: 'renovar' },
  },
  reservas: {
    title: 'Reservas de lectores', description: 'Gestiona la cola de solicitudes y entregas pendientes.',
    id: 'ReservaID', query: 'reservas', tabs: [['pendientes', 'Pendientes'], ['atendidas', 'Atendidas'], ['vencidas', 'Vencidas'], ['canceladas', 'Canceladas']],
    columns: [['ReservaID', 'Reserva'], ['LibroTitulo', 'Libro'], ['UsuarioID', 'Lector'], ['FechaVencimiento', 'Vencimiento'], ['EstadoReserva', 'Estado']],
    create: 'Nueva reserva', action: { label: 'Cancelar reserva', path: 'cancelar' },
  },
  sanciones: {
    title: 'Sanciones de lectores', description: 'Gestiona incidencias y sus resoluciones.',
    id: 'SancionID', query: 'sanciones', tabs: [['activas', 'Activas'], ['resueltas', 'Resueltas']],
    columns: [['SancionID', 'Código'], ['Descripcion', 'Incidencia'], ['UsuarioID', 'Lector'], ['EstadoIncidencia', 'Estado'], ['EstadoPago', 'Pago']],
    create: 'Registrar sanción', action: { label: 'Resolver', path: 'resolver' },
  },
};

export function WorkPage() {
  const { activity } = useParams();
  const key = activity as Work;
  if (!Object.hasOwn(work, key)) return <Navigate to="/resumen" replace />;
  const config = work[key];
  return <WorkList key={key} kind={key} config={config} />;
}

function WorkList({ kind, config }: { kind: Work; config: WorkConfig }) {
  const [state, setState] = useState(config.tabs[0]?.[0] ?? '');
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<number | null>(null);
  const [payment, setPayment] = useState(false);
  const client = useQueryClient();
  const history = state === 'renovadas';
  const listPath = history ? 'renovaciones' : config.query;
  const data = useQuery({
    queryKey: ['circulacion', listPath, state, page, search],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ pagina: String(page), q: search });
      if (!history) params.set('estado', state);
      return request<Row[]>(`/circulacion/${listPath}?${params}`, { signal });
    }, retry: false,
  });
  const action = useMutation({
    mutationFn: ({ id, data }: { id: number; data?: Row }) => request(`/circulacion/${config.query}/${id}/${payment ? 'registrar-pago' : config.action?.path}`, {
      method: 'POST', body: data ? JSON.stringify(data) : undefined,
    }),
    onSuccess: async () => {
      setSelected(null);
      await invalidateOperations(client);
    },
  });
  const canAct = config.action && ['activos', 'pendientes', 'activas'].includes(state);
  const columns: Column[] = history ? [
    ['PrestamoID', 'Préstamo'], ['LibroTitulo', 'Título'], ['FechaRenovacion', 'Renovado'],
    ['FechaDevolucionAnterior', 'Fecha anterior'], ['FechaDevolucionNueva', 'Nueva devolución'],
  ] : config.columns;
  return <>
    <Heading title={config.title} description={config.description}
      action={config.create && <Link className="catalog-button" to="nuevo">{config.create}</Link>} />
    <nav className="ops-tabs" aria-label="Circulación">
      {Object.entries(work).map(([value, entry]) => <Link key={value} to={`/operaciones/${value}`} aria-current={value === kind ? 'page' : undefined}>
        {value === 'devoluciones' ? 'Devoluciones' : value === 'reservas' ? 'Reservas' : value === 'sanciones' ? 'Sanciones' : entry.title}
      </Link>)}
    </nav>
    <div className="catalog-tabs" aria-label="Estado">
      {config.tabs.map(([value, label]) => <button key={value} aria-pressed={value === state} onClick={() => { setState(value); setPage(1); setSelected(null); action.reset(); }}>{label}</button>)}
    </div>
    <form className="catalog-card ops-search" onSubmit={(event) => {
      event.preventDefault(); setPage(1); setSelected(null);
      setSearch(String(new FormData(event.currentTarget).get('buscar') ?? '').trim());
    }} onReset={() => { setSearch(''); setPage(1); setSelected(null); }}>
      <input type="search" name="buscar" aria-label="Buscar en circulación" placeholder="Buscar por código, lector o título" maxLength={100} />
      <button className="catalog-button">Buscar</button><button type="reset" className="catalog-button catalog-button--soft">Limpiar</button>
    </form>
    <section className="catalog-card">
      <h2>{history ? 'Historial de renovaciones' : config.title}</h2>
      {data.isPending && <p role="status">Cargando registros…</p>}
      {data.error && <p role="alert">{data.error.message}</p>}
      {action.error && <p role="alert">{action.error.message}</p>}
      {action.isSuccess && <p role="status">Operación registrada.</p>}
      {data.data && <>
        <Table columns={columns.map(([key, title]) => ({ key, title }))} rows={data.data}
          rowId={history ? 'RenovacionPrestamoID' : config.id}
          action={canAct || kind === 'sanciones' ? (row) => {
            const id = Number(row[config.id]);
            return selected === id ? <form className="ops-inline-form" onSubmit={(event) => {
              event.preventDefault();
              const details = new FormData(event.currentTarget);
              action.mutate({ id, data: kind === 'devoluciones' ? {
                estado_ejemplar: String(details.get('estado_ejemplar')),
                observaciones: String(details.get('observaciones') ?? '').trim() || null,
              } : undefined });
            }}>
              {kind === 'devoluciones' && <>
                <FieldInput field={{ name: 'estado_ejemplar', label: 'Estado físico', kind: 'select', options: ['Disponible', 'Baja'] }} initial="Disponible" />
                <FieldInput field={{ name: 'observaciones', label: 'Observaciones', kind: 'textarea', optional: true }} />
              </>}
              <div className="ops-actions">
                <button disabled={action.isPending} className="catalog-button">Confirmar</button>
                <button type="button" disabled={action.isPending} className="catalog-button catalog-button--soft" onClick={() => setSelected(null)}>Volver</button>
              </div>
            </form> : <div className="ops-actions">
              {canAct && <button className="catalog-button catalog-button--soft" disabled={action.isPending}
                onClick={() => { action.reset(); setPayment(false); setSelected(id); }}>{config.action?.label}</button>}
              {kind === 'sanciones' && row.EstadoPago === 'Pendiente' && <button className="catalog-button catalog-button--soft" disabled={action.isPending}
                onClick={() => { action.reset(); setPayment(true); setSelected(id); }}>Cargar estado de pago</button>}
            </div>;
          } : undefined} />
        <Pages page={page} canNext={data.data.length === 50} onChange={(next) => { setPage(next); setSelected(null); }} />
      </>}
    </section>
  </>;
}

const entryFields: Partial<Record<Work, { fields: Field[]; title: string; endpoint: string }>> = {
  prestamos: {
    title: 'Vinculación', endpoint: '/circulacion/prestamos',
    fields: [
      { name: 'reserva_id', label: 'Código de reserva', kind: 'number', optional: true },
      reference('ejemplar_id', 'Ejemplar', 'ejemplares'), reference('usuario_id', 'Lector', 'lectores'),
      reference('tipo_prestamo_id', 'Tipo de préstamo', 'tipos-prestamo'), reference('semestre_id', 'Semestre', 'semestres'),
    ],
  },
  renovaciones: { title: 'Renovación', endpoint: '/circulacion/prestamos', fields: [{ name: 'prestamo_id', label: 'Código de préstamo', kind: 'number' }] },
  reservas: {
    title: 'Solicitud', endpoint: '/circulacion/reservas/registro',
    fields: [reference('libro_id', 'Libro', 'libros'), reference('usuario_id', 'Lector', 'lectores')],
  },
  sanciones: {
    title: 'Incidencia', endpoint: '/circulacion/sanciones',
    fields: [
      reference('usuario_id', 'Lector', 'lectores'),
      { name: 'prestamo_id', label: 'Código de préstamo', kind: 'number', optional: true },
      reference('tipo_sancion_id', 'Tipo de sanción', 'tipos-sancion'),
      reference('ejemplar_reposicion_id', 'Ejemplar de reposición', 'ejemplares', true),
      { name: 'descripcion', label: 'Descripción', kind: 'textarea' },
    ],
  },
};

export function WorkEntry() {
  const { activity } = useParams();
  const key = activity as Work;
  const entry = Object.hasOwn(entryFields, key) ? entryFields[key] : undefined;
  if (!entry) return <Navigate to="/resumen" replace />;
  return <EntryForm key={key} kind={key} entry={entry} />;
}

function EntryForm({ kind, entry }: { kind: Work; entry: NonNullable<(typeof entryFields)[Work]> }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [validation, setValidation] = useState('');
  const list = `/operaciones/${kind}`;
  const write = useMutation({
    mutationFn: (data: Row) => {
      const renewal = kind === 'renovaciones';
      const path = renewal ? `${entry.endpoint}/${Number(data.prestamo_id)}/renovar` : entry.endpoint;
      return request(path, { method: 'POST', body: renewal ? undefined : JSON.stringify(data) });
    },
    onSuccess: async () => { await invalidateOperations(client); navigate(list); },
  });
  return <>
    <Link className="ops-back" to={list}>Volver a gestión</Link>
    <Heading title={work[kind].create ?? work[kind].title} description="Completa los datos del registro." eyebrow="REGISTRO INSTITUCIONAL" />
    <form className="ops-form" onSubmit={(event) => {
      event.preventDefault();
      setValidation('');
      try { write.mutate(formValues(entry.fields, event.currentTarget)); }
      catch (error) { setValidation(error instanceof Error ? error.message : 'Revisa los datos.'); }
    }}>
      <section className="catalog-card"><h2>{entry.title}</h2>
        <div className="ops-fields">{entry.fields.map((field) => <FieldInput field={field} key={field.name} />)}</div>
      </section>
      {kind === 'renovaciones' && <p>El sistema calcula el nuevo vencimiento según la modalidad del préstamo.</p>}
      {(validation || write.error) && <p role="alert">{validation || write.error?.message}</p>}
      <div className="ops-actions"><Link className="catalog-button catalog-button--soft" to={list}>Cancelar</Link>
        <button className="catalog-button" disabled={write.isPending}>{write.isPending ? 'Guardando…' : 'Guardar registro'}</button></div>
    </form>
  </>;
}

async function invalidateOperations(client: ReturnType<typeof useQueryClient>) {
  await Promise.all(['circulacion', 'resumen-operativo', 'libros', 'libro'].map((key) => client.invalidateQueries({ queryKey: [key] })));
}
