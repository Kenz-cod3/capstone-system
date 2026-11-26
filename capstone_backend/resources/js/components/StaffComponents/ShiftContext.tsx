import { createContext, useContext, useSyncExternalStore } from "react";

export interface ShiftState {
    hasShift: boolean | null; // null = still checking / no provider
    viewOnly: boolean;
    shiftNumber: string | null;
    refreshShift: () => Promise<boolean | undefined>;
    openShiftModal: () => void;
}

const ShiftContext = createContext<ShiftState>({
    hasShift: null,
    viewOnly: true,
    shiftNumber: null,
    refreshShift: async () => false,
    openShiftModal: () => {},
});

export const useShift = () => useContext(ShiftContext);
export default ShiftContext;

//---------SHIFT MODAL OPEN STORE---->
// Default false = show data. Ang modal ang magsasabing true habang bukas siya.
let shiftModalOpen = false;
const listeners = new Set<() => void>();

export const setShiftModalOpen = (value: boolean) => {
    if (shiftModalOpen === value) return;
    shiftModalOpen = value;
    listeners.forEach((l) => l());
};

export const useShiftModalOpen = () =>
    useSyncExternalStore(
        (cb) => {
            listeners.add(cb);
            return () => listeners.delete(cb);
        },
        () => shiftModalOpen,
    );

//---------SHIFT VERSION STORE (refresh signal)---->
// Tinataasan ito ng modal pag nag-open shift na, para mag-refetch ang dashboard
let shiftVersion = 0;
const versionListeners = new Set<() => void>();

export const bumpShiftVersion = () => {
    shiftVersion += 1;
    versionListeners.forEach((l) => l());
};

export const useShiftVersion = () =>
    useSyncExternalStore(
        (cb) => {
            versionListeners.add(cb);
            return () => versionListeners.delete(cb);
        },
        () => shiftVersion,
    );