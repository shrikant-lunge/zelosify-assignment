import { useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  clearError,
  fetchManagerOpeningProfiles,
  fetchManagerOpenings,
  rejectCandidate,
  resetHiringManager,
  shortlistCandidate,
} from "@/redux/features/HiringManager/hiringManagerSlice";

export default function useHiringManager() {
  const dispatch = useDispatch();
  const state = useSelector((s) => s.hiringManager);

  const loadOpenings = useCallback(
    () => dispatch(fetchManagerOpenings()),
    [dispatch]
  );

  const loadOpeningProfiles = useCallback(
    (openingId) => dispatch(fetchManagerOpeningProfiles(openingId)),
    [dispatch]
  );

  const shortlist = useCallback(
    (profileId) => dispatch(shortlistCandidate(profileId)),
    [dispatch]
  );

  const reject = useCallback(
    (profileId) => dispatch(rejectCandidate(profileId)),
    [dispatch]
  );

  const dismissError = useCallback(() => dispatch(clearError()), [dispatch]);
  const reset = useCallback(() => dispatch(resetHiringManager()), [dispatch]);

  return {
    ...state,
    loadOpenings,
    loadOpeningProfiles,
    shortlist,
    reject,
    dismissError,
    reset,
  };
}
