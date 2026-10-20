"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertBanner, Button } from "@/components/ui/primitives";

interface ErrorBoundaryProps {
  children: ReactNode;
  scopeLabel?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || "Falha inesperada ao renderizar módulo.",
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    if (process.env.NODE_ENV !== "production") {
      console.error("ErrorBoundary capturou erro:", error, info.componentStack);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="space-y-3 rounded-lg border bg-[var(--card)] p-4">
          <AlertBanner
            kind="error"
            title={`Erro ao carregar ${this.props.scopeLabel || "seção operacional"}`}
            detail={this.state.message}
          />
          <Button
            variant="secondary"
            onClick={() => this.setState({ hasError: false, message: "" })}
          >
            Tentar novamente
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}
