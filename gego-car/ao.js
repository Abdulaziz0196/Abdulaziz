// Burchak va tirqishlardagi tabiiy soya (ekran bo'yicha AO). Yuqori va Maksimal sifatda, faqat maydonda ishlaydi.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
export class AOPass extends Pass {
  constructor(camera) {
    super(); this.camera = camera; this.needsSwap = false; this.enabled = false; const o = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; this.a = new THREE.WebGLRenderTarget(4, 4, o); this.b = new THREE.WebGLRenderTarget(4, 4, o);
    const vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', U = this.u = { tD: { value: null }, nf: { value: new THREE.Vector2() }, pr: { value: new THREE.Vector2() }, px: { value: new THREE.Vector2() }, r: { value: .55 } };
    this.m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs, depthTest: false, depthWrite: false, fragmentShader: `uniform highp sampler2D tD;uniform vec2 nf,pr,px;uniform float r;varying vec2 u;
      float Z(vec2 p){float d=texture2D(tD,p).x;return nf.x*nf.y/(nf.y-d*(nf.y-nf.x));} vec3 P(vec2 p){float z=Z(p);return vec3((p*2.-1.)*pr*z,-z);}
      void main(){vec3 p=P(u);float z=-p.z;if(z>85.){gl_FragColor=vec4(1.,z,0.,1.);return;}
        vec3 l=p-P(u-vec2(px.x,0.)),R=P(u+vec2(px.x,0.))-p,d=p-P(u-vec2(0.,px.y)),t=P(u+vec2(0.,px.y))-p;vec3 n=normalize(cross(abs(l.z)<abs(R.z)?l:R,abs(d.z)<abs(t.z)?d:t));
        float a=6.2832*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))),o=0.,rr=r*(1.+z*.02);vec2 sc=rr/(pr*2.*z);sc*=min(1.,.13/max(sc.x,sc.y));
        for(int i=0;i<14;i++){float f=(float(i)+.5)/14.,b=a+float(i)*2.39996;vec3 v=P(u+vec2(cos(b),sin(b))*sc*f)-p;float q=dot(v,v);o+=max(0.,dot(v,n)-.012-z*.0022)/(q+.02)*sqrt(q+.0001)*smoothstep(rr*rr*1.4,0.,q)*1.0;}
        gl_FragColor=vec4(mix(clamp(1.-o/14.*2.6,0.,1.),1.,smoothstep(50.,85.,z)),z,0.,1.);}` });
    this.k = new THREE.ShaderMaterial({ uniforms: { t: { value: this.a.texture }, px: U.px }, vertexShader: vs, depthTest: false, depthWrite: false, fragmentShader: `uniform sampler2D t;uniform vec2 px;varying vec2 u;void main(){vec2 c=texture2D(t,u).xy;float s=0.,w=0.;for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){vec2 q=texture2D(t,u+vec2(x,y)*px).xy;float k=exp(-abs(q.y-c.y)*14./(1.+c.y*.3));s+=q.x*k;w+=k;}gl_FragColor=vec4(s/w,0.,0.,1.);}` });
    this.q = new FullScreenQuad(this.m);
  }
  get texture() { return this.b.texture; }
  setSize(w, h) { w = Math.max(2, w >> 1); h = Math.max(2, h >> 1); this.a.setSize(w, h); this.b.setSize(w, h); this.u.px.value.set(1 / w, 1 / h); }
  render(g, wb, rb) { const c = this.camera, t = Math.tan(c.fov * Math.PI / 360); this.u.tD.value = rb.depthTexture; if (!rb.depthTexture) return; this.u.nf.value.set(c.near, c.far); this.u.pr.value.set(t * c.aspect, t); this.q.material = this.m; g.setRenderTarget(this.a); this.q.render(g); this.q.material = this.k; g.setRenderTarget(this.b); this.q.render(g); }
}
