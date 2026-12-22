/** La scena aperta, per i pannelli che spostano la camera. Sta fuori da plaza3d.ts per non caricare il motore 3D con la pagina. */
import type { Vec } from "@/forense/model";

export interface SceneHandle {
  lookFrom(pos: Vec, target: Vec): void;
  cameraModelPos(): Vec;
}

export const sceneRef: { current: SceneHandle | null } = { current: null };
