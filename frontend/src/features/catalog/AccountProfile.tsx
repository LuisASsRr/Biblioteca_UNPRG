import { ChangePasswordScreen } from '../auth/Screens';
import { PageTitle } from './Catalog';
import { ReaderProfile } from './Reader';
import { useAccount } from './Shell';

export function AccountProfile() {
  const account = useAccount();

  return <>
    <PageTitle title="Mi perfil" description="Consulta tu cuenta y actualiza tu contraseña." />
    {account.rol === 'alumno' ? <ReaderProfile /> : (
      <section className="catalog-card reader-profile__data">
        <h2>Información de la cuenta</h2>
        <div className="reader-profile__fields">
          <label>Correo<input readOnly value={account.email} /></label>
          <label>Rol<input readOnly value={account.rol === 'administrador' ? 'Administrador' : 'Personal bibliotecario'} /></label>
        </div>
      </section>
    )}
    <ChangePasswordScreen />
  </>;
}
