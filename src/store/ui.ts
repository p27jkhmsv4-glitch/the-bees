// Stato di UI effimero condiviso tra sezioni (non persistito, non sincronizzato).
import { create } from 'zustand'

interface UiState {
  /** Nota da aprire nell'editor appena si entra in "Liste & Note" (es. cliccando dalla Homepage o dal Calendario). */
  openNoteId: string | null
  setOpenNote: (id: string | null) => void
}

export const useUi = create<UiState>()((set) => ({
  openNoteId: null,
  setOpenNote: (id) => set({ openNoteId: id }),
}))
