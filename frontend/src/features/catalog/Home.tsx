import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router';
import bookIcon from '../../assets/figma/book.svg';
import checkIcon from '../../assets/figma/check.svg';
import clockIcon from '../../assets/figma/clock.svg';
import searchIcon from '../../assets/figma/search.svg';
import portalArrow from '../../assets/figma/portal-arrow.svg';
import catalogArrow from '../../assets/figma/portal-catalog-arrow.svg';
import coverBook from '../../assets/figma/portal-cover-book.svg';
import heroBook from '../../assets/figma/portal-libro.svg';
import { request } from '../../services/api';
import { type Book } from './Catalog';

export type ReaderSummary = { prestamos: number; por_vencer: number; devueltos: number; reservas: number; sanciones: number };
export const readerSummary = {
  queryKey: ['indicadores-alumno'],
  queryFn: () => request<ReaderSummary>('/circulacion/mis-indicadores'),
  retry: false as const,
};

export function ReaderHome() {
  const navigate = useNavigate();
  const summary = useQuery(readerSummary);
  const recent = useQuery({
    queryKey: ['coleccion'],
    queryFn: () => request<{ libros: Book[] }>('/catalogo/libros?limite=4&orden=recientes'),
    retry: false,
  });
  const tags = useQuery({
    queryKey: ['filtros'], queryFn: () => request<{ categorias: { id: number; nombre: string }[] }>('/catalogo/filtros'), retry: false,
  });
  const items = [
    { label: 'Mis préstamos', icon: bookIcon, to: '/mis-prestamos', value: summary.data?.prestamos, detail: 'Consulta tus vencimientos' },
    { label: 'Mis reservas', icon: clockIcon, to: '/mis-reservas', value: summary.data?.reservas, detail: 'Revisa tus solicitudes' },
    { label: 'Mi situación', icon: checkIcon, to: '/mis-sanciones', value: summary.data && (summary.data.sanciones || 'Al día'), detail: 'Consulta tu situación bibliotecaria' },
  ];
  return <>
    <section className="student-hero">
      <div>
        <p>BIBLIOTECA CENTRAL / UNPRG</p>
        <h1>El conocimiento<br />a tu alcance.</h1>
        <span>Encuentra libros, reserva ejemplares y consulta tus préstamos.</span>
        <form className="student-hero__search" onSubmit={(event) => {
          event.preventDefault();
          const term = String(new FormData(event.currentTarget).get('q') ?? '').trim();
          navigate(term ? `/catalogo?${new URLSearchParams({ q: term })}` : '/catalogo');
        }}>
          <img src={searchIcon} width={20} height={20} alt="" />
          <input name="q" type="search" maxLength={100} aria-label="Buscar por título, autor o ISBN" placeholder="Buscar por título, autor o ISBN" />
          <button className="catalog-button">Explorar <img src={portalArrow} width={17} height={17} alt="" /></button>
        </form>
      </div>
      <img className="student-hero__illustration" src={heroBook} width={260} height={200} alt="" />
    </section>
    {summary.error && <p role="alert">{summary.error.message}</p>}
    <div className="ops-metrics">
      {items.map(({ label, icon, to, value, detail }) => <Link className="catalog-card ops-metric" key={to} to={to}>
        <span><img src={icon} width={20} height={20} alt="" />{label}</span><strong>{value ?? '—'}</strong><small>{detail}</small>
      </Link>)}
    </div>
    <section className="student-collection">
      <div className="catalog-section-title"><div><h2>Explora la colección</h2><p>Selección de lecturas académicas.</p></div>
        <Link className="catalog-button catalog-button--soft" to="/catalogo">Ver catálogo <img src={catalogArrow} width={17} height={17} alt="" /></Link></div>
      {recent.isPending && <p role="status">Cargando colección…</p>}
      {recent.error && <p role="alert">{recent.error.message}</p>}
      {recent.data?.libros.length === 0 && <p className="catalog-card">El catálogo todavía no tiene libros registrados.</p>}
      <div className="book-grid">
        {recent.data?.libros.map((book) => <Link className="catalog-card book-item" key={book.id} to={`/catalogo/${book.id}`}>
          <div className="book-cover student-collection__cover">
            {book.portada ? <img src={book.portada} alt={`Portada de ${book.titulo}`} />
              : <><i /><strong>{book.titulo}</strong><img src={coverBook} width={36} height={36} alt="" /></>}
          </div>
          <h3>{book.titulo}</h3><p>{tags.data?.categorias.find((tag) => tag.id === book.categoria_id)?.nombre}</p>
          <span className={book.disponibles ? 'catalog-pill catalog-pill--green' : 'catalog-pill'}>{book.disponibles ? 'Disponible' : 'Sin disponibilidad'}</span>
        </Link>)}
      </div>
    </section>
  </>;
}
