// API pública del módulo de identidad (tipos de dominio y aplicación; nunca infraestructura ni rutas).
export type { CreateUserInput } from "./application/create-user.use-case";
export type { AssignableRole, Credential } from "./application/user-admin.types";
export { normalizeUsername, type UserAccount } from "./domain/user-account";
