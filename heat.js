/* Live fire, embers and smoke drawn over the finished dish (WebGL). The flames follow the dish's own outline:
   each dish has a small distance map, 0.5 on the outline, darker inside and lighter outside. */
window.createHeat = function (canvas, looks) {
  const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const VS = 'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}';
  const FS = `
precision highp float;
varying vec2 v;
uniform float t,uFire,uSmoke;
uniform sampler2D edge,grain;
uniform vec4 uBase;   // centre x, table line y, half width, rim line y (0..1 of the picture)
uniform vec4 uSteam;  // centre x, start y, half width, strength
uniform vec4 uSkip;   // a place with no flames (the pan handle): x, y, radius
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture2D(grain,(i+f+.5)/256.).r;}   // smooth noise from a small random picture
const mat2 R=mat2(.8,.6,-.6,.8);
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*ns(p);p=R*p*2.03+17.;a*=.5;}return s/.9375;}
float sd(vec2 u){return (texture2D(edge,u).r-.5)*.6667;}   // in picture heights
void main(){
  vec2 u=v,p=vec2(u.x*1.3333,1.-u.y);                       // p.y points up
  vec3 col=vec3(0.);float al=0.;
  float flick=.82+.18*sin(t*11.+sin(t*7.3)*1.7)*ns(vec2(t*3.,2.))+.12*(ns(vec2(t*6.,9.))-.5);

  if(uFire>.003){
    // flames climb: the outline is looked up through moving noise, so its edge breaks into tongues
    float rise=t*1.25;
    vec2 w=vec2(fbm(vec2(p.x*4.2,p.y*2.4-rise*1.25)),fbm(vec2(p.x*4.2+9.,p.y*2.4-rise*1.4+4.)))-.5;
    float d=sd(u+vec2(w.x*.075,w.y*.03));
    float e=.02;vec2 g=vec2(sd(u+vec2(e,0.))-sd(u-vec2(e,0.)),sd(u-vec2(0.,e*1.333))-sd(u+vec2(0.,e*1.333)));
    g/=max(length(g),1e-4);
    float up=smoothstep(-.35,.85,g.y);
    float gust=fbm(vec2(p.x*2.6+3.,t*.38)),lick=fbm(vec2(p.x*7.+11.,t*.9));   // flames come and go along the rim
    float th=.016+.022*smoothstep(-.9,.1,g.y)+up*(.03+.17*smoothstep(.36,.68,gust)*(.45+lick));
    float sway=w.x*1.9;
    float n=fbm(vec2(p.x*9.+sway,p.y*3.6-rise*2.7));
    float r1=1.-abs(2.*fbm(vec2(p.x*15.+sway*1.7,p.y*3.1-rise*2.9+5.))-1.);   // thin bright streaks
    float r2=1.-abs(2.*fbm(vec2(p.x*27.-sway*1.3,p.y*6.2-rise*4.3+2.))-1.);
    float f=1.-max(d,0.)/th+(n-.5)*1.7;
    f*=smoothstep(.27,.17,d);
    vec2 sk=(u-uSkip.xy)*vec2(1.3333,1.);
    f=clamp(f,0.,1.3)*uFire*smoothstep(uSkip.z*.7,uSkip.z*1.3,length(sk));
    float body=smoothstep(0.,1.05,f);
    float fil=pow(r1,3.2)*.75+pow(r2,3.)*.4;
    float I=body*(.15+.92*fil)+pow(body,3.)*.2;
    float real=sd(u),out_=smoothstep(-.004,.005,real);       // the dish stays in front of the flames
    vec3 flame=vec3(1.,.27,.03)*I*1.05+vec3(.5,.44,.07)*I*I*.85+vec3(.3,.42,.30)*pow(I,4.)*.35;
    col+=flame*out_;al+=min(I*.4,.5)*out_;
    // firelight on the table and on the side of the dish
    vec2 b=(u-vec2(uBase.x,uBase.y))/vec2(uBase.z*1.45,.17);
    float low=smoothstep(uBase.w,uBase.y,u.y);
    col+=vec3(1.,.33,.06)*exp(-dot(b,b)*1.5)*.2*flick*uFire*smoothstep(-.02,.03,real);
    col+=vec3(1.,.36,.07)*exp(real*30.)*(1.-out_)*low*.36*flick*uFire;
    // embers
    for(int i=0;i<20;i++){
      float k=float(i),s=h21(vec2(k,3.1)),s2=h21(vec2(k,7.7));
      float life=fract(t*(.16+.17*s)+s2),gen=floor(t*(.16+.17*s)+s2);
      float r=h21(vec2(k,gen+1.3)),r2=h21(vec2(gen+4.,k));
      vec2 c=vec2(uBase.x*1.3333+(r-.5)*2.5*uBase.z,1.-uBase.y+.03+r2*.12);
      c.y+=life*(.55+.45*s);c.x+=sin(life*7.+k*2.)*.022+(r-.5)*life*.2;
      vec2 z=p-c;z.y*=.62;
      float em=exp(-dot(z,z)/(.0000045+.000008*s2))*smoothstep(0.,.08,life)*pow(1.-life,1.4);
      col+=vec3(1.,.5,.14)*em*2.2*uFire*mix(1.,out_,step(life,.35));
    }
  }

  if(uSmoke>.003){
    float hgt=(uSteam.y-u.y);                                 // height above where the smoke starts
    float wid=uSteam.z*(1.+hgt*.5);
    float x=(u.x-uSteam.x+(fbm(vec2(t*.13,u.y*1.6+t*.22))-.5)*.16*max(hgt,0.)*2.)/wid;
    float m=exp(-x*x*1.7)*smoothstep(-.10,.10,hgt)*smoothstep(uSteam.y+.02,uSteam.y*.35,hgt);
    vec2 a=vec2(p.x*3.4,p.y*1.75-t*.30);
    vec2 w=vec2(fbm(a+vec2(0.,t*.05)),fbm(a+vec2(5.2,1.3)))-.5;
    vec2 w2=vec2(fbm(a*1.7+w*2.6+vec2(1.7,-t*.16)),fbm(a*1.7+w*2.6+vec2(8.3,2.8)))-.5;
    float s=fbm(a*vec2(1.5,.8)+w2*2.3);
    float ridge=1.-abs(2.*fbm(a*vec2(2.1,.75)+w2*1.9+3.)-1.);  // thin folded sheets, like real smoke
    s=smoothstep(.36,.86,s)*.75+pow(ridge,5.)*.55*smoothstep(.3,.6,s);
    float sa=clamp(s*m*uSteam.w*uSmoke,0.,.62);
    vec3 sc=mix(vec3(.80,.78,.75),vec3(1.,.62,.36),uFire*.45*smoothstep(.32,-.05,hgt));
    col=col*(1.-sa*.55)+sc*sa;al=al+(1.-al)*sa;
  }
  col+=(h21(gl_FragCoord.xy+fract(t))-.5)*.008*step(.004,al+col.r);
  gl_FragColor=vec4(max(col,0.),clamp(al,0.,1.));
}`;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const pr = gl.createProgram(), vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS);
  gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
  const par = gl.getExtension('KHR_parallel_shader_compile');
  // 256 x 256 random dots; reading between them gives smooth noise at almost no cost
  const dots = new Uint8Array(65536); let seed = 7;
  for (let i = 0; i < 65536; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; dots[i] = seed >>> 24; }
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 256, 256, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, dots);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);   // wrapping is REPEAT unless changed
  gl.activeTexture(gl.TEXTURE0);
  let ready = false, dead = false, U = null;
  const buf = gl.createBuffer();
  function finish() {
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { dead = true; console.warn('Heat effect is off:', gl.getShaderInfoLog(fs)); return; }
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    U = {}; for (const n of ['t', 'uFire', 'uSmoke', 'uBase', 'uSteam', 'uSkip']) U[n] = gl.getUniformLocation(pr, n);
    gl.uniform1i(gl.getUniformLocation(pr, 'edge'), 0); gl.uniform1i(gl.getUniformLocation(pr, 'grain'), 1);
    ready = true; api.readyAt = Math.round(performance.now());
  }
  const tex = looks.map((L) => {
    const x = gl.createTexture(); let ok = false; const im = new Image();
    gl.bindTexture(gl.TEXTURE_2D, x);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 1, 1, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, new Uint8Array([255]));
    im.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, x);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, im);
      for (const [k, val] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
      ok = true;
    };
    if (L.edge) im.src = L.edge;
    return { x, ok: () => ok };
  });
  canvas.addEventListener('webglcontextlost', () => { dead = true; canvas.style.display = 'none'; });
  let blank = true;
  const api = {
    get on() { return ready && !dead; },
    // True once the flames can be drawn. Draws one invisible frame, so the first real one doesn't cost extra
    warm() {
      if (dead) return true;
      if (!ready) { if (!par || gl.getProgramParameter(pr, par.COMPLETION_STATUS_KHR)) finish(); if (!ready) return dead; api.draw(0, 0, .004, .004); blank = false; }
      return true;
    },
    size(w) {   // flames and smoke are soft, so they are drawn smaller than the screen and stretched
      const W = Math.round(Math.min(760, Math.max(320, w * Math.min(devicePixelRatio || 1, 2) * .62))), H = Math.round(W * .75);
      if (canvas.width !== W) { canvas.width = W; canvas.height = H; }
    },
    draw(i, time, fire, smoke) {
      if (dead) return;
      if (!ready) { if (!par || gl.getProgramParameter(pr, par.COMPLETION_STATUS_KHR)) finish(); if (!ready) return; }
      const L = looks[i]; if (L.fire && !tex[i].ok()) fire = 0;
      fire *= L.fire || 0;
      if (fire < .003 && smoke < .003) { if (!blank) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); blank = true; } return; }
      blank = false;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.bindTexture(gl.TEXTURE_2D, tex[i].x);
      gl.uniform1f(U.t, time % 900); gl.uniform1f(U.uFire, fire); gl.uniform1f(U.uSmoke, smoke);
      gl.uniform4fv(U.uBase, L.base); gl.uniform4fv(U.uSteam, L.steam); gl.uniform4fv(U.uSkip, L.skip || [9, 9, .1, 0]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
  return api;
};
