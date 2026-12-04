/* Penampil 3D body inverter (ringan, WebGL1, tanpa pustaka luar). STS Surabaya. */
(function(){
'use strict';
const COL={0:[.894,.898,.875],1:[.915,.918,.898],2:[.66,.675,.69],3:[.73,.745,.755],4:[.85,.855,.84],5:[.23,.24,.25],6:[.16,.17,.18]};

async function decode(b64){
  const bin=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
  const ds=new DecompressionStream('gzip');
  const buf=await new Response(new Blob([bin]).stream().pipeThrough(ds)).arrayBuffer();
  const h=new Uint32Array(buf,0,2),nV=h[0],nF=h[1];let o=8;
  const P=new Int16Array(buf,o,nV*3);o+=nV*6;
  const G=new Uint8Array(buf,o,nV);o+=nV+(nV%2);
  const I=new Uint16Array(buf,o,nF*3);
  return {nV,nF,P,G,I};
}

/* normal halus dengan sudut patah: vertex dipisah bila beda arah > ~38 derajat */
function build(m){
  const {nV,nF,P,G,I}=m,px=i=>P[i]/10,py=i=>P[nV+i]/10,pz=i=>P[2*nV+i]/10;
  const fn=new Float32Array(nF*3);
  for(let f=0;f<nF;f++){const a=I[f*3],b=I[f*3+1],c=I[f*3+2];
    const ux=px(b)-px(a),uy=py(b)-py(a),uz=pz(b)-pz(a),vx=px(c)-px(a),vy=py(c)-py(a),vz=pz(c)-pz(a);
    fn[f*3]=uy*vz-uz*vy;fn[f*3+1]=uz*vx-ux*vz;fn[f*3+2]=ux*vy-uy*vx;}
  const adj=Array.from({length:nV},()=>[]);
  for(let f=0;f<nF;f++)for(let k=0;k<3;k++)adj[I[f*3+k]].push(f);
  const pos=[],nor=[],grp=[],idx=new Uint32Array(nF*3),COS=.9;
  for(let v=0;v<nV;v++){
    const gs=[];
    for(const f of adj[v]){
      const L=Math.hypot(fn[f*3],fn[f*3+1],fn[f*3+2])||1,nx=fn[f*3]/L,ny=fn[f*3+1]/L,nz=fn[f*3+2]/L;
      let g=gs.find(g=>g.x*nx+g.y*ny+g.z*nz>COS);
      if(!g){g={x:nx,y:ny,z:nz,sx:0,sy:0,sz:0,fs:[]};gs.push(g);}
      g.sx+=fn[f*3];g.sy+=fn[f*3+1];g.sz+=fn[f*3+2];g.fs.push(f);
    }
    for(const g of gs){const id=pos.length/3,L=Math.hypot(g.sx,g.sy,g.sz)||1;
      pos.push(px(v),py(v),pz(v));nor.push(g.sx/L,g.sy/L,g.sz/L);grp.push(G[v]);
      for(const f of g.fs)for(let k=0;k<3;k++)if(I[f*3+k]===v)idx[f*3+k]=id;}
  }
  return {pos:new Float32Array(pos),nor:new Float32Array(nor),grp:new Float32Array(grp),idx,n:nF*3,big:pos.length/3>65535};
}

/* tekstur tempel (label, logo, badge) diproyeksikan dari depan; satuan mm */
const DX=-75,DY=142,DW=150,DH=284,PPM=7;
async function decal(spec){
  const c=document.createElement('canvas');c.width=DW*PPM;c.height=DH*PPM;
  const g=c.getContext('2d');g.scale(PPM,PPM);g.translate(-DX,DY);g.scale(1,-1); // koordinat mm, y ke atas
  try{await Promise.race([Promise.all(['700 10px "IBM Plex Sans"','600 10px "IBM Plex Sans"','10px VT323'].map(f=>document.fonts.load(f))),new Promise(r=>setTimeout(r,2500))]);}catch(e){}
  let ls=null,sw=null;
  try{const t=await (await fetch(spec.logo)).text();const d=new DOMParser().parseFromString(t,'image/svg+xml');
    ls=new Path2D(d.getElementById('logo-ls').getAttribute('d'));sw=new Path2D(d.getElementById('panah-merah').getAttribute('d'));}catch(e){}
  const txt=(s,x,y,h,col,rot,wt,al,ff)=>{g.save();g.translate(x,y);g.rotate((rot||0)*Math.PI/180);g.scale(1,-1);
    g.font=(wt||700)+' '+h+'px '+(ff||'"IBM Plex Sans",Arial,sans-serif');g.fillStyle=col||'#2b2e31';g.textAlign=al||'center';g.textBaseline='middle';g.fillText(s,0,0);g.restore();};
  const logo=(x,y,w,col)=>{if(!ls)return;g.save();g.translate(x,y);g.scale(1,-1);const s=w/485;g.scale(s,s);g.translate(-305,-479);g.fillStyle=col;g.fill(ls);g.fill(sw);g.restore();};
  for(const it of spec.items){
    if(it.t==='rect'){g.fillStyle=it.c;g.beginPath();g.roundRect?g.roundRect(it.x,it.y,it.w,it.h,it.r||0):g.rect(it.x,it.y,it.w,it.h);g.fill();}
    else if(it.t==='text')txt(it.s,it.x,it.y,it.h,it.c,it.r,it.wt,it.al,it.ff);
    else if(it.t==='logo')logo(it.x,it.y,it.w,it.c);
    else if(it.t==='lcdtop'){g.save();g.translate(it.x,it.y);g.scale(1,-1);g.font=it.h+'px '+it.ff;g.fillStyle=g.strokeStyle=it.c;g.textBaseline='middle';g.textAlign='left';
      let x=0;const put=(t,box)=>{const w=g.measureText(t).width;if(box){g.fillRect(x-.25,-it.h*.42,w+.5,it.h*.84);g.fillStyle=it.bg;g.fillText(t,x,0);g.fillStyle=it.c;}else g.fillText(t,x,0);x+=w;};
      for(const [t,b] of it.parts)put(t,b);g.restore();}
    else if(it.t==='dpad'){const r=it.r;const gr=g.createRadialGradient(it.x-r*.3,it.y+r*.3,1,it.x,it.y,r);gr.addColorStop(0,'#eef0f2');gr.addColorStop(1,'#9ea3a8');
      g.fillStyle=gr;g.beginPath();g.arc(it.x,it.y,r,0,7);g.fill();g.strokeStyle='#7d8287';g.lineWidth=.35;
      g.beginPath();g.arc(it.x,it.y,r*.42,0,7);g.stroke();
      for(const a of[45,135,225,315]){const ca=Math.cos(a*Math.PI/180),sa=Math.sin(a*Math.PI/180);g.beginPath();g.moveTo(it.x+ca*r*.42,it.y+sa*r*.42);g.lineTo(it.x+ca*r*.95,it.y+sa*r*.95);g.stroke();}}
  }
  return c;
}

const VS=`attribute vec3 p;attribute vec3 n;attribute float gi;uniform mat4 M,PV;varying vec3 vn,vw;varying float vg;
void main(){vec4 w=M*vec4(p,1.);vw=p;vn=mat3(M)*n;vg=gi;gl_Position=PV*w;}`;
const FS=`precision mediump float;varying vec3 vn,vw;varying float vg;uniform sampler2D D;uniform vec3 C[7];uniform vec3 L;
void main(){vec3 n=normalize(vn);if(!gl_FrontFacing)n=-n;int g=int(vg+.5);vec3 c=C[0];
for(int i=1;i<7;i++){if(i==g)c=C[i];}
vec2 uv=vec2((vw.x-(${DX}.))/${DW}.,(${DY}.-vw.y)/${DH}.);
if(vw.z>20.&&uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){vec4 d=texture2D(D,uv);c=mix(c,d.rgb,d.a*smoothstep(.15,.45,abs(n.z)));}
float df=max(dot(n,normalize(L)),0.);float hm=.5+.5*n.y;
vec3 h=normalize(normalize(L)+vec3(0.,0.,1.));float sp=pow(max(dot(n,h),0.),40.)*.18;
vec3 col=c*(.42+.18*hm+.55*df)+sp;gl_FragColor=vec4(col,1.);}`;

function m4mul(a,b){const r=new Float32Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++){let s=0;for(let k=0;k<4;k++)s+=a[k*4+j]*b[i*4+k];r[i*4+j]=s;}return r;}
function persp(f,as,n,fa){const t=1/Math.tan(f/2);return new Float32Array([t/as,0,0,0,0,t,0,0,0,0,(fa+n)/(n-fa),-1,0,0,2*fa*n/(n-fa),0]);}
function rotY(a){const c=Math.cos(a),s=Math.sin(a);return new Float32Array([c,0,-s,0,0,1,0,0,s,0,c,0,0,0,0,1]);}
function rotX(a){const c=Math.cos(a),s=Math.sin(a);return new Float32Array([1,0,0,0,0,c,s,0,0,-s,c,0,0,0,0,1]);}
function tr(x,y,z){return new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1]);}

async function mount(canvas,opt){
  const gl=canvas.getContext('webgl',{antialias:true,alpha:true,premultipliedAlpha:false,preserveDrawingBuffer:!!opt.keep});
  if(!gl||!window.DecompressionStream)throw new Error('no-webgl');
  const big=gl.getExtension('OES_element_index_uint');
  const m=build(await decode(opt.data));
  const sh=(t,s)=>{const x=gl.createShader(t);gl.shaderSource(x,s);gl.compileShader(x);if(!gl.getShaderParameter(x,gl.COMPILE_STATUS))throw new Error(gl.getShaderInfoLog(x));return x;};
  const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);gl.useProgram(pr);
  const at=(nm,arr,k)=>{const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,arr,gl.STATIC_DRAW);const l=gl.getAttribLocation(pr,nm);gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,k,gl.FLOAT,false,0,0);};
  at('p',m.pos,3);at('n',m.nor,3);at('gi',m.grp,1);
  const ib=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);
  const useBig=m.big&&big;gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,useBig?m.idx:new Uint16Array(m.idx),gl.STATIC_DRAW);
  const dc=await decal(opt.decal);const tx=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tx);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,dc);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  const C=[];for(let i=0;i<7;i++)C.push(...COL[i]);gl.uniform3fv(gl.getUniformLocation(pr,'C'),C);
  gl.uniform3f(gl.getUniformLocation(pr,'L'),-.45,.6,.75);gl.uniform1i(gl.getUniformLocation(pr,'D'),0);
  gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);gl.disable(gl.CULL_FACE);
  const v={yaw:opt.yaw??-0.55,pit:opt.pit??0.2,dist:opt.dist??720,ty:opt.ty??0};
  const uM=gl.getUniformLocation(pr,'M'),uPV=gl.getUniformLocation(pr,'PV');
  let req=0;
  function draw(){req=0;const dpr=Math.min(window.devicePixelRatio||1,2),w=Math.round(canvas.clientWidth*dpr)||canvas.width,h=Math.round(canvas.clientHeight*dpr)||canvas.height;
    if(!opt.keep&&(canvas.width!==w||canvas.height!==h)){canvas.width=w;canvas.height=h;}
    gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    const M=m4mul(rotX(v.pit),rotY(v.yaw));
    const PV=m4mul(persp(.42,canvas.width/canvas.height,100,3000),tr(0,v.ty,-v.dist));
    gl.uniformMatrix4fv(uM,false,M);gl.uniformMatrix4fv(uPV,false,PV);
    gl.drawElements(gl.TRIANGLES,m.n,useBig?gl.UNSIGNED_INT:gl.UNSIGNED_SHORT,0);}
  const redraw=()=>{if(!req)req=requestAnimationFrame(draw);};
  // putar: seret kiri-kanan (sentuh) atau bebas (mouse); batas agar sisi belakang tidak terlihat
  let drag=null;
  canvas.addEventListener('pointerdown',e=>{drag={x:e.clientX,y:e.clientY,t:e.pointerType};canvas.setPointerCapture(e.pointerId);});
  canvas.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;
    v.yaw=Math.max(-1.75,Math.min(1.75,v.yaw+dx*.01));if(drag.t==='mouse')v.pit=Math.max(-.6,Math.min(.85,v.pit+dy*.008));redraw();});
  const up=()=>drag=null;canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
  window.addEventListener('resize',redraw);
  draw();
  return {view:v,draw,redraw,reset(){v.yaw=opt.yaw??-.55;v.pit=opt.pit??.2;redraw();}};
}

/* tata letak label iS7 (mm, tampak depan, pusat body) */
const LCDF='"VT323",ui-monospace,monospace',PX='#1c2a0c';
const IS7={logo:'img/ls_electric.svg',items:[
  {t:'rect',x:-33,y:47,w:66,h:36,r:2.5,c:'#cfd2cc'},
  {t:'rect',x:-29.2,y:50.35,w:58.4,h:28.2,r:.6,c:'#b9d65a'},
  {t:'lcdtop',x:-28.6,y:76.7,h:3,c:PX,bg:'#b9d65a',ff:LCDF,parts:[['MON T/K '],['N',1],[' STP']]},
  {t:'text',s:'0.00Hz',x:28.6,y:76.7,h:3,c:PX,wt:400,al:'right',ff:LCDF},
  {t:'rect',x:-29.2,y:74.8,w:58.4,h:.35,c:PX},
  {t:'rect',x:-28.6,y:67.6,w:.9,h:5,c:PX},
  {t:'text',s:'0.00',x:20.5,y:70.1,h:9,c:PX,wt:400,al:'right',ff:LCDF},
  {t:'text',s:'Hz',x:21.6,y:69.1,h:3.6,c:PX,wt:400,al:'left',ff:LCDF},
  {t:'text',s:'0.0',x:20.5,y:62.6,h:7,c:PX,wt:400,al:'right',ff:LCDF},
  {t:'text',s:'A',x:22.2,y:61.8,h:3.6,c:PX,wt:400,al:'left',ff:LCDF},
  {t:'text',s:'0',x:20.5,y:55.9,h:7,c:PX,wt:400,al:'right',ff:LCDF},
  {t:'text',s:'V',x:22.2,y:55.1,h:3.6,c:PX,wt:400,al:'left',ff:LCDF},
  {t:'text',s:'D I G I T A L    L O A D E R',x:0,y:48.6,h:1.7,c:'#3d4145',wt:600},
  {t:'logo',x:0,y:85.4,w:9.5,c:'#45494d'},
  {t:'dpad',x:0,y:16.8,r:11.4},
  {t:'text',s:'ESC',x:-21,y:27.1,h:2.5,r:-24.3},
  {t:'text',s:'PROG',x:21,y:28.1,h:2.1,r:24.3},{t:'text',s:'/ENT',x:21.4,y:25.8,h:2.1,r:24.3},
  {t:'text',s:'MODE',x:-20.7,y:9.5,h:2.3,r:12.8},
  {t:'text',s:'MULTI',x:20.7,y:9.5,h:2.3,r:-12.8},
  {t:'text',s:'REV',x:-21.3,y:-9.7,h:2.6,r:-9.9,c:'#c8322b'},
  {t:'text',s:'FWD',x:21.3,y:-9.7,h:2.6,r:9.9,c:'#1f8a4c'},
  {t:'text',s:'STOP',x:0,y:-9.4,h:2.4},{t:'text',s:'/RESET',x:0,y:-12,h:2.2},
  {t:'rect',x:-9.5,y:-44.2,w:19,h:8,r:.8,c:'#4a4f55'},
  {t:'text',s:'iS7',x:0,y:-40.2,h:6,c:'#ffffff',wt:600},
  {t:'rect',x:-9.5,y:-48,w:19,h:1.8,c:'#c8322b'},
  {t:'logo',x:0,y:-113,w:18,c:'#45494d'}
]};

window.Body3D={mount,decals:{is7:IS7}};
})();
