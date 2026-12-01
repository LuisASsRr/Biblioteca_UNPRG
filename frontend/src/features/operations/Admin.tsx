import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { request, requestFile } from '../../services/api';
import { type Cuenta } from '../../services/auth';
import { useAccount } from '../catalog/Shell';
import { FieldInput, formValues, Heading, Pages, Table, type Records } from './Forms';
import { reference, type Field, type Row } from './resources';

export function AcademicTabs({ current }: { current: string }) {
  const sections = [
    ['/administracion/academica', 'Resumen'], ['/gestion/facultades', 'Facultades'],
    ['/gestion/escuelas', 'Escuelas'], ['/gestion/semestres', 'Semestres'], ['/administracion/importar', 'Importación'],
  ] as const;
  return <nav className="ops-tabs" aria-label="Estructura académica">
    {sections.map(([to, title]) => <Link key={to} to={to} aria-current={current === to ? 'page' : undefined}>{title}</Link>)}
  </nav>;
}

export function AcademicPage() {
  const faculties = useQuery({ queryKey: ['academica', 'facultades'], queryFn: () => request<Records>('/gestion/facultades?limite=1'), retry: false });
  const schools = useQuery({ queryKey: ['academica', 'escuelas'], queryFn: () => request<Records>('/gestion/escuelas?limite=1'), retry: false });
  const semesters = useQuery({ queryKey: ['academica', 'semestres'], queryFn: () => request<Records>('/gestion/semestres?limite=100'), retry: false });
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima' }).format();
  const active = semesters.data?.registros
    .filter((row) => !row.EstaCancelado && String(row.FechaInicio).slice(0, 10) <= today && today <= String(row.FechaFin).slice(0, 10))
    .sort((left, right) => String(right.FechaInicio).localeCompare(String(left.FechaInicio)))[0];
  const error = faculties.error ?? schools.error ?? semesters.error;
  return <>
    <Heading title="Estructura académica" description="Organiza facultades, escuelas y periodos institucionales." />
    <AcademicTabs current="/administracion/academica" />
    {error && <p role="alert">{error.message}</p>}
    <div className="ops-metrics">
      <Link to="/gestion/facultades" className="catalog-card ops-metric"><span>Facultades</span><strong>{faculties.data?.total ?? '—'}</strong></Link>
      <Link to="/gestion/escuelas" className="catalog-card ops-metric"><span>Escuelas</span><strong>{schools.data?.total ?? '—'}</strong></Link>
      <Link to="/gestion/semestres" className="catalog-card ops-metric"><span>Semestre</span><strong>{active?.Codigo ?? '—'}</strong><small>{semesters.data && !active && 'Sin periodo vigente'}</small></Link>
    </div>
    <section className="catalog-card"><h2>Módulos académicos</h2>
      <div className="ops-shortcuts">
        <Link to="/gestion/facultades">Gestionar facultades</Link><Link to="/gestion/escuelas">Gestionar escuelas</Link>
        <Link to="/gestion/semestres">Configurar semestres</Link><Link to="/administracion/importar">Importar alumnos matriculados</Link>
      </div>
    </section>
  </>;
}

type AccountRow = Cuenta & { activa: boolean; verificada: boolean };
const roleNames: Record<Cuenta['rol'], string> = { administrador: 'Administrador', bibliotecario: 'Personal bibliotecario', alumno: 'Alumno' };

export function AccountsPage() {
  const current = useAccount();
  const client = useQueryClient();
  const [page, setPage] = useState(1);
  const [role, setRole] = useState('');
  const [filter, setFilter] = useState('');
  const data = useQuery({
    queryKey: ['cuentas', page, role, filter],
    queryFn: ({ signal }) => {
      const query = new URLSearchParams({ pagina: String(page), q: filter });
      if (role) query.set('rol', role);
      return request<AccountRow[]>(`/administracion/cuentas?${query}`, { signal });
    }, retry: false,
  });
  const change = useMutation({
    mutationFn: (input: { id: number; activa: boolean }) => request<void>(`/administracion/cuentas/${input.id}`, {
      method: 'PATCH', body: JSON.stringify({ activa: input.activa }),
    }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['cuentas'] }),
  });
  return <>
    <Heading title="Usuarios y permisos" description="Administra cuentas y perfiles de acceso institucional."
      action={<Link className="catalog-button" to="nueva">Crear cuenta de personal</Link>} />
    <nav className="ops-tabs" aria-label="Usuarios">
      <Link to="/gestion/personal">Personal</Link><Link to="/gestion/lectores">Lectores</Link><Link to="/gestion/tipos-usuario">Tipos de usuario</Link>
    </nav>
    <form className="catalog-card ops-search" onSubmit={(event) => {
      event.preventDefault(); setFilter(String(new FormData(event.currentTarget).get('buscar') ?? '').trim()); setPage(1);
    }} onReset={() => { setFilter(''); setRole(''); setPage(1); }}>
      <input type="search" name="buscar" aria-label="Buscar cuenta" placeholder="Buscar cuenta por correo" maxLength={100} />
      <button className="catalog-button">Buscar</button><button type="reset" className="catalog-button catalog-button--soft">Limpiar</button>
    </form>
    <div className="catalog-tabs" aria-label="Rol">
      {[['', 'Todos'], ...Object.entries(roleNames)].map(([value, label]) => <button key={value} aria-pressed={role === value}
        onClick={() => { setRole(value ?? ''); setPage(1); }}>{label}</button>)}
    </div>
    <section className="catalog-card"><h2>Cuentas institucionales</h2>
      {data.isPending && <p role="status">Cargando cuentas…</p>}
      {(data.error || change.error) && <p role="alert">{(data.error ?? change.error)?.message}</p>}
      {change.isSuccess && <p role="status">Estado de cuenta actualizado.</p>}
      {data.data && <>
        <Table rowId="id" rows={data.data.map((row) => ({ id: row.id, email: row.email, rol: roleNames[row.rol], activa: row.activa ? 'Activa' : 'Inactiva', verificada: row.verificada ? 'Sí' : 'Pendiente' }))}
          columns={[{ key: 'id', title: 'Cuenta' }, { key: 'email', title: 'Correo' }, { key: 'rol', title: 'Rol' }, { key: 'activa', title: 'Estado' }, { key: 'verificada', title: 'Verificación' }]}
          action={(row) => <button className="catalog-button catalog-button--soft" disabled={change.isPending || row.id === current.id}
            onClick={() => change.mutate({ id: Number(row.id), activa: row.activa !== 'Activa' })}>{row.activa === 'Activa' ? 'Desactivar' : 'Activar'}</button>} />
        <Pages page={page} canNext={data.data.length === 50} onChange={setPage} />
      </>}
    </section>
  </>;
}

const accountFields: Field[] = [
  { name: 'email', label: 'Correo institucional', kind: 'email' },
  { name: 'password', label: 'Contraseña inicial', kind: 'password' },
  { name: 'rol', label: 'Rol', kind: 'select', options: ['bibliotecario', 'administrador'] },
  reference('personal_id', 'Registro de personal', 'personal'),
];

export function AccountEntry() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [validation, setValidation] = useState('');
  const mutation = useMutation({
    mutationFn: (data: Row) => request<Cuenta>('/administracion/cuentas', { method: 'POST', body: JSON.stringify(data) }),
    onSuccess: async () => { await client.invalidateQueries({ queryKey: ['cuentas'] }); navigate('/administracion/cuentas'); },
  });
  return <>
    <Link className="ops-back" to="/administracion/cuentas">Volver a usuarios</Link>
    <Heading title="Crear cuenta de personal" description="Vincula las credenciales con un registro de personal existente." eyebrow="REGISTRO INSTITUCIONAL" />
    <form className="ops-form" onSubmit={(event) => {
      event.preventDefault(); setValidation('');
      try { mutation.mutate(formValues(accountFields, event.currentTarget)); }
      catch (error) { setValidation(error instanceof Error ? error.message : 'Revisa los datos.'); }
    }}>
      <section className="catalog-card"><h2>Cuenta institucional</h2><div className="ops-fields">
        {accountFields.map((field) => <FieldInput field={field} key={field.name} />)}
      </div></section>
      {(validation || mutation.error) && <p role="alert">{validation || mutation.error?.message}</p>}
      <div className="ops-actions"><Link className="catalog-button catalog-button--soft" to="/administracion/cuentas">Cancelar</Link>
        <button className="catalog-button" disabled={mutation.isPending}>Crear cuenta</button></div>
    </form>
  </>;
}

type Configuration = {
  nombre: string; correo_soporte: string | null; horario: string | null;
  zona_horaria: string; horas_reserva: number; max_renovaciones: number;
};

export function SettingsPage() {
  const client = useQueryClient();
  const response = useQuery({ queryKey: ['configuracion'], queryFn: () => request<Configuration>('/administracion/configuracion'), retry: false });
  const mutation = useMutation({
    mutationFn: (data: Omit<Configuration, 'zona_horaria'>) => request<Configuration>('/administracion/configuracion', {
      method: 'PUT', body: JSON.stringify(data),
    }),
    onSuccess: (saved) => { client.setQueryData(['configuracion'], saved); return client.invalidateQueries({ queryKey: ['biblioteca'] }); },
  });
  const data = response.data;
  return <>
    <Heading title="Configuración institucional" description="Personaliza las reglas y preferencias de operación." />
    <nav className="ops-tabs" aria-label="Configuración">
      <Link to="/administracion/configuracion" aria-current="page">General</Link>
      <Link to="/gestion/tipos-prestamo">Tipos de préstamo</Link><Link to="/gestion/tipos-sancion">Tipos de sanción</Link>
      <Link to="/gestion/tipos-usuario">Tipos de usuario</Link><Link to="/gestion/editoriales">Atributos</Link>
    </nav>
    {response.isPending && <p role="status">Cargando configuración…</p>}
    {response.error && <p role="alert">{response.error.message}</p>}
    {data && <form className="ops-form" onSubmit={(event) => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      mutation.mutate({
        nombre: String(form.get('nombre') ?? '').trim(),
        correo_soporte: String(form.get('correo') ?? '').trim() || null,
        horario: String(form.get('horario') ?? '').trim() || null,
        horas_reserva: Number(form.get('reserva')), max_renovaciones: Number(form.get('renovaciones')),
      });
    }}>
      <section className="catalog-card"><h2>Información de la biblioteca</h2><div className="ops-fields">
        <label className="ops-field">Nombre<input name="nombre" defaultValue={data.nombre} required maxLength={150} /></label>
        <label className="ops-field">Correo de soporte<input name="correo" defaultValue={data.correo_soporte ?? ''} type="email" maxLength={254} /></label>
        <label className="ops-field">Horario<input name="horario" defaultValue={data.horario ?? ''} maxLength={200} /></label>
        <label className="ops-field">Zona horaria<input readOnly value={data.zona_horaria} /></label>
      </div></section>
      <section className="catalog-card"><h2>Reglas de circulación</h2><div className="ops-fields">
        <label className="ops-field">Horas de vigencia de una reserva<input name="reserva" defaultValue={data.horas_reserva} type="number" min={1} max={720} required /></label>
        <label className="ops-field">Máximo de renovaciones por préstamo<input name="renovaciones" defaultValue={data.max_renovaciones} type="number" min={0} max={50} required /></label>
      </div></section>
      {mutation.error && <p role="alert">{mutation.error.message}</p>}
      {mutation.isSuccess && <p role="status">Configuración guardada.</p>}
      <div className="ops-actions"><button className="catalog-button" disabled={mutation.isPending}>Guardar cambios</button></div>
    </form>}
  </>;
}

const reportColumns = [
  { key: 'PrestamoID', title: 'Préstamo' }, { key: 'UsuarioID', title: 'Lector' }, { key: 'EjemplarID', title: 'Ejemplar' },
  { key: 'FechaPrestamo', title: 'Inicio' }, { key: 'FechaDevolucionPrevista', title: 'Vencimiento' },
  { key: 'FechaDevolucionReal', title: 'Devolución' }, { key: 'EstadoPrestamo', title: 'Estado' },
];

export function ReportsPage() {
  const [range, setRange] = useState('');
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima' }).format();
  const report = useQuery({
    queryKey: ['reporte', range], enabled: Boolean(range), retry: false,
    queryFn: () => request<{ registros: Row[]; truncado: boolean }>(`/administracion/reportes/prestamos?${range}`),
  });
  const download = useMutation({
    mutationFn: () => requestFile(`/administracion/reportes/prestamos.csv?${range}`),
    onSuccess: (file) => saveFile(file, 'prestamos.csv'),
  });
  return <>
    <Heading title="Reportes institucionales" description="Consulta los préstamos y devoluciones dentro del periodo seleccionado." />
    <form className="catalog-card ops-print-hide" onSubmit={(event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      const next = String(new URLSearchParams({ desde: String(fields.get('desde')), hasta: String(fields.get('hasta')) }));
      if (next === range) void report.refetch();
      else setRange(next);
    }}>
      <h2>Parámetros de consulta</h2>
      <div className="ops-fields">
        <label className="ops-field">Desde<input name="desde" type="date" required defaultValue={`${today.slice(0, 8)}01`} /></label>
        <label className="ops-field">Hasta<input name="hasta" type="date" required defaultValue={today} /></label>
      </div>
      <div className="ops-actions">
        <button className="catalog-button" disabled={report.isFetching}>Generar reporte</button>
        <button type="button" className="catalog-button catalog-button--soft" disabled={!report.data || download.isPending} onClick={() => download.mutate()}>Exportar CSV</button>
        <button type="button" className="catalog-button catalog-button--soft" disabled={!report.data} onClick={() => window.print()}>Imprimir / PDF</button>
      </div>
    </form>
    {(report.error || download.error) && <p role="alert">{(report.error ?? download.error)?.message}</p>}
    <section className="catalog-card"><h2>Préstamos del periodo</h2>
      {!range && <p>Selecciona las fechas y genera el reporte.</p>}
      {report.isFetching && <p role="status">Consultando préstamos…</p>}
      {report.data && <>
        {report.data.truncado && <p>Vista previa de 100 préstamos. El CSV incluye los registros del periodo.</p>}
        <Table rows={report.data.registros} columns={reportColumns} rowId="PrestamoID" />
      </>}
    </section>
  </>;
}

export function saveFile(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
