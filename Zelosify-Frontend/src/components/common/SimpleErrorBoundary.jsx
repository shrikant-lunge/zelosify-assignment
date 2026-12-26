"use client";
import React from "react";
import { Button } from "@/components/UI/shadcn/button";

export default class SimpleErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: "" };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || "Something went wrong" };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-center space-y-3">
          <h3 className="text-lg font-semibold text-red-700 dark:text-red-300">
            Unable to render this section
          </h3>
          <p className="text-sm text-red-600 dark:text-red-400">
            {this.state.message}
          </p>
          <Button
            variant="outline"
            onClick={() => this.setState({ hasError: false, message: "" })}
          >
            Try Again
          </Button>
        </div>
      );
    }

    return this.props.children;
  }
}
