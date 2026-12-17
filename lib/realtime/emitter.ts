/** 아주 작은 이벤트 리스너 묶음 */
export const createEmitter = <T>() => {
  const listeners = new Set<(value: T) => void>();
  return {
    on(listener: (value: T) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    emit(value: T) {
      listeners.forEach((l) => l(value));
    },
    clear() {
      listeners.clear();
    },
  };
};
