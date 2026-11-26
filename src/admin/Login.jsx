import { React } from "../vendor/runtime.js";
import { api } from "../lib/api.js";
export function Login({ onLogin, session }) {
  const [email, setEmail] = React.useState(""),
    [password, setPassword] = React.useState(""),
    [error, setError] = React.useState(""),
    [busy, setBusy] = React.useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      onLogin(
        await api("/auth/login", {
          method: "POST",
          headers: { "X-CSRF-Token": session.csrf },
          body: { email, password },
        }),
      );
      history.replaceState(null, "", "/admin");
    } catch (error) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="admin-card admin-login" onSubmit={submit}>
      <h1>Acceso al club</h1>
      <p>Administración de Cristal Pádel</p>
      <label>
        Email
        <input
          type="email"
          autoComplete="username"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </label>
      <label>
        Contraseña
        <input
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy}>{busy ? "Ingresando…" : "Ingresar"}</button>
      <a href="/">Volver a la web</a>
    </form>
  );
}
