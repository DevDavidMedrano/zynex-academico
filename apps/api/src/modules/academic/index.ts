// API pública del módulo académico (tipos de dominio y aplicación).
export type { CourseView } from "./application/ports/academic.repository.port";
export type { DirectoryUser, ProvisionedCredential, UserDirectory } from "./application/ports/user-directory.port";
export { type Course, canViewCourse, canViewRoster } from "./domain/course";
