/**
 * Solo le parti di Babylon.js che la scena usa. L'indice di @babylonjs/core si porta dietro tutto il motore (6,5 MB):
 * qui ogni simbolo arriva dal suo modulo. In fondo ci sono i moduli che registrano funzioni con il solo caricamento.
 */
export { UniversalCamera } from "@babylonjs/core/Cameras/universalCamera";
export { ArcRotateCamera } from "@babylonjs/core/Cameras/arcRotateCamera";
export { Engine } from "@babylonjs/core/Engines/engine";
export { PointerEventTypes } from "@babylonjs/core/Events/pointerEvents";
export { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
export { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
export { CascadedShadowGenerator } from "@babylonjs/core/Lights/Shadows/cascadedShadowGenerator";
export { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
export { ColorCurves } from "@babylonjs/core/Materials/colorCurves";
export { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
export { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture";
export { RenderTargetTexture } from "@babylonjs/core/Materials/Textures/renderTargetTexture";
export { RawTexture } from "@babylonjs/core/Materials/Textures/rawTexture";
export { Texture } from "@babylonjs/core/Materials/Textures/texture";
export { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
export { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
export { VertexBuffer } from "@babylonjs/core/Buffers/buffer";
export { Mesh } from "@babylonjs/core/Meshes/mesh";
export { VertexData } from "@babylonjs/core/Meshes/mesh.vertexData";
export { TransformNode } from "@babylonjs/core/Meshes/transformNode";
export { Tools } from "@babylonjs/core/Misc/tools";
export { DepthOfFieldEffectBlurLevel } from "@babylonjs/core/PostProcesses/depthOfFieldEffect";
export { DefaultRenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline";
export { SSAO2RenderingPipeline } from "@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline";
export { ReflectionProbe } from "@babylonjs/core/Probes/reflectionProbe";
export { Scene } from "@babylonjs/core/scene";
export type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
export type { InstancedMesh } from "@babylonjs/core/Meshes/instancedMesh";
export type { LinesMesh } from "@babylonjs/core/Meshes/linesMesh";

import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { CreateCapsule } from "@babylonjs/core/Meshes/Builders/capsuleBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { CreateIcoSphere } from "@babylonjs/core/Meshes/Builders/icoSphereBuilder";
import { CreateDashedLines, CreateLines } from "@babylonjs/core/Meshes/Builders/linesBuilder";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder";
import { CreateRibbon } from "@babylonjs/core/Meshes/Builders/ribbonBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder";
import { CreateTube } from "@babylonjs/core/Meshes/Builders/tubeBuilder";

export const MeshBuilder = { CreateBox, CreateCapsule, CreateCylinder, CreateDashedLines, CreateGround, CreateIcoSphere, CreateLines, CreatePlane, CreateRibbon, CreateSphere, CreateTorus, CreateTube };

import "@babylonjs/core/Collisions/collisionCoordinator";
import "@babylonjs/core/Culling/ray";
import "@babylonjs/core/Engines/Extensions/engine.dynamicTexture";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import "@babylonjs/core/Meshes/instancedMesh";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import "@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent";
import "@babylonjs/core/Rendering/depthRendererSceneComponent";
import "@babylonjs/core/Rendering/geometryBufferRendererSceneComponent";
import "@babylonjs/core/Rendering/prePassRendererSceneComponent";
import "@babylonjs/core/Misc/screenshotTools";
