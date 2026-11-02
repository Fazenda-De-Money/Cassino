"use client";

import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "./Button";

interface Props {
  children: ReactNode;
  title?: string;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || "Falha inesperada de renderização." };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error details stay sanitized inside local boundary UI without exposing stack traces.
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div role="alert" className="rounded-lg border border-[var(--destructive)]/50 bg-[var(--card)] p-6">
          <div className="flex items-start gap-3">
            <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 text-[var(--destructive)]" />
            <div>
              <h2 className="text-base font-semibold text-[var(--foreground)]">
                {this.props.title ?? "Componente temporariamente indisponível"}
              </h2>
              <p className="mt-1 text-sm text-[var(--muted-foreground)]">{this.state.message}</p>
              <div className="mt-4">
                <Button variant="secondary" onClick={() => this.setState({ hasError: false, message: "" })}>
                  Tentar novamente
                </Button>
              </div>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
