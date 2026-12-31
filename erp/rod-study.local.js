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

// Gera texturas PBR 100% PINTADAS (albedo, normalMap e roughnessMap) para rosto, pescoço e orelhas — ZERO foto colada!
// Usa zonas cromáticas anatômicas + micro-cavity AO calibradas na paleta real do Rodrigo, alinhadas 1:1 com a geometria 3D.
function buildPaintedFaceTextures(evalCoords){
  const W=768, H=768, M=256
  const albedo=document.createElement('canvas'); albedo.width=W; albedo.height=H
  const actx=albedo.getContext('2d')
  const rough=document.createElement('canvas'); rough.width=M; rough.height=M
  const rctx=rough.getContext('2d')
  const normH=document.createElement('canvas'); normH.width=M; normH.height=M
  const hctx=normH.getContext('2d')

  const aImg=actx.createImageData(W,H), ad=aImg.data
  const rImg=rctx.createImageData(M,M), rd=rImg.data
  const hImg=hctx.createImageData(M,M), hd=hImg.data

  const hash=(x,y)=>{
    let n=Math.imul(x|0,374761393)+Math.imul(y|0,668265263)
    n=Math.imul(n^(n>>>13),1274126177)
    return ((n^(n>>>16))>>>0)/4294967296
  }
  const vnoise=(x,y)=>{
    const xi=Math.floor(x), yi=Math.floor(y), xf=x-xi, yf=y-yi
    const u=xf*xf*(3-2*xf), v=yf*yf*(3-2*yf)
    const a=hash(xi,yi), b=hash(xi+1,yi), c=hash(xi,yi+1), d=hash(xi+1,yi+1)
    return (a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v
  }

  // Constantes anatômicas idênticas à escultura 3D (alinhamento 1:1!).
  const eyeX=.0312, eyeY=1.678, mouthY=1.6135

  for(let py=0;py<H;py++){
    const tAll=1-py/(H-1)
    for(let px=0;px<W;px++){
      const sU=px/(W-1)
      const [lx,ly,a,front]=evalCoords(sU,tAll)
      const side=abs(lx)

      // Base de pele masculina caucasiana natural (unificada com braços/mãos/orelhas).
      let r=213, gv=161, b=143

      // Micro-variação orgânica multi-escala (melanina suave + poros finos).
      const macro=(vnoise(px*.032,py*.032)-.5)*7.5+(vnoise(px*.09,py*.09)-.5)*4.5
      const pore=(vnoise(px*.46,py*.46)-.5)*5.0
      r+=macro+pore*.78; gv+=macro*.88+pore*.70; b+=macro*.80+pore*.66

      if(front>.02){
        // 1. Zonas cromáticas anatômicas (testa levemente dourada, bochechas/nariz rosados, mandíbula masculina barbeada).
        const forehead=g(ly-1.720,.034)*g(side,.052)*front
        r+=forehead*5; gv+=forehead*3.5; b-=forehead*1.5

        const cheekBlush=g(side-.038,.024)*g(ly-1.648,.026)*front
        const noseBlush=g(side,.014)*g(ly-1.646,.019)*front
        const blush=clamp(cheekBlush*.88+noseBlush*1.05,0,1)
        r+=blush*12; gv-=blush*6.5; b-=blush*5.5

        // Sombra masculina muito sutil de barba recém-barbeada na zona perioral e queixo.
        const beardZone=(g(side,.044)*g(ly-1.592,.022)+g(side-.038,.018)*g(ly-1.608,.020)*.55)*front
        const beardMask=clamp(beardZone,0,1)*(1-g(side,.027)*g(ly-mouthY,.010))
        r-=beardMask*9.5; gv-=beardMask*7.0; b-=beardMask*3.0

        // 2. Região periocular: olhar calmo/firme (pálpebra superior baixa cobrindo o topo da íris + AO sob a arcada!).
        const uEye=(side-eyeX)/.0148
        const yUp=eyeY+.0034*(1-uEye*uEye)-.0005*uEye
        const yLo=eyeY-.0036*(1-uEye*uEye)+.0005*uEye
        const inEyeX=clamp((1.05-abs(uEye))/.18)

        // Sombra natural profunda sob a arcada supraorbital (dá olhar masculino marcante e realismo!).
        const browShadow=g(ly-(yUp+.0062),.0052)*g(side-eyeX,.019)*front
        const creaseShade=g(ly-(yUp+.0036),.0024)*inEyeX*front
        const underEye=g(ly-(yLo-.0040),.0044)*g(side-eyeX,.016)*front
        r-=browShadow*16+creaseShade*24+underEye*11
        gv-=browShadow*17+creaseShade*24+underEye*13
        b-=browShadow*14+creaseShade*20+underEye*9

        // Margem ciliar superior (linha natural dos cílios) e inferior muito suave.
        const lashLine=g(ly-(yUp+.0004),.0013)*clamp((.98-abs(uEye))/.14)*front
        const loLash=g(ly-(yLo-.0005),.0011)*clamp((.88-abs(uEye))/.16)*front
        r-=lashLine*62+loLash*18; gv-=lashLine*58+loLash*18; b-=lashLine*52+loLash*16

        // Cavidade orbital interna (atrás do globo 3D) + carúncula rosada no canto interno.
        const insideSocket=clamp((yUp-ly)/.0010)*clamp((ly-yLo)/.0010)*clamp((.98-abs(uEye))/.10)*front
        if(insideSocket>0){
          r=r*(1-insideSocket)+82*insideSocket
          gv=gv*(1-insideSocket)+48*insideSocket
          b=b*(1-insideSocket)+46*insideSocket
        }
        const caruncle=g(side-.0166,.0024)*g(ly-(eyeY-.0005),.0020)*front
        r=r*(1-caruncle*.65)+194*caruncle*.65
        gv=gv*(1-caruncle*.65)+106*caruncle*.65
        b=b*(1-caruncle*.65)+102*caruncle*.65

        // 3. Sombreamento lateral da ponte nasal, sulco alar e narinas discretas apontadas para baixo.
        const noseSideAO=g(side-.0115,.0055)*g(ly-1.656,.018)*front
        const nostrilAO=g(side-.0078,.0034)*g(ly-1.6350,.0019)*front
        const alarAO=g(side-.0175,.0032)*g(ly-1.6395,.0058)*front
        const underTipAO=g(side,.011)*g(ly-1.6345,.0032)*front
        r-=noseSideAO*9+alarAO*16+underTipAO*14
        gv-=noseSideAO*10+alarAO*16+underTipAO*15
        b-=noseSideAO*8+alarAO*13+underTipAO*12
        r=r*(1-nostrilAO*.76)+58*nostrilAO*.76
        gv=gv*(1-nostrilAO*.76)+34*nostrilAO*.76
        b=b*(1-nostrilAO*.76)+30*nostrilAO*.76

        // 4. Lábios masculinos naturais (sem vinco central, cor rosada-terrosa rica, fenda oral bem definida).
        const lipSpan=clamp((.0268-side)/.0048)
        const smileCurve=.0010*pow(clamp(side/.026),2.2)
        const lineY=mouthY+smileCurve
        // Arco do cupido suave e simétrico (sem cúspide em x = 0!).
        const cupid=(g(lx-.0058,.0095)+g(lx+.0058,.0095))*.0038+.0020*g(lx,.016)
        const upLipTop=lineY+cupid*lipSpan
        const loLipBot=lineY-.0074*g(lx,.0185)*lipSpan
        const lipMask=clamp((upLipTop-ly)/.0015)*clamp((ly-loLipBot)/.0018)*lipSpan*front
        if(lipMask>0){
          const lipTex=(vnoise(px*.65,py*.16)-.5)*9
          // Lábio superior levemente mais sombreado; centro do lábio inferior mais iluminado/hidratado.
          const upperShade=ly>lineY ? .91 : 1.04
          const lr=(191+lipTex)*upperShade, lg=(115+lipTex*.62)*upperShade, lb=(111+lipTex*.62)*upperShade
          r=r*(1-lipMask)+lr*lipMask
          gv=gv*(1-lipMask)+lg*lipMask
          b=b*(1-lipMask)+lb*lipMask
          // Fenda oral (linha de contato natural dos lábios).
          const slit=g(ly-lineY,.0012)*lipSpan*front
          r=r*(1-slit*.64)+76*slit*.64
          gv=gv*(1-slit*.64)+40*slit*.64
          b=b*(1-slit*.64)+42*slit*.64
        }
        // Sombra natural nas comissuras (cantos da boca), sob o lábio inferior e sulcos nasolabiais leves.
        const cornerAO=g(side-.0262,.0034)*g(ly-(mouthY+.0009),.0030)*front
        const chinCrease=g(lx,.018)*g(ly-1.598,.0042)*front
        const nasolabial=g(side-(.020+clamp(1.638-ly,0,.025)*.38),.0035)*g(ly-1.624,.012)*front
        r-=cornerAO*24+chinCrease*15+nasolabial*8
        gv-=cornerAO*22+chinCrease*15+nasolabial*9
        b-=cornerAO*19+chinCrease*12+nasolabial*7
      }

      // Sombra submandibular suave (separa visualmente o queixo/mandíbula do pescoço sem linha dura).
      const subNeck=g(ly-1.564,.016)*clamp(front*.85+.25)
      r-=subNeck*15; gv-=subNeck*15; b-=subNeck*12

      const k=(py*W+px)*4
      ad[k]=clamp(Math.round(r),0,255)
      ad[k+1]=clamp(Math.round(gv),0,255)
      ad[k+2]=clamp(Math.round(b),0,255)
      ad[k+3]=255
    }
  }
  actx.putImageData(aImg,0,0)

  // Pintura de fios das sobrancelhas: BAIXAS, RETAS e MASCULINAS (fiel ao olhar firme do Rodrigo na foto!).
  for(const sign of [-1,1]){
    // Base sutil difusa sob os fios para dar corpo sem borda dura.
    for(let i=0;i<1800;i++){
      const t=rand() // 0 glabela -> 1 cauda lateral
      const xWorld=sign*(.0110+t*.0395)
      // Desenho masculino quase reto e baixo (y ≈ 1.6885), acompanhando a arcada sem arcar para cima!
      const arch=.0016*sin(t*PI*.82)-.0018*pow(t,2.0)
      const yWorld=1.6885+arch+(rand()-.5)*(.0056*(1-.42*t*t))
      const aApprox=Math.asin(clamp(xWorld/.0765,-.95,.95))
      let aRaw=aApprox
      for(let k=0;k<4;k++) aRaw-=(aRaw-.58*sin(aRaw)-aApprox)/(1-.58*cos(aRaw))
      const u=.5+aRaw/tau
      let lo=.50, hi=.82
      for(let k=0;k<8;k++){
        const mid=(lo+hi)*.5
        if(evalCoords(u,mid)[1]<yWorld) lo=mid; else hi=mid
      }
      const v=(lo+hi)*.5
      const px=u*W, py=(1-v)*H
      const dirX=sign*(2.6+rand()*2.5)
      const dirY=-(1.2*(1-t)-1.4*t+(rand()-.5)*.9)
      const tone=66+Math.floor(rand()*44)
      const alpha=(.15+.26*rand())*sin(t*PI*.92+.10)
      actx.strokeStyle=`rgba(${tone+14},${tone+4},${tone-3},${alpha})`
      actx.lineWidth=.65+rand()*.65
      actx.beginPath(); actx.moveTo(px,py); actx.lineTo(px+dirX,py+dirY); actx.stroke()
    }
  }

  // RoughnessMap (256x256) + NormalMap (256x256) leves (mantém GLB <= 4.3 MB com micro-poros nítidos!).
  for(let py=0;py<M;py++){
    const tAll=1-py/(M-1)
    for(let px=0;px<M;px++){
      const sU=px/(M-1)
      const [lx,ly,a,front]=evalCoords(sU,tAll)
      const side=abs(lx)
      let rv=.76
      let hv=.50+(vnoise(px*.85,py*.85)-.5)*.16+(vnoise(px*.30,py*.30)-.5)*.08
      if(front>.05){
        const tZone=(g(side,.018)*g(ly-1.656,.032)+g(side,.034)*g(ly-1.716,.024)*.7)*front
        rv-=clamp(tZone,0,1)*.17
        const lipSpan=clamp((.0268-side)/.0048)
        const lineY=mouthY+.0010*pow(clamp(side/.026),2.2)
        const lipM=clamp((lineY+.0054*lipSpan-ly)/.0018)*clamp((ly-(lineY-.0072*lipSpan))/.0018)*lipSpan*front
        if(lipM>0){
          rv=rv*(1-lipM)+.40*lipM
          hv+=(vnoise(px*1.2,py*.20)-.5)*.22*lipM
        }
        const browM=g(ly-1.689,.0048)*clamp((.051-side)/.006)*clamp((side-.010)/.005)*front
        rv+=browM*.16
        hv+=(vnoise(px*1.0,py*.45)-.5)*.18*browM
      }
      const rByte=clamp(Math.round(rv*255),40,245)
      const hByte=clamp(Math.round(hv*255),40,215)
      const k=(py*M+px)*4
      rd[k]=rd[k+1]=rd[k+2]=rByte; rd[k+3]=255
      hd[k]=hd[k+1]=hd[k+2]=hByte; hd[k+3]=255
    }
  }
  rctx.putImageData(rImg,0,0)
  hctx.putImageData(hImg,0,0)

  const faceMap=new T.CanvasTexture(albedo); faceMap.colorSpace=T.SRGBColorSpace; faceMap.userData.mimeType='image/jpeg'
  const roughMap=new T.CanvasTexture(rough)
  const faceNormal=heightToNormalTexture(normH,.50,1,1)
  return {faceMap,roughMap,faceNormal}
}

// Textura 256x256 do globo ocular 3D: esclera natural (nunca branco fluorescente) + íris cinza-azulada sóbria fiel ao Rodrigo.
function buildEyeTexture(){
  const E=256
  const c=document.createElement('canvas'); c.width=c.height=E
  const ctx=c.getContext('2d')
  const bg=ctx.createRadialGradient(E/2,E/2,E*.06,E/2,E/2,E*.52)
  bg.addColorStop(0,'#ded6d0')
  bg.addColorStop(.48,'#cfc3bc')
  bg.addColorStop(.80,'#b89a93')
  bg.addColorStop(1,'#946f69')
  ctx.fillStyle=bg; ctx.fillRect(0,0,E,E)

  for(let i=0;i<24;i++){
    const ang=rand()*tau, r0=E*.16+rand()*E*.18
    ctx.strokeStyle=`rgba(175,98,94,${.05+.06*rand()})`
    ctx.lineWidth=.6+rand()*.5
    ctx.beginPath()
    let x=E/2+cos(ang)*r0, y=E/2+sin(ang)*r0
    ctx.moveTo(x,y)
    for(let s=0;s<3;s++){
      x+=cos(ang+(rand()-.5)*.9)*(4+rand()*5)
      y+=sin(ang+(rand()-.5)*.9)*(4+rand()*5)
      ctx.lineTo(x,y)
    }
    ctx.stroke()
  }

  // Compensação 2:1 equiretangular para a íris sair perfeitamente circular na esfera.
  const rx=E*.074, ry=E*.148
  ctx.save()
  ctx.translate(E/2,E/2)
  ctx.scale(rx,ry)

  // Íris cinza-azulada sóbria e natural (como na foto real do Rodrigo, sem turquesa artificial!).
  const irisG=ctx.createRadialGradient(0,0,.20,0,0,1.02)
  irisG.addColorStop(0,'#0e1214')
  irisG.addColorStop(.32,'#585c4f') // colarete cinza-avelã discreto
  irisG.addColorStop(.54,'#5c6e73') // cinza-azulado sóbrio
  irisG.addColorStop(.82,'#3f4f57') // ardósia escuro
  irisG.addColorStop(.95,'#232d33') // anel límbico escuro
  irisG.addColorStop(1,'rgba(35,45,51,0)')
  ctx.fillStyle=irisG
  ctx.beginPath(); ctx.arc(0,0,1.03,0,tau); ctx.fill()

  for(let i=0;i<200;i++){
    const a=rand()*tau, r1=.32+rand()*.12, r2=.84+rand()*.12
    const light=rand()>.44
    ctx.strokeStyle=light?`rgba(130,148,152,${.14+.20*rand()})`:`rgba(28,38,44,${.15+.20*rand()})`
    ctx.lineWidth=.014+rand()*.016
    ctx.beginPath()
    ctx.moveTo(cos(a)*r1,sin(a)*r1)
    ctx.lineTo(cos(a+(rand()-.5)*.08)*r2,sin(a+(rand()-.5)*.08)*r2)
    ctx.stroke()
  }

  // Pupila negra profunda (~36% da íris para olhar natural, nunca arregalado!).
  const pupG=ctx.createRadialGradient(0,0,0,0,0,.38)
  pupG.addColorStop(0,'#050709')
  pupG.addColorStop(.80,'#080b0e')
  pupG.addColorStop(1,'rgba(12,16,20,0)')
  ctx.fillStyle=pupG
  ctx.beginPath(); ctx.arc(0,0,.39,0,tau); ctx.fill()
  ctx.restore()

  // Sombra forte da pálpebra superior sobre o topo do globo ocular (elimina 100% o efeito "olho de boneca"!).
  const lidAO=ctx.createLinearGradient(0,E*.34,0,E*.51)
  lidAO.addColorStop(0,'rgba(24,14,14,0.62)')
  lidAO.addColorStop(.55,'rgba(24,14,14,0.28)')
  lidAO.addColorStop(1,'rgba(24,14,14,0)')
  ctx.fillStyle=lidAO; ctx.fillRect(0,E*.22,E,E*.30)

  const eyeMap=new T.CanvasTexture(c)
  eyeMap.colorSpace=T.SRGBColorSpace
  eyeMap.userData.mimeType='image/jpeg'
  return eyeMap
}

// Gera normalMap GLTF-compatível (espaço tangente) a partir de um canvas de altura (canal R).
function heightToNormalTexture(hCanvas,strength=1.4,repeatX=1,repeatY=1){
  const w=hCanvas.width, h=hCanvas.height
  const src=hCanvas.getContext('2d').getImageData(0,0,w,h).data
  const out=document.createElement('canvas')
  out.width=w; out.height=h
  const octx=out.getContext('2d')
  const img=octx.createImageData(w,h), dst=img.data
  const sample=(x,y)=>src[(((y+h)%h)*w+((x+w)%w))*4]/255
  for(let y=0;y<h;y++){
    for(let x=0;x<w;x++){
      const tl=sample(x-1,y-1), tc=sample(x,y-1), tr=sample(x+1,y-1)
      const ml=sample(x-1,y),                   mr=sample(x+1,y)
      const bl=sample(x-1,y+1), bc=sample(x,y+1), br=sample(x+1,y+1)
      const dx=((tr+2*mr+br)-(tl+2*ml+bl))*strength
      const dy=((bl+2*bc+br)-(tl+2*tc+tr))*strength
      const nz=1, inv=1/sqrt(dx*dx+dy*dy+nz*nz)
      const k=(y*w+x)*4
      dst[k]=Math.round((-dx*inv*.5+.5)*255)
      dst[k+1]=Math.round((-dy*inv*.5+.5)*255)
      dst[k+2]=Math.round((nz*inv*.5+.5)*255)
      dst[k+3]=255
    }
  }
  octx.putImageData(img,0,0)
  const tex=new T.CanvasTexture(out)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.repeat.set(repeatX,repeatY)
  return tex
}

function buildBodyPBRTextures(){
  // Texturas PBR leves (128x128 com RepeatWrapping) para manter o GLB enxuto (<= 4 MB) sem perder micro-relevo real.
  // 1. Pele corporal (braços/mãos): tom natural calibrado com a foto frontal + poros finos em normalMap.
  const skC=document.createElement('canvas'), skH=document.createElement('canvas')
  skC.width=skC.height=skH.width=skH.height=128
  const sctx=skC.getContext('2d'), shctx=skH.getContext('2d')
  sctx.fillStyle='#d6a391'; sctx.fillRect(0,0,128,128)
  shctx.fillStyle='#808080'; shctx.fillRect(0,0,128,128)
  for(let i=0;i<5500;i++){
    const x=rand()*128, y=rand()*128, r=.6+rand()*1.2
    const warm=rand()>.5
    sctx.fillStyle=warm?`rgba(224,174,158,${.05+.07*rand()})`:`rgba(182,128,112,${.05+.06*rand()})`
    sctx.fillRect(x,y,r,r)
    const hv=Math.round(114+rand()*28)
    shctx.fillStyle=`rgb(${hv},${hv},${hv})`
    shctx.fillRect(x,y,r,r)
  }
  const skinMap=new T.CanvasTexture(skC)
  skinMap.wrapS=skinMap.wrapT=T.RepeatWrapping; skinMap.repeat.set(4,8)
  skinMap.colorSpace=T.SRGBColorSpace
  const skinNormal=heightToNormalTexture(skH,.45,4,8)

  // 2. Jeans sarja fina (twill diagonal 45° limpo, sem efeito ondulado/zebra) + micro-relevo real.
  const dnC=document.createElement('canvas'), dnH=document.createElement('canvas')
  dnC.width=dnC.height=dnH.width=dnH.height=128
  const dctx=dnC.getContext('2d'), dhctx=dnH.getContext('2d')
  for(let y=0;y<128;y++){
    for(let x=0;x<128;x++){
      const twill=((x+y)%4)<2 ? 1 : -1
      const warp=((x%2)===0 ? .6 : -.6)
      const n=(rand()-.5)*7
      const r=clamp(Math.round(30+twill*3+warp*2+n),20,52)
      const gv=clamp(Math.round(43+twill*4+warp*2.5+n),28,68)
      const b=clamp(Math.round(62+twill*5.5+warp*3.5+n),42,92)
      dctx.fillStyle=`rgb(${r},${gv},${b})`; dctx.fillRect(x,y,1,1)
      const hv=clamp(Math.round(128+twill*15+warp*6+n),80,176)
      dhctx.fillStyle=`rgb(${hv},${hv},${hv})`; dhctx.fillRect(x,y,1,1)
    }
  }
  const denimMap=new T.CanvasTexture(dnC)
  denimMap.wrapS=denimMap.wrapT=T.RepeatWrapping; denimMap.repeat.set(10,22)
  denimMap.colorSpace=T.SRGBColorSpace
  const denimNormal=heightToNormalTexture(dnH,.55,10,22)

  // 3. Malha de algodão (normalMap leve para camiseta/mangas).
  const teH=document.createElement('canvas')
  teH.width=teH.height=128
  const thctx=teH.getContext('2d')
  for(let y=0;y<128;y+=2){
    for(let x=0;x<128;x+=2){
      const knit=(((x>>1)+(y>>1))&1)?140:116
      const hv=clamp(Math.round(knit+(rand()-.5)*14),88,168)
      thctx.fillStyle=`rgb(${hv},${hv},${hv})`; thctx.fillRect(x,y,2,2)
    }
  }
  const cottonNormal=heightToNormalTexture(teH,.45,14,16)

  // 4. Couro granulado para a bota.
  const btC=document.createElement('canvas'), btH=document.createElement('canvas')
  btC.width=btC.height=btH.width=btH.height=128
  const bctx=btC.getContext('2d'), bhctx=btH.getContext('2d')
  bctx.fillStyle='#5c3a28'; bctx.fillRect(0,0,128,128)
  bhctx.fillStyle='#808080'; bhctx.fillRect(0,0,128,128)
  for(let i=0;i<3600;i++){
    const x=rand()*128, y=rand()*128, w=1+rand()*2.0, h=1+rand()*1.8
    const delta=(rand()-.5)*20
    bctx.fillStyle=`rgba(${clamp(Math.round(92+delta),52,126)},${clamp(Math.round(58+delta*.7),32,88)},${clamp(Math.round(40+delta*.5),22,66)},.30)`
    bctx.fillRect(x,y,w,h)
    const hv=clamp(Math.round(128+delta*1.6),78,178)
    bhctx.fillStyle=`rgb(${hv},${hv},${hv})`; bhctx.fillRect(x,y,w,h)
  }
  const bootMap=new T.CanvasTexture(btC)
  bootMap.wrapS=bootMap.wrapT=T.RepeatWrapping; bootMap.repeat.set(4,4)
  bootMap.colorSpace=T.SRGBColorSpace
  const bootNormal=heightToNormalTexture(btH,.70,4,4)

  return {skinMap,skinNormal,denimMap,denimNormal,cottonNormal,bootMap,bootNormal}
}

async function build(){
 const pbr=buildBodyPBRTextures()
 const eyeMap=buildEyeTexture()
 // Braços, mãos e orelhas com tom unificado ao rosto pintado + micro-poros PBR em normalMap.
 const skin=fabric('Pele',0xffffff,.76,0,pbr.skinMap,{normalMap:pbr.skinNormal,normalScale:new T.Vector2(.28,.28)})
 // Material PBR dos globos oculares 3D (córnea úmida com brilho especular real dinâmico).
 const eyeMat=fabric('Olhos',0xffffff,.07,.02,eyeMap)
 const lashMat=fabric('Cílios',0x32261f,.88)
 const accents=fabric('Aço',0xc4b8a8,.26,.78), watch=fabric('Relógio',0x18191e,.4,.38)
 const denim=fabric('Jeans',0xffffff,.90,0,pbr.denimMap,{normalMap:pbr.denimNormal,normalScale:new T.Vector2(.24,.24)})
 const thread=fabric('Pesponto',0x72593a)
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
 const boot=fabric('Bota',0xffffff,.48,0,pbr.bootMap,{normalMap:pbr.bootNormal,normalScale:new T.Vector2(.38,.38)})
 const sole=fabric('Sola',0x231c17,.82)
 const tee=fabric('Camiseta',0x181a22,.91,0,null,{normalMap:pbr.cottonNormal,normalScale:new T.Vector2(.22,.22)})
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
 const shirt=fabric('Malha estampada',0xffffff,.92,0,printMap,{normalMap:pbr.cottonNormal,normalScale:new T.Vector2(.20,.20)})

 let frame=new T.Matrix4()
 function add(mat,geo,light=1){
   geo.applyMatrix4(frame)
   let color=geo.getAttribute('color')
   if(!color){
    color=new T.Float32BufferAttribute(new Float32Array(geo.getAttribute('position').count*3),3)
    for(let i=0;i<color.count;i++)color.setXYZ(i,light,light,light)
    geo.setAttribute('color',color)
   }
   if(!mat.map && !mat.roughnessMap && !mat.normalMap) geo.deleteAttribute('uv')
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
 // Loft anatômico orientado ao eixo do osso (Bishop / parallel-transport frame):
 // evita torções e garante seções transversais perpendiculares ao membro/dedo (fim do aspecto tubular).
 function loftLimb(mat,spineFn,upRef,nu,nv,sectionFn,reverse=false){
   const pts=[], tangents=[], normals=[], binormals=[]
   for(let j=0;j<=nv;j++)pts.push(vec(...spineFn(j/nv)))
   for(let j=0;j<=nv;j++){
     const p0=pts[max(0,j-1)], p1=pts[min(nv,j+1)]
     tangents.push(p1.clone().sub(p0).normalize())
   }
   const n0=vec(...upRef).addScaledVector(tangents[0],-vec(...upRef).dot(tangents[0])).normalize()
   normals.push(n0)
   binormals.push(new T.Vector3().crossVectors(tangents[0],n0).normalize())
   const q=new T.Quaternion()
   for(let j=1;j<=nv;j++){
     q.setFromUnitVectors(tangents[j-1],tangents[j])
     const nj=normals[j-1].clone().applyQuaternion(q)
     nj.addScaledVector(tangents[j],-nj.dot(tangents[j])).normalize()
     normals.push(nj)
     binormals.push(new T.Vector3().crossVectors(tangents[j],nj).normalize())
   }
   grid(mat,nu,nv,(u,v)=>{
     const j=Math.round(v*nv), a=tau*(u-.5)
     const [rB,rN,dT=0,light=1,uvS=u,uvT=v]=sectionFn(a,v,tangents[j],normals[j],binormals[j])
     const P=pts[j], N=normals[j], B=binormals[j], Tvec=tangents[j]
     return [
       P.x+B.x*rB+N.x*rN+Tvec.x*dT,
       P.y+B.y*rB+N.y*rN+Tvec.y*dT,
       P.z+B.z*rB+N.z*rN+Tvec.z*dT,
       light,uvS,uvT
     ]
   },reverse,true)
   return {pts,tangents,normals,binormals}
 }
 const ring=(fn,n=36)=>Array.from({length:n},(_,i)=>fn(tau*i/n).slice(0,3))
 const line=(fn,n=22)=>Array.from({length:n+1},(_,i)=>fn(i/n).slice(0,3))

 const turn=.22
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
 // ESCULTURA FACIAL 3D 100% SIMÉTRICA E C∞ SUAVE (zero cúspide vertical no meio da boca/nariz, olhar calmo masculino,
 // contorno facial oval-firme fiel ao Rodrigo, pálpebras 3D abraçando globos oculares reais e nariz bem definido!).
 const eyeX=.0312, eyeY=1.678, eyeZ=.0704, eyeR=.0124
 const mouthY=1.6135
 const headLocal=(a,t)=>{
   const [y,r,back,front]=interp(skull,t)
   const c=cos(a), s=sin(a), fade=clamp(c*3.2)
   // Contorno facial oval-masculino real: afina suavemente a mandíbula inferior (abaixo de y=1.62) em direção ao queixo firme!
   const jawTaper=1-.13*clamp((1.626-y)/.052)*pow(max(0,c),.75)
   const x=r*s*jawTaper, side=abs(x)
   const bump=(x0,y0,wx,wy)=>g(side-x0,wx)*g(y-y0,wy)
   // Helper bilateral C∞ (soma de duas gaussianas simétricas -> ZERO vinco/cúspide em x = 0!).
   const pair=(x0,y0,wx,wy)=>(g(x-x0,wx)+g(x+x0,wx))*g(y-y0,wy)
   const chinMask=clamp((1.622-y)/.055)
   const expFront=.90-.14*clamp((y-1.61)/.07)+.34*chinMask
   const mid=(front+back)*.5, half=(front-back)*.5
   let z=mid+half*(c>0?pow(c,expFront):-pow(-c,.96))
   // Ângulo goníaco masculino suave (sem bloco quadrado na mandíbula).
   z+=.0026*g(side-.054,.014)*g(y-1.610,.018)*clamp(c*2+.3)

   // 1. Arcada supraorbital masculina baixa/firme, zigomático (maçãs do rosto) e cavidade orbital real.
   z+=fade*(
      .0056*bump(eyeX,1.6905,.028,.0085)   // arcada supraorbital masculina baixa (olhar firme!)
      +.0022*g(x,.014)*g(y-1.690,.008)     // glabela suave
      -.0062*bump(eyeX,eyeY,.021,.0132)    // concavidade orbital profunda
      +.0064*bump(.042,1.653,.024,.017)    // zigomático (maçã do rosto)
      +.0032*bump(.025,1.639,.019,.021)    // volume malar
      -.0026*bump(.050,1.618,.018,.017)    // plano submalar
      -.0024*bump(.067,1.685,.011,.022)    // têmpora
   )

   // 2. Abertura palpebral calma/masculina (pálpebra superior cobre o quarto superior da íris, zero olhar arregalado!).
   if(fade>.15 && side>.011 && side<.051 && y>1.663 && y<1.693){
     const uEye=(side-eyeX)/.0148
     const yUp=eyeY+.0034*(1-uEye*uEye)-.0005*uEye
     const yLo=eyeY-.0036*(1-uEye*uEye)+.0005*uEye
     const dx=side-eyeX, dy=y-eyeY
     const r2=eyeR*eyeR-dx*dx-dy*dy
     const zSphere=eyeZ+sqrt(max(0,r2))
     const inX=clamp((1.03-abs(uEye))/.14)
     const openMask=clamp((yUp-y)/.0012)*clamp((y-yLo)/.0012)*inX*fade
     if(openMask>0){
       const targetBack=.0670
       z=z*(1-openMask)+min(z,targetBack)*openMask
     }
     // Borda espessa das pálpebras + peso masculino da dobra palpebral superior.
     const upRim=g(y-(yUp+.0013),.0021)*clamp((1.06-abs(uEye))/.18)*fade
     const loRim=g(y-(yLo-.0012),.0021)*clamp((1.06-abs(uEye))/.18)*fade
     const lidTarget=max(z,zSphere+.0022)
     const rimW=clamp(upRim*.94+loRim*.86,0,1)
     z=z*(1-rimW)+lidTarget*rimW
     z-=fade*.0026*g(y-(yUp+.0040),.0018)*clamp((1.00-abs(uEye))/.18) // sulco palpebral
     z+=fade*.0024*g(y-(yUp+.0068),.0028)*clamp((1.06-abs(uEye))/.20) // dobra masculina encapuzada
     z-=fade*.0012*g(y-(yLo-.0042),.0024)*clamp((.94-abs(uEye))/.22)  // prega infraorbital
   }

   // 3. Nariz masculino 3D refinado (C∞ em x = 0!): dorso mais definido, ponta levemente alongada, narinas discretas para baixo.
   const noseWidth=.0078+.0042*g(y-1.642,.015)
   z+=fade*(
     -.0026*g(x,.0095)*g(y-1.678,.0075)       // násio
     +.0164*g(x,noseWidth)*g(y-1.656,.029)    // dorso nasal masculino limpo
     +.0128*g(x,.0112)*g(y-1.6415,.0108)      // ponta do nariz firme e proporcional
     +.0042*g(x,.0064)*g(y-1.6410,.0068)      // definição da ponta (tip)
     +.0088*pair(.0128,1.6395,.0064,.0068)    // asas do nariz compactas (C∞!)
     -.0036*pair(.0182,1.6390,.0034,.0062)    // sulco alar
     +.0040*g(x,.0034)*g(y-1.6352,.0050)      // columela
     -.0052*pair(.0078,1.6350,.0032,.0018)    // narinas escavadas discretas voltadas para baixo
     -.0020*g(x,.012)*g(y-1.629,.0035)        // subnasal
     -.0014*g(x,.0032)*g(y-1.623,.0042)       // canaleta suave do filtro (só entre nariz e lábio superior!)
     +.0012*pair(.0052,1.623,.0028,.0040)     // cristas suaves do filtro (NUNCA desce para os lábios!)
   )

   // 4. Boca e lábios 3D perfeitamente C∞ (ZERO vinco vertical no meio da boca!), expressão calma/confiante e queixo oval-firme.
   const lipSpan=clamp((.0272-side)/.0052)
   const lineY=mouthY+.0010*pow(clamp(side/.026),2.2)
   const upLipPeak=lineY+.0034+.0007*(g(x-.0058,.0055)+g(x+.0058,.0055))-.0005*g(x,.0038)
   const loLipPeak=lineY-.0046
   z+=fade*(
     (.0046*pair(.0065,upLipPeak,.0115,.0038)+.0024*g(x,.016)*g(y-upLipPeak,.0038))*lipSpan // lábio superior C∞
     +.0068*g(x,.0175)*g(y-loLipPeak,.0046)*lipSpan                                         // lábio inferior cheio C∞
     -.0046*g(x,.0235)*g(y-lineY,.0015)*lipSpan                                             // fenda oral 3D limpa
     -.0032*pair(.0262,mouthY+.0009,.0038,.0034)                                            // comissuras suaves
     -.0016*pair(.020+clamp(1.638-y,0,.025)*.38,1.624,.0034,.0120)                          // sulco nasolabial jovem
     -.0034*g(x,.018)*g(y-1.597,.0048)                                                      // sulco mentolabial
     +.0054*g(x,.019)*g(y-1.577,.0120)                                                      // queixo masculino oval-firme
   )

   const dim=(.992+.008*rand())*(1-.075*clamp((1.576-y)/.026))
     *(1-.17*clamp((y-1.705)/.045))
     *(1-.05*g(c-.02,.40)*g(y-1.678,.035))
   return [x,y,z,[dim,dim*.996,dim*.992]]
 }
 const head=headLocal

 // MALHA ÚNICA CONTÍNUA PESCOÇO + SUBMENTO + MANDÍBULA + CABEÇA (contorno inferior oval-firme, sem maxilar quadrado!).
 const neckJoin=[
   [1.435, 1.435, 1.435, .104, -.096,  .060, 0.00], // base trapézio / gola
   [1.475, 1.475, 1.475, .084, -.089,  .055, 0.08], // base do pescoço
   [1.508, 1.508, 1.508, .066, -.080,  .050, 0.22], // fúrcula esternal
   [1.540, 1.542, 1.544, .0580,-.073,  .049, 0.44], // pomo de Adão / pescoço médio
   [1.556, 1.568, 1.580, .0565,-.070,  .049, 0.68], // garganta / pescoço alto
   [1.560, 1.582, 1.594, .0565,-.070,  .068, 0.86], // submento (avança sob o queixo)
   [1.566, 1.592, 1.605, .0575,-.071,  .086, 0.96], // linha inferior da mandíbula (oval, sem bloco!)
   [1.574, 1.600, 1.612, .0585,-.072,  .093, 1.00], // acoplamento suave com skull linha 5
 ]
 const neckHeadSplit=.32

 // Avaliador compartilhado de coordenadas locais (lx, ly, a, front) para garantir alinhamento 1:1 entre escultura 3D e pintura PBR!
 const evalHeadNeckLocalCoords=(sU,tAll)=>{
   const aRaw=tau*(sU-.5)
   const a=aRaw-.58*sin(aRaw)
   const c=cos(a), s=sin(a), front=max(c,0), back=max(-c,0)
   if(tAll<=neckHeadSplit){
     const tn=tAll/neckHeadSplit
     const [yF,yL,yB,rLat]=interp(neckJoin,tn)
     const wF=pow(front,1.35), wB=pow(back,1.35), wL=max(0,1-wF-wB)
     return [rLat*s, yF*wF+yL*wL+yB*wB, a, front]
   }
   const tc=(tAll-neckHeadSplit)/(1-neckHeadSplit)
   const tSkull=.2778+tc*(1-.2778)
   const [y,r]=interp(skull,tSkull)
   const jawTaper=1-.13*clamp((1.626-y)/.052)*pow(max(0,c),.75)
   let lx=r*s*jawTaper, ly=y
   const blendZone=clamp(1-tc/.18)
   if(blendZone>0){
     const k=blendZone*blendZone*(3-2*blendZone)
     const [yF,yL,yB,rLat]=neckJoin[neckJoin.length-1]
     const wF=pow(front,1.35), wB=pow(back,1.35), wL=max(0,1-wF-wB)
     lx=lx*(1-k)+(rLat*s)*k
     ly=ly*(1-k)+(yF*wF+yL*wL+yB*wB)*k
   }
   return [lx,ly,a,front]
 }

 // Pinta o atlas PBR (albedo + roughnessMap + normalMap) perfeitamente sincronizado com a escultura 3D!
 const {faceMap, roughMap, faceNormal}=buildPaintedFaceTextures(evalHeadNeckLocalCoords)
 const face=fabric('Pele · rosto',0xffffff,1,0,faceMap,{
   roughnessMap:roughMap,
   normalMap:faceNormal,
   normalScale:new T.Vector2(.24,.24)
 })

 // Malha otimizada de alta nitidez (144 x 184) para pálpebras, narinas e lábios sem inflar o GLB!
 grid(face,144,184,(sU,tAll)=>{
   const aRaw=tau*(sU-.5)
   const a=aRaw-.58*sin(aRaw)
   const c=cos(a), s=sin(a), front=max(c,0), back=max(-c,0)
   if(tAll<=neckHeadSplit){
     const tn=tAll/neckHeadSplit
     const [yF,yL,yB,rLat,zB,zF,rotF]=interp(neckJoin,tn)
     const wF=pow(front,1.35), wB=pow(back,1.35), wL=max(0,1-wF-wB)
     const y=yF*wF+yL*wL+yB*wB
     const mid=(zF+zB)*.5, half=(zF-zB)*.5
     const expF=1.08+.16*clamp((tn-.60)/.40)
     let lx=rLat*s
     let lz=mid+half*(c>0?pow(c,expF):-pow(-c,.96))
     const neckEnv=clamp((.85-tn)/.28)
     const scmAngle=.26+1.00*clamp((tn-.12)/.68)
     const scm=g(abs(a)-scmAngle,.15)*g(tn-.42,.28)*neckEnv
     const notch=-.0042*g(a,.20)*g(tn-.25,.11)*front
     const adam=.0028*g(a,.19)*g(y-1.540,.013)*front*neckEnv
     const trap=.0095*g(abs(abs(a)-PI/2),.44)*g(tn-.14,.18)
     const napeGroove=-.0016*g(abs(a)-PI,.22)*g(tn-.42,.24)*back*neckEnv
     const d=.0034*scm+notch+adam+trap+napeGroove
     lx+=d*s; lz+=d*c
     const rotY=turn*rotF
     const zOff=.008*rotF
     const cr=cos(rotY), sr=sin(rotY)
     const wx=lx*cr+lz*sr
     const wz=-lx*sr+lz*cr+zOff
     const subShadow=1-.12*g(tn-.72,.15)*clamp(front*.85+.30)-.035*abs(notch)/.0042+.030*scm
     const shade=(.985+.008*rand())*subShadow
     return [wx,y,wz,[shade,shade*.996,shade*.992],sU,tAll]
   }
   const tc=(tAll-neckHeadSplit)/(1-neckHeadSplit)
   const tSkull=.2778+tc*(1-.2778)
   const [hx,hy,hz,hCol]=headLocal(a,tSkull)
   let lx=hx, ly=hy, lz=hz
   const blendZone=clamp(1-tc/.18)
   if(blendZone>0){
     const k=blendZone*blendZone*(3-2*blendZone)
     const [yF,yL,yB,rLat,zB,zF]=neckJoin[neckJoin.length-1]
     const wF=pow(front,1.35), wB=pow(back,1.35), wL=max(0,1-wF-wB)
     const ny=yF*wF+yL*wL+yB*wB
     const mid=(zF+zB)*.5, half=(zF-zB)*.5
     const nx=rLat*s
     const nz=mid+half*(c>0?pow(c,1.22):-pow(-c,.96))
     lx=lx*(1-k)+nx*k
     ly=ly*(1-k)+ny*k
     lz=lz*(1-k)+nz*k
   }
   const subTail=1-.035*clamp(1-tc/.15)*clamp(front*.85+.30)
   const col=[hCol[0]*subTail,hCol[1]*subTail,hCol[2]*subTail]
   const cr=cos(turn), sr=sin(turn)
   const wx=lx*cr+lz*sr
   const wz=-lx*sr+lz*cr+.008
   return [wx,ly,wz,col,sU,tAll]
 })

 frame.makeRotationY(turn).setPosition(0,0,.008)

 // GLOBOS OCULARES 3D REAIS + LINHA DISCRETA DE CÍLIOS SUPERIORES (encaixados dentro das órbitas esculpidas!).
 for(const sign of [-1,1]){
   const eyeball=new T.SphereGeometry(eyeR,32,22)
   eyeball.rotateY(-PI/2).translate(sign*eyeX,eyeY,eyeZ)
   add(eyeMat,eyeball,1)
   const lashPts=[]
   for(let i=0;i<=16;i++){
     const u=-.92+i/16*1.84
     const sx=eyeX+u*.0148
     const sy=eyeY+.0034*(1-u*u)-.0005*u+.0003
     const dx=sx-eyeX, dy=sy-eyeY
     const sz=eyeZ+sqrt(max(0,eyeR*eyeR-dx*dx-dy*dy))+.0017
     lashPts.push([sign*sx,sy,sz])
   }
   cord(lashMat,lashPts,.00068,5,false,.95)
 }

 // Orelhas anatômicas arredondadas usando o material PBR unificado da pele (zero recorte de foto!).
 for(const sign of [-1,1]){
   const earP=(p,v,h=0)=>{
     const outScale=1-.20*pow(max(0,v),2.1)
     const xx=.068+.0265*p*outScale
     const yy=1.652+.0315*v
     const zz=.001-.0275*p-.0085*v+h
     return [sign*xx,yy,zz,.965,p*.5,v*.5+.5]
   }
   grid(skin,44,28,(u,v)=>{
     const a=(u-.5)*tau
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
     // Leve rubor sanguíneo natural na hélice/lóbulo e sombra suave dentro da concha!
     const baseL=.97+14*fold-.12*max(0,-cos(a))
     const blush=.035*clamp(p)
     pos[3]=[baseL*(1+blush),baseL*(1-blush*.5),baseL*(1-blush*.45)]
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

 // Torso e camiseta preta AÉROPOSTALE USA com ombros estruturados, escápulas suaves nas costas e gola ribana limpa.
 const torso=profile(shirt,[
  [ .958,.006,.013,.180,.130],[.964,.006,.014,.181,.132],[.990,.006,.014,.180,.129],
  [1.020,.008,.010,.175,.125],[1.057,.006,.006,.171,.118],[1.104,.004,.007,.170,.120],
  [1.180,.003,.005,.174,.123],[1.252,0,.002,.184,.130],[1.335,-.002,0,.197,.132],
  [1.398,-.004,-.002,.213,.129],[1.448,-.005,-.005,.226,.110],
  [1.478,-.004,-.008,.220,.098],[1.500,-.002,-.009,.188,.090],
  [1.512,0,-.011,.138,.084],[1.521,0,-.010,.088,.075],
  [1.524,0,-.010,.069,.070],[1.518,0,-.010,.064,.065]
 ],72,3,([x,y,z],a,t)=>{
   const flank=abs(sin(a)), c=cos(a)
   // Zera completamente dobras perto da gola (t > 0.80) para manter a gola circular e lisa.
   const collarQuiet=clamp((.86-t)/.16)
   const fold=(.0032*sin(12*a+7*t)+.0020*sin(27*a-5*t)+.0012*sin(48*a+11*t))*g(t-.35,.32)*collarQuiet
   const underarm=flank**3*(.0032*sin(y*50+sin(a*5)*2)+.0024*sin(21*a+y*3))*collarQuiet
   const creases=g(t-.21,.18)*(.0020*sin(115*y+5*a)+.0020*sin(78*y-7*a))*collarQuiet
   const scapula=.0055*g(abs(x)-.082,.048)*g(y-1.39,.065)*max(0,-c)
   const spineGroove=-.0040*g(x,.026)*g(y-1.26,.16)*max(0,-c)
   const v=fold+underarm+creases
   x+=sin(a)*v
   z+=c*v+.008*g(abs(x)-.074,.057)*g(y-1.373,.051)*max(0,c)-(scapula+spineGroove)
   y-=.031*g(t-1,.14)*pow(max(0,c),2)+.0028*sin(3*a+.2)*(1-t)*collarQuiet
   const shade=.96+v*11+.04*rand()-.20*g(t,.075)+scapula*8
   return [x,y,z,shade,clamp(.5+a*.442),clamp(1-(1.526-y)/.52)]
 })
 // Bainha inferior e gola ribana limpa.
 cord(tee,ring(a=>torso(a,.012),60),.0015,6,true,1.16)
 cord(tee,ring(a=>torso(a,.932),64),.0044,8,true,1.18)
 cord(tee,ring(a=>torso(a,.978),64),.0032,7,true,1.08)

 for(const s of [-1,1]){
   const armLift=s===1?.010:0
   // Manga integrada ao deltoide e escápulas (sem degrau quadrado nas costas).
   const sleeve=profile(tee,[
   [1.272,.222*s,-.004,.054,.057],[1.276,.222*s,-.004,.069,.075],[1.298,.217*s,-.007,.073,.081],
   [1.356,.206*s,-.010,.076,.089],[1.414,.195*s,-.011,.074,.095],[1.462,.176*s,-.011,.066,.087],
   [1.490,.150*s,-.011,.046,.070],[1.502,.128*s,-.010,.024,.044]
   ],44,3,([x,y,z],a,t)=>{
     const fold=(.0026*sin(7*a+4*t)+.0013*cos(13*a+3*t))*(1-.82*t)
     return [x+sin(a)*fold,y+(x*s-.212)*.22*(1-t)+armLift*.35,z+cos(a)*fold,.965+fold*16+.04*rand(),(a/tau+.5)*1.2,t]
   })
   cord(tee,ring(a=>sleeve(a,.195)),.0014,5,true,1.18)

   // Braço + Antebraço + Pulso + Palma em UMA ÚNICA malha contínua orientada ao eixo do osso
   // (zero emenda ou corte no punho; transição orgânica da pronação do antebraço direto para o dorso/palma).
   const wristPos=[.194*s,.916+armLift,.114]
   const O_wrist=vec(...wristPos)
   // Referencial de orientação da mão:
   // T_hand: pulso -> nós MCP; N_dorsum: dorso da mão (fora-frente); B_thumb: lado radial/polegar (+Z).
   const T_hand=vec(-.31*s,-.935,.165).normalize()
   const N_dorsum=vec(.78*s,-.22,.59)
   N_dorsum.addScaledVector(T_hand,-N_dorsum.dot(T_hand)).normalize()
   const B_thumb=new T.Vector3().crossVectors(T_hand,N_dorsum).multiplyScalar(s).normalize()
   const handPoint=(tDist,bOff,nOff)=>vec(
     O_wrist.x+T_hand.x*tDist+B_thumb.x*bOff+N_dorsum.x*nOff,
     O_wrist.y+T_hand.y*tDist+B_thumb.y*bOff+N_dorsum.y*nOff,
     O_wrist.z+T_hand.z*tDist+B_thumb.z*bOff+N_dorsum.z*nOff
   )
   const palmLen=.092
   const armHandPts=[
     [.209*s, 1.356+armLift, -.008],
     [.222*s, 1.288+armLift, -.001],
     [.237*s, 1.224+armLift,  .008],
     [.248*s, 1.164+armLift,  .025], // cotovelo
     [.244*s, 1.102+armLift,  .050], // antebraço proximal (braquiorradial)
     [.228*s, 1.030+armLift,  .078],
     [.211*s,  .966+armLift,  .101],
     [.202*s,  .938+armLift,  .109], // relógio
     wristPos,                        // punho (idx 8 -> vWrist = 8/12 = 0.6667)
     handPoint(.024,0,0).toArray(),   // carpo
     handPoint(.050,0,0).toArray(),   // palma média
     handPoint(.074,0,0).toArray(),   // linha dos nós MCP
     handPoint(palmLen,0,0).toArray(),// borda distal / membranas interdigitais
   ]
   const vWrist=8/12
   const armHandSpine=t=>interp(armHandPts,t)
   // Pré-calcula o frame de transporte paralelo no pulso para alinhar exatamente a pronação ao dorso (N_dorsum).
   const nvAH=72
   const ptsAH=[], tanAH=[], norAH=[], binAH=[]
   for(let j=0;j<=nvAH;j++)ptsAH.push(vec(...armHandSpine(j/nvAH)))
   for(let j=0;j<=nvAH;j++){
     const p0=ptsAH[max(0,j-1)], p1=ptsAH[min(nvAH,j+1)]
     tanAH.push(p1.clone().sub(p0).normalize())
   }
   const upA=vec(0,0,1)
   const n0A=upA.clone().addScaledVector(tanAH[0],-upA.dot(tanAH[0])).normalize()
   norAH.push(n0A)
   binAH.push(new T.Vector3().crossVectors(tanAH[0],n0A).normalize())
   const qAH=new T.Quaternion()
   for(let j=1;j<=nvAH;j++){
     qAH.setFromUnitVectors(tanAH[j-1],tanAH[j])
     const nj=norAH[j-1].clone().applyQuaternion(qAH)
     nj.addScaledVector(tanAH[j],-nj.dot(tanAH[j])).normalize()
     norAH.push(nj)
     binAH.push(new T.Vector3().crossVectors(tanAH[j],nj).normalize())
   }
   const jWrist=Math.round(vWrist*nvAH)
   // Ângulo exato que leva (norAH[jWrist], binAH[jWrist]) até N_dorsum e B_thumb.
   const targetPhi=Math.atan2(N_dorsum.dot(binAH[jWrist]),N_dorsum.dot(norAH[jWrist]))

   grid(skin,48,nvAH,(u,v)=>{
     const j=Math.round(v*nvAH), a=tau*(u-.5)
     const P=ptsAH[j], Tvec=tanAH[j], N=norAH[j], B=binAH[j]
     // Na porção do braço/antebraço (v <= vWrist), faz pronação suave até casar 100% com (N_dorsum, B_thumb) no pulso.
     if(v<=vWrist){
       const va=v/vWrist // 0 ombro -> 1 pulso
       const [rB0,rN0]=interp([
         [.050, .062], // sob a manga (deltoide/úmero)
         [.052, .059], // bíceps/tríceps
         [.049, .055], // braço distal
         [.045, .048], // cotovelo
         [.048, .050], // antebraço proximal (braquiorradial)
         [.042, .042], // meio do antebraço
         [.034, .031], // antebraço distal
         [.0295,.0235],// região do relógio
         [.0285,.0195],// punho (idêntico à base da palma!)
       ],va)
       const pronBlend=clamp((va-.42)/.58)
       const pron=targetPhi*(pronBlend*pronBlend*(3-2*pronBlend))
       // Orientação local rotacionada por pron: eN caminha para N_dorsum, eB caminha para B_thumb (com sinal s).
       const cp=cos(pron), sp=sin(pron)
       const eN=N.clone().multiplyScalar(cp).addScaledVector(B,sp).normalize()
       const eB=new T.Vector3().crossVectors(Tvec,eN).multiplyScalar(s).normalize()
       const ca=cos(a), sa=sin(a) // ca=+1 frente/dorso, sa=+1 radial/polegar
       const biceps=.0050*g(va-.24,.15)*pow(max(0,ca),1.6)
       const triceps=.0042*g(va-.22,.16)*pow(max(0,-ca),1.5)
       const cubital=-.0030*g(va-.42,.08)*pow(max(0,ca),2.0)
       const olecranon=.0034*g(va-.43,.07)*pow(max(0,-ca),2.6)
       const brachio=.0046*g(va-.54,.12)*pow(max(0,sa*.55+ca*.75),1.7)
       const ulnaKnob=.0020*g(va-.95,.055)*pow(max(0,-sa),1.8)*pow(max(0,ca),1.2)
       const rB=rB0+brachio*.65+ulnaKnob*.5
       const rN=rN0+biceps+triceps+cubital+olecranon+brachio*.45+ulnaKnob*.5
       const xP=P.x+eB.x*(rB*sa)+eN.x*(rN*ca)
       const yP=P.y+eB.y*(rB*sa)+eN.y*(rN*ca)
       const zP=P.z+eB.z*(rB*sa)+eN.z*(rN*ca)
       const shade=.955-.18*g(va,.09)-.045*g(va-.42,.06)+.028*biceps/.005+.016*rand()+.025*max(0,ca)
       return [xP,yP,zP,[shade,shade*.992,shade*.986],(a/tau+.5)*1.2,v*2.6]
     }
     // Porção da palma contínua a partir do punho (vp: 0 punho -> 1 borda distal fechada nos nós MCP).
     const vp=(v-vWrist)/(1-vWrist)
     const ca=cos(a), sa=sin(a) // ca=+1 dorso (+N_dorsum), ca=-1 palma (-N_dorsum), sa=+1 radial/polegar (+B_thumb)
     // Afinamento progressivo até a espessura exata dos dedos (1.08 cm cada lado) — elimina a "prateleira" sobre os nós MCP!
     const [bRad,bUln,dThick,pThick]=interp([
       [.0285,.0285,.0195,.0195], // punho (100% contínuo com va=1!)
       [.0345,.0310,.0180,.0210], // carpo
       [.0440,.0355,.0165,.0240], // eminência tenar (base do polegar)
       [.0430,.0380,.0148,.0192], // palma média
       [.0410,.0385,.0130,.0145], // metacarpos distais (abraça 100% a raiz do indicador e mínimo!)
       [.0398,.0372,.0116,.0118], // linha dos nós MCP (casa rente ao dorso/palma dos dedos!)
       [.0365,.0338,.0090,.0092], // membrana interdigital
       [.002, .002, .0010,.0010], // fechamento interno oculto dentro dos dedos
     ],vp)
     const bSide=sa>=0 ? bRad*sa : bUln*sa
     const arch=.0038*(1-sa*sa)*g(vp-.58,.32)
     const thenar=.0078*g(vp-.35,.22)*pow(max(0,sa),1.3)*pow(max(0,-ca),1.3)
     const hypothenar=.0038*g(vp-.46,.24)*pow(max(0,-sa),1.5)*pow(max(0,-ca),1.3)
     const tendons=.0010*sin(sa*10.5)**2*g(vp-.56,.26)*pow(max(0,ca),2)
     const knuckles=.0022*g(vp-.82,.09)*(.55+.45*cos(sa*11.5))*pow(max(0,ca),1.8)
     const thick=ca>=0 ? (dThick+tendons+knuckles)*ca : -(pThick+thenar+hypothenar)*(-ca)
     // Arco anatômico dos nós MCP (indicador/médio mais avançados, mínimo recuado).
     const knuckleArc=(.0040*g(sa-.30,.45)-.0085*pow(max(0,-sa),1.6))*clamp((vp-.28)/.72)
     // Fecha o último anel da palma recuando suavemente para dentro da linha MCP (evita bico entre o médio e anelar).
     const dist=(vp>.88 ? .88-(vp-.88)*.45 : vp)*palmLen+knuckleArc
     const Ppalm=handPoint(dist,bSide,thick+arch)
     const palmAO=1-.08*pow(max(0,-ca),1.5)*g(vp-.58,.30)*(1-sa*sa*.6)
     const webAO=1-.08*g(vp-.92,.06)
     const knuckleTint=knuckles/.0022
     const l=.955*palmAO*webAO+.014*rand()
     return [Ppalm.x,Ppalm.y,Ppalm.z,[l*(1+.022*knuckleTint),l*(1-.012*knuckleTint),l*(1-.016*knuckleTint)],(a/tau+.5)*1.2,v*2.6]
   },s<0,true)

   // Helper de dedo anatômico em 3 falanges (ou 2 no polegar) usando loftLimb perpendicular ao eixo.
   const buildFinger=(cfg)=>{
     const {root,dir0,nUp,len,rBase,j1,j2,bend1,bend2,isThumb=false}=cfg
     const N0=nUp.clone().addScaledVector(dir0,-nUp.dot(dir0)).normalize()
     const spineFn=t=>{
       const steps=24, dt=t/steps
       let px=root.x, py=root.y, pz=root.z
       const d=dir0.clone(), n=N0.clone()
       for(let k=0;k<steps;k++){
         const tk=(k+.5)*dt
         const flex=bend1*clamp((tk-j1+.08)/.16)+(j2<1?bend2*clamp((tk-j2+.07)/.14):0)+.10*tk
         const cf=cos(flex), sf=sin(flex)
         const vx=d.x*cf-n.x*sf, vy=d.y*cf-n.y*sf, vz=d.z*cf-n.z*sf
         px+=vx*len*dt; py+=vy*len*dt; pz+=vz*len*dt
       }
       return [px,py,pz]
     }
     loftLimb(skin,spineFn,[N0.x,N0.y,N0.z],24,34,(a,v)=>{
       const ca=cos(a), sa=sin(a) // ca=+1 dorso, ca=-1 palma
       const capStart=.90
       const cap=v>capStart?sqrt(max(.0004,1-((v-capStart)/(1-capStart))**2)):1
       // Afina suavemente os primeiros 14% embutidos dentro da palma (zero quina/rebarba nas laterais do indicador e mínimo!).
       const rootTaper=isThumb?clamp(v/.09,.55,1):clamp(v/.14,.70,1)
       const rootFlare=(isThumb?.22:.16)*exp(-v*7.5)*rootTaper
       const pipKnob=.065*g(v-j1,.052)
       const dipKnob=j2<1?.045*g(v-j2,.046):0
       const pad=.060*g(v-.88,.072)*pow(max(0,-ca),1.6)
       const taper=(1.03-(isThumb?.30:.34)*v)*rootTaper
       const rB=rBase*(taper+rootFlare+pipKnob+dipKnob)*cap
       const nailFlat=v>.79 && ca>.32 ? -.11*g(v-.88,.082)*pow((ca-.32)/.68,1.5) : 0
       const cuticleGroove=ca>.35 ? -.024*g(v-.79,.014)*pow((ca-.35)/.65,1.4) : 0
       const palmFlat=-.05*pow(max(0,-ca),2.2)
       const rN=rBase*(.85+pad+nailFlat+cuticleGroove+palmFlat)*(taper+rootFlare*.92+pipKnob*.85+dipKnob*.8)*cap
       const dT=v>capStart?rBase*.42*sin(((v-capStart)/(1-capStart))*PI*.5):0
       const crease=1-.060*(g(v-j1,.025)+(j2<1?g(v-j2,.022):0))*pow(max(0,-ca),1.5)
       const rootAO=1-.06*g(v-.16,.07)
       const nailMask=clamp((v-.80)/.04)*clamp((.95-v)/.04)*clamp((ca-.38)/.30)
       const l=.96*crease*rootAO+.012*rand()
       const col=[
         l*(1+.055*nailMask),
         l*(1-.008*nailMask),
         l*(1-.002*nailMask)
       ]
       return [rB*sa,rN*ca,dT,col,(a/tau+.5)*.35,v*.6]
     })
   }

   // 4 dedos alinhados ao dorso dos nós MCP (sem degrau/prateleira) e com curvatura relaxada natural.
   const fingerSpecs=[
     {b: .0272, v0:.70, len:.088, r:.0093, splay: .04, curl1:.32, curl2:.22}, // indicador
     {b: .0092, v0:.73, len:.095, r:.0096, splay: .00, curl1:.40, curl2:.26}, // médio
     {b:-.0092, v0:.71, len:.089, r:.0090, splay:-.04, curl1:.48, curl2:.30}, // anelar
     {b:-.0260, v0:.67, len:.073, r:.0079, splay:-.08, curl1:.56, curl2:.34}, // mínimo
   ]
   for(const f of fingerSpecs){
     const root=handPoint(f.v0*palmLen,f.b,.0004)
     const dir0=T_hand.clone().addScaledVector(B_thumb,f.splay).addScaledVector(N_dorsum,-.10).normalize()
     buildFinger({
       root,dir0,nUp:N_dorsum,len:f.len,rBase:f.r,
       j1:.54,j2:.79,bend1:f.curl1,bend2:f.curl2
     })
   }

   // Polegar anatômico nascendo profundamente dentro da eminência tenar, acompanhando naturalmente a lateral do bolso.
   const thumbRoot=handPoint(.25*palmLen,.016,-.003)
   const thumbDir=T_hand.clone().multiplyScalar(.76).addScaledVector(B_thumb,.56).addScaledVector(N_dorsum,-.30).normalize()
   const thumbUp=N_dorsum.clone().multiplyScalar(.68).addScaledVector(B_thumb,.73).normalize()
   buildFinger({
     root:thumbRoot,dir0:thumbDir,nUp:thumbUp,len:.076,rBase:.0112,
     j1:.58,j2:2,bend1:.28,bend2:0,isThumb:true
   })
 }

 // Relógio discreto e bem ajustado ao pulso esquerdo (abraçando o pulso inteiro sem cortar a pele).
 frame.makeRotationZ(-.28).multiply(new T.Matrix4().makeRotationY(.22)).setPosition(.202,.940,.108)
 profile(watch,[[-.012,0,0,.0325,.0285],[-.010,0,0,.0345,.0305],[.010,0,0,.0345,.0305],[.012,0,0,.0330,.0290]],32,1)
 for(let n=0;n<3;n++){
   const disk=new T.CylinderGeometry([.0205,.019,.0155][n],[.0205,.019,.0155][n],[.0080,.0038,.0024][n],32)
   disk.rotateX(PI/2).translate(.006,.001,[.029,.0335,.035][n])
   add(n===1?accents:watch,disk)
 }
 for(let i=0;i<12;i++)ellipse(accents,[.006+sin(tau*i/12)*.0128,.001+cos(tau*i/12)*.0128,.0365],[.0010,.0010,.0007],undefined,.82,6)
 cord(accents,[[.000,.005,.0365],[.006,.001,.0365],[.012,.009,.0365]],.0007)
 frame.identity()

 // Calça jeans com transição uniforme quadril-coxas (sem "V/sunga"), braguilha em J, bolsos traseiros e sarja PBR.
 const hip=profile(denim,[
  [.812,0,.005,.062,.048],[.832,0,.004,.118,.082],[.858,0,.004,.164,.111],[.888,.001,.005,.181,.120],
  [.930,.003,.008,.183,.123],[.958,.004,.010,.175,.122],[.982,.005,.011,.168,.120],[1.001,.005,.010,.156,.109]
 ],56,3,([x,y,z],a,t)=>{
   const ca=cos(a)
   const glute=.007*pow(max(0,-ca),1.8)*g(y-.885,.052)
   // Mesmo padrão tonal das coxas (leg) para fundir suavemente a frente e o bumbum sem linha escura em "V".
   const wash=.91+.09*g(abs(a)-.35,1.0)*g(t-.45,.45)+.045*rand()
   return [x,y,z-glute+.0018*sin(8*a-4*t),wash,(a/tau+.5)*1.4,t*.45]
 })
 // Braguilha realista em "J" na frente do jeans.
 cord(thread,line(t=>hip(.026+pow(clamp((.22-t)/.22),1.7)*.075,.34+.56*t),18),.00095,5,false,.78)
 cord(thread,line(t=>hip(-.005,.32+.58*t),14),.00080,4,false,.68)
 for(const s of [-1,1]){
   const leg=profile(denim,[
   [.099,.143*s,.012,.066,.080],[.111,.142*s,.011,.075,.084],[.132,.141*s,.010,.072,.082],
   [.163,.140*s,.010,.068,.075],[.195,.140*s,.008,.070,.075],[.237,.140*s,.005,.067,.071],
   [.325,.136*s,-.003,.068,.077],[.403,.130*s,-.001,.066,.078],[.469,.122*s,.016,.066,.077],
   [.504,.120*s,.022,.067,.078],[.538,.117*s,.021,.069,.080],[.588,.112*s,.016,.073,.088],
   [.664,.103*s,.007,.080,.098],[.754,.095*s,.003,.089,.115],[.835,.089*s,.002,.094,.119],
   [.894,.086*s,.005,.093,.120],[.938,.085*s,.007,.089,.111]
   ],48,3,([x,y,z],a,t)=>{
     const ca=cos(a), sa=sin(a)
     const quad=.0065*g(y-.70,.11)*pow(max(0,ca),1.8)
     const backKnee=-.0055*g(y-.48,.055)*pow(max(0,-ca),2.0)
     const calf=.0048*g(y-.33,.085)*pow(max(0,-ca),1.6)
     const innerFlat=-.0040*g(y-.76,.10)*pow(max(0,-s*sa),2.2)
     const cr=.0032*g(y-.155,.065)+.0028*g(y-.48,.065)+.0030*g(y-.815,.045)
     const v=cr*(sin(64*y+2.2*sin(a+1.2)+s*1.1)+.44*sin(124*y+3.5*cos(a)-s*1.5))+.0013*sin(8*a+5*y)*(.4+g(y-.31,.2))
     const wash=.91+v*18+.16*g(abs(a)-.35,.95)*g(y-.58,.24)+.05*rand()
     return [x+sa*(v+innerFlat),y+.003*sin(a*2)*g(y-.125,.03),z+ca*(v+quad+backKnee+calf)+.036*s*(1-t),wash,(a/tau+.5)*1.1,t*1.2]
   })
   for(const offset of [0,.068])cord(thread,line(t=>leg(s*(PI/2+offset),t),46),.00082,5,false,.84)
   cord(denim,ring(a=>leg(a,.062)),.0028,5,true,.70)
   cord(thread,ring(a=>leg(a,.079)),.001,5,true,.86)
   cord(thread,line(t=>hip(s*(.54+.95*t),.74-.26*sin(t*PI/2))),.0013,5,false,.99)
   cord(denim,line(t=>hip(s*(.54+.95*t),.76-.26*sin(t*PI/2))),.0038,6,false,.65)
   // Bolsos traseiros pentagonais sutis com pesponto de jeans (pala + contorno do bolso).
   const pTop=a=>hip(s*(PI-a),.69)
   const pMid=a=>hip(s*(PI-a),.36)
   const pBot=hip(s*(PI-.44),.26)
   const pushOut=p=>[p[0]*1.012,p[1],p[2]*1.018]
   cord(thread,[pushOut(pTop(.16)),pushOut(pTop(.44)),pushOut(pTop(.74))],.0011,4,false,.86)
   cord(thread,[pushOut(pTop(.18)),pushOut(pMid(.20)),pushOut(pBot),pushOut(pMid(.72)),pushOut(pTop(.72))],.0010,4,false,.82)
   // Botina texana com bico esculpido, salto chanfrado e cava plantar real apoiada exatamente em y = 0.
   frame.makeRotationY(s*.15).setPosition(.142*s,0,.017+.036*s)
   const foot=(p,a,t)=>[p[0]*(.97+.07*cos(a))*(1+.12*(1-abs(sin(a)))),p[1],p[2]+.026*(1-abs(sin(a)))*clamp(cos(a))*g(t-.34,.30),.93+.06*rand()]
   const shoe=profile(boot,[
    [.022,0,.037,.056,.138],[.034,0,.039,.059,.138],[.056,0,.038,.058,.134],
    [.076,0,.027,.055,.110],[.104,0,.002,.053,.085],[.118,0,-.004,.052,.062],[.148,0,-.005,.043,.044]
   ],40,3,foot)
   const outsole=profile(sole,[
    [.0000,0,.046,.001,.001],[.0005,0,.043,.055,.138],[.006,0,.040,.063,.143],
    [.022,0,.040,.063,.145],[.027,0,.040,.062,.144]
   ],44,2,([x,y,z],a,t)=>{
     // Cava plantar (arco sob o meio do pé entre salto traseiro z<-0.025 e planta dianteira z>0.045) + bico levemente elevado.
     const archLift=.0085*g(z-.008,.034)*clamp((.62-t)/.45)
     const toeSpring=.011*pow(max(0,cos(a)),6)
     const heelDrop=.0035*g(z+.072,.038)*clamp((t-.35)/.45)
     return [x,y+toeSpring+archLift+heelDrop,z+.024*(1-abs(sin(a)))*max(0,cos(a))**3]
   })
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
   cima:[0,1.2,.01,0,1.5,.001,780,670],
   maos:[0,.86,.12,0,.03,.66,840,620],
   maoEsq:[.165,.855,.12,.48,.04,.38,760,760],
   maoDir:[-.165,.845,.12,-.48,.04,.38,760,760],
   braco:[.19,1.08,.06,.75,.04,.94,680,900]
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
