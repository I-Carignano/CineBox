// Ruta pública "/privacidad": qué datos guardamos, para qué, que no se comparten y cómo pedir la baja.
// Es una app de práctica de un trabajo universitario, así que el texto es corto y directo.
import { Link } from "react-router";

// Contacto para pedir la baja de la cuenta.
const CONTACT_EMAIL = "nachocarignano@gmail.com";

export const Privacy = () => {
  return (
    <article className="mx-auto max-w-2xl rounded-xl border border-border bg-surface p-6 shadow-sm">
      <h1 className="text-2xl font-semibold">Política de privacidad</h1>
      <p className="mt-2 text-sm text-muted">
        CineBox es un proyecto personal. Esta página explica qué datos guarda y cómo se usan.
      </p>

      <h2 className="mt-6 text-lg font-semibold">Qué datos guardamos</h2>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-text">
        <li>Tu email.</li>
        <li>Tu nombre y apellido.</li>
        <li>Tu nombre de usuario.</li>
        <li>
          Tu contraseña, solo si te registrás con email: se guarda cifrada, nunca en texto plano.
        </li>
        <li>
          Si entrás con GitHub o Google, recibimos de ese proveedor tu email y tu nombre. No
          accedemos a nada más de tu cuenta.
        </li>
        <li>Tu foto de perfil, si la subís (o la que viene de GitHub o Google).</li>
        <li>
          Lo que hacés en la app: tus calificaciones, reseñas, películas y series vistas, que te
          gustaron o para ver, y tus listas (públicas y privadas).
        </li>
        <li>
          Tus sesiones abiertas: la fecha, la dirección IP, el navegador y el sistema desde donde
          ingresaste, para poder verlas y cerrarlas.
        </li>
        <li>
          En tu navegador (no en nuestros servidores), el último email con el que ingresaste, para
          dejarlo escrito al cambiar de cuenta. Nunca la contraseña.
        </li>
        <li>
          Las conversaciones con el asistente no se guardan: CineBox no conserva su historial.
        </li>
      </ul>

      <h2 className="mt-6 text-lg font-semibold">Para qué los usamos</h2>
      <p className="mt-2 text-text">
        Para que puedas iniciar sesión, identificarte en la app con tu @usuario y, si lo usás, para
        que el asistente te responda. No usamos tus datos para publicidad.
      </p>

      <h2 className="mt-6 text-lg font-semibold">Con quién los compartimos</h2>
      <p className="mt-2 text-text">
        Tus datos no se venden. La única excepción a no compartirlos con terceros es el asistente
        (ver abajo). Lo único visible para otras personas es tu @usuario (o tu nombre).
      </p>

      <h2 className="mt-6 text-lg font-semibold">El asistente</h2>
      <p className="mt-2 text-text">
        Si usás el Asistente, para responderte se envían a Groq, un proveedor externo de modelos de
        inteligencia artificial:
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5 text-text">
        <li>Lo que escribís y los mensajes anteriores de esa conversación.</li>
        <li>
          Cuando la pregunta lo necesita, tus datos de CineBox: calificaciones, reseñas, películas y
          series para ver y tus listas, también las privadas.
        </li>
      </ul>
      <p className="mt-2 text-text">
        No le enviamos tu email ni tu contraseña. CineBox no guarda las conversaciones: quedan en la
        memoria de la página y se borran al recargarla, al cerrar sesión o con "Nueva conversación".
        El tratamiento que haga Groq se rige por sus propias políticas, así que no escribas datos
        personales en el chat. Si no querés que se procesen, no uses el asistente.
      </p>

      <h2 className="mt-6 text-lg font-semibold">Cómo pedir la baja</h2>
      <p className="mt-2 text-text">
        Si querés que borremos tu cuenta y tus datos, escribí a{" "}
        <a href={`mailto:${CONTACT_EMAIL}`} className="text-gold underline">
          {CONTACT_EMAIL}
        </a>{" "}
        y la eliminamos.
      </p>

      <p className="mt-6 text-sm">
        <Link to="/titulos" className="text-gold underline">
          Volver al catálogo
        </Link>
      </p>
    </article>
  );
};
