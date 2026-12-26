import { useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  clearError,
  fetchVendorOpeningDetail,
  fetchVendorOpenings,
  resetVendorOpenings,
  softDeleteVendorProfile,
  uploadVendorProfiles,
} from "@/redux/features/VendorOpenings/vendorOpeningsSlice";

export default function useVendorOpenings() {
  const dispatch = useDispatch();
  const state = useSelector((s) => s.vendorOpenings);

  const loadOpenings = useCallback(
    (params) => dispatch(fetchVendorOpenings(params)),
    [dispatch]
  );

  const loadOpeningDetail = useCallback(
    (openingId) => dispatch(fetchVendorOpeningDetail(openingId)),
    [dispatch]
  );

  const submitProfiles = useCallback(
    (openingId, files) => dispatch(uploadVendorProfiles({ openingId, files })),
    [dispatch]
  );

  const deleteProfile = useCallback(
    (openingId, profileId) =>
      dispatch(softDeleteVendorProfile({ openingId, profileId })),
    [dispatch]
  );

  const dismissError = useCallback(() => dispatch(clearError()), [dispatch]);
  const reset = useCallback(() => dispatch(resetVendorOpenings()), [dispatch]);

  return {
    ...state,
    loadOpenings,
    loadOpeningDetail,
    submitProfiles,
    deleteProfile,
    dismissError,
    reset,
  };
}
