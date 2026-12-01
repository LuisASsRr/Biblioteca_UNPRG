import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import Papa from 'papaparse';
import { readSheet } from 'read-excel-file/browser';
import { request } from '../../services/api';
import { AcademicTabs, saveFile } from './Admin';
import { FieldInput, Heading, Table } from './Forms';
import { reference, type Row } from './resources';

const required = ['email', 'Nombres', 'ApellidoPaterno', 'ApellidoMaterno', 'DNI', 'CodigoUniversitario'] as const;
const optional = ['Celular', 'Direccion'] as const;
type Admission = { email: string; datos: Row };

async function parseFile(file: File) {
  if (file.size > 2 * 1024 * 1024) throw new Error('El archivo debe pesar como máximo 2 MB.');
  if (/\.xlsx$/i.test(file.name)) return readSheet(file, 1);
  if (!/\.csv$/i.test(file.name)) throw new Error('Selecciona un archivo CSV o Excel (.xlsx).');
  const parsed = Papa.parse<string[]>(await file.text(), { skipEmptyLines: 'greedy' });
  if (parsed.errors.length) throw new Error(`Revisa el formato CSV cerca de la fila ${(parsed.errors[0]?.row ?? 0) + 1}.`);
  return parsed.data;
}

async function validateFile(file: File) {
  const [header, ...source] = await parseFile(file);
  const columns = (header ?? []).map((name) => String(name ?? '').replace(/^\uFEFF/, '').trim());
  const index = new Map(columns.map((name, position) => [name, position]));
  if (index.size !== columns.length) throw new Error('La cabecera contiene columnas repetidas.');
  const missing = required.filter((name) => !index.has(name));
  if (missing.length) throw new Error(`Faltan columnas obligatorias: ${missing.join(', ')}.`);
  const entries = source.map((row, position) => ({ row, position })).filter(({ row }) => row.some((value) => value != null && String(value).trim() !== ''));
  if (!entries.length || entries.length > 500) throw new Error('El lote debe contener entre 1 y 500 alumnos.');
  const unique = { email: new Set<string>(), DNI: new Set<string>(), CodigoUniversitario: new Set<string>() };
  return entries.map(({ row, position }) => {
    const at = (name: string) => String(row[index.get(name) ?? -1] ?? '').trim();
    for (const key of required) if (!at(key)) throw new Error(`Falta ${key} en la fila ${position + 2}.`);
    const email = at('email').toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error(`Correo inválido en la fila ${position + 2}.`);
    for (const key of ['email', 'DNI', 'CodigoUniversitario'] as const) {
      const identifier = at(key).toLowerCase();
      if (unique[key].has(identifier)) throw new Error(`El campo ${key} está repetido en la fila ${position + 2}.`);
      unique[key].add(identifier);
    }
    return {
      email,
      datos: Object.fromEntries([...required.filter((key) => key !== 'email'), ...optional].map((key) => [key, at(key) || null])),
    };
  });
}

const period = reference('semestre', 'Semestre académico', 'semestres');
const readerType = reference('tipo', 'Tipo de lector', 'tipos-usuario');
const school = reference('escuela', 'Escuela profesional', 'escuelas', true);

export default function StudentsImport() {
  const client = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Admission[]>([]);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const write = useMutation({
    mutationFn: ({ term, type, campus }: { term: number; type: number; campus: number | null }) => request<{ importados: number }>(
      '/administracion/alumnos/importar', {
        method: 'POST', body: JSON.stringify({
          semestre_id: term,
          alumnos: preview.map(({ email, datos }) => ({ email, datos: { ...datos, TipoUsuarioID: type, EscuelaID: campus, Estado: 'Activo' } })),
        }),
      },
    ),
    onSuccess: async () => {
      setPreview([]);
      setFile(null);
      await Promise.all([['gestion', 'lectores'], ['opciones', 'lectores'], ['resumen-operativo']].map((queryKey) => client.invalidateQueries({ queryKey })));
    },
  });
  async function validate() {
    if (!file) return;
    setError(''); setChecking(true); write.reset(); setPreview([]);
    try { setPreview(await validateFile(file)); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'No se pudo leer el archivo.'); }
    finally { setChecking(false); }
  }
  return <>
    <Heading title="Importar alumnos matriculados" description="Incorpora lectores a partir de archivos académicos institucionales." />
    <AcademicTabs current="/administracion/importar" />
    <form className="ops-form" onSubmit={(event) => {
      event.preventDefault();
      if (!preview.length) return;
      const form = new FormData(event.currentTarget);
      const campus = form.get('escuela');
      write.mutate({ term: Number(form.get('semestre')), type: Number(form.get('tipo')), campus: campus ? Number(campus) : null });
    }}>
      <section className="catalog-card"><h2>1. Selecciona el periodo</h2>
        <div className="ops-fields"><FieldInput field={period} /><FieldInput field={readerType} /><FieldInput field={school} /></div>
      </section>
      <section className="catalog-card"><h2>2. Adjunta el archivo</h2>
        <p>Usa CSV UTF-8 o Excel. En Excel, guarda el DNI y el código universitario como texto para conservar los ceros iniciales.</p>
        <div className="ops-file">
          <label>Archivo de alumnos <input type="file" accept=".csv,.xlsx" disabled={checking || write.isPending}
            onChange={(event) => { setFile(event.target.files?.[0] ?? null); setPreview([]); setError(''); write.reset(); }} /></label>
          {file && <strong>{file.name}</strong>}
        </div>
        <div className="ops-actions">
          <button type="button" className="catalog-button catalog-button--soft" onClick={() => saveFile(
            new Blob([[...required, ...optional].join(',') + '\r\n'], { type: 'text/csv;charset=utf-8' }), 'plantilla-alumnos.csv',
          )}>Descargar plantilla</button>
          <button type="button" className="catalog-button" disabled={!file || checking || write.isPending} onClick={() => void validate()}>
            {checking ? 'Validando…' : 'Validar registros'}</button>
        </div>
      </section>
      {(error || write.error) && <p role="alert">{error || write.error?.message}</p>}
      {write.data && <p role="status">Importación completada. Se registraron {write.data.importados} alumnos.</p>}
      {preview.length > 0 && <section className="catalog-card"><h2>3. Revisa el lote</h2>
        <p>Se validaron {preview.length} registros. Se muestran los primeros 10.</p>
        <Table rowId="email" rows={preview.slice(0, 10).map((item) => ({ email: item.email, ...item.datos }))}
          columns={[{ key: 'CodigoUniversitario', title: 'Código' }, { key: 'Nombres', title: 'Nombres' }, { key: 'ApellidoPaterno', title: 'Apellido paterno' }, { key: 'email', title: 'Correo' }]} />
        <button className="catalog-button" disabled={write.isPending}>{write.isPending ? 'Importando…' : `Importar ${preview.length} alumnos`}</button>
      </section>}
    </form>
  </>;
}
