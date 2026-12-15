import type { Role } from "../../../../shared/kernel/actor";

export interface SessionInfo {
  sessionId: string;
  userId: string;
  institutionId: string;
  role: Role;
  active: boolean;
  mustChangePassword: boolean;
}

/** Lee la sesión a partir de las cabeceras de la petición (cookie HttpOnly). */
export interface SessionReader {
  read(headers: Headers): Promise<SessionInfo | null>;
}
