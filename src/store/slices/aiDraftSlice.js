import { createSlice } from '@reduxjs/toolkit';

// A form draft proposed by the AI assistant (prefill_receipt / prefill_issue). The create form
// reads it once, fills itself and clears it. Nothing is saved until the user submits the form.
const aiDraftSlice = createSlice({
  name: 'aiDraft',
  initialState: { draft: null },
  reducers: {
    setDraft: (state, action) => {
      state.draft = action.payload;
    },
    clearDraft: (state) => {
      state.draft = null;
    },
  },
});

export const { setDraft, clearDraft } = aiDraftSlice.actions;
export default aiDraftSlice.reducer;
