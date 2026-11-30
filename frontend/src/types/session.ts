// Una sesión abierta (GET /api/sesiones y /api/sesiones/usuario/:userId). Sin token: se identifica por id (DF37).
// browser / os / deviceType salen del User-Agent en el backend; si no lo reconoce, vienen en null.
export type DeviceType = "desktop" | "mobile" | "tablet";

export interface Session {
  id: string;
  // true = la sesión con la que se está mirando (solo en las propias)
  current: boolean;
  browser: string | null;
  os: string | null;
  deviceType: DeviceType | null;
  userAgent: string | null;
  // Puede faltar: detrás de los proxies de Render no siempre se sabe.
  ipAddress: string | null;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
}

// DELETE /api/sesiones/otras y DELETE /api/sesiones/usuario/:userId
export interface RevokeSummary {
  revoked: number;
}
