import { ValidationError } from "../../../shared/kernel/domain-error";

export class FileRejectedError extends ValidationError {
  override readonly code: string = "FILE_REJECTED";
}
