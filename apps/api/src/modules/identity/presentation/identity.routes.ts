import { createRoute } from "@hono/zod-openapi";
import {
  ChangePasswordBodySchema,
  CreatedUserSchema,
  CreateUserBodySchema,
  CredentialSchema,
  ListUsersQuerySchema,
  MeSchema,
  UpdateUserBodySchema,
  UserListSchema,
  UserSchema,
} from "@zynex/contracts";
import type { AuthGuards } from "../../../presentation/http/auth-guards";
import { createRouter } from "../../../presentation/http/create-router";
import { IdParams, jsonBody, jsonResponse } from "../../../presentation/http/openapi-helpers";
import type { ChangeOwnPasswordUseCase } from "../application/change-own-password.use-case";
import type { CreateUserUseCase } from "../application/create-user.use-case";
import type { GetMeUseCase } from "../application/get-me.use-case";
import type { ListUsersUseCase } from "../application/list-users.use-case";
import type { ResetUserPasswordUseCase } from "../application/reset-user-password.use-case";
import type { UpdateUserUseCase } from "../application/update-user.use-case";

interface IdentityRoutesDeps {
  guards: AuthGuards;
  getMe: GetMeUseCase;
  changeOwnPassword: ChangeOwnPasswordUseCase;
  listUsers: ListUsersUseCase;
  createUser: CreateUserUseCase;
  updateUser: UpdateUserUseCase;
  resetUserPassword: ResetUserPasswordUseCase;
}

export function createIdentityRoutes(d: IdentityRoutesDeps) {
  const pending = d.guards.authenticate({ allowPendingPasswordChange: true });
  const admin = d.guards.requireRoles("institution_admin");

  return createRouter()
    .openapi(
      createRoute({
        method: "get",
        path: "/me",
        tags: ["Identidad"],
        summary: "Usuario de la sesión actual",
        middleware: [pending] as const,
        responses: { 200: jsonResponse(MeSchema, "Usuario actual") },
      }),
      async (c) => c.json(await d.getMe.execute(c.get("actor")), 200),
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/me/password",
        tags: ["Identidad"],
        summary: "Cambiar la propia contraseña",
        middleware: [pending] as const,
        request: { body: jsonBody(ChangePasswordBodySchema) },
        responses: { 204: { description: "Contraseña actualizada" } },
      }),
      async (c) => {
        const { currentPassword, newPassword } = c.req.valid("json");
        const currentSessionId = c.get("sessionId");
        await d.changeOwnPassword.execute(c.get("actor"), { currentPassword, newPassword, currentSessionId });
        return c.body(null, 204);
      },
    )
    .openapi(
      createRoute({
        method: "get",
        path: "/users",
        tags: ["Administración"],
        summary: "Usuarios de la escuela",
        middleware: [admin] as const,
        request: { query: ListUsersQuerySchema },
        responses: { 200: jsonResponse(UserListSchema, "Lista de usuarios") },
      }),
      async (c) => {
        const { role, q, status, page, pageSize } = c.req.valid("query");
        const active = status === undefined ? undefined : status === "active";
        return c.json(await d.listUsers.execute(c.get("actor"), { role, q, active }, { page, pageSize }), 200);
      },
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/users",
        tags: ["Administración"],
        summary: "Dar de alta un usuario (devuelve su contraseña temporal una sola vez)",
        middleware: [admin] as const,
        request: { body: jsonBody(CreateUserBodySchema) },
        responses: { 201: jsonResponse(CreatedUserSchema, "Usuario creado") },
      }),
      async (c) => c.json(await d.createUser.execute(c.get("actor"), c.req.valid("json")), 201),
    )
    .openapi(
      createRoute({
        method: "patch",
        path: "/users/{id}",
        tags: ["Administración"],
        summary: "Cambiar nombre, rol o estado de un usuario",
        middleware: [admin] as const,
        request: {
          params: IdParams,
          body: jsonBody(UpdateUserBodySchema),
        },
        responses: { 200: jsonResponse(UserSchema, "Usuario actualizado") },
      }),
      async (c) =>
        c.json(await d.updateUser.execute(c.get("actor"), c.req.valid("param").id, c.req.valid("json")), 200),
    )
    .openapi(
      createRoute({
        method: "post",
        path: "/users/{id}/reset-password",
        tags: ["Administración"],
        summary: "Restablecer contraseña (devuelve una temporal una sola vez)",
        middleware: [admin] as const,
        request: { params: IdParams },
        responses: { 200: jsonResponse(CredentialSchema, "Contraseña temporal") },
      }),
      async (c) => c.json(await d.resetUserPassword.execute(c.get("actor"), c.req.valid("param").id), 200),
    );
}
