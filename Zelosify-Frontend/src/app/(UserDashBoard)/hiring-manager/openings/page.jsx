"use client";
import { useEffect } from "react";
import Link from "next/link";
import useHiringManager from "@/hooks/HiringManager/useHiringManager";
import SimpleErrorBoundary from "@/components/common/SimpleErrorBoundary";
import { Button } from "@/components/UI/shadcn/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/UI/shadcn/card";
import { Skeleton } from "@/components/UI/shadcn/skeleton";

export default function HiringManagerOpeningsPage() {
  const { openings, isLoading, error, loadOpenings } = useHiringManager();

  useEffect(() => {
    loadOpenings();
  }, [loadOpenings]);

  return (
    <SimpleErrorBoundary>
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            My Contract Openings
          </h1>
          <p className="text-sm text-muted-foreground">
            Review AI-assisted candidate recommendations and shortlist or reject profiles.
          </p>
        </div>

        {error && (
          <div className="p-4 rounded-md border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 6 }).map((_, idx) => (
              <Card key={idx}>
                <CardHeader>
                  <Skeleton className="h-5 w-48" />
                </CardHeader>
                <CardContent className="space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-9 w-28 mt-2" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : openings.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-muted-foreground">
              No openings assigned to you yet.
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {openings.map((opening) => (
              <Card key={opening.id} className="flex flex-col justify-between">
                <CardHeader>
                  <CardTitle className="text-lg">{opening.title}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="text-muted-foreground space-y-1">
                    <p>Location: {opening.location || "Remote"}</p>
                    <p>Contract: {opening.contractType || "Contract"}</p>
                    <p>
                      Experience: {opening.experienceMin}
                      {opening.experienceMax ? `-${opening.experienceMax}` : "+"} yrs
                    </p>
                    <p className="font-medium text-foreground">
                      Submitted Profiles: {opening.profilesCount}
                    </p>
                  </div>
                  <Link href={`/hiring-manager/openings/${opening.id}`}>
                    <Button className="w-full" size="sm">
                      Review Candidates
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </SimpleErrorBoundary>
  );
}
