import * as T from 'three'
import { loader, softSpot } from './materials'

function view() {
  const map = loader.load('./sunset.webp')
  map.colorSpace = T.SRGBColorSpace
  // Map a panorama to a distant arc, keeping the landscape fixed as the viewer moves.
  const arc = new T.PlaneGeometry(1, 1, 128, 64)
  const { position, uv } = arc.attributes
  for (let i = 0; i < position.count; i++) {
    const a = (uv.getX(i) - 0.5) * 4.2
    const delta = a - 0.576
    const elevation = (uv.getY(i) - 0.5) * Math.PI
    const r = 14 * Math.cos(elevation)
    position.setXYZ(i, -r * Math.cos(a), 1.01 + 14 * Math.sin(elevation), -r * Math.sin(a))
    // Preserve the round solar disc and compress the outermost field of view
    // smoothly so even looking straight down never reveals a texture seam.
    uv.setXY(i, 0.5 + 0.48 * Math.tanh(delta / 1.02), 0.555 + 0.443 * Math.tanh(elevation / 0.51))
  }
  return new T.Mesh(
    arc,
    new T.MeshBasicMaterial({
      map,
      side: T.DoubleSide,
      fog: false,
      color: new T.Color().setRGB(1.52, 1.23, 1.19),
    }),
  )
}

// A small HDR environment supplies soft, rectangular reflections in glazes and lacquer.
function reflections() {
  const data = new Uint16Array(256 * 128 * 4)
  const half = T.DataUtils.toHalfFloat
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 256; x++) {
      const angle = Math.min(x, 255 - x)
      const window = angle < 33 && y >= 49 && y < 89 && angle % 21 !== 10
      const i = (x + 256 * y) * 4
      const e = window ? 3.4 : y < 65 ? 0.15 : 0.095
      data.set([half(e), half(e * (window ? 0.82 : 0.58)), half(e * (window ? 0.68 : 0.35)), half(1)], i)
    }
  const map = new T.DataTexture(data, 256, 128, T.RGBAFormat, T.HalfFloatType)
  map.mapping = T.EquirectangularReflectionMapping
  map.needsUpdate = true
  return map
}

// Each translucent slice follows a gap between two vertical window rails.
// The fade along x and at the top and bottom prevents hard ends in mid-air.
function sunbeams() {
  const group = new T.Group()
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
    blending: T.AdditiveBlending,
    vertexShader: `
      varying vec2 st;
      void main(){
        st=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 st;
      void main(){
        float spread=0.015+st.x*.15;
        float y=st.y;
        float beam=smoothstep(.09-spread,.09+spread,y)
                  *(1.-smoothstep(.75-spread,.75+spread,y));
        beam*=.44+.56*smoothstep(.20-spread,.20+spread,y);
        float fade=(1.-smoothstep(0.,1.,st.x))*smoothstep(0.,.08,st.x);
        gl_FragColor=vec4(1.,.59,.23,.033*fade*beam);
      }`,
  })
  for (const z of [-1.52, -1.17, -0.82, -0.59, -0.31, 0.016, 0.22, 0.46, 0.78, 1.15]) {
    const g = new T.PlaneGeometry(1, 1)
    const { uv, position } = g.attributes
    for (let i = 0; i < 4; i++) {
      const dx = uv.getX(i) * 2.21
      position.setXYZ(i, -1.04 + dx, 1.01 + uv.getY(i) * 1.64 - 0.33 * dx, z + 0.448 * dx)
    }
    group.add(new T.Mesh(g, material))
  }
  return group
}
function motes() {
  const count = 960,
    positions = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const x = Math.random() * 2.2 - 1
    positions.set([x, 0.87 + Math.random() * 1.36 - 0.2 * x, Math.random() * 2.75 - 1.75], i * 3)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: { time: { value: 0 }, height: { value: 0 } },
    vertexShader: `
      uniform float time, height;
      varying float light;
      void main(){
        float phase=position.z*1234.;
        vec3 p=position+.031*vec3(sin(time*.34+phase),sin(time*.42+phase),cos(time*.15+phase));
        vec4 v=modelViewMatrix*vec4(p,1.);
        light=(.31+.22*sin(time*.95+phase))*smoothstep(.22,.55,-v.z);
        gl_Position=projectionMatrix*v;
        gl_PointSize=clamp(height*(.0025+.0015*sin(phase*3.))/(-v.z),1.,7.);
      }`,
    fragmentShader: `
      varying float light;
      void main(){
        float f=1.-smoothstep(.0,.5,length(gl_PointCoord-.5));
        gl_FragColor=vec4(1.,.81,.43,f*light);
      }`,
  })
  return new T.Points(geometry, material)
}

export function lightRoom(scene: T.Scene, renderer: T.WebGLRenderer, mobile: boolean, lowPower = false) {
  scene.add(view())
  if (!lowPower && renderer.extensions.has('EXT_color_buffer_float')) scene.environment = reflections()
  scene.environmentIntensity = 0.45
  scene.background = new T.Color(0xefba83)
  scene.fog = new T.FogExp2(0x744731, 0.068)
  const sky = new T.HemisphereLight(0xfff3ed, 0xc5896c, scene.environment ? 0.53 : 0.85)
  const sun = new T.DirectionalLight(0xffcf88, 9.3)
  sun.position.set(-6, 2.83, -2.69)
  sun.target.position.set(0, 0.85, 0)
  sun.castShadow = true
  const shadow = sun.shadow
  const shadowSize = lowPower ? 768 : mobile ? 1536 : 3072
  shadow.mapSize.set(shadowSize, (shadowSize * 2) / 3)
  Object.assign(shadow.camera, { left: -3.85, right: 3.65, bottom: -1.45, top: 3.65, near: 0.3, far: 14 })
  shadow.camera.updateProjectionMatrix()
  shadow.bias = -0.00005
  shadow.normalBias = 0.001
  shadow.radius = 1.35
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.shadowMap.needsUpdate = true
  const bounce = new T.PointLight(0xffddb4, 2.5, 5)
  bounce.position.set(-1.26, 1.75, -0.3)
  const lamp = new T.PointLight(0xffa454, 1.1, 2.5)
  lamp.position.set(2.88, 1.26, 1.8)
  const glow = new T.Sprite(
    new T.SpriteMaterial({
      map: softSpot(),
      color: 0xff9f3d,
      blending: T.AdditiveBlending,
      opacity: 0.46,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  glow.position.set(-0.98, 1.38, -0.11)
  glow.scale.set(2.3, 2.3, 1)
  const dust = motes()
  scene.add(sunbeams(), dust, glow, sky, sun, sun.target, bounce, lamp)
  return (t: number) => {
    dust.material.uniforms.time.value = t
    dust.material.uniforms.height.value = renderer.domElement.height
  }
}
