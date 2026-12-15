import { create } from "zustand";

/**
 * Cola de «anterior / siguiente» al calificar (beta VD.evaluaciones.cola): la bandeja «Evaluaciones» guarda aquí las
 * entregas de su lista filtrada. Es una foto del momento: no se actualiza al publicar para no perder la posición.
 */
interface GradingQueueState {
  submissionIds: string[];
  setQueue: (ids: string[]) => void;
}

export const useGradingQueue = create<GradingQueueState>((set) => ({
  submissionIds: [],
  setQueue: (ids) => set({ submissionIds: ids }),
}));
