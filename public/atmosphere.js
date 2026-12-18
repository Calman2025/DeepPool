import * as T from './assets/three.js';

// One screen pass shared by the detailed modes. The depth term only samples
// nearby geometry, so the sky cannot cast a dark border across the water.
export class Atmosphere {
  constructor() {
    this.buffer = new T.WebGLRenderTarget(1, 1, { depthTexture: new T.DepthTexture(1, 1) });
    this.scene = new T.Scene();
    this.camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.pixel = new T.Vector2();
    const material = new T.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        film: { value: this.buffer.texture },
        depthMap: { value: this.buffer.depthTexture },
        pixel: { value: this.pixel },
        clip: { value: new T.Vector2() },
      },
      vertexShader: `varying vec2 v;
        void main(){ v=uv;gl_Position=vec4(position.xy,0.,1.); }`,
      fragmentShader: `varying vec2 v;
        uniform sampler2D film,depthMap;
        uniform vec2 pixel,clip;
        float zAt(vec2 p){
          float d=texture2D(depthMap,p).r;
          return clip.x*clip.y/(clip.y-d*(clip.y-clip.x));
        }
        float lum(vec3 a){return dot(a,vec3(.21,.72,.07));}
        void main(){
          vec3 c=texture2D(film,v).rgb;
          vec3 a=texture2D(film,v+vec2(pixel.x,0.)).rgb;
          vec3 b=texture2D(film,v-vec2(pixel.x,0.)).rgb;
          vec3 d=texture2D(film,v+vec2(0.,pixel.y)).rgb;
          vec3 e=texture2D(film,v-vec2(0.,pixel.y)).rgb;
          float contrast=abs(lum(a-b))+abs(lum(d-e));
          vec2 axis=normalize(vec2(lum(d-e),lum(b-a))+.00001);
          vec3 smoothEdge=(texture2D(film,v+axis*pixel*.82).rgb+texture2D(film,v-axis*pixel*.82).rgb)*.5;
          c=mix(c,smoothEdge,smoothstep(.042,.25,contrast)*.59);
          c=mix(c,(a+b+d+e)*.25,.12);
          float z=zAt(v),ao=0.;
          vec3 glow=vec3(0.);
          float radius=clamp(.082/z,.003,.024);
          vec2 uvScale=vec2(pixel.x/pixel.y,1.);
          for(int i=0;i<12;i++){
            float f=float(i)+.5;
            vec2 delta=vec2(cos(f*2.4),sin(f*2.4))*uvScale*f/12.;
            float diff=z-zAt(v+delta*radius);
            ao+=smoothstep(.012,.072,diff)*(1.-smoothstep(.19,.52,diff));
            vec3 near=texture2D(film,v+delta*.027).rgb;
            glow+=near*smoothstep(.43,.85,max(near.r,max(near.g,near.b)));
          }
          c*=1.-min(.38,.057*ao);
          c+=glow*.018;
          c=max(vec3(0.),(c-.16)*1.068+.16);
          c=mix(vec3(lum(c)),c,.96);
          c=c/(1.+.19*c*c);
          gl_FragColor=vec4(c,1.);
        }`,
    });
    this.bounds = material.uniforms.clip.value;
    this._w = 0;
    this._h = 0;
    this.scene.add(new T.Mesh(new T.PlaneGeometry(2, 2), material));
  }
  draw(renderer, scene, camera) {
    const { width, height } = renderer.domElement;
    this.pixel.set(1 / width, 1 / height);
    this.bounds.set(camera.near, camera.far);
    if (width !== this._w || height !== this._h) {
      this._w = width;
      this._h = height;
      this.buffer.setSize(width, height);
    }
    renderer.setRenderTarget(this.buffer);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(this.scene, this.camera);
  }
}
