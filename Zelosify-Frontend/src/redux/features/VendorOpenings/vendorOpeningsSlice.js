import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import axiosInstance from "@/utils/Axios/AxiosInstance";

export const fetchVendorOpenings = createAsyncThunk(
  "vendorOpenings/fetchVendorOpenings",
  async ({ page = 1, limit = 10 } = {}, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.get("/vendor/openings", {
        params: { page, limit },
      });
      return response.data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch openings"
      );
    }
  }
);

export const fetchVendorOpeningDetail = createAsyncThunk(
  "vendorOpenings/fetchVendorOpeningDetail",
  async (openingId, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.get(`/vendor/openings/${openingId}`);
      return response.data;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to fetch opening details"
      );
    }
  }
);

export const uploadVendorProfiles = createAsyncThunk(
  "vendorOpenings/uploadVendorProfiles",
  async ({ openingId, files }, { rejectWithValue }) => {
    try {
      const filenames = files.map((f) => f.name);
      const presignRes = await axiosInstance.post(
        `/vendor/openings/${openingId}/profiles/presign`,
        { filenames }
      );
      const uploadTokens = presignRes.data.uploadTokens.map((t) => t.uploadToken);

      const formData = new FormData();
      files.forEach((file) => formData.append("files", file));
      formData.append("uploadTokens", JSON.stringify(uploadTokens));

      const uploadRes = await axiosInstance.post(
        `/vendor/openings/${openingId}/profiles/upload`,
        formData,
        { headers: { "Content-Type": "multipart/form-data" } }
      );
      return uploadRes.data.profiles;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to upload profiles"
      );
    }
  }
);

export const softDeleteVendorProfile = createAsyncThunk(
  "vendorOpenings/softDeleteVendorProfile",
  async ({ openingId, profileId }, { rejectWithValue }) => {
    try {
      await axiosInstance.delete(
        `/vendor/openings/${openingId}/profiles/${profileId}`
      );
      return profileId;
    } catch (error) {
      return rejectWithValue(
        error.response?.data?.message || "Failed to delete profile"
      );
    }
  }
);

const initialState = {
  openings: [],
  pagination: { page: 1, limit: 10, total: 0, totalPages: 1 },
  selectedOpening: null,
  isLoading: false,
  isUploading: false,
  error: null,
};

const vendorOpeningsSlice = createSlice({
  name: "vendorOpenings",
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
    resetVendorOpenings: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchVendorOpenings.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchVendorOpenings.fulfilled, (state, action) => {
        state.isLoading = false;
        state.openings = action.payload.items || [];
        state.pagination = action.payload.pagination || initialState.pagination;
      })
      .addCase(fetchVendorOpenings.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })
      .addCase(fetchVendorOpeningDetail.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchVendorOpeningDetail.fulfilled, (state, action) => {
        state.isLoading = false;
        state.selectedOpening = action.payload;
      })
      .addCase(fetchVendorOpeningDetail.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })
      .addCase(uploadVendorProfiles.pending, (state) => {
        state.isUploading = true;
        state.error = null;
      })
      .addCase(uploadVendorProfiles.fulfilled, (state, action) => {
        state.isUploading = false;
        if (state.selectedOpening) {
          const added = action.payload || [];
          state.selectedOpening.uploadedProfiles = [
            ...added,
            ...(state.selectedOpening.uploadedProfiles || []),
          ];
          state.selectedOpening.profilesCount =
            state.selectedOpening.uploadedProfiles.length;
        }
      })
      .addCase(uploadVendorProfiles.rejected, (state, action) => {
        state.isUploading = false;
        state.error = action.payload;
      })
      .addCase(softDeleteVendorProfile.fulfilled, (state, action) => {
        if (state.selectedOpening) {
          state.selectedOpening.uploadedProfiles = (
            state.selectedOpening.uploadedProfiles || []
          ).filter((p) => p.id !== action.payload);
          state.selectedOpening.profilesCount =
            state.selectedOpening.uploadedProfiles.length;
        }
      })
      .addCase(softDeleteVendorProfile.rejected, (state, action) => {
        state.error = action.payload;
      });
  },
});

export const { clearError, resetVendorOpenings } = vendorOpeningsSlice.actions;
export default vendorOpeningsSlice.reducer;
