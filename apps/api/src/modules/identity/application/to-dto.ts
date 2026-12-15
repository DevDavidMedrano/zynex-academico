import type { UserAccount } from "../domain/user-account";

export interface UserDto {
  id: string;
  username: string;
  fullName: string;
  role: UserAccount["role"];
  active: boolean;
  mustChangePassword: boolean;
  createdAt: string;
}

export const toUserDto = (u: UserAccount): UserDto => ({
  id: u.id,
  username: u.displayUsername,
  fullName: u.fullName,
  role: u.role,
  active: u.active,
  mustChangePassword: u.mustChangePassword,
  createdAt: u.createdAt.toISOString(),
});
