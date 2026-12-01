import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId, useState, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import { request } from '../../services/api';
import { useAccount } from '../catalog/Shell';
import { groups, resourceLabel, resources, type Cell, type Field, type Resource, type Row } from './resources';

export type Records = { total: number; registros: Row[] };
const PAGE_SIZE = 20;

export function Heading({ title, description, action, eyebrow = 'BIBLIOTECA CENTRAL · UNPRG' }: {
  title: string; description: string; action?: ReactNode; eyebrow?: string;
}) {
  return <header className="catalog-title"><div><p>{eyebrow}</p><h1>{title}</h1><span>{description}</span></div>{action}</header>;
}

export function formatCell(value: Cell | undefined) {
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    const date = new Date(/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : `${value}Z`);
    return new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeZone: 'America/Lima' }).format(date);
  }
  return value ?? '—';
}

export function Table({ columns, rows, rowId, action }: {
  columns: { key: string; title: string }[];
  rows: Row[];
  rowId: string;
  action?: (row: Row) => ReactNode;
}) {
  if (!rows.length) return <p className="catalog-empty">No hay registros para mostrar.</p>;
  return <div className="catalog-table-scroll"><table className="catalog-table ops-table">
    <thead><tr>{columns.map((column) => <th key={column.key} scope="col">{column.title}</th>)}{action && <th scope="col">Acción</th>}</tr></thead>
    <tbody>{rows.map((row) => <tr key={String(row[rowId])}>
      {columns.map((column) => <td key={column.key}>{formatCell(row[column.key])}</td>)}
      {action && <td>{action(row)}</td>}
    </tr>)}</tbody>
  </table></div>;
}

export function Pages({ page, canNext, onChange }: { page: number; canNext: boolean; onChange: (page: number) => void }) {
  if (page === 1 && !canNext) return null;
  return <div className="catalog-pagination">
    <button className="catalog-button catalog-button--soft" disabled={page === 1} onClick={() => onChange(page - 1)}>Anterior</button>
    <span>Página {page}</span>
    <button className="catalog-button catalog-button--soft" disabled={!canNext} onClick={() => onChange(page + 1)}>Siguiente</button>
  </div>;
}

export function FieldInput({ field, initial, readOnly }: { field: Field; initial?: Cell; readOnly?: boolean }) {
  const inputId = useId();
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState(initial == null ? '' : String(initial));
  const resource = field.ref && resources[field.ref];
  const rows = useQuery({
    queryKey: ['opciones', field.ref, filter],
    queryFn: ({ signal }) => request<Records>(`/gestion/${field.ref}?limite=30&q=${encodeURIComponent(filter)}`, { signal }),
    enabled: Boolean(resource) && !readOnly,
    retry: false,
  });
  const required = !field.optional;
  const value = initial === null || initial === undefined ? '' : String(initial);
  const type = field.kind === 'decimal' ? 'number' : field.kind ?? 'text';
  const displayValue = type === 'date' ? value.slice(0, 10) : type === 'datetime-local' ? toLocalInput(value) : value;
  const options = field.options ?? (field.kind === 'boolean' ? ['true', 'false'] : []);
  const existingOption = value && !options.includes(value) ? [value, ...options] : options;
  if (resource && !readOnly) {
    return <div className="ops-lookup">
      <label htmlFor={inputId}>{field.label}{field.optional && <small>Opcional</small>}</label>
      <div>
        <input type="search" placeholder={`Buscar ${field.label.toLowerCase()}`} aria-label={`Buscar opciones de ${field.label}`}
          value={filter} maxLength={100} onChange={(event) => setFilter(event.target.value)} />
        <select id={inputId} name={field.name} value={selected} required={required} onChange={(event) => setSelected(event.target.value)}>
          <option value="">{required ? 'Seleccionar' : 'Sin asignar'}</option>
          {selected && !rows.data?.registros.some((row) => String(row[resource.id]) === selected) && <option value={selected}>Registro {selected}</option>}
          {rows.data?.registros.map((row) => <option key={String(row[resource.id])} value={String(row[resource.id])}>
            {resource.label.map((part) => row[part]).filter(Boolean).join(' ')} · {row[resource.id]}
          </option>)}
        </select>
      </div>
      {rows.isError && <small role="alert">No se pudieron consultar las opciones.</small>}
    </div>;
  }
  return <label htmlFor={inputId} className="ops-field">{field.label}{field.optional && <small>Opcional</small>}
    {field.kind === 'textarea' ? <textarea id={inputId} name={field.name} required={required} defaultValue={value} rows={3} maxLength={1000} />
      : field.kind === 'select' || field.kind === 'boolean' ? <select id={inputId} name={field.name} defaultValue={value || (field.kind === 'boolean' ? 'false' : '')} required={required}>
        <option value="">{required ? 'Seleccionar' : 'Sin asignar'}</option>
        {existingOption.map((option) => <option key={option} value={option}>{field.kind === 'boolean' ? (option === 'true' ? 'Sí' : 'No') : option}</option>)}
      </select>
        : <input id={inputId} type={type} name={field.name} required={required} readOnly={readOnly}
          defaultValue={displayValue} step={field.kind === 'decimal' ? '0.01' : undefined}
          maxLength={type === 'password' ? 128 : 4000} minLength={type === 'password' ? 12 : undefined} autoComplete={type === 'password' ? 'new-password' : undefined} />}
  </label>;
}

function toLocalInput(value: string) {
  if (!value) return '';
  const utc = new Date(/(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : `${value}Z`);
  return new Date(utc.getTime() - 5 * 3600000).toISOString().slice(0, 16);
}

export function formValues(fields: Field[], form: HTMLFormElement): Row {
  const data = new FormData(form);
  return Object.fromEntries(fields.map((field) => {
    const raw = String(data.get(field.name) ?? '');
    const value = field.kind === 'password' ? raw : raw.trim();
    if (!value) {
      if (!field.optional) throw new Error(`Completa el campo «${field.label}».`);
      return [field.name, null];
    }
    if (field.kind === 'number' || field.kind === 'decimal') return [field.name, Number(value)];
    if (field.kind === 'boolean') return [field.name, value === 'true'];
    if (field.kind === 'date') return [field.name, `${value}T00:00:00`];
    if (field.kind === 'datetime-local') return [field.name, new Date(`${value}-05:00`).toISOString().replace('Z', '')];
    return [field.name, value];
  }));
}

export function ResourceTabs({ name }: { name: string }) {
  const list = Object.values(groups).find((group) => group.some(([key]) => key === name));
  if (name === 'lectores') return <nav className="ops-tabs" aria-label="Secciones de lectores">
    <Link to="/gestion/lectores" aria-current="page">Lectores</Link><Link to="/gestion/carnets">Carnets</Link>
    <Link to="/gestion/emisiones-carnet">Emisiones</Link>
  </nav>;
  if (!list) return null;
  return <nav className="ops-tabs" aria-label="Secciones relacionadas">
    {list === groups.academica && <Link to="/administracion/academica">Resumen</Link>}
    {list === groups.configuracion && <Link to="/administracion/configuracion">General</Link>}
    {list.map(([key, label]) => <Link key={key} aria-current={key === name ? 'page' : undefined} to={`/gestion/${key}`}>{label}</Link>)}
    {list === groups.academica && <Link to="/administracion/importar">Importación</Link>}
  </nav>;
}

export function ResourcePage() {
  const { resource = '' } = useParams();
  const config = Object.hasOwn(resources, resource) ? resources[resource] : undefined;
  const account = useAccount();
  if (!config || (config.admin && resource !== 'lectores' && account.rol !== 'administrador')) return <Navigate to="/resumen" replace />;
  return <ResourceList key={resource} name={resource} config={config} write={!config.admin || account.rol === 'administrador'} />;
}

function ResourceList({ name, config, write }: { name: string; config: Resource; write: boolean }) {
  const [search, setSearch] = useSearchParams();
  const query = search.get('q') ?? '';
  const [page, setPage] = useState(1);
  const data = useQuery({
    queryKey: ['gestion', name, page, query],
    queryFn: ({ signal }) => request<Records>(`/gestion/${name}?pagina=${page}&limite=${PAGE_SIZE}&q=${encodeURIComponent(query)}`, { signal }),
    retry: false,
  });
  return <>
    <Heading title={config.title} description={config.description} action={write && <div className="ops-actions">
      <Link className="catalog-button" to="nuevo">{config.create}</Link>
      {name === 'carnets' && <Link className="catalog-button catalog-button--soft" to="/gestion/emitir-carnet">Emitir carnet</Link>}
    </div>} />
    <ResourceTabs name={name} />
    <form className="catalog-card ops-search" onSubmit={(event) => {
      event.preventDefault();
      const term = String(new FormData(event.currentTarget).get('buscar') ?? '').trim();
      setSearch(term ? { q: term } : {});
      setPage(1);
    }} onReset={() => { setSearch({}); setPage(1); }}>
      <input key={query} type="search" name="buscar" defaultValue={query} placeholder={config.search ?? 'Buscar registro'} aria-label="Buscar registro" maxLength={100} />
      <button className="catalog-button">Buscar</button><button type="reset" className="catalog-button catalog-button--soft">Limpiar</button>
    </form>
    <section className="catalog-card">
      <div className="ops-table-heading"><h2>{name === 'libros' ? 'Títulos registrados' : config.title}</h2><span>{data.data && `${data.data.total} registros`}</span></div>
      {data.isPending && <p role="status">Cargando registros…</p>}
      {data.error && <p role="alert">{data.error.message} <button onClick={() => data.refetch()}>Reintentar</button></p>}
      {data.data && <><Table rowId={config.id} rows={data.data.registros}
        columns={[{ key: config.id, title: 'Código' }, ...config.columns.map((key) => ({ key, title: resourceLabel(config, key) }))]}
        action={(row) => <Link to={String(row[config.id])}>{write ? 'Ver y editar' : 'Ver'}</Link>} />
        <Pages page={page} canNext={page * PAGE_SIZE < data.data.total} onChange={setPage} /></>}
    </section>
  </>;
}

export function ResourceFormPage() {
  const { resource = '', key } = useParams();
  const config = Object.hasOwn(resources, resource) ? resources[resource] : undefined;
  const account = useAccount();
  if (!config || (config.admin && resource !== 'lectores' && account.rol !== 'administrador')) return <Navigate to="/resumen" replace />;
  const readOnly = Boolean(config.admin && account.rol !== 'administrador');
  if (!key && readOnly) return <Navigate to={`/gestion/${resource}`} replace />;
  return <ResourceForm key={`${resource}/${key ?? 'nuevo'}`} name={resource} config={config} recordKey={key} readOnly={readOnly} />;
}

function ResourceForm({ name, config, recordKey, readOnly }: { name: string; config: Resource; recordKey?: string; readOnly: boolean }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const account = useAccount();
  const list = `/gestion/${name}`;
  const endpoint = recordKey ? `${list}/${recordKey}` : list;
  const row = useQuery({ queryKey: ['registro', name, recordKey], queryFn: () => request<Row>(endpoint), enabled: Boolean(recordKey), retry: false });
  const [validation, setValidation] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const write = useMutation({
    mutationFn: (payload: Row) => request<Row>(endpoint, { method: recordKey ? 'PUT' : 'POST', body: JSON.stringify(payload) }),
    onSuccess: async (saved) => {
      await client.invalidateQueries({ queryKey: ['gestion', name] });
      await client.invalidateQueries({ queryKey: ['opciones', name] });
      navigate(!recordKey && (name === 'libros' || name === 'hemeroteca') ? `${list}/${saved[config.id]}` : list);
    },
  });
  const remove = useMutation({
    mutationFn: () => request<void>(endpoint, { method: 'DELETE' }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['gestion', name] });
      await client.invalidateQueries({ queryKey: ['opciones', name] });
      navigate(list);
    },
  });
  const cover = useMutation({
    mutationFn: (file: File) => request<{ portada: string }>(`/imagenes/portadas/${recordKey}`, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['registro', name, recordKey] }),
  });
  return <>
    <Link className="ops-back" to={list}>Volver a gestión</Link>
    <Heading title={recordKey ? (readOnly ? config.title : `Editar · ${config.title}`) : config.create}
      description={readOnly ? 'Consulta los datos del registro.' : 'Completa los datos del registro.'} eyebrow="REGISTRO INSTITUCIONAL" />
    {recordKey && row.isPending && <p role="status">Cargando registro…</p>}
    {row.error && <p role="alert">{row.error.message}</p>}
    {(!recordKey || row.data) && <form className="ops-form" onSubmit={(event) => {
      event.preventDefault();
      if (readOnly) return;
      setValidation('');
      try { write.mutate(formValues(config.groups.flatMap(([, fields]) => fields), event.currentTarget)); }
      catch (error) { setValidation(error instanceof Error ? error.message : 'Revisa los datos del registro.'); }
    }}>
      {config.groups.map(([title, fields]) => <section className="catalog-card" key={title}>
        <h2>{title}</h2>
        {readOnly ? <dl className="ops-fields">{fields.map((field) => <div key={field.name}><dt>{field.label}</dt><dd>{formatCell(row.data?.[field.name])}</dd></div>)}</dl>
          : <div className="ops-fields">{fields.map((field) => <FieldInput key={field.name} field={field}
            initial={row.data?.[field.name] ?? (name === 'consultas' && field.name === 'PersonalID' ? account.personal_id : undefined)}
            readOnly={name === 'consultas' && field.name === 'PersonalID' && account.rol === 'bibliotecario'} />)}</div>}
      </section>)}
      {(write.error || validation) && <p role="alert">{validation || write.error?.message}</p>}
      {!readOnly && <div className="ops-actions">
        <Link className="catalog-button catalog-button--soft" to={list}>Cancelar</Link>
        <button className="catalog-button" disabled={write.isPending}>{write.isPending ? 'Guardando…' : 'Guardar registro'}</button>
      </div>}
    </form>}
    {name === 'libros' && row.data && <section className="catalog-card"><h2>Portada</h2>
      {row.data.ImagenUrl && <img className="ops-cover" src={String(row.data.ImagenUrl)} alt="Portada actual" />}
      <label>Subir portada <input type="file" accept="image/png,image/jpeg,image/webp" disabled={cover.isPending} onChange={(event) => {
        const file = event.target.files?.[0];
        if (file) cover.mutate(file);
        event.target.value = '';
      }} /></label>
      {cover.error && <p role="alert">{cover.error.message}</p>}
      {cover.isSuccess && <p role="status">Portada actualizada.</p>}
    </section>}
    {recordKey && row.data && (name === 'libros' || name === 'hemeroteca') && <RecordLinks name={name} recordKey={recordKey} />}
    {recordKey && row.data && !readOnly && <div className="ops-actions">
      {!confirmDelete ? <button className="ops-danger" onClick={() => setConfirmDelete(true)}>Eliminar registro</button>
        : <><p>¿Eliminar este registro?</p><button className="catalog-button catalog-button--soft" onClick={() => setConfirmDelete(false)}>Conservar</button>
          <button className="ops-danger" disabled={remove.isPending} onClick={() => remove.mutate()}>Confirmar eliminación</button></>}
      {remove.error && <p role="alert">{remove.error.message}</p>}
    </div>}
  </>;
}

type Links = { autores: number[]; categorias?: number[] };
function RecordLinks({ name, recordKey }: { name: string; recordKey: string }) {
  const book = name === 'libros';
  const path = book ? `/catalogo/libros/${recordKey}/relaciones` : `/gestion/hemeroteca/${recordKey}/autores`;
  const data = useQuery({ queryKey: ['vinculos', path], queryFn: () => request<Links>(path), retry: false });
  return <section className="catalog-card">
    <h2>Vínculos bibliográficos</h2>
    {data.isPending && <p role="status">Cargando asociaciones…</p>}
    {data.error && <p role="alert">{data.error.message}</p>}
    {data.data && <LinksForm path={path} initial={data.data} book={book} recordKey={recordKey} />}
  </section>;
}

function LinksForm({ path, initial, book, recordKey }: { path: string; initial: Links; book: boolean; recordKey: string }) {
  const [authors, setAuthors] = useState(initial.autores);
  const [categories, setCategories] = useState(initial.categorias ?? []);
  const client = useQueryClient();
  const save = useMutation({
    mutationFn: () => request<void>(path, { method: 'PUT', body: JSON.stringify(book ? { autores: authors, categorias: categories } : { autores: authors }) }),
    onSuccess: async () => {
      client.setQueryData(['vinculos', path], { autores: authors, categorias: book ? categories : undefined });
      if (book) await client.invalidateQueries({ queryKey: ['libro', recordKey] });
    },
  });
  return <div className="ops-form">
    <div className="ops-fields">
      <RelatedPicker title="Autores" resource="autores" keys={authors} onChange={setAuthors} />
      {book && <RelatedPicker title="Categorías adicionales" resource="categorias" keys={categories} onChange={setCategories} />}
    </div>
    {save.error && <p role="alert">{save.error.message}</p>}
    {save.isSuccess && <p role="status">Vínculos guardados.</p>}
    <div className="ops-actions"><button className="catalog-button" onClick={() => save.mutate()} disabled={save.isPending}>Guardar vínculos</button></div>
  </div>;
}

function RelatedPicker({ title, resource, keys, onChange }: { title: string; resource: string; keys: number[]; onChange: (keys: number[]) => void }) {
  const field: Field = { name: 'relacion', label: title, ref: resource, kind: 'number' };
  return <div>
    <form className="ops-inline-form" onSubmit={(event) => {
      event.preventDefault();
      const id = Number(new FormData(event.currentTarget).get('relacion'));
      if (id && keys.length < 30 && !keys.includes(id)) onChange([...keys, id]);
    }}>
      <FieldInput field={field} />
      <button className="catalog-button catalog-button--soft" disabled={keys.length >= 30}>Añadir</button>
    </form>
    <ul className="ops-related">{keys.map((key) => <li key={key}>Registro {key}
      <button type="button" aria-label={`Quitar registro ${key} de ${title}`} onClick={() => onChange(keys.filter((value) => value !== key))}>Quitar</button>
    </li>)}</ul>
  </div>;
}

export function CardIssuePage() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [validation, setValidation] = useState('');
  const card = resources.carnets!.groups[0]![1];
  const emission = resources['emisiones-carnet']!.groups[0]![1].filter((field) => field.name !== 'CarnetID')
    .map((field) => field.name === 'Estado' ? { ...field, name: 'EstadoEmision' } : field);
  const issue = useMutation({
    mutationFn: (payload: { carnet: Row; emision: Row }) => request('/gestion/carnets/emitir', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: async () => {
      await Promise.all([['gestion', 'carnets'], ['gestion', 'emisiones-carnet'], ['opciones', 'carnets']]
        .map((queryKey) => client.invalidateQueries({ queryKey })));
      navigate('/gestion/emisiones-carnet');
    },
  });
  return <>
    <Link className="ops-back" to="/gestion/carnets">Volver a carnets</Link>
    <Heading title="Emitir carnet" description="Registra el carnet y su primera emisión." eyebrow="REGISTRO INSTITUCIONAL" />
    <form className="ops-form" onSubmit={(event) => {
      event.preventDefault();
      setValidation('');
      try {
        const payload = formValues(emission, event.currentTarget);
        const { EstadoEmision, ...details } = payload;
        issue.mutate({ carnet: formValues(card, event.currentTarget), emision: { ...details, Estado: EstadoEmision ?? false } });
      } catch (error) { setValidation(error instanceof Error ? error.message : 'Revisa los datos.'); }
    }}>
      <section className="catalog-card"><h2>Carnet</h2><div className="ops-fields">{card.map((field) => <FieldInput key={field.name} field={field} />)}</div></section>
      <section className="catalog-card"><h2>Emisión</h2><div className="ops-fields">{emission.map((field) => <FieldInput key={field.name} field={field} />)}</div></section>
      {(issue.error || validation) && <p role="alert">{validation || issue.error?.message}</p>}
      <div className="ops-actions"><Link className="catalog-button catalog-button--soft" to="/gestion/carnets">Cancelar</Link>
        <button className="catalog-button" disabled={issue.isPending}>Guardar registro</button></div>
    </form>
  </>;
}
