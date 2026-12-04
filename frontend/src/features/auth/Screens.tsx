import { useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import panel from '../../assets/figma/panel-institucional.svg';
import { auth, homeFor } from '../../services/auth';
import './auth.css';

function AccessLayout({ children }: { children: ReactNode }) {
  return (
    <main className="access">
      <section className="access__form">
        <Link className="access__wordmark" to="/"><strong>BIBLIOTECA</strong> / UNPRG</Link>
        <div className="access__content">{children}</div>
        <footer>© UNPRG · Mesa de ayuda bibliotecaria</footer>
      </section>
      <img
        className="access__art"
        src={panel}
        width={612}
        height={760}
        alt="Universidad Nacional Pedro Ruiz Gallo. El conocimiento abre horizontes. Una biblioteca conectada contigo."
      />
    </main>
  );
}

function Heading({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return (
    <header className="access__heading">
      <p>{eyebrow}</p>
      <h1>{title}</h1>
      <span>{description}</span>
    </header>
  );
}

function Field({ label, ...attributes }: InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return <label className="access__field">{label}<input required {...attributes} /></label>;
}

function Form({ children, label, submit }: {
  children: ReactNode;
  label: string;
  submit: (data: FormData) => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError('');
    try {
      await submit(new FormData(event.currentTarget));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'La solicitud no se pudo completar.');
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="access__fields" aria-busy={pending}>
      {children}
      {error && <p className="access__error" role="alert">{error}</p>}
      <button type="submit" className="access__button" disabled={pending}>{pending ? 'Procesando…' : label}</button>
    </form>
  );
}

const emailField = <Field label="Correo institucional" name="email" type="email" placeholder="usuario@unprg.edu.pe" autoComplete="username" maxLength={254} />;
const value = (data: FormData, name: string) => String(data.get(name) ?? '');

export function LoginScreen() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [params] = useSearchParams();
  return (
    <AccessLayout>
      <Heading eyebrow="ACCESO INSTITUCIONAL" title="Bienvenido de nuevo" description="Accede a tus servicios bibliotecarios." />
      {params.has('restablecida') && <p role="status">Contraseña actualizada. Ya puedes iniciar sesión.</p>}
      <Form label="Iniciar sesión" submit={async (data) => {
        const account = await auth.login(value(data, 'email').trim(), value(data, 'password'), data.has('recordar'));
        client.clear();
        client.setQueryData(['sesion'], account);
        navigate(homeFor(account.rol), { replace: true });
      }}>
        {emailField}
        <Field label="Contraseña" name="password" type="password" placeholder="••••••••••" autoComplete="current-password" maxLength={128} />
        <div className="access__options">
          <label><input name="recordar" type="checkbox" /> Recordar sesión</label>
          <Link to="/recuperar-contrasena">¿Olvidaste tu contraseña?</Link>
        </div>
      </Form>
      <p className="access__signup">¿Aún no tienes cuenta? <Link to="/crear-cuenta">Crear cuenta</Link></p>
    </AccessLayout>
  );
}

export function MailRequestScreen({ registration = false }: { registration?: boolean }) {
  const [message, setMessage] = useState('');
  return (
    <AccessLayout>
      <Heading
        eyebrow={registration ? 'REGISTRO / 1 DE 3' : 'RECUPERACIÓN / 1 DE 3'}
        title={registration ? 'Activa tu cuenta' : 'Recupera tu acceso'}
        description={registration ? 'Verifica tus datos académicos.' : 'Te enviaremos un enlace a tu correo.'}
      />
      <Form label={registration ? 'Continuar' : 'Enviar enlace'} submit={async (data) => {
        setMessage('');
        const email = value(data, 'email').trim();
        const result = registration
          ? await auth.activar(email, value(data, 'codigo').trim(), value(data, 'dni').trim())
          : await auth.recuperar(email);
        setMessage(result.mensaje);
      }}>
        {registration && <>
          <Field label="Código universitario" name="codigo" placeholder="Código de alumno" maxLength={80} />
          <Field label="DNI" name="dni" placeholder="Número de documento" maxLength={80} />
        </>}
        {emailField}
      </Form>
      {message && <p role="status">{message}</p>}
      <Link to="/">{registration ? 'Ya tengo cuenta · Iniciar sesión' : 'Volver a iniciar sesión'}</Link>
    </AccessLayout>
  );
}

export function PasswordScreen({ registration = false }: { registration?: boolean }) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token');
  if (!token) {
    return (
      <AccessLayout>
        <Heading
          eyebrow={registration ? 'REGISTRO / 2 DE 3' : 'RECUPERACIÓN / 2 DE 3'}
          title="Verifica tu correo"
          description="Abre el enlace que recibiste en tu correo para continuar."
        />
        <Link to={registration ? '/crear-cuenta' : '/recuperar-contrasena'}>Solicitar otro enlace</Link>
      </AccessLayout>
    );
  }
  return (
    <AccessLayout>
      <Heading
        eyebrow={registration ? 'REGISTRO / 3 DE 3' : 'RECUPERACIÓN / 3 DE 3'}
        title={registration ? 'Protege tu cuenta' : 'Nueva contraseña'}
        description={registration ? 'Crea tus credenciales personales.' : 'Crea una contraseña segura para tu cuenta.'}
      />
      <Form label={registration ? 'Crear cuenta' : 'Guardar contraseña'} submit={async (data) => {
        const password = value(data, 'password');
        if (password !== value(data, 'confirmacion')) throw new Error('Las contraseñas deben coincidir.');
        if (registration) await auth.verificar(token, password);
        else await auth.restablecer(token, password);
        navigate(registration ? '/cuenta-activada' : '/?restablecida=1', { replace: true });
      }}>
        <Field label={registration ? 'Contraseña' : 'Nueva contraseña'} name="password" type="password" placeholder="••••••••••" autoComplete="new-password" minLength={12} maxLength={128} />
        <Field label="Confirmar contraseña" name="confirmacion" type="password" placeholder="••••••••••" autoComplete="new-password" minLength={12} maxLength={128} />
        <p className="access__hint">Usa al menos 12 caracteres.</p>
      </Form>
      <Link to="/">Cancelar</Link>
    </AccessLayout>
  );
}

export function ActivatedScreen() {
  return (
    <AccessLayout>
      <Heading eyebrow="REGISTRO COMPLETADO" title="¡Cuenta activada!" description="Ya puedes ingresar a la Biblioteca Central." />
      <Link className="access__button" to="/">Iniciar sesión</Link>
    </AccessLayout>
  );
}

export function ChangePasswordScreen() {
  const client = useQueryClient();
  const navigate = useNavigate();
  return (
    <section className="catalog-card">
      <h2>Cambiar contraseña</h2>
      <p>Al guardar, tendrás que iniciar sesión con tu nueva contraseña.</p>
      <Form label="Guardar contraseña" submit={async (data) => {
        const password = value(data, 'nueva');
        if (password !== value(data, 'confirmacion')) throw new Error('Las contraseñas deben coincidir.');
        await auth.cambiarContrasena(value(data, 'actual'), password);
        client.clear();
        navigate('/?restablecida=1', { replace: true });
      }}>
        <Field label="Contraseña actual" name="actual" type="password" autoComplete="current-password" maxLength={128} />
        <Field label="Nueva contraseña" name="nueva" type="password" autoComplete="new-password" minLength={12} maxLength={128} />
        <Field label="Confirmar nueva contraseña" name="confirmacion" type="password" autoComplete="new-password" minLength={12} maxLength={128} />
      </Form>
    </section>
  );
}
