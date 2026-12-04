import { request } from './api';

export type Rol = 'administrador' | 'bibliotecario' | 'alumno';
export function homeFor(role: Rol) {
  return role === 'alumno' ? '/inicio' : '/resumen';
}
export type Cuenta = {
  id: number;
  email: string;
  rol: Rol;
  usuario_id: number | null;
  personal_id: number | null;
};

const post = <T>(path: string, data?: object) =>
  request<T>(`/auth${path}`, { method: 'POST', body: data && JSON.stringify(data) });

export const auth = {
  sesion: () => request<Cuenta>('/auth/sesion'),
  login: (email: string, password: string, recordar: boolean) => post<Cuenta>('/login', { email, password, recordar }),
  logout: () => post<void>('/logout'),
  cambiarContrasena: (password_actual: string, password_nueva: string) =>
    post<void>('/cambiar-contrasena', { password_actual, password_nueva }),
  activar: (email: string, codigo: string, dni: string) => post<{ mensaje: string }>('/activar', { email, codigo, dni }),
  verificar: (token: string, password: string) => post<void>('/verificar', { token, password }),
  recuperar: (email: string) => post<{ mensaje: string }>('/recuperar', { email }),
  restablecer: (token: string, password: string) => post<void>('/restablecer', { token, password }),
};
