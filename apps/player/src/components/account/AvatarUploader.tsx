"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ImagePlus, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Avatar, type AvatarStyle } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import {
  fetchAvatarMeta,
  PLAYER_SERVICES_KEYS,
  removeAvatar,
} from "@/lib/account/player-services-client";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { useUiStore } from "@/stores/ui-store";

const ALLOWED_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export function AvatarUploader({
  actorId,
  displayName,
  avatarStyle,
}: {
  actorId: string;
  displayName: string;
  avatarStyle: AvatarStyle;
}) {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);
  const inputRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [draftDataUrl, setDraftDataUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const metaQuery = useQuery({
    queryKey: PLAYER_SERVICES_KEYS.avatarMeta(actorId),
    queryFn: fetchAvatarMeta,
    retry: false,
  });

  const meta = metaQuery.data?.avatar;
  const activeUrl = meta?.hasAvatar ? `/api/pam/avatar?v=${meta.version}` : null;

  useEffect(() => {
    if (!draftDataUrl || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const img = new window.Image();
    img.onload = () => {
      const size = 256;
      canvas.width = size;
      canvas.height = size;
      ctx.clearRect(0, 0, size, size);
      const baseScale = Math.max(size / img.width, size / img.height);
      const drawW = img.width * baseScale * zoom;
      const drawH = img.height * baseScale * zoom;
      const dx = (size - drawW) / 2 + (offsetX / 100) * (drawW * 0.35);
      const dy = (size - drawH) / 2 + (offsetY / 100) * (drawH * 0.35);
      ctx.drawImage(img, dx, dy, drawW, drawH);
    };
    img.src = draftDataUrl;
  }, [draftDataUrl, zoom, offsetX, offsetY]);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type.includes("svg") || !ALLOWED_TYPES.has(file.type)) {
      setError("Formato não permitido. Selecione uma imagem PNG, JPEG ou WebP (SVG é bloqueado).");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setError("A imagem deve ter no máximo 2 MB.");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string" && reader.result.startsWith("data:image/")) {
        setDraftDataUrl(reader.result);
        setZoom(1);
        setOffsetX(0);
        setOffsetY(0);
      } else {
        setError("Não foi possível ler a imagem selecionada.");
      }
    };
    reader.onerror = () => setError("Falha ao carregar imagem local.");
    reader.readAsDataURL(file);
  }

  async function handleSaveAvatar() {
    if (!canvasRef.current || busy) return;
    setBusy(true);
    setError(null);
    try {
      const croppedDataUrl = canvasRef.current.toDataURL("image/webp", 0.9);
      await playerFetch("/api/pam/avatar", {
        method: "PUT",
        body: JSON.stringify({
          fileName: "avatar.webp",
          mimeType: "image/webp",
          dataBase64: croppedDataUrl,
        }),
      });
      setDraftDataUrl(null);
      if (inputRef.current) inputRef.current.value = "";
      await queryClient.invalidateQueries({ queryKey: PLAYER_SERVICES_KEYS.avatarMeta(actorId) });
      pushToast({ kind: "success", title: "Avatar atualizado na sua conta" });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Não foi possível salvar o avatar.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveAvatar() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await removeAvatar();
      setDraftDataUrl(null);
      await queryClient.invalidateQueries({ queryKey: PLAYER_SERVICES_KEYS.avatarMeta(actorId) });
      pushToast({ kind: "info", title: "Avatar personalizado removido" });
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Erro ao remover avatar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-6 rounded-xl border border-[var(--border)] bg-[var(--surface)]/70 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-[var(--foreground)]">Foto de avatar da conta</p>
          <p className="text-xs text-[var(--muted-foreground)]">
            PNG, JPEG ou WebP até 2 MB. Metadados EXIF são removidos automaticamente no servidor.
          </p>
        </div>
        <Badge tone={meta?.hasAvatar ? "success" : "neutral"}>
          {meta?.hasAvatar ? `Persistido v${meta.version}` : "Fallback por iniciais"}
        </Badge>
      </div>

      {error ? <AlertBanner kind="error" title="Erro no avatar" detail={error} className="mb-3" /> : null}

      <div className="flex flex-wrap items-center gap-4">
        <Avatar name={displayName} src={activeUrl} size="lg" variant={avatarStyle} />
        <div className="flex flex-wrap gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleFileChange}
            aria-label="Selecionar imagem para avatar"
            className="hidden"
          />
          <Button type="button" variant="secondary" disabled={busy} onClick={() => inputRef.current?.click()}>
            <ImagePlus aria-hidden="true" className="mr-1.5 h-4 w-4" />
            {meta?.hasAvatar ? "Substituir foto" : "Enviar foto"}
          </Button>
          {meta?.hasAvatar ? (
            <Button type="button" variant="ghost" loading={busy} onClick={() => void handleRemoveAvatar()}>
              <Trash2 aria-hidden="true" className="mr-1.5 h-4 w-4" />
              Remover
            </Button>
          ) : null}
        </div>
      </div>

      {draftDataUrl ? (
        <div className="mt-4 grid gap-4 border-t border-[var(--border)] pt-4 sm:grid-cols-[auto,1fr]">
          <canvas
            ref={canvasRef}
            width={256}
            height={256}
            aria-label="Pré-visualização do recorte de avatar"
            className="h-32 w-32 rounded-full border-2 border-[var(--primary)] bg-black/40"
          />
          <div className="space-y-2.5 text-xs">
            <label className="block">
              <span className="mb-1 block font-semibold text-[var(--foreground)]">Zoom ({zoom.toFixed(1)}x)</span>
              <input
                type="range"
                min={1}
                max={2.5}
                step={0.1}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-full accent-[var(--primary)]"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-[var(--muted-foreground)]">Posição X</span>
                <input
                  type="range"
                  min={-50}
                  max={50}
                  value={offsetX}
                  onChange={(e) => setOffsetX(Number(e.target.value))}
                  className="w-full accent-[var(--primary)]"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[var(--muted-foreground)]">Posição Y</span>
                <input
                  type="range"
                  min={-50}
                  max={50}
                  value={offsetY}
                  onChange={(e) => setOffsetY(Number(e.target.value))}
                  className="w-full accent-[var(--primary)]"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button type="button" loading={busy} onClick={() => void handleSaveAvatar()}>
                <Upload aria-hidden="true" className="mr-1.5 h-4 w-4" />
                Salvar avatar
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() => {
                  setDraftDataUrl(null);
                  if (inputRef.current) inputRef.current.value = "";
                }}
              >
                Cancelar recorte
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
