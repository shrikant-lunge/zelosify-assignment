"use client";
import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Eye, XCircle } from "lucide-react";
import { toast } from "sonner";
import useHiringManager from "@/hooks/HiringManager/useHiringManager";
import SimpleErrorBoundary from "@/components/common/SimpleErrorBoundary";
import { Button } from "@/components/UI/shadcn/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/UI/shadcn/card";
import { Skeleton } from "@/components/UI/shadcn/skeleton";

const VIRTUAL_THRESHOLD = 50;
const CARD_HEIGHT = 240;
const CARD_GAP = 12;
const ROW_HEIGHT = CARD_HEIGHT + CARD_GAP;
const VIEWPORT_HEIGHT = 650;
const MAX_POLL_ATTEMPTS = 20;

function RecommendationBadge({ badge }) {
  if (badge === "Recommended") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
        <span className="h-2 w-2 rounded-full bg-emerald-500" />
        Recommended
      </span>
    );
  }
  if (badge === "Borderline") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">
        <span className="h-2 w-2 rounded-full bg-amber-500" />
        Borderline
      </span>
    );
  }
  if (badge === "Not Recommended") {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300">
        <span className="h-2 w-2 rounded-full bg-red-500" />
        Not Recommended
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-muted text-muted-foreground">
      Pending AI Review
    </span>
  );
}

export default function HiringManagerOpeningDetailPage() {
  const { id } = useParams();
  const {
    selectedOpening,
    profiles,
    isLoading,
    actionLoadingId,
    error,
    loadOpeningProfiles,
    shortlist,
    reject,
  } = useHiringManager();

  const [scrollTop, setScrollTop] = useState(0);
  const pollAttemptsRef = useRef(0);

  useEffect(() => {
    pollAttemptsRef.current = 0;
    if (id) {
      loadOpeningProfiles(id);
    }
  }, [id, loadOpeningProfiles]);

  // Recommendations run asynchronously; refresh until pending profiles resolve.
  useEffect(() => {
    if (!id || !profiles.some((p) => p.recommendationBadge === "Pending")) return;
    const timer = setInterval(() => {
      if (pollAttemptsRef.current >= MAX_POLL_ATTEMPTS) {
        clearInterval(timer);
        return;
      }
      pollAttemptsRef.current += 1;
      loadOpeningProfiles(id);
    }, 3000);
    return () => clearInterval(timer);
  }, [id, profiles, loadOpeningProfiles]);

  const handleShortlist = async (profileId) => {
    const res = await shortlist(profileId);
    if (!res.error) toast.success("Candidate shortlisted");
    else toast.error(res.payload || "Action failed");
  };

  const handleReject = async (profileId) => {
    const res = await reject(profileId);
    if (!res.error) toast.success("Candidate rejected");
    else toast.error(res.payload || "Action failed");
  };

  const handlePreview = (profileId) => {
    const baseUrl = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000/api/v1";
    window.open(
      `${baseUrl}/hiring-manager/profiles/${profileId}/preview`,
      "_blank",
      "noopener,noreferrer"
    );
  };

  const useVirtualization = profiles.length > VIRTUAL_THRESHOLD;

  const renderProfileCard = (profile) => (
    <Card
      key={profile.id}
      className="border bg-card"
      style={useVirtualization ? { marginBottom: CARD_GAP } : undefined}
    >
      <CardContent className="p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-base">{profile.fileName}</h3>
              <RecommendationBadge badge={profile.recommendationBadge} />
              <span className="text-xs px-2 py-0.5 rounded bg-secondary text-secondary-foreground">
                {profile.status}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Uploaded: {new Date(profile.submittedAt).toLocaleString()}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => handlePreview(profile.id)}
            >
              <Eye className="h-4 w-4 mr-1" /> Preview
            </Button>
            <Button
              size="sm"
              disabled={actionLoadingId === profile.id || profile.status === "SHORTLISTED"}
              onClick={() => handleShortlist(profile.id)}
            >
              <CheckCircle2 className="h-4 w-4 mr-1" /> Shortlist
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={actionLoadingId === profile.id || profile.status === "REJECTED"}
              onClick={() => handleReject(profile.id)}
            >
              <XCircle className="h-4 w-4 mr-1" /> Reject
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm pt-2 border-t">
          <div>
            <span className="text-muted-foreground">Score: </span>
            <span className="font-semibold">
              {profile.score !== null && profile.score !== undefined
                ? `${Math.round(profile.score * 100)}%`
                : "N/A"}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground">Confidence: </span>
            <span className="font-semibold">
              {profile.confidence !== null && profile.confidence !== undefined
                ? `${Math.round(profile.confidence * 100)}%`
                : "N/A"}
            </span>
          </div>
          <div>
            <span className="text-muted-foreground">Processing Time: </span>
            <span className="font-semibold">
              {profile.latencyMs !== null && profile.latencyMs !== undefined
                ? `${profile.latencyMs} ms`
                : "Pending"}
            </span>
          </div>
        </div>

        <p className="text-sm text-muted-foreground line-clamp-3">
          <span className="font-medium text-foreground">AI Explanation: </span>
          {profile.explanation || "Waiting for AI recommendation agent..."}
        </p>
      </CardContent>
    </Card>
  );

  const startIndex = useVirtualization
    ? Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - 2)
    : 0;
  const visibleCount = Math.ceil(VIEWPORT_HEIGHT / ROW_HEIGHT) + 4;
  const endIndex = useVirtualization
    ? Math.min(profiles.length, startIndex + visibleCount)
    : profiles.length;

  return (
    <SimpleErrorBoundary>
      <div className="p-6 max-w-6xl mx-auto space-y-6">
        <Link
          href="/hiring-manager/openings"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to My Openings
        </Link>

        {error && (
          <div className="p-4 rounded-md border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-24 w-full" />
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-40 w-full" />
            ))}
          </div>
        ) : (
          <>
            {selectedOpening && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-2xl">{selectedOpening.title}</CardTitle>
                </CardHeader>
                <CardContent className="text-sm text-muted-foreground space-y-1">
                  <p>{selectedOpening.description}</p>
                  <p>
                    Location: {selectedOpening.location || "Remote"} • Contract:{" "}
                    {selectedOpening.contractType || "Contract"} • Experience:{" "}
                    {selectedOpening.experienceMin}
                    {selectedOpening.experienceMax
                      ? `-${selectedOpening.experienceMax}`
                      : "+"}{" "}
                    yrs
                  </p>
                </CardContent>
              </Card>
            )}

            <div className="space-y-3">
              <h2 className="text-lg font-semibold">
                Submitted Candidate Profiles ({profiles.length})
              </h2>

              {profiles.length === 0 ? (
                <Card>
                  <CardContent className="py-8 text-center text-muted-foreground">
                    No candidate profiles have been submitted for this opening yet.
                  </CardContent>
                </Card>
              ) : useVirtualization ? (
                <div
                  className="overflow-y-auto border rounded-lg p-3"
                  style={{ height: VIEWPORT_HEIGHT }}
                  onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
                >
                  <div
                    style={{
                      height: profiles.length * ROW_HEIGHT,
                      position: "relative",
                    }}
                  >
                    <div
                      style={{
                        position: "absolute",
                        top: startIndex * ROW_HEIGHT,
                        left: 0,
                        right: 0,
                      }}
                    >
                      {profiles.slice(startIndex, endIndex).map(renderProfileCard)}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">{profiles.map(renderProfileCard)}</div>
              )}
            </div>
          </>
        )}
      </div>
    </SimpleErrorBoundary>
  );
}
