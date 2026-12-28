# Roles y permisos

Todo usuario nuevo recibe el rol `user`, tanto si se registra con email y contraseña como con Google o GitHub. Los roles `admin` y `superadmin` los asigna el seed o un superadmin; un admin puede ascender a un `user` a `admin`.

| | `user` | `admin` | `superadmin` |
|---|---|---|---|
| Ver el catálogo y el detalle | Sí (también sin sesión) | Sí | Sí |
| Crear, editar, destacar y borrar títulos | **No (403)** | Sí, todos | Sí, todos |
| Calificar títulos (la vi, me gusta, puntaje, para ver, reseña) | Sí, las propias (editar y borrar solo las suyas) | Sí | Sí |
| Editar, ocultar, restaurar o borrar calificaciones de otros | **No (403)** | Sí, todas | Sí, todas |
| Armar listas (públicas o privadas) | Sí, las propias (editar y borrar solo las suyas) | Sí | Sí |
| Ver una lista privada ajena | **No (404**, para no revelar que existe) | **No (404)**; en la moderación solo nombre, dueño y cantidad | **No (404)**; ídem |
| Editar listas **públicas** de otros (nombre, títulos, orden) | **No** (403) | Sí | Sí |
| Editar listas **privadas** de otros | **No** (404) | **No (403)**: lo privado es del usuario | **No (403)** |
| Ocultar y restaurar listas **públicas** de otros | **No (403)** | Sí (moderación) | Sí |
| Eliminar definitivamente listas públicas de otros | **No (403)** | Sí | Sí |
| Moderar listas **privadas** de otros | **No (404)** | **No (403)**: lo privado es del usuario | **No (403)** |
| Panel de administración (`/admin`) | No (vuelve al perfil con "No tenés permisos") | Sí | Sí |
| Ver usuarios (`/admin/usuarios`) | No | Sí, sin los superadmin | Sí, todos |
| Dar de baja, reactivar y eliminar usuarios | No | Solo usuarios `user` | Todos, menos él mismo |
| Cambiar roles | No | Solo `user` → `admin` | Todos, menos él mismo |
| Ver y cerrar sus propias sesiones | Sí | Sí | Sí |
| Ver y cerrar sesiones de otros usuarios | No (403) | Solo de usuarios `user` | Todas |

Los permisos se aplican **en el backend** (`requireRole`, el control de acceso del plugin `admin` en `backend/src/lib/permissions.ts` y el hook `backend/src/lib/user-management-guard.ts`); el frontend solo oculta lo que el rol no puede usar.
