"use client";

import { Component, type ReactNode } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";

interface Props {
  children: ReactNode;
  fallback: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string | null;
}

export class RendererErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, errorMessage: null };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || "Falha isolada no renderizador gráfico WebGL.",
    };
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full space-y-3" data-testid="renderer-error-fallback">
          <AlertBanner
            kind="warning"
            title="Fallback SVG automático ativado pelo ErrorBoundary"
            detail={this.state.errorMessage ?? "Renderizador WebGL isolado com segurança."}
          />
          {this.props.fallback}
          <Button type="button" variant="secondary" onClick={this.handleReset}>
            Recarregar visualizador WebGL
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}
