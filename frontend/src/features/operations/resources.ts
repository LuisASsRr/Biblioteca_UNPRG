export type Cell = string | number | boolean | null;
export type Row = Record<string, Cell>;
export type Field = {
  name: string;
  label: string;
  kind?: 'number' | 'decimal' | 'date' | 'datetime-local' | 'boolean' | 'textarea' | 'select' | 'email' | 'password';
  optional?: boolean;
  ref?: string;
  options?: string[];
};
export type Resource = {
  title: string;
  description: string;
  create: string;
  id: string;
  groups: [string, Field[]][];
  columns: string[];
  admin?: boolean;
  label: string[];
  search?: string;
};

const names: Field[] = [
  { name: 'Nombres', label: 'Nombres' },
  { name: 'ApellidoPaterno', label: 'Apellido paterno' },
  { name: 'ApellidoMaterno', label: 'Apellido materno' },
];
const number = (name: string, label: string, optional = false): Field => ({ name, label, kind: 'number', optional });
export const reference = (name: string, label: string, ref: string, optional = false): Field => ({ ...number(name, label, optional), ref });

export const resources: Record<string, Resource> = {
  libros: {
    title: 'Gestión bibliográfica', description: 'Organiza títulos, autores y ejemplares del acervo universitario.',
    create: 'Registrar libro', id: 'LibroID', label: ['Titulo'], columns: ['Titulo', 'ISBN', 'Edicion', 'AnioImpresion'],
    search: 'Título, ISBN o autor',
    groups: [
      ['Identificación y contenido', [
        { name: 'Titulo', label: 'Título' }, { name: 'ISBN', label: 'ISBN', optional: true },
        { name: 'Edicion', label: 'Edición' }, number('AnioImpresion', 'Año de impresión'),
        number('NumPaginas', 'Número de páginas'), { name: 'EsTraduccion', label: 'Traducción', kind: 'boolean' },
      ]],
      ['Clasificación y publicación', [
        { name: 'ClasificacionDewey', label: 'Clasificación Dewey' }, number('NumEstanteria', 'Estantería'),
        reference('CategoriaID', 'Categoría', 'categorias'), reference('EditorialID', 'Editorial', 'editoriales'),
        reference('CiudadID', 'Ciudad', 'ciudades'),
      ]],
    ],
  },
  autores: {
    title: 'Autores', description: 'Administra el directorio de autores y sus vínculos bibliográficos.',
    create: 'Registrar autor', id: 'AutorId', label: ['Nombres', 'ApellidoPaterno', 'ApellidoMaterno'],
    columns: ['Nombres', 'ApellidoPaterno', 'ApellidoMaterno'], groups: [['Identidad', names]],
  },
  ejemplares: {
    title: 'Ejemplares', description: 'Controla el inventario y la disponibilidad física.', create: 'Registrar ejemplar',
    id: 'EjemplarID', label: ['CodigoEjemplar'], columns: ['CodigoEjemplar', 'LibroID', 'Estado', 'TipoAdquisicion'],
    search: 'Código de ejemplar, ISBN o título',
    groups: [['Inventario', [
      reference('LibroID', 'Libro', 'libros'), { name: 'CodigoEjemplar', label: 'Código de ejemplar' },
      { name: 'Estado', label: 'Estado', kind: 'select', options: ['Disponible', 'Baja'] },
      { name: 'TipoAdquisicion', label: 'Tipo de adquisición' },
    ]]],
  },
  lectores: {
    title: 'Directorio de lectores', description: 'Consulta y administra los lectores de la biblioteca.',
    create: 'Registrar lector', id: 'UsuarioID', label: ['Nombres', 'ApellidoPaterno', 'ApellidoMaterno'],
    columns: ['CodigoUniversitario', 'Nombres', 'ApellidoPaterno', 'EscuelaID', 'Estado'],
    search: 'Nombre, DNI o código universitario', admin: true,
    groups: [
      ['Identidad', [...names, { name: 'DNI', label: 'DNI' }]],
      ['Información académica y contacto', [
        reference('TipoUsuarioID', 'Tipo de lector', 'tipos-usuario'),
        reference('EscuelaID', 'Escuela profesional', 'escuelas', true),
        { name: 'CodigoUniversitario', label: 'Código universitario', optional: true },
        { name: 'Estado', label: 'Estado', optional: true, kind: 'select', options: ['Activo', 'Restringido', 'Inactivo'] },
        { name: 'Celular', label: 'Celular', optional: true },
        { name: 'Direccion', label: 'Dirección', optional: true },
      ]],
    ],
  },
  personal: {
    title: 'Personal', description: 'Administra el personal bibliotecario.', create: 'Registrar personal', admin: true,
    id: 'PersonalID', label: ['Nombres', 'ApellidoPaterno'], columns: ['Nombres', 'ApellidoPaterno', 'AreaTrabajo', 'Turno', 'EstadoPer'],
    groups: [['Identidad', names], ['Datos laborales', [
      { name: 'AreaTrabajo', label: 'Área de trabajo' }, { name: 'Turno', label: 'Turno' },
      { name: 'EstadoPer', label: 'Estado del personal', kind: 'select', options: ['Activo', 'Inactivo'] },
    ]]],
  },
  facultades: {
    title: 'Facultades', description: 'Gestiona las unidades de la estructura académica.', create: 'Registrar facultad', admin: true,
    id: 'FacultadId', label: ['Nombre'], columns: ['Nombre', 'AcronimoFacultad'],
    groups: [['Datos académicos', [{ name: 'Nombre', label: 'Nombre' }, { name: 'AcronimoFacultad', label: 'Acrónimo' }]]],
  },
  escuelas: {
    title: 'Escuelas profesionales', description: 'Relaciona las escuelas con las facultades correspondientes.',
    create: 'Registrar escuela', id: 'EscuelaID', label: ['Nombre'], columns: ['Nombre', 'AcronimoEscuela', 'FacultadID'], admin: true,
    groups: [['Datos académicos', [{ name: 'Nombre', label: 'Nombre' }, { name: 'AcronimoEscuela', label: 'Acrónimo' }, reference('FacultadID', 'Facultad', 'facultades')]]],
  },
  semestres: {
    title: 'Semestres académicos', description: 'Organiza los periodos de actividad universitaria.',
    create: 'Configurar semestre', id: 'SemestreID', label: ['Codigo'], columns: ['Codigo', 'FechaInicio', 'FechaFin', 'EstaCancelado'], admin: true,
    groups: [['Periodo académico', [
      { name: 'Codigo', label: 'Código' }, { name: 'FechaInicio', label: 'Fecha de inicio', kind: 'date' },
      { name: 'FechaFin', label: 'Fecha de fin', kind: 'date' }, { name: 'EstaCancelado', label: 'Está cancelado', kind: 'boolean' },
    ]]],
  },
  editoriales: {
    title: 'Editoriales', description: 'Gestiona los datos editoriales del catálogo.', create: 'Registrar editorial',
    id: 'EditorialID', label: ['NombreEditorial'], columns: ['NombreEditorial'],
    groups: [['Datos editoriales', [{ name: 'NombreEditorial', label: 'Nombre de la editorial' }]]],
  },
  ciudades: {
    title: 'Ciudades', description: 'Gestiona los lugares de publicación.', create: 'Registrar ciudad',
    id: 'CiudadID', label: ['NombreCiudad'], columns: ['NombreCiudad'],
    groups: [['Datos de publicación', [{ name: 'NombreCiudad', label: 'Nombre de la ciudad' }]]],
  },
  categorias: {
    title: 'Categorías', description: 'Gestiona la clasificación del catálogo.', create: 'Registrar categoría',
    id: 'CategoriaID', label: ['NombreCategoria'], columns: ['NombreCategoria'],
    groups: [['Clasificación', [{ name: 'NombreCategoria', label: 'Nombre de la categoría' }]]],
  },
  'tipos-prestamo': {
    title: 'Tipos de préstamo', description: 'Configura las modalidades y tiempos de circulación.', create: 'Configurar tipo de préstamo',
    id: 'TipoPrestamoID', label: ['Nombre'], columns: ['Nombre', 'DuracionHoras'], admin: true,
    groups: [['Reglas de circulación', [{ name: 'Nombre', label: 'Nombre' }, number('DuracionHoras', 'Duración en horas', true)]]],
  },
  'tipos-sancion': {
    title: 'Tipos de sanción', description: 'Configura las reglas de incidencias.', create: 'Configurar tipo de sanción',
    id: 'TipoSancionID', label: ['Nombre'], columns: ['Nombre', 'Descripcion', 'MontoSancion'], admin: true,
    groups: [['Reglas de incidencias', [
      { name: 'Nombre', label: 'Nombre' }, { name: 'Descripcion', label: 'Descripción', kind: 'textarea' },
      { name: 'MontoSancion', label: 'Monto de sanción (S/)', kind: 'decimal' },
    ]]],
  },
  'tipos-usuario': {
    title: 'Tipos de usuario', description: 'Configura las categorías de lectores.', create: 'Configurar tipo de usuario',
    id: 'TipoUsuarioID', label: ['NombreTipo'], columns: ['NombreTipo'], admin: true,
    groups: [['Tipo de lector', [{ name: 'NombreTipo', label: 'Nombre del tipo' }]]],
  },
  carnets: {
    title: 'Carnets', description: 'Consulta los carnets de la biblioteca.', create: 'Registrar carnet',
    id: 'CarnetID', label: ['CodigoCarnet'], columns: ['CodigoCarnet', 'UsuarioID', 'Estado'],
    groups: [['Carnet', [
      reference('UsuarioID', 'Lector', 'lectores'), { name: 'CodigoCarnet', label: 'Código de carnet' },
      { name: 'Estado', label: 'Estado' },
    ]]],
  },
  'emisiones-carnet': {
    title: 'Emisiones de carnet', description: 'Registra las emisiones de carnets existentes.', create: 'Emitir carnet',
    id: 'EmisionCarnetID', label: ['TipoEmision'], columns: ['CarnetID', 'FechaEmision', 'TipoEmision', 'Estado'],
    groups: [['Emisión', [
      reference('CarnetID', 'Carnet', 'carnets'), { name: 'FechaEmision', label: 'Fecha de emisión', kind: 'date' },
      { name: 'TipoEmision', label: 'Tipo de emisión' }, { name: 'Motivo', label: 'Motivo' },
      { name: 'NumeroVoucher', label: 'Número de voucher' }, { name: 'Estado', label: 'Emitido', kind: 'boolean' },
    ]]],
  },
  hemeroteca: {
    title: 'Hemeroteca', description: 'Organiza publicaciones periódicas y consultas de lectores.',
    create: 'Registrar documento de hemeroteca', id: 'DocumentoID', label: ['Titulo'], columns: ['Codigo', 'Titulo', 'TipoDocumento', 'Estado'],
    groups: [['Documento', [
      { name: 'Codigo', label: 'Código', optional: true }, { name: 'Titulo', label: 'Título' },
      { name: 'TipoDocumento', label: 'Tipo de documento' }, { name: 'Estado', label: 'Estado' },
    ]]],
  },
  consultas: {
    title: 'Consultas de hemeroteca', description: 'Consulta el registro de atención a lectores.',
    create: 'Registrar consulta de hemeroteca', id: 'ConsultaID', label: ['Fecha'], columns: ['DocumentoID', 'UsuarioID', 'PersonalID', 'Fecha'],
    groups: [['Consulta', [
      reference('DocumentoID', 'Documento', 'hemeroteca'), reference('UsuarioID', 'Lector', 'lectores'),
      number('PersonalID', 'Operador'),
      { name: 'Fecha', label: 'Fecha y hora', kind: 'datetime-local' },
    ]]],
  },
};

export const groups = {
  bibliografia: [['libros', 'Títulos'], ['autores', 'Autores'], ['ejemplares', 'Ejemplares'], ['editoriales', 'Editoriales'], ['ciudades', 'Ciudades'], ['categorias', 'Categorías']],
  academica: [['facultades', 'Facultades'], ['escuelas', 'Escuelas'], ['semestres', 'Semestres']],
  configuracion: [['tipos-prestamo', 'Tipos de préstamo'], ['tipos-sancion', 'Tipos de sanción'], ['tipos-usuario', 'Tipos de usuario']],
  hemeroteca: [['hemeroteca', 'Publicaciones'], ['consultas', 'Consultas']],
  carnets: [['carnets', 'Carnets'], ['emisiones-carnet', 'Emisiones']],
};

export function resourceLabel(resource: Resource, field: string) {
  return resource.groups.flatMap(([, fields]) => fields).find((entry) => entry.name === field)?.label ?? field;
}
