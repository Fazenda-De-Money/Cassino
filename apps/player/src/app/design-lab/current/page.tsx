import Link from "next/link";
import { DeviceViewer } from "@/design-lab/DeviceViewer";

export default function CurrentInterface() {
  return (
    <div className="hub">
      <header className="hub-head">
        <p className="hub-env">Player oficial · design canônico</p>
        <h1>Player oficial</h1>
        <p className="hub-lead">Servida a partir do mesmo commit da branch de laboratório. <Link href="/design-lab">Voltar ao Design Lab</Link></p>
      </header>
      <DeviceViewer src="/" title="Interface atual" />
    </div>
  );
}
