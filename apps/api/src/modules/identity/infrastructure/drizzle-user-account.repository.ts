import { randomUUID } from "node:crypto";
import { and, asc, count, eq, ilike, inArray, ne, or, type SQL } from "drizzle-orm";
import type { DbContext } from "../../../infrastructure/db/db-context";
import { accounts, sessions, users } from "../../../infrastructure/db/schema";
import type { Page, UserAccountRepository, UserListFilter } from "../application/ports/user-account.repository.port";
import type { UserAccount } from "../domain/user-account";

type UserRow = typeof users.$inferSelect;

const toAccount = (r: UserRow): UserAccount => ({
  id: r.id,
  institutionId: r.institutionId,
  username: r.username,
  displayUsername: r.displayUsername ?? r.username,
  fullName: r.name,
  role: r.role,
  active: r.active,
  mustChangePassword: r.mustChangePassword,
  createdAt: r.createdAt,
});

/** Escapa comodines de LIKE para que una búsqueda con «%» o «_» no se convierta en un patrón. */
const likeTerm = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** Usuarios y credenciales sobre las tablas compartidas con Better Auth (proveedor `credential`). */
export class DrizzleUserAccountRepository implements UserAccountRepository {
  constructor(private readonly ctx: DbContext) {}

  private get db() {
    return this.ctx.executor();
  }

  async findById(institutionId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(users)
      .where(and(eq(users.institutionId, institutionId), eq(users.id, id)));
    return row ? toAccount(row) : null;
  }

  async findByIds(institutionId: string, ids: readonly string[]) {
    if (ids.length === 0) return [];
    const rows = await this.db
      .select()
      .from(users)
      .where(and(eq(users.institutionId, institutionId), inArray(users.id, [...ids])));
    return rows.map(toAccount);
  }

  async findByUsername(institutionId: string, username: string) {
    const [row] = await this.db
      .select()
      .from(users)
      .where(and(eq(users.institutionId, institutionId), eq(users.username, username)));
    return row ? toAccount(row) : null;
  }

  async usernameExists(username: string) {
    const [row] = await this.db.select({ id: users.id }).from(users).where(eq(users.username, username)).limit(1);
    return row !== undefined;
  }

  async findByUsernames(institutionId: string, usernames: readonly string[]) {
    if (usernames.length === 0) return [];
    const rows = await this.db
      .select()
      .from(users)
      .where(and(eq(users.institutionId, institutionId), inArray(users.username, [...usernames])));
    return rows.map(toAccount);
  }

  async existingUsernames(usernames: readonly string[]) {
    if (usernames.length === 0) return [];
    const rows = await this.db
      .select({ username: users.username })
      .from(users)
      .where(inArray(users.username, [...usernames]));
    return rows.map((r) => r.username);
  }

  async list(institutionId: string, filter: UserListFilter, page: Page) {
    const conditions: SQL[] = [eq(users.institutionId, institutionId), ne(users.role, "platform_admin")];
    if (filter.role) conditions.push(eq(users.role, filter.role));
    if (filter.active !== undefined) conditions.push(eq(users.active, filter.active));
    if (filter.q) {
      const term = likeTerm(filter.q);
      const match = or(ilike(users.name, term), ilike(users.username, term));
      if (match) conditions.push(match);
    }
    const where = and(...conditions);
    const [rows, [totalRow]] = await Promise.all([
      this.db
        .select()
        .from(users)
        .where(where)
        .orderBy(asc(users.name), asc(users.id))
        .limit(page.pageSize)
        .offset((page.page - 1) * page.pageSize),
      this.db.select({ n: count() }).from(users).where(where),
    ]);
    return { items: rows.map(toAccount), total: totalRow?.n ?? 0 };
  }

  async activeIds(institutionId: string, roles: readonly UserAccount["role"][]) {
    if (roles.length === 0) return [];
    const rows = await this.db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.institutionId, institutionId), eq(users.active, true), inArray(users.role, [...roles])));
    return rows.map((r) => r.id);
  }

  async countActiveAdmins(institutionId: string) {
    const [row] = await this.db
      .select({ n: count() })
      .from(users)
      .where(and(eq(users.institutionId, institutionId), eq(users.role, "institution_admin"), eq(users.active, true)));
    return row?.n ?? 0;
  }

  async create(account: UserAccount, email: string, passwordHash: string) {
    await this.db.insert(users).values({
      id: account.id,
      institutionId: account.institutionId,
      name: account.fullName,
      email,
      emailVerified: false,
      username: account.username,
      displayUsername: account.displayUsername,
      role: account.role,
      active: account.active,
      mustChangePassword: account.mustChangePassword,
      createdAt: account.createdAt,
      updatedAt: account.createdAt,
    });
    await this.db.insert(accounts).values({
      id: randomUUID(),
      accountId: account.id,
      providerId: "credential",
      userId: account.id,
      password: passwordHash,
    });
  }

  async update(account: UserAccount) {
    await this.db
      .update(users)
      .set({ name: account.fullName, role: account.role, active: account.active, updatedAt: new Date() })
      .where(and(eq(users.institutionId, account.institutionId), eq(users.id, account.id)));
  }

  async getPasswordHash(userId: string) {
    const [row] = await this.db
      .select({ password: accounts.password })
      .from(accounts)
      .where(and(eq(accounts.userId, userId), eq(accounts.providerId, "credential")));
    return row?.password ?? null;
  }

  async setPassword(userId: string, passwordHash: string, mustChangePassword: boolean) {
    await this.db
      .update(accounts)
      .set({ password: passwordHash, updatedAt: new Date() })
      .where(and(eq(accounts.userId, userId), eq(accounts.providerId, "credential")));
    await this.db.update(users).set({ mustChangePassword, updatedAt: new Date() }).where(eq(users.id, userId));
  }

  async revokeSessions(userId: string, options: { except?: string } = {}) {
    const keep = options.except ? ne(sessions.id, options.except) : undefined;
    await this.db.delete(sessions).where(and(eq(sessions.userId, userId), keep));
  }
}
