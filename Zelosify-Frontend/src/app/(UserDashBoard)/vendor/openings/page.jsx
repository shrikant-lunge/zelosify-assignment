"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import useVendorOpenings from "@/hooks/VendorOpenings/useVendorOpenings";
import SimpleErrorBoundary from "@/components/common/SimpleErrorBoundary";
import { Button } from "@/components/UI/shadcn/button";
import { Skeleton } from "@/components/UI/shadcn/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/UI/shadcn/table";

export default function VendorOpeningsPage() {
  const { openings, pagination, isLoading, error, loadOpenings } =
    useVendorOpenings();
  const [page, setPage] = useState(1);

  useEffect(() => {
    loadOpenings({ page, limit: 10 });
  }, [page, loadOpenings]);

  return (
    <SimpleErrorBoundary>
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              Contract Openings
            </h1>
            <p className="text-sm text-muted-foreground">
              Browse active openings under your tenant and submit candidate profiles.
            </p>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-md border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="rounded-lg border bg-card text-card-foreground shadow-sm overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Location</TableHead>
                <TableHead>Contract Type</TableHead>
                <TableHead>Posted Date</TableHead>
                <TableHead>Hiring Manager Name</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <TableRow key={idx}>
                    <TableCell><Skeleton className="h-4 w-48" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-28" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                    <TableCell className="text-right"><Skeleton className="h-8 w-20 ml-auto" /></TableCell>
                  </TableRow>
                ))
              ) : openings.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={6}
                    className="text-center py-8 text-muted-foreground"
                  >
                    No contract openings available.
                  </TableCell>
                </TableRow>
              ) : (
                openings.map((opening) => (
                  <TableRow key={opening.id}>
                    <TableCell className="font-medium">{opening.title}</TableCell>
                    <TableCell>{opening.location || "Remote"}</TableCell>
                    <TableCell>{opening.contractType || "Contract"}</TableCell>
                    <TableCell>
                      {new Date(opening.postedDate).toLocaleDateString()}
                    </TableCell>
                    <TableCell>{opening.hiringManagerName}</TableCell>
                    <TableCell className="text-right">
                      <Link href={`/vendor/openings/${opening.id}`}>
                        <Button size="sm" variant="outline">
                          View Details
                        </Button>
                      </Link>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Page {pagination.page} of {Math.max(1, pagination.totalPages)} (
            {pagination.total} openings)
          </span>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= pagination.totalPages || isLoading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      </div>
    </SimpleErrorBoundary>
  );
}
