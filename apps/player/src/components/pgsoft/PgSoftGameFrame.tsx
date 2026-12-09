interface PgSoftGameFrameProps {
  gameCode: string;
  name: string;
}

/**
 * Componente mantido apenas como aviso de indisponibilidade enquanto o serviço
 * `services/pgsoft-h5` permanece em quarentena de segurança.
 */
export function PgSoftGameFrame({ gameCode, name }: PgSoftGameFrameProps) {
  return (
    <div
      role="status"
      data-quarantined-game={gameCode}
      className="rounded-md border border-amber-800/70 bg-amber-950/40 p-4 text-sm text-amber-100"
    >
      <p className="font-semibold">{name} — Indisponível na homologação</p>
      <p className="mt-1 text-amber-200/80">
        Este título foi colocado em quarentena de segurança e está temporariamente desativado.
      </p>
    </div>
  );
}
