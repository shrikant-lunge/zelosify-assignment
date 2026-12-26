import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axiosInstance from "@/utils/Axios/AxiosInstance";

export const fetchManagerOpenings = createAsyncThunk(
  "hiringManager/fetchManagerOpenings",
  async (_, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.get("/hiring-manager/openings");
      return response.data.items || [];
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch openings"
      );
    }
  }
);

export const fetchManagerOpeningProfiles = createAsyncThunk(
  "hiringManager/fetchManagerOpeningProfiles",
  async (openingId, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.get(
        `/hiring-manager/openings/${openingId}/profiles`
      );
      return response.data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch candidate profiles"
      );
    }
  }
);

export const shortlistCandidate = createAsyncThunk(
  "hiringManager/shortlistCandidate",
  async (profileId, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.post(
        `/hiring-manager/profiles/${profileId}/shortlist`
      );
      return response.data.profile;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to shortlist candidate"
      );
    }
  }
);

export const rejectCandidate = createAsyncThunk(
  "hiringManager/rejectCandidate",
  async (profileId, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.post(
        `/hiring-manager/profiles/${profileId}/reject`
      );
      return response.data.profile;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to reject candidate"
      );
    }
  }
);

const initialState = {
  openings: [],
  selectedOpening: null,
  profiles: [],
  isLoading: false,
  actionLoadingId: null,
  error: null,
};

const hiringManagerSlice = createSlice({
  name: "hiringManager",
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    resetHiringManager: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchManagerOpenings.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchManagerOpenings.fulfilled, (state, action) => {
        state.isLoading = false;
        state.openings = action.payload;
      })
      .addCase(fetchManagerOpenings.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })
      .addCase(fetchManagerOpeningProfiles.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchManagerOpeningProfiles.fulfilled, (state, action) => {
        state.isLoading = false;
        state.selectedOpening = action.payload.opening;
        state.profiles = action.payload.profiles || [];
      })
      .addCase(fetchManagerOpeningProfiles.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })
      .addCase(shortlistCandidate.pending, (state, action) => {
        state.actionLoadingId = action.meta.arg;
      })
      .addCase(shortlistCandidate.fulfilled, (state, action) => {
        state.actionLoadingId = null;
        const updated = action.payload;
        state.profiles = state.profiles.map((p) =>
          p.id === updated.id ? { ...p, status: updated.status } : p
        );
      })
      .addCase(shortlistCandidate.rejected, (state, action) => {
        state.actionLoadingId = null;
        state.error = action.payload;
      })
      .addCase(rejectCandidate.pending, (state, action) => {
        state.actionLoadingId = action.meta.arg;
      })
      .addCase(rejectCandidate.fulfilled, (state, action) => {
        state.actionLoadingId = null;
        const updated = action.payload;
        state.profiles = state.profiles.map((p) =>
          p.id === updated.id ? { ...p, status: updated.status } : p
        );
      })
      .addCase(rejectCandidate.rejected, (state, action) => {
        state.actionLoadingId = null;
        state.error = action.payload;
      });
  },
});

export const { clearError, resetHiringManager } = hiringManagerSlice.actions;
export default hiringManagerSlice.reducer;
