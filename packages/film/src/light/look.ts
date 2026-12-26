import {
  Color,
  DoubleSide,
  FrontSide,
  MeshPhysicalMaterial,
  type MeshPhysicalMaterialParameters,
  ShaderChunk,
  type WebGLProgramParametersWithUniforms,
} from "three"

export type Shader = Pick<WebGLProgramParametersWithUniforms, "vertexShader" | "fragmentShader" | "uniforms">

export function swapped(source: string, from: string | RegExp, to: string): string {
  const next = source.replace(from, () => to)
  if (next === source) throw new Error(`shader part not found: ${String(from)}`)
  return next
}

const plainLight =
  /float dotNL = saturate\( dot\( geometryNormal, directLight\.direction \) \);\s+vec3 irradiance = dotNL \* directLight\.color;/

const lightParts = () => {
  const lit = swapped(
    ShaderChunk.lights_physical_pars_fragment,
    plainLight,
    `float rawNL = dot( geometryNormal, directLight.direction );
    float dotNL = saturate( rawNL );
    vec3 irradiance = dotNL * directLight.color;
    reflectedLight.directDiffuse += saturate( - rawNL ) * directLight.color * through * RECIPROCAL_PI;`,
  )
  const shone = swapped(
    lit,
    "reflectedLight.directSpecular += irradiance * specularBRDF",
    "reflectedLight.directSpecular += beamSpecular * irradiance * specularBRDF",
  )
  return `uniform vec3 through;
    uniform float leak;
    float beamSpecular = 1.0;
    float skySeen = 0.0;
    float skyAll = 0.0;
    ${swapped(shone, "clearcoatSpecularDirect += ccIrradiance", "clearcoatSpecularDirect += beamSpecular * ccIrradiance")}`
}

const directional = "#if ( NUM_DIR_LIGHTS > 0 )"

const lightLoops = () => {
  const source = ShaderChunk.lights_fragment_begin
  const at = source.indexOf(directional)
  const opened = swapped(
    source.slice(at),
    "DirectionalLight directionalLight;",
    "DirectionalLight directionalLight;\n\tfloat skyLit;\n\tbeamSpecular = 0.0;",
  )
  const color = "directLight.color *= "
  const start = opened.indexOf(`${color}( directLight.visible && receiveShadow ) ? getShadow(`)
  const shadow = opened.slice(start, opened.indexOf(";", start))
  if (start < 0) throw new Error("shader part not found: directional shadow")
  return (
    source.slice(0, at) +
    swapped(
      opened,
      `${shadow};`,
      `skyLit = ${shadow.slice(color.length)};
      { float faces = step( 0.0, dot( geometryNormal, directLight.direction ) ); skyAll += faces; skySeen += faces * skyLit; }
      directLight.color *= skyLit;`,
    )
  )
}

const mirrored = () => `${swapped(
  ShaderChunk.lights_fragment_maps,
  "irradiance += getIBLIrradiance( geometryNormal );",
  "",
)}
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular ) && NUM_DIR_LIGHTS > 0
  { float seen = mix( leak, 1.0, skyAll > 0.0 ? skySeen / skyAll : 0.5 );
  radiance *= seen;
  #ifdef USE_CLEARCOAT
  clearcoatRadiance *= seen;
  #endif
  }
#endif
`

export type Look = MeshPhysicalMaterialParameters & {
  readonly key: string
  readonly through?: Color
  readonly leak?: number
  readonly extend?: (shader: Shader) => void
}

export function look({ key, through, leak = 0.12, extend, ...parameters }: Look): MeshPhysicalMaterial {
  const material = new MeshPhysicalMaterial({ side: FrontSide, ...parameters })
  material.shadowSide = DoubleSide
  material.onBeforeCompile = (shader) => {
    shader.uniforms.through = { value: through ?? new Color(0, 0, 0) }
    shader.uniforms.leak = { value: leak }
    const lights = swapped(shader.fragmentShader, "#include <lights_physical_pars_fragment>", lightParts())
    const loops = swapped(lights, "#include <lights_fragment_begin>", lightLoops())
    shader.fragmentShader = swapped(loops, "#include <lights_fragment_maps>", mirrored())
    extend?.(shader)
  }
  material.customProgramCacheKey = () => `film:${key}`
  return material
}
