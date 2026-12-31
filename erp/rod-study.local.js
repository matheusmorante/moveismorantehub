import * as T from 'three'
import {GLTFExporter} from 'three/addons/exporters/GLTFExporter.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
const {PI,sin,cos,abs,sqrt,max,min,pow,exp}=Math
const tau=2*PI, clamp=(x,a=0,b=1)=>min(b,max(x,a)), g=(x,w)=>exp(-((x/w)**2))
const vec=(x,y,z)=>new T.Vector3(x,y,z)
const parts=new Map()
let seed=189
function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
function fabric(name,color,roughness=0.9,metalness=0,map=null,extra={}){
  const m=new T.MeshStandardMaterial({color,roughness,metalness,vertexColors:true,map,side:T.DoubleSide,...extra})
  m.name=name
  return m
}

// Monta atlas facial limpo (1536x1536) + roughnessMap PBR a partir da foto frontal real (1254x1254):
// - [0..1254, 0..1254]: rosto frontal nítido fundido com pele micro-texturizada real (zero fundo cinza e zero streaking)
// - [1260..1536, 0..420]: textura limpa da orelha real (sem vazamento do fundo cinza nas bordas)
// - [1260..1536, 440..1254]: textura limpa e contínua do pescoço/nuca com poros reais
function buildFaceTextures(img){
  const S=1536, F=1254
  const src=document.createElement('canvas')
  src.width=F; src.height=F
  const sctx=src.getContext('2d')
  sctx.drawImage(img,0,0,F,F)

  const atlas=document.createElement('canvas')
  atlas.width=S; atlas.height=S
  const ctx=atlas.getContext('2d')

  // Cor base real da pele da foto (média de bochechas/testa) + textura orgânica de poros reais.
  ctx.fillStyle='#cfa08f'
  ctx.fillRect(0,0,S,S)
  // Semeia patches suaves da bochecha/testa real em todo o fundo para manter grão e tonalidade idênticos à foto.
  const patches=[[420,700,110,110],[745,700,110,110],[560,340,140,95],[580,1010,120,75]]
  ctx.save()
  ctx.globalAlpha=.28
  for(let y=0;y<S;y+=64){
    for(let x=0;x<S;x+=64){
      const p=patches[Math.floor(rand()*patches.length)]
      ctx.drawImage(src,p[0],p[1],p[2],p[3],x-20,y-20,108,108)
    }
  }
  ctx.restore()
  // Leve suavização e micro-grão de pele natural nas áreas laterais/nuca.
  ctx.save()
  ctx.globalAlpha=.35
  const sideGrad=ctx.createRadialGradient(655,660,260,655,660,760)
  sideGrad.addColorStop(0,'rgba(214,155,141,0)')
  sideGrad.addColorStop(.65,'rgba(196,143,128,0.45)')
  sideGrad.addColorStop(1,'rgba(176,127,112,0.72)')
  ctx.fillStyle=sideGrad
  ctx.fillRect(0,0,F,F)
  ctx.restore()

  // Recorta o rosto frontal real com máscara orgânica esfumada (preserva olhos, sobrancelhas, nariz, boca, queixo e bochechas
  // 100% nítidos e exclui o fundo cinza e a borda dura do cabelo).
  const masked=document.createElement('canvas')
  masked.width=F; masked.height=F
  const mctx=masked.getContext('2d')
  mctx.drawImage(src,0,0)
  mctx.globalCompositeOperation='destination-in'
  mctx.filter='blur(22px)'
  mctx.fillStyle='#ffffff'
  mctx.beginPath()
  mctx.moveTo(650,248)
  mctx.bezierCurveTo(835,248,956,340,972,498)
  mctx.bezierCurveTo(982,618,974,775,938,898)
  mctx.bezierCurveTo(902,1018,808,1124,655,1134)
  mctx.bezierCurveTo(498,1124,404,1018,368,898)
  mctx.bezierCurveTo(332,775,324,618,334,498)
  mctx.bezierCurveTo(350,340,468,248,650,248)
  mctx.closePath()
  mctx.fill()
  mctx.filter='none'
  ctx.drawImage(masked,0,0)

  // Faixa limpa de orelha [1264..1524, 10..410]: fundo de cor da orelha + orelha esquerda real com borda dilatada/suave.
  const earX=1264, earY=10, earW=260, earH=400
  ctx.fillStyle='#d39a8c'
  ctx.fillRect(earX,earY,earW,earH)
  const earSrc=document.createElement('canvas')
  earSrc.width=earW; earSrc.height=earH
  const ectx=earSrc.getContext('2d')
  ectx.fillStyle='#d39a8c'
  ectx.fillRect(0,0,earW,earH)
  const earMask=document.createElement('canvas')
  earMask.width=earW; earMask.height=earH
  const emctx=earMask.getContext('2d')
  // Orelha esquerda na foto: x ∈ [172..312], y ∈ [600..885].
  emctx.drawImage(src,172,600,140,285,0,0,earW,earH)
  const idata=emctx.getImageData(0,0,earW,earH)
  const d=idata.data
  for(let i=0;i<d.length;i+=4){
    const r=d[i], gv=d[i+1], b=d[i+2]
    const distBg=Math.hypot(r-196,gv-189,b-187)
    const warmth=r-b
    const alpha=clamp((distBg-18)/26)*clamp((warmth-16)/26)
    // Suaviza leve vermelhidão excessiva da borda superior para harmonizar com a pele da têmpora.
    d[i]=Math.round(r*.88+211*.12)
    d[i+1]=Math.round(gv*.85+154*.15)
    d[i+2]=Math.round(b*.85+140*.15)
    d[i+3]=Math.round(alpha*255)
  }
  emctx.putImageData(idata,0,0)
  ectx.drawImage(earMask,0,0)
  ctx.drawImage(earSrc,earX,earY)

  // Faixa limpa de pescoço/nuca [1264..1524, 440..1240]: pele real do pescoço/bochecha com sombra suave sob a mandíbula.
  const nkX=1264, nkY=440, nkW=260, nkH=800
  const nkGrad=ctx.createLinearGradient(nkX,nkY,nkX,nkY+nkH)
  nkGrad.addColorStop(0,'#b88272')
  nkGrad.addColorStop(.26,'#c89281')
  nkGrad.addColorStop(.68,'#d09a89')
  nkGrad.addColorStop(1,'#c38c7b')
  ctx.fillStyle=nkGrad
  ctx.fillRect(nkX,nkY,nkW,nkH)
  ctx.save()
  ctx.globalAlpha=.24
  for(let y=nkY;y<nkY+nkH;y+=56){
    for(let x=nkX;x<nkX+nkW;x+=56){
      const p=patches[Math.floor(rand()*patches.length)]
      ctx.drawImage(src,p[0],p[1],p[2],p[3],x-10,y-10,84,84)
    }
  }
  ctx.restore()

  // RoughnessMap PBR: pele fosca (~0.78), nariz/testa sutis (~0.64), lábios hidratados (~0.48), olhos com brilho úmido (~0.14).
  const rCanvas=document.createElement('canvas')
  rCanvas.width=512; rCanvas.height=512
  const rctx=rCanvas.getContext('2d')
  rctx.fillStyle='rgb(198,198,198)' // ~0.78
  rctx.fillRect(0,0,512,512)
  const toR=v=>v/S*512
  const paintGloss=(cx,cy,rx,ry,val)=>{
    rctx.save()
    rctx.translate(toR(cx),toR(cy))
    rctx.scale(toR(rx),toR(ry))
    const gr=rctx.createRadialGradient(0,0,0,0,0,1)
    gr.addColorStop(0,`rgba(${val},${val},${val},1)`)
    gr.addColorStop(.65,`rgba(${val},${val},${val},0.75)`)
    gr.addColorStop(1,'rgba(198,198,198,0)')
    rctx.fillStyle=gr
    rctx.beginPath(); rctx.arc(0,0,1,0,tau); rctx.fill()
    rctx.restore()
  }
  // Olhos (córnea úmida)
  paintGloss(502,592,42,20,34)
  paintGloss(809,592,42,20,34)
  // Ponta/dorso do nariz e maçãs (brilho natural sutil de pele)
  paintGloss(662,748,46,68,158)
  paintGloss(655,390,170,70,172)
  // Lábios
  paintGloss(660,912,115,34,120)

  const faceMap=new T.CanvasTexture(atlas)
  faceMap.colorSpace=T.SRGBColorSpace
  faceMap.userData.mimeType='image/jpeg'
  const roughMap=new T.CanvasTexture(rCanvas)
  roughMap.userData.mimeType='image/jpeg'
  return {faceMap, roughMap, S}
}

const tex=new T.TextureLoader()
async function build(){
 const rawImg=await new Promise((resolve,reject)=>{
   const im=new Image()
   im.crossOrigin='anonymous'
   im.onload=()=>resolve(im)
   im.onerror=reject
   im.src='/estudo-rosto.png'
 })
 const {faceMap, roughMap, S}=buildFaceTextures(rawImg)
 const face=fabric('Pele · rosto',0xffffff,1,0,faceMap,{roughnessMap:roughMap})
 // Braços e mãos calibrados para o mesmo tom natural da foto (sem alaranjado excessivo).
 const skin=fabric('Pele',0xd19b8a,.75)
 const accents=fabric('Aço',0xc4b8a8,.26,.78), watch=fabric('Relógio',0x18191e,.4,.38)
 const denim=fabric('Jeans',0x202d40,.88), thread=fabric('Pesponto',0x72593a)
 // Feltro tabaco fiel à foto de perfil (marrom médio rico com textura fina de feltro).
 const nap=document.createElement('canvas')
 nap.width=nap.height=384
 const fibre=nap.getContext('2d')
 fibre.fillStyle='#f4f4f4'; fibre.fillRect(0,0,384,384)
 for(let i=0;i<85000;i++){
   const c=rand()>.57?255:196
   fibre.strokeStyle='rgba('+c+','+c+','+c+','+(.08+.26*rand())+')'
   const x=rand()*384,z=rand()*384,a=rand()*tau
   fibre.beginPath();fibre.moveTo(x,z);fibre.lineTo(x+1.5*cos(a),z+2.25*sin(a));fibre.stroke()
 }
 const wool=new T.CanvasTexture(nap)
 wool.wrapS=wool.wrapT=T.RepeatWrapping
 wool.colorSpace=T.SRGBColorSpace
 wool.userData.mimeType='image/jpeg'
 const felt=fabric('Feltro tabaco',0x61473b,.96,0,wool), welt=fabric('Couro',0x3d291f,.64)
 const boot=fabric('Bota',0x5e3b29,.58), sole=fabric('Sola',0x231c17,.82), tee=fabric('Camiseta',0x181a22,.88)
 const cloth=document.createElement('canvas')
 cloth.width=1024; cloth.height=1024
 const ctx=cloth.getContext('2d')
 ctx.fillStyle='#181a22'; ctx.fillRect(0,0,1024,1024)
 function print(txt,x,y,w,h,color){
  ctx.save();ctx.font='900 100px Arial';ctx.textAlign='center'
  ctx.translate(x,y);ctx.scale(w/ctx.measureText(txt).width,h/72)
  ctx.fillStyle=color;ctx.fillText(txt,0,0);ctx.restore()
 }
 const red='#b22637', cream='#f4e9cf'
 print('AÉROPOSTALE',512,312,636,38,cream)
 print('USA',608,454,458,116,red)
 ctx.fillStyle=red
 for(let r=0;r<8;r++)ctx.fillRect(192,338+15*r,152,10)
 for(let i=0;i<6;i++)for(let j=0;j<4;j++){ctx.fillStyle='#181a22';ctx.fillRect(194+i*12,339+j*12,5,6)}
 ctx.fillStyle=cream; ctx.fillRect(192,484,642,30)
 print('AUTHENTIC ORIGINAL BRAND',512,558,608,21,red)
 print('87',512,226,40,23,red)
 ctx.beginPath();ctx.arc(512,213,36,0,tau);ctx.strokeStyle='#775258';ctx.lineWidth=2;ctx.stroke()
 const printMap=new T.CanvasTexture(cloth); printMap.colorSpace=T.SRGBColorSpace
 const shirt=fabric('Malha estampada',0xffffff,.9,0,printMap)

 let frame=new T.Matrix4()
 function add(mat,geo,light=1){
   geo.applyMatrix4(frame)
   let color=geo.getAttribute('color')
   if(!color){
    color=new T.Float32BufferAttribute(new Float32Array(geo.getAttribute('position').count*3),3)
    for(let i=0;i<color.count;i++)color.setXYZ(i,light,light,light)
    geo.setAttribute('color',color)
   }
   if(!mat.map && !mat.roughnessMap) geo.deleteAttribute('uv')
   if(!parts.has(mat))parts.set(mat,[])
   parts.get(mat).push(geo)
 }
 function ellipse(mat,pos,rad,rot=[0,0,0],light=1,n=14){
    const geo=new T.SphereGeometry(1,n,Math.ceil(n*.66))
    geo.scale(...rad).rotateX(rot[0]).rotateY(rot[1]).rotateZ(rot[2]).translate(...pos)
    add(mat,geo,light)
 }
 function cord(mat,points,r=.001,n=5,closed=false,shade=1){
   const path=new T.CatmullRomCurve3(points.map(p=>vec(...p)),closed)
   add(mat,new T.TubeGeometry(path,max(8,Math.round(points.length*1.65)),r,n,closed),shade)
 }
 function grid(mat,nu,nv,fn,reverse=false,closed=true){
    const xyz=[],uv=[],color=[],index=[]
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
      const [x,y,z,l=1,s=i/nu,t=j/nv]=fn(i/nu,j/nv)
      xyz.push(x,y,z); uv.push(s,t)
      if(Array.isArray(l))color.push(...l); else color.push(l,l,l)
      if(i && j){
        const d=j*(nu+1)+i,a=d-nu-2,b=a+1,c=d-1
        if(!reverse)index.push(a,b,d,a,d,c)
        else index.push(a,d,b,a,c,d)
      }
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setAttribute('color',new T.Float32BufferAttribute(color,3))
    geo.setIndex(index)
    geo.computeVertexNormals()
    if(closed){
      const normals=geo.attributes.normal
      for(let j=0;j<=nv;j++){
        const a=j*(nu+1), b=a+nu
        const normal=new T.Vector3().fromBufferAttribute(normals,a).add(new T.Vector3().fromBufferAttribute(normals,b)).normalize()
        for(const k of [a,b])normals.setXYZ(k,normal.x,normal.y,normal.z)
      }
    }
    add(mat,geo)
 }
 function interp(rows,t){
   const p=clamp(t)*(rows.length-1),j=min(Math.floor(p),rows.length-2),k=p-j
   return rows[j].map((v,i)=>{
     const a=rows[max(0,j-1)][i],b=v,c=rows[j+1][i],d=rows[min(j+2,rows.length-1)][i]
     return b+.5*k*((c-a)+k*((2*a-5*b+4*c-d)+k*(-a+3*b-3*c+d)))
   })
 }
 function profile(mat,rows,cols=32,sub=2,warp=null){
   const sample=(a,t)=>{
    const [y,x,z,rx,rz]=interp(rows,t)
    const p=[x+rx*sin(a),y,z+rz*cos(a)]
    return warp?warp(p,a,t):p
   }
   grid(mat,cols,(rows.length-1)*sub,(u,v)=>sample(tau*(u-.5),v))
   return sample
 }
 const ring=(fn,n=36)=>Array.from({length:n},(_,i)=>fn(tau*i/n).slice(0,3))
 const line=(fn,n=22)=>Array.from({length:n+1},(_,i)=>fn(i/n).slice(0,3))

 const turn=.22
 // Pescoço anatômico: encaixa na gola (1.46..1.52) e entra limpo na base do crânio (1.60..1.66) sem vazar na nuca.
 profile(face,[
   [1.435,0,-.012,.094,.076],[1.475,0,-.011,.078,.070],[1.508,0,-.010,.063,.064],
   [1.542,0,-.009,.0585,.061],[1.572,0,-.009,.058,.061],[1.600,0,-.010,.0575,.060],
   [1.628,0,-.013,.054,.058],[1.656,0,-.016,.048,.052]
 ],64,4,([x,y,z],a,t)=>{
   const c=cos(a), s=sin(a), front=max(c,0)
   const rot=turn*clamp((t-.18)/.62)
   const tendon=g(abs(a-rot)-(.36+.92*t),.15)*g(t-.48,.32)
   const adam=.0026*g(a-rot,.22)*g(y-1.538,.014)*front
   const trap=.0065*g(abs(abs(a)-PI/2),.42)*g(t-.16,.18)
   const d=.003*tendon+adam+trap
   const rx=x+d*s, rz=z+d*c
   const shade=(.965+.035*sin(t*PI))*(1-.26*front*g(y-1.575,.030))*(1+.04*tendon+.012*rand())
   // Mapeia na faixa limpa do pescoço no atlas [1264..1524, 440..1240] -> zero listras/emendas.
   const u=(1394+sin(a)*104)/S
   const v=1-(1210-clamp((y-1.44)/.21)*720)/S
   return [rx,y,rz,[shade,shade*.99,shade*.98],u,v]
 })

 frame.makeRotationY(turn).setPosition(0,0,.008)
 // Crânio, queixo oval-firme, linha da mandíbula limpa e nuca contínua com o pescoço.
 // Colunas: [y, larguraLateral r, zTraseiro back, zFrontal front]
 const skull=[
   [1.558,.003,.036,.042],[1.561,.021,.014,.072],
   [1.568,.035,-.003,.086],[1.577,.045,-.018,.093],
   [1.588,.055,-.050,.094],[1.600,.061,-.068,.094],
   [1.612,.066,-.078,.095],[1.625,.070,-.087,.096],
   [1.640,.073,-.095,.094],[1.656,.0755,-.100,.093],
   [1.672,.0765,-.102,.091],[1.686,.0768,-.104,.091],
   [1.702,.0775,-.104,.094],[1.722,.0785,-.101,.093],
   [1.744,.0772,-.096,.088],[1.763,.0715,-.085,.077],
   [1.780,.0575,-.071,.057],[1.794,.0365,-.048,.033],
   [1.800,.0002,-.010,-.008]
 ]
 const head=(a,t)=>{
   const [y,r,back,front]=interp(skull,t)
   const c=cos(a), s=sin(a), fade=clamp(c*3.2)
   const x=r*s, side=abs(x)
   const bump=(x0,y0,wx,wy)=>g(side-x0,wx)*g(y-y0,wy)
   // Afinamento suave da mandíbula/queixo na frente e seção craniana arredondada no alto.
   const chinMask=clamp((1.622-y)/.055)
   const expFront=.92-.14*clamp((y-1.61)/.07)+.22*chinMask
   const mid=(front+back)*.5, half=(front-back)*.5
   let z=mid+half*(c>0?pow(c,expFront):-pow(-c,.96))
   // Ramo ascendente e ângulo goníaco suaves (sem bloco quadrado).
   z+=.0032*g(side-.056,.014)*g(y-1.608,.018)*clamp(c*2+.3)
   const eyeY=1.678+.0006*x/.031
   const eyeX=.0311
   const eye=side-eyeX
   const lid=eyeY+.0040-.0010*eye/.014-.0036*(eye/.0145)**2
   // Órbitas, arcada supraorbital, pálpebras superior/inferior e maçãs do rosto.
   z+=fade*(
      .0036*bump(eyeX,1.693,.029,.0095)-.0072*bump(eyeX,eyeY,.022,.014)
      +.0054*bump(eyeX,eyeY,.0138,.0076)
      +.0018*bump(eyeX,lid,.0138,.0017)-.0011*bump(eyeX+.001,lid+.0027,.0135,.0013)
      +.0013*bump(eyeX+.001,eyeY-.0048+.0018*(eye/.0145)**2,.0135,.0022)
      +.0054*bump(.043,1.654,.025,.018)+.0028*bump(.026,1.640,.020,.022)
      -.0026*bump(.052,1.620,.019,.017)-.0022*bump(.067,1.684,.011,.022))
   // Nariz masculino bem projetado: ponte reta, ponta firme, asas limpas e narinas sombreadas.
   const noseRadius=.0102+.0038*g(y-1.644,.014)
   z+=fade*(.0148*bump(0,1.659,noseRadius,.031)
     +.0112*bump(0,1.644,.0128,.0115)+.0032*bump(0,1.643,.0075,.008)
     +.0088*bump(.0130,1.640,.0072,.0078)-.0024*bump(.0192,1.637,.0034,.0065)
     -.0032*bump(.0098,1.636,.0042,.0020)+.0036*bump(0,1.636,.0035,.0055)
     -.0016*bump(0,1.630,.013,.0038)+.0016*bump(.0038,1.624,.0026,.0055))
   // Boca natural (expressão calma/serena da foto), filtro, arco do cupido e queixo firme.
   const mouthY=1.6138+.0008*g(x-.014,.011)-.0007*g(x+.022,.008)+.0009*g(side-.0245,.003)
   z+=fade*(.0052*bump(.0055,mouthY+.0032,.0155,.0048)
     +.0048*bump(.001,mouthY-.0048,.0175,.0050)-.0023*bump(0,mouthY,.022,.0014)
     -.0026*bump(.0255,mouthY,.0042,.0038)-.0013*bump(.021+clamp(1.637-y,0,.024)*.40,1.624,.003,.013)
     +.0034*bump(0,1.576,.022,.013)-.0020*bump(.002,1.596,.019,.0055))

   // Projeção UV contínua sem jamais cruzar o centro da foto:
   // Na frente (|a| <= 1.0) usa a projeção ortogonal exata da foto; nas laterais e nuca (|a| > 1.0)
   // continua monotonicamente para a faixa de pele limpa do MESMO lado no atlas [24..295] ou [1005..1230].
   const pxFront=655.5+4935*x
   const sideOut=clamp((abs(a)-.95)/.75)
   const pxSide=a>=0 ? 995+sideOut*220 : 305-sideOut*220
   const px=pxFront*(1-sideOut)+pxSide*sideOut
   const py=592+(1.678-y)*4935
   const u=clamp(px/S,20/S,1234/S)
   const v=1-clamp(py/S,20/S,1234/S)

   const dim=(.992+.010*rand())*(1-.085*clamp((1.576-y)/.026))
     *(1-.19*clamp((y-1.702)/.045))*(1-.045*sideOut)
     *(1-.08*g(c-.02,.40)*g(y-1.678,.035))
   return [x,y,z,[dim,dim*.996,dim*.992],u,v]
 }
 grid(face,148,152,(s,t)=>{const a=tau*(s-.5);return head(a-.60*sin(a),t)})

 // Orelhas anatômicas arredondadas (contorno elíptico-orgânico sem ponta triangular, hélice dobrada, concha e lóbulo).
 for(const sign of [-1,1]){
   const earP=(p,v,h=0)=>{
     // Raiz ancorada dentro da têmpora (0.068) abrindo ~1,7 cm como na foto real, voltando suavemente no topo.
     const outScale=1-.20*pow(max(0,v),2.1)
     const xx=.068+.0265*p*outScale
     const yy=1.652+.0315*v+.0004*sign
     const zz=.001-.0275*p-.0085*v+h
     // Mapeamento UV dentro da faixa limpa da orelha [1264..1524, 10..410] do atlas (sem fundo cinza!).
     const u=(1504-clamp(p,0,1)*216)/S
     const tv=1-(210-v*178)/S
     return [sign*xx,yy,zz,.965,u,tv]
   }
   grid(face,44,28,(u,v)=>{
     const a=(u-.5)*tau
     // Seção arredondada de baixo (lóbulo) até o topo (hélice semicircular cheia — zero ponta de elfo!).
     const [y,cx,rx,rz]=interp([
       [-1.00, .18, .02, .0002],
       [-0.90, .24, .21, .0038],
       [-0.72, .32, .34, .0048],
       [-0.42, .41, .42, .0048],
       [-0.08, .45, .46, .0046],
       [ 0.28, .48, .48, .0047],
       [ 0.58, .47, .46, .0046],
       [ 0.80, .41, .38, .0042],
       [ 0.93, .31, .22, .0032],
       [ 1.00, .24, .02, .0002],
     ],v)
     const p=cx+rx*sin(a)
     const radial=Math.hypot((y-.08)*1.05,(p-.38)*1.25)
     const helix=.0036*g(radial-.74,.14)
     const antihelix=.0024*g(p-.50+.10*y,.14)*g(y-.08,.52)
     const tragus=.0034*g(p-.08,.16)*g(y+.10,.20)
     const concha=-.0040*g(p-.30,.22)*g(y+.02,.32)
     const fold=helix+antihelix+tragus+concha
     const pos=earP(p,y,rz*cos(a)+fold*clamp(cos(a)*2.6))
     pos[3]=.965+14*fold-.11*max(0,-cos(a))
     return pos
   },sign<0)
 }

 // Cabelo curto castanho-claro acinzentado em degradê limpo (costeleta suave sem ponta triangular, arco limpo sobre a orelha e nuca).
 const hairBase=a=>{
   // b = 0 na nuca (a = PI), b = PI na frente (a = 0).
   // Como a ∈ [1.28, tau - 1.28], b ∈ [0, 1.86].
   const b=abs(a-PI)
   const nape=.375+.085*clamp((b-.50)/.72)
   const overEar=.125*g(b-1.46,.26)
   const temple=.145*clamp((b-1.56)/.28)
   return clamp(nape+overEar+temple,.36,.74)
 }
 const cut=(a,v)=>{
   const t0=hairBase(a), t=t0+(.935-t0)*v
   const [x,y,z]=head(a,t)
   const edgeFade=clamp((abs(a)-1.28)/.22)
   const fadeVol=pow(clamp(v*1.45),1.3)*(.18+.82*edgeFade)
   const rim=.00008+.0022*fadeVol+.00014*sin(a*68+v*5)
   return [x+rim*sin(a),y,z+rim*cos(a)]
 }
 const strands=document.createElement('canvas')
 strands.width=1024; strands.height=256
 const brush=strands.getContext('2d')
 const hbg=brush.createLinearGradient(0,256,0,0)
 hbg.addColorStop(0,'#cfa08f')
 hbg.addColorStop(.28,'#ae9384')
 hbg.addColorStop(.58,'#857468')
 hbg.addColorStop(1,'#63554b')
 brush.fillStyle=hbg; brush.fillRect(0,0,1024,256)
 // Esfuma as duas extremidades horizontais (linha das têmporas) para o tom exato de pele, removendo corte reto.
 const edgeGradL=brush.createLinearGradient(0,0,92,0)
 edgeGradL.addColorStop(0,'#cfa08f'); edgeGradL.addColorStop(1,'rgba(207,160,143,0)')
 brush.fillStyle=edgeGradL; brush.fillRect(0,0,92,256)
 const edgeGradR=brush.createLinearGradient(1024,0,932,0)
 edgeGradR.addColorStop(0,'#cfa08f'); edgeGradR.addColorStop(1,'rgba(207,160,143,0)')
 brush.fillStyle=edgeGradR; brush.fillRect(932,0,92,256)
 for(let i=0;i<110000;i++){
   const x=rand()*1024, y=rand()*256
   const sideEdge=clamp(min(x,1024-x)/86)
   const density=clamp((256-y)/84)*(.15+.85*sideEdge)
   if(rand()>density*.85+.06) continue
   const a=.24*cos(x/1024*tau)+.35*(rand()-.5)
   const l=2.5+rand()*10*density
   const tone=rand()<.28?182+Math.floor(rand()*36):52+Math.floor(rand()*72)
   brush.lineWidth=.42+rand()*.68
   brush.strokeStyle=`rgba(${tone},${Math.round(tone*.95)},${Math.round(tone*.90)},${(.10+.32*rand())*density})`
   brush.beginPath();brush.moveTo(x,y);brush.lineTo(x+l*sin(a),y-l*cos(a));brush.stroke()
 }
 const hairTex=new T.CanvasTexture(strands)
 hairTex.colorSpace=T.SRGBColorSpace
 hairTex.userData.mimeType='image/jpeg'
 const shortHair=fabric('Cabelo curto',0xf5f2ef,.92,0,hairTex)
 grid(shortHair,210,28,(u,v)=>{
   const a=1.28+u*(tau-2.56)
   const shade=(.88+.10*exp(-4.5*v)+.04*rand())*(.97+.03*sin(a*65+4*v))
   return [...cut(a,v),[shade*.97,shade*.96,shade*.95],u,clamp(v*1.08)]
 },false,false)

 // Chapéu cowboy fiel à foto de perfil: feltro tabaco médio, copa mais equilibrada de frente e aba natural.
 const ribbon=fabric('Faixa de feltro',0x463127,.9)
 const binding=fabric('Vira da aba',0x5c4337,.92)
 const baseY=a=>1.714+.009*cos(a)+.003*sin(a+.3)
 const brim=(a,r)=>{
   const c=cos(a), s=sin(a), f=max(0,c), b=max(0,-c)
   const side=abs(s), w=r*r
   const x=(.080+.092*r)*s*(1+.035*c)-.010*pow(side,7)*s*w*w
   const z=(.101+.069*r+.013*r*f)*c-.004+.003*r*s
   const curl=pow(side,2.35)*(.006*r+(.035+.003*s+.012*c)*w*w)
   const y=baseY(a)+curl-.012*r-.013*pow(f,3.6)*r-.025*pow(b,2.3)*w
    +.011*pow(side,3.6)*c*w+.002*sin(4*a+.5)*w
   return [x,y,z]
 }
 grid(felt,120,34,(u,t)=>{
    const a=tau*u, r=sin(PI*t), [x,y,z]=brim(a,r)
    const value=(.74+.22*t+.04*rand())*(.80+.20*clamp(r*2.7))
    return [x,y-.0023*cos(PI*t),z,value,u*3,t*1.4]
 })
 cord(binding,ring(a=>brim(a,1),118),.0021,8,true,.98)
 const crownRows=[
   [1.708,0,-.003,.083,.103],[1.721,0,-.003,.0875,.108],
   [1.735,0,-.003,.0875,.108],[1.760,0,-.004,.0865,.106],
   [1.788,0,-.007,.084,.100],[1.816,0,-.011,.080,.094],
   [1.838,0,-.015,.0745,.087],[1.847,0,-.016,.066,.078],
   [1.848,0,-.015,.055,.070],[1.841,0,-.015,.036,.061],
   [1.832,0,-.015,.019,.052],[1.829,0,-.015,.006,.036],
   [1.828,0,-.015,.0001,.0001]
 ]
 const crownSurface=(a,t)=>{
   let [y,x,z,rx,rz]=interp(crownRows,t)
   x+=rx*sin(a); z+=rz*cos(a)
   const c=cos(a)
   const sideDent=g(abs(x)-.071,.018)*g(z-.002,.068)*g(y-1.813-(z-.010)*.22,.018)
   const pinch=g(abs(x)-.043,.023)*g(z-.054,.040)*g(y-1.821,.034)
   const seam=g(x,.024)*g(z+.020,.068)*clamp((t-.56)/.28)
   const roll=g(t-.58,.24)
   x*=1-.095*pinch-.075*sideDent
   y+=(baseY(a)-1.718)*clamp(1.04-t*2)+(.012*c-.003*abs(c)**4+.001*sin(3*a)-.005)*roll
      +.004*pinch-.0055*seam-.0055*max(-c,0)*roll
   z-=.006*pinch
   const value=(.98-.26*sideDent-.15*pinch-.18*seam+.038*rand())*(.78+.22*clamp(t*5))
   return [x,y,z,value,(a/tau+.5)*3,t]
 }
 grid(felt,98,46,(u,v)=>crownSurface((u-.5)*tau,v))
 const band=(a,t)=>{
   const [x,y,z]=crownSurface(a,.060+.052*t)
   return [x+.00095*sin(a),y,z+.00095*cos(a),.92+rand()*.06]
 }
 grid(ribbon,86,6,(u,v)=>band(u*tau,v))
 cord(ribbon,ring(a=>band(a,.96),88),.00048,4,true,1.12)
 cord(ribbon,ring(a=>band(a,.07),88),.00078,4,true,1.04)
 grid(ribbon,70,3,(u,v)=>{
   const a=u*tau
   return [(.075+.008*v)*sin(a),baseY(a)-.009+.012*v,(.093+.012*v)*cos(a)-.004,.48]
 })
 frame.identity()

 // Torso e camiseta preta AÉROPOSTALE USA com gola ribana limpa (sem serrilhado) e caimento atlético natural.
 const torso=profile(shirt,[
  [ .958,.006,.013,.180,.130],[.964,.006,.014,.181,.132],[.990,.006,.014,.180,.129],
  [1.020,.008,.010,.175,.125],[1.057,.006,.006,.171,.118],[1.104,.004,.007,.170,.120],
  [1.180,.003,.005,.174,.123],[1.252,0,.002,.184,.130],[1.335,-.002,0,.195,.132],
  [1.394,-.004,-.002,.208,.130],[1.444,-.006,-.005,.222,.111],
  [1.472,-.005,-.008,.216,.100],[1.494,-.002,-.009,.186,.092],
  [1.508,0,-.011,.136,.086],[1.519,0,-.010,.086,.075],
  [1.523,0,-.010,.069,.070],[1.518,0,-.010,.064,.065]
 ],72,3,([x,y,z],a,t)=>{
   const flank=abs(sin(a)), c=cos(a)
   // Zera completamente dobras perto da gola (t > 0.80) para manter a gola circular e lisa.
   const collarQuiet=clamp((.86-t)/.16)
   const fold=(.0032*sin(12*a+7*t)+.0020*sin(27*a-5*t)+.0012*sin(48*a+11*t))*g(t-.35,.32)*collarQuiet
   const underarm=flank**3*(.0032*sin(y*50+sin(a*5)*2)+.0024*sin(21*a+y*3))*collarQuiet
   const creases=g(t-.21,.18)*(.0020*sin(115*y+5*a)+.0020*sin(78*y-7*a))*collarQuiet
   const v=fold+underarm+creases
   x+=sin(a)*v
   z+=c*v+.008*g(abs(x)-.074,.057)*g(y-1.373,.051)*max(0,c)
   y-=.031*g(t-1,.14)*pow(max(0,c),2)+.0028*sin(3*a+.2)*(1-t)*collarQuiet
   const shade=.96+v*11+.04*rand()-.20*g(t,.075)
   return [x,y,z,shade,clamp(.5+a*.442),clamp(1-(1.526-y)/.52)]
 })
 // Bainha inferior e gola ribana limpa.
 cord(tee,ring(a=>torso(a,.012),60),.0015,6,true,1.16)
 cord(tee,ring(a=>torso(a,.932),64),.0044,8,true,1.18)
 cord(tee,ring(a=>torso(a,.978),64),.0032,7,true,1.08)

 for(const s of [-1,1]){
   const armLift=s===1?.010:0
   const sleeve=profile(tee,[
   [1.275,.220*s,-.005,.055,.058],[1.276,.220*s,-.005,.072,.078],[1.298,.216*s,-.008,.074,.081],
   [1.356,.206*s,-.012,.075,.087],[1.412,.197*s,-.012,.070,.091],[1.458,.180*s,-.012,.062,.078],
   [1.488,.158*s,-.012,.042,.060],[1.498,.138*s,-.010,.022,.036]
   ],34,3,([x,y,z],a,t)=>{
     const fold=(.0030*sin(7*a+4*t)+.0014*cos(13*a+3*t))*(1-.8*t)
     return [x+sin(a)*fold,y+(x*s-.212)*.24*(1-t)+armLift*.35,z+cos(a)*fold,.97+fold*18+.045*rand()]
   })
   cord(tee,ring(a=>sleeve(a,.195)),.0014,5,true,1.18)
   profile(skin,[
    [.870,.174*s,.118,.017,.014],[.898,.192*s,.112,.031,.025],[.930,.208*s,.108,.033,.028],
    [.992,.228*s,.092,.038,.034],[1.066,.245*s,.069,.046,.044],[1.122,.251*s,.048,.050,.053],
    [1.170,.248*s,.025,.046,.050],[1.192,.246*s,.020,.048,.054],[1.226,.238*s,.009,.052,.061],
    [1.275,.223*s,0,.052,.059],[1.342,.212*s,-.008,.047,.063]],34,3,([x,y,z],a,t)=>{
     const muscle=.0028*sin(3*a+2*t)*g(t-.46,.16)+.0018*cos(4*a)*g(t-.24,.14)
     return [x+muscle*sin(a),y+armLift,z+muscle*cos(a),.88-.24*g(t-.89,.10)-.06*g(t-.68,.07)+.038*rand()+.06*s*sin(a)+.032*sin(4*a-2*t)]
   })
   // Mãos mais naturais e coesas junto aos bolsos frontais (sem bolinhas soltas nem unhas brancas gritantes).
   const px=.166*s, py=.878+armLift, pz=.122
   profile(skin,[
     [py-.046,.150*s,.124,.026,.010],[py-.032,.156*s,.126,.035,.017],[py-.010,.165*s,.124,.041,.021],
     [py+.018,.182*s,.117,.035,.023],[py+.040,.193*s,.109,.028,.024],[py+.052,.198*s,.105,.022,.019]
   ],24,3,([x,y,z],a,t)=>[x,y-.26*(x*s-.164),z-(x*s-.164)*.24,.93+rand()*.038-.07*g(t-.03,.12)+.02*cos(a*4)])
   for(let n=0;n<4;n++){
     const base=px+s*((n-1.5)*.0145-.010), bY=py-.031+.0055*(1.5-n), bZ=pz+.004-.0035*(n-1)
     const length=[.064,.071,.066,.051][n]
     const finger=t=>[base-s*length*(.46+(1.5-n)*.042+(s<0?.11:0))*t,bY-length*(.96*t-(s<0?.22:.08)*t*t),bZ+.004*sin(t*PI)-.012*t*t]
     const radius=.0085-n*.00045
     cord(skin,line(finger,8),radius,8,false,.965-.018*n)
     ellipse(skin,finger(1),[radius*.94,radius*.94,radius*.94],undefined,.95,10)
   }
   cord(skin,[[s*.168,py+.014,.117],[s*.151,py+.015,.111],[s*.141,py+.020,.098],[s*.135,py+.025,.074]],.0115,9,.96)
   ellipse(skin,[s*.135,py+.025,.074],[.010,.0105,.010],undefined,.95,10)
 }

 // Relógio discreto e bem ajustado ao pulso esquerdo.
 frame.makeRotationZ(-.28).setPosition(.204,.938,.107)
 profile(watch,[[-.014,0,0,.032,.028],[-.012,0,0,.035,.031],[.012,0,0,.035,.031],[.014,0,0,.033,.029]],32,1)
 for(let n=0;n<3;n++){
   const disk=new T.CylinderGeometry([.0215,.020,.016][n],[.0215,.020,.016][n],[.0085,.004,.0025][n],32)
   disk.rotateX(PI/2).translate(.009,.001,[.030,.035,.0365][n])
   add(n===1?accents:watch,disk)
 }
 for(let i=0;i<12;i++)ellipse(accents,[.009+sin(tau*i/12)*.0135,.001+cos(tau*i/12)*.0135,.038],[.0011,.0011,.0008],undefined,.82,6)
 cord(accents,[[.001,.005,.038],[.009,.001,.038],[.015,.010,.038]],.0007)
 frame.identity()

 // Calça jeans com caimento natural (sem efeito sanfona exagerado nas canelas).
 const hip=profile(denim,[
  [.812,0,.013,.070,.053],[.824,0,.008,.118,.082],[.845,0,.005,.163,.113],[.882,.001,.009,.182,.127],
  [.929,.003,.010,.183,.126],[.958,.004,.011,.174,.123],[.982,.005,.011,.168,.120],[1.001,.005,.010,.156,.109]
 ],46,3,([x,y,z],a,t)=>[x,y,z+.0022*sin(8*a-4*t),.85+.18*sin(3*a+1.4)+.045*rand()])
 for(const c of [.026,.061])cord(thread,line(t=>hip(c,.29+.63*t)),.00088,4,false,.72)
 for(const s of [-1,1]){
   const leg=profile(denim,[
   [.099,.143*s,.012,.066,.080],[.111,.142*s,.011,.075,.084],[.132,.141*s,.010,.072,.082],
   [.163,.140*s,.010,.068,.075],[.195,.140*s,.008,.071,.075],[.237,.140*s,.005,.067,.070],
   [.325,.136*s,-.003,.068,.076],[.403,.130*s,-.001,.067,.079],[.469,.122*s,.016,.066,.078],
   [.504,.120*s,.022,.067,.079],[.538,.117*s,.021,.069,.080],[.588,.112*s,.016,.072,.087],
   [.664,.103*s,.007,.079,.097],[.754,.095*s,.003,.088,.114],[.835,.089*s,0,.094,.118],
   [.894,.086*s,.004,.092,.119],[.933,.085*s,.006,.087,.108]
   ],42,3,([x,y,z],a,t)=>{
     const cr=.0034*g(y-.155,.065)+.0028*g(y-.48,.070)+.0032*g(y-.815,.045)
     const v=cr*(sin(68*y+2.2*sin(a+1.2)+s*1.1)+.48*sin(130*y+3.5*cos(a)-s*1.5))+.0014*sin(8*a+5*y)*(.4+g(y-.31,.2))
     return [x+sin(a)*v,y+.003*sin(a*2)*g(y-.125,.03),z+cos(a)*v+.036*s*(1-t),.85+v*24+.30*g(abs(a)-.4,1)*g(y-.55,.26)+.14*rand()]
   })
   for(const offset of [0,.068])cord(thread,line(t=>leg(s*(PI/2+offset),t),46),.00082,5,false,.84)
   cord(denim,ring(a=>leg(a,.062)),.0028,5,true,.70)
   cord(thread,ring(a=>leg(a,.079)),.001,5,true,.86)
   cord(thread,line(t=>hip(s*(.54+.95*t),.74-.26*sin(t*PI/2))),.0013,5,false,.99)
   cord(denim,line(t=>hip(s*(.54+.95*t),.76-.26*sin(t*PI/2))),.0038,6,false,.65)
   for(const off of [0,.026])cord(thread,[[-.04*s,.948-off,-.116],[-.071*s,.944-off,-.118],[-.132*s,.94-off,-.085]],.001)
   // Botina texana com bico mais natural, peito do pé suave e sola/salto bem definidos.
   frame.makeRotationY(s*.15).setPosition(.142*s,0,.017+.036*s)
   const foot=(p,a,t)=>[p[0]*(.97+.07*cos(a))*(1+.12*(1-abs(sin(a)))),p[1],p[2]+.026*(1-abs(sin(a)))*clamp(cos(a))*g(t-.34,.30),.93+.06*rand()]
   const shoe=profile(boot,[
    [.022,0,.037,.056,.138],[.034,0,.039,.059,.138],[.056,0,.038,.058,.134],
    [.076,0,.027,.055,.110],[.104,0,.002,.053,.085],[.118,0,-.004,.052,.062],[.148,0,-.005,.043,.044]
   ],40,3,foot)
   const outsole=profile(sole,[
    [.0005,0,.046,.001,.001],[.001,0,.043,.055,.138],[.006,0,.040,.063,.143],
    [.021,0,.040,.063,.145],[.026,0,.040,.062,.144]
   ],40,2,([x,y,z],a,t)=>[x,y+.012*pow(max(0,cos(a)),6)+.008*g(z+.005,.04)*(1-t),z+.024*(1-abs(sin(a)))*max(0,cos(a))**3])
   cord(thread,ring(a=>outsole(a,.88)),.0015,5,true)
   cord(welt,ring(a=>shoe(a,.22)),.0019,6,true,1.12)
   cord(thread,line(t=>shoe(-1.17+t*2.34,.51+.09*abs(t-.5))),.001)
   frame.identity()
 }

 const model=new T.Group()
 model.name='Rodrigo Morante'
 model.userData={heightWithoutHat:1.8,units:'m'}
 for(const [mat,geos] of parts){
    const merged=mergeGeometries(geos)
    const attrib=merged.attributes.color
    merged.setAttribute('color',new T.Uint8BufferAttribute(Uint8Array.from(attrib.array,n=>Math.round(clamp(n/1.42)*255)),3,true))
    mat.color.multiplyScalar(1.42)
    if(mat.color.r>1){
      mat.color.set(0xffffff)
      merged.setAttribute('color',new T.Uint8BufferAttribute(Uint8Array.from(attrib.array,n=>Math.round(clamp(n)*255)),3,true))
    }
    const m=new T.Mesh(merged,mat)
    m.name=mat.name
    model.add(m)
 }
 return model
}
const model=await build()
const box=new T.Box3().setFromObject(model)
window.dimensions=box.getSize(new T.Vector3()).toArray()
window.triangles=model.children.reduce((n,m)=>n+m.geometry.index.count/3,0)
const scene=new T.Scene(), camera=new T.PerspectiveCamera(30,1,.03,40)
const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
document.body.appendChild(renderer.domElement)
renderer.toneMapping=T.ACESFilmicToneMapping
renderer.toneMappingExposure=1.02
const hemi=new T.HemisphereLight(0xf6f8ff,0xeadbcc,1.35)
const key=new T.DirectionalLight(0xfff5e4,2.05)
const fill=new T.DirectionalLight(0xdce8f8,.65)
const rim=new T.DirectionalLight(0xffe0c7,1.4)
key.position.set(3.3,5,4); fill.position.set(-3,1,1); rim.position.set(-3,4,-4)
scene.add(model,hemi,key,fill,rim)
window.preview=(view)=>{
 const [x,y,z,az,dy,distance,width,height]={
   foto:[0,1.679,.01,-.39,-.064,.925,820,800],
   frontal:[0,1.691,.01,.22,-.011,.86,820,800],
   angulo:[0,1.69,.01,.88,.005,.87,795,800],
   nuca:[0,1.681,0,3.36,.145,.894,740,740],
   alto:[0,1.73,0,-.46,.53,.60,735,735],
   retrato:[0,1.633,.01,-.10,.015,1.007,800,820],
   rosto:[0,1.676,.012,.14,0,.799,680,700],
   perfil:[0,1.673,.016,-1.35,.015,.88,760,760],
   costas:[0,.938,.012,3.6,.2,3.82,550,1000],
   posicao:[0,.94,.01,-.19,.2,3.82,580,1040],
   frente:[0,.94,.01,.08,.1,3.76,440,1000],
   mini:[0,1.37,.01,.05,.03,1.98,192,266],
   lado:[0,.94,.01,1.67,.14,3.8,520,1000],
   cima:[0,1.2,.01,0,1.5,.001,780,670]
 }[view]
 camera.aspect=width/height; camera.updateProjectionMatrix()
 renderer.setSize(width,height)
 camera.position.set(x+sin(az)*distance,y+dy,z+cos(az)*distance)
 camera.lookAt(x,y,z)
 scene.background=view==='mini'?null:new T.Color(0xe9edf2)
 renderer.render(scene,camera)
}
window.exportRod=async()=>{
  const glb=await new GLTFExporter().parseAsync(model,{binary:true,maxTextureSize:1024})
  const a=document.createElement('a')
  a.download='rodrigo-morante.glb'
  a.href=URL.createObjectURL(new Blob([glb],{type:'model/gltf-binary'})); a.click()
}
window.preview('posicao')
