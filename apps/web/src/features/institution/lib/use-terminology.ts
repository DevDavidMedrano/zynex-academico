import { useInstitution } from "../api/institution-api";
import { getTerminology, type Terminology } from "./terminology";

export function useTerminology(): Terminology {
  const { data } = useInstitution();
  return getTerminology(data);
}
