import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import bookIcon from '../../assets/figma/book.svg';
import searchIcon from '../../assets/figma/search.svg';
import { request } from '../../services/api';
import { useAccount } from './Shell';

export type Book = {
  id: number;
  titulo: string;
  isbn: string | null;
  edicion: string;
  anio: number;
  paginas: number;
  portada: string | null;
  disponibles: number;
  categoria_id: number;
};
type Named = { id: number; nombre: string };
type Filters = { categorias: Named[]; editoriales: Named[] };
type Page = { total: number; pagina: number; libros: Book[] };
type Detail = Book & {
  autores: string[];
  categoria: string | null;
  editorial: string | null;
  ciudad: string | null;
  dewey: string;
  estanteria: number;
  traduccion: boolean;
  ejemplares: { codigo: string; estado: string }[];
};

export function PageTitle({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <header className="catalog-title"><div><p>BIBLIOTECA CENTRAL · UNPRG</p><h1>{title}</h1><span>{description}</span></div>{action}</header>;
}

export function Cover({ book, detail = false }: { book: Book; detail?: boolean }) {
  if (book.portada) return <div className={detail ? 'book-cover book-cover--detail' : 'book-cover'}><img src={book.portada} alt={`Portada de ${book.titulo}`} /></div>;
  return <div className={detail ? 'book-cover book-cover--detail' : 'book-cover'} aria-hidden="true">
    {detail ? <small>COLECCIÓN ACADÉMICA</small> : <i />}
    <strong>{book.titulo}</strong>
    {detail ? <img src={bookIcon} width={20} height={20} alt="" /> : <small>COLECCIÓN ACADÉMICA</small>}
  </div>;
}

export function CatalogScreen() {
  const [url, setUrl] = useSearchParams();
  const [grid, setGrid] = useState(true);
  const [page, setPage] = useState(1);
  const [category, setCategory] = useState('');
  const [editorial, setEditorial] = useState('');
  const [available, setAvailable] = useState('');
  const [sort, setSort] = useState('relevancia');
  const term = url.get('q') ?? '';
  const filters = useQuery({ queryKey: ['filtros'], queryFn: () => request<Filters>('/catalogo/filtros'), retry: false });
  const books = useQuery({
    queryKey: ['libros', term, page, category, editorial, available, sort],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ q: term, pagina: String(page), limite: '12', orden: sort });
      if (category) params.set('categoria', category);
      if (editorial) params.set('editorial', editorial);
      if (available) params.set('disponibles', 'true');
      return request<Page>(`/catalogo/libros?${params}`, { signal });
    },
    retry: false,
  });
  return <>
    <PageTitle title="Explora el catálogo" description="Descubre recursos académicos por título, autor o categoría." />
    <div className="catalog-card catalog-filters">
      <form className="catalog-search" onSubmit={(event) => {
        event.preventDefault();
        const q = String(new FormData(event.currentTarget).get('q') ?? '').trim();
        setPage(1);
        setUrl(q ? { q } : {});
      }}>
        <label><img src={searchIcon} width={20} height={20} alt="" /><input key={term} name="q" maxLength={100} defaultValue={term} aria-label="Buscar por título, autor o ISBN" placeholder="Título, autor o ISBN" /></label>
        <button className="catalog-button">Buscar</button>
      </form>
      <div className="catalog-tabs" aria-label="Categorías">
        <button aria-pressed={!category} onClick={() => { setCategory(''); setPage(1); }}>Todos</button>
        {filters.data?.categorias.map((item) => (
          <button key={item.id} aria-pressed={String(item.id) === category} onClick={() => { setCategory(String(item.id)); setPage(1); }}>{item.nombre}</button>
        ))}
      </div>
      <div className="catalog-selects">
        <label>Disponibilidad<select value={available} onChange={(e) => { setAvailable(e.target.value); setPage(1); }}><option value="">Todos los estados</option><option value="disponibles">Disponibles</option></select></label>
        <label>Editorial<select value={editorial} onChange={(e) => { setEditorial(e.target.value); setPage(1); }}><option value="">Todas</option>{filters.data?.editoriales.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}</select></label>
        <label>Orden<select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }}><option value="relevancia">Más relevantes</option><option value="titulo">Título</option><option value="recientes">Año más reciente</option></select></label>
      </div>
      {filters.isError && <p role="alert">No se pudieron cargar las categorías y editoriales.</p>}
    </div>
    <div className="catalog-section-title">
      <h2>Resultados de la colección</h2>
      <div className="catalog-tabs" aria-label="Vista"><button aria-pressed={grid} onClick={() => setGrid(true)}>Cuadrícula</button><button aria-pressed={!grid} onClick={() => setGrid(false)}>Lista</button></div>
    </div>
    {books.isPending && <p role="status">Cargando catálogo…</p>}
    {books.isError && <p role="alert">No se pudo cargar el catálogo. <button onClick={() => books.refetch()}>Reintentar</button></p>}
    {books.data && books.data.total === 0 && <p className="catalog-card">No hay libros que coincidan con la búsqueda.</p>}
    <div className={grid ? 'book-grid' : 'book-list'}>
      {books.data?.libros.map((book) => <Link className="catalog-card book-item" key={book.id} to={`/catalogo/${book.id}`}>
        <Cover book={book} /><h3>{book.titulo}</h3>
        <p>{filters.data?.categorias.find((item) => item.id === book.categoria_id)?.nombre}</p>
        <span className={book.disponibles > 0 ? 'catalog-pill catalog-pill--green' : 'catalog-pill'}>{book.disponibles > 0 ? 'Disponible' : 'Sin disponibilidad'}</span>
        <small>Ver detalle</small>
      </Link>)}
    </div>
    {books.data && books.data.total > 12 && <div className="catalog-pagination" aria-label="Páginas del catálogo">
      <button className="catalog-button catalog-button--soft" disabled={page === 1} onClick={() => setPage(page - 1)}>Anterior</button>
      <span>Página {page} de {Math.ceil(books.data.total / 12)}</span>
      <button className="catalog-button catalog-button--soft" disabled={page * 12 >= books.data.total} onClick={() => setPage(page + 1)}>Siguiente</button>
    </div>}
  </>;
}

export function BookScreen() {
  const { id } = useParams();
  const account = useAccount();
  const query = useQueryClient();
  const detail = useQuery({ queryKey: ['libro', id], queryFn: () => request<Detail>(`/catalogo/libros/${id}`), retry: false });
  const booking = useMutation({
    mutationFn: () => request('/circulacion/reservas', { method: 'POST', body: JSON.stringify({ libro_id: Number(id) }) }),
    onSuccess: () => query.invalidateQueries({ queryKey: ['reservas'] }),
  });
  const book = detail.data;
  const facts = book && [
    ['ISBN', book.isbn], ['Páginas', book.paginas], ['Editorial', book.editorial], ['Traducción', book.traduccion ? 'Sí' : 'No'],
    ['Ciudad', book.ciudad], ['Dewey', book.dewey], ['Año de impresión', book.anio], ['Estantería', book.estanteria],
  ];
  return <>
    <PageTitle title="Detalle bibliográfico" description="Consulta la información y disponibilidad del ejemplar." action={<Link className="catalog-button catalog-button--soft" to="/catalogo">Volver al catálogo</Link>} />
    {detail.isPending && <p role="status">Cargando libro…</p>}
    {detail.error && <p role="alert">{detail.error.message}</p>}
    {book && <>
      <div className="book-detail">
        <div className="catalog-card"><Cover book={book} detail /></div>
        <section className="catalog-card book-detail__info">
          <span className={book.disponibles > 0 ? 'catalog-pill catalog-pill--green' : 'catalog-pill'}>{book.disponibles > 0 ? 'Disponible' : 'Sin disponibilidad'}</span>
          <h2>{book.titulo}</h2>
          <p>{book.autores.join(', ') || 'Autor sin registrar'}</p>
          <p>{[book.categoria, book.edicion].filter(Boolean).join(' · ')}</p>
          <dl>{facts?.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value ?? 'Sin registrar'}</dd></div>)}</dl>
          {account.rol === 'alumno' && <div className="catalog-pagination">
            {book.disponibles > 0 && <button className="catalog-button" disabled={booking.isPending || booking.isSuccess} onClick={() => booking.mutate()}>{booking.isPending ? 'Reservando…' : 'Reservar'}</button>}
            <Link className="catalog-button catalog-button--soft" to="/mis-reservas">Consultar mis reservas</Link>
          </div>}
          {booking.isSuccess && <p role="status">Reserva registrada.</p>}
          {booking.error && <p role="alert">{booking.error.message}</p>}
        </section>
      </div>
      <section className="catalog-card"><h2>Ejemplares</h2>
        <table className="catalog-table"><thead><tr><th>Código</th><th>Estado</th></tr></thead>
          <tbody>{book.ejemplares.map((item, index) => <tr key={`${item.codigo}-${index}`}><td>{item.codigo}</td><td>{item.estado}</td></tr>)}</tbody>
        </table>
        {book.ejemplares.length === 0 && <p>No hay ejemplares registrados.</p>}
      </section>
    </>}
  </>;
}
