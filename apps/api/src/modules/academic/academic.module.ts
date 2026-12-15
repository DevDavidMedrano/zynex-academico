import type { DbContext } from "../../infrastructure/db/db-context";
import type { AuthGuards } from "../../presentation/http/auth-guards";
import type { AuditTrail } from "../../shared/kernel/audit-trail";
import type { IdGenerator } from "../../shared/kernel/id-generator";
import { ChangeCourseTeacherUseCase } from "./application/change-course-teacher.use-case";
import { CreateCourseUseCase } from "./application/create-course.use-case";
import { DeleteCatalogItemUseCase } from "./application/delete-catalog-item.use-case";
import { DeleteCourseUseCase } from "./application/delete-course.use-case";
import { EnrollStudentsUseCase } from "./application/enroll-students.use-case";
import { GetCourseDetailUseCase } from "./application/get-course-detail.use-case";
import { ImportRosterUseCase } from "./application/import-roster.use-case";
import { ListCatalogUseCase } from "./application/list-catalog.use-case";
import { ListCoursesUseCase } from "./application/list-courses.use-case";
import type { UserDirectory } from "./application/ports/user-directory.port";
import { SaveCatalogItemUseCase } from "./application/save-catalog-item.use-case";
import { UnenrollStudentUseCase } from "./application/unenroll-student.use-case";
import { DrizzleCatalogRepository } from "./infrastructure/drizzle-catalog.repository";
import { DrizzleCourseRepository } from "./infrastructure/drizzle-course.repository";
import { createAcademicRoutes } from "./presentation/academic.routes";

export interface AcademicModuleDeps {
  dbContext: DbContext;
  guards: AuthGuards;
  audit: AuditTrail;
  ids: IdGenerator;
  directory: UserDirectory;
}

/** Grupos, materias, clases (materia × grupo × docente), inscripciones e importación. */
export function createAcademicModule({ dbContext, guards, audit, ids, directory }: AcademicModuleDeps) {
  const catalog = new DrizzleCatalogRepository(dbContext);
  const courses = new DrizzleCourseRepository(dbContext);
  const deps = { catalog, courses, directory, uow: dbContext.uow, audit, ids };
  const saveCatalog = new SaveCatalogItemUseCase(deps);
  const createCourse = new CreateCourseUseCase(deps);

  const router = createAcademicRoutes({
    guards,
    listCatalog: new ListCatalogUseCase(catalog),
    saveCatalog,
    deleteCatalog: new DeleteCatalogItemUseCase(deps),
    listCourses: new ListCoursesUseCase(courses),
    getCourse: new GetCourseDetailUseCase(deps),
    createCourse,
    changeTeacher: new ChangeCourseTeacherUseCase(deps),
    deleteCourse: new DeleteCourseUseCase(deps),
    enroll: new EnrollStudentsUseCase(deps),
    unenroll: new UnenrollStudentUseCase(deps),
    importRoster: new ImportRosterUseCase(deps, saveCatalog, createCourse),
  });
  return {
    router,
    /** Lecturas para otros módulos (actividades y entregas). La institución siempre es la de la sesión. */
    api: {
      courseViews: (
        institutionId: string,
        filter: { teacherId?: string; studentId?: string; courseIds?: readonly string[] },
      ) => courses.listViews(institutionId, filter),
      enrolledStudentIds: (institutionId: string, courseId: string) =>
        courses.listEnrolledStudentIds(institutionId, courseId),
      isEnrolled: (institutionId: string, courseId: string, studentId: string) =>
        courses.isEnrolled(institutionId, courseId, studentId),
    },
  };
}
