"use client";
import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { useDropzone } from "react-dropzone";
import { ArrowLeft, Eye, FileText, Trash2, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import useVendorOpenings from "@/hooks/VendorOpenings/useVendorOpenings";
import SimpleErrorBoundary from "@/components/common/SimpleErrorBoundary";
import { Button } from "@/components/UI/shadcn/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/UI/shadcn/card";
import { Skeleton } from "@/components/UI/shadcn/skeleton";

export default function VendorOpeningDetailPage() {
  const { id } = useParams();
  const {
    selectedOpening,
    isLoading,
    isUploading,
    error,
    loadOpeningDetail,
    submitProfiles,
    deleteProfile,
  } = useVendorOpenings();

  const [queuedFiles, setQueuedFiles] = useState([]);

  useEffect(() => {
    if (id) {
      loadOpeningDetail(id);
    }
  }, [id, loadOpeningDetail]);

  const onDrop = useCallback((acceptedFiles) => {
    setQueuedFiles((prev) => [...prev, ...acceptedFiles]);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    multiple: true,
    accept: {
      "application/pdf": [".pdf"],
      "application/vnd.openxmlformats-officedocument.presentationml.presentation": [
        ".pptx",
      ],
    },
  });

  const handleUpload = async () => {
    if (queuedFiles.length === 0) return;
    const res = await submitProfiles(id, queuedFiles);
    if (!res.error) {
      toast.success("Candidate profiles submitted successfully");
      setQueuedFiles([]);
    } else {
      toast.error(res.payload || "Upload failed");
    }
  };

  const handleSoftDelete = async (profileId) => {
    const res = await deleteProfile(id, profileId);
    if (!res.error) {
      toast.success("Profile removed");
    } else {
      toast.error(res.payload || "Failed to delete profile");
    }
  };

  const handlePreview = (profileId) => {
    const baseUrl = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5000/api/v1";
    window.open(`${baseUrl}/vendor/profiles/${profileId}/preview`, "_blank", "noopener,noreferrer");
  };

  return (
    <SimpleErrorBoundary>
      <div className="p-6 max-w-5xl mx-auto space-y-6">
        <Link
          href="/vendor/openings"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Openings
        </Link>

        {error && (
          <div className="p-4 rounded-md border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {isLoading || !selectedOpening ? (
          <Card>
            <CardHeader>
              <Skeleton className="h-7 w-72" />
            </CardHeader>
            <CardContent className="space-y-3">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-2/3" />
            </CardContent>
          </Card>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle className="text-2xl">{selectedOpening.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  {selectedOpening.description || "No description provided."}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                  <div>
                    <span className="text-muted-foreground block">Hiring Manager</span>
                    <span className="font-medium">{selectedOpening.hiringManagerName}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Location</span>
                    <span className="font-medium">{selectedOpening.location || "Remote"}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Contract Type</span>
                    <span className="font-medium">{selectedOpening.contractType || "Contract"}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Experience Range</span>
                    <span className="font-medium">{selectedOpening.experienceRange}</span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Upload Candidate Profiles (PDF, PPTX)</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div
                  {...getRootProps()}
                  className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors ${
                    isDragActive
                      ? "border-primary bg-primary/5"
                      : "border-border hover:border-primary/60"
                  }`}
                >
                  <input {...getInputProps()} />
                  <UploadCloud className="h-10 w-10 mx-auto mb-2 text-muted-foreground" />
                  <p className="text-sm font-medium">
                    Drag & drop PDF or PPTX resumes here, or click to select multiple files
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Files are securely uploaded via backend S3 presigned tokens
                  </p>
                </div>

                {queuedFiles.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-sm font-medium">
                      Ready to submit ({queuedFiles.length}):
                    </p>
                    <ul className="space-y-1 text-sm">
                      {queuedFiles.map((file, i) => (
                        <li
                          key={`${file.name}-${i}`}
                          className="flex items-center justify-between px-3 py-2 rounded bg-muted/50"
                        >
                          <span className="truncate">{file.name}</span>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              setQueuedFiles((prev) => prev.filter((_, idx) => idx !== i))
                            }
                          >
                            Remove
                          </Button>
                        </li>
                      ))}
                    </ul>
                    <Button onClick={handleUpload} disabled={isUploading}>
                      {isUploading ? "Submitting..." : `Submit ${queuedFiles.length} Profile(s)`}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">
                  My Submitted Profiles ({selectedOpening.profilesCount})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {selectedOpening.uploadedProfiles?.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    You have not uploaded any profiles for this opening yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedOpening.uploadedProfiles?.map((profile) => (
                      <div
                        key={profile.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-md border bg-background"
                      >
                        <div className="flex items-center gap-3">
                          <FileText className="h-5 w-5 text-muted-foreground shrink-0" />
                          <div>
                            <p className="text-sm font-medium">{profile.fileName}</p>
                            <p className="text-xs text-muted-foreground">
                              Submitted {new Date(profile.submittedAt).toLocaleString()} •{" "}
                              Status: {profile.status}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handlePreview(profile.id)}
                          >
                            <Eye className="h-4 w-4 mr-1" /> Preview
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => handleSoftDelete(profile.id)}
                          >
                            <Trash2 className="h-4 w-4 mr-1" /> Delete
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </SimpleErrorBoundary>
  );
}
