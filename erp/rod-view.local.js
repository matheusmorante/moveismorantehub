import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
const host=document.querySelector('main'), msg=document.querySelector('[role=status]')
const fail=()=>{msg.hidden=false;msg.textContent='O modelo não carregou. Use um navegador com WebGL 2 e aceleração gráfica.'}
window.addEventListener('error',fail)
const renderer=new T.WebGLRenderer({antialias:true,alpha:true})
renderer.setPixelRatio(Math.min(window.devicePixelRatio,2))
renderer.toneMapping=T.ACESFilmicToneMapping
renderer.toneMappingExposure=1.06
Object.assign(renderer.shadowMap,{enabled:true,type:T.PCFSoftShadowMap,autoUpdate:false})
const canvas=renderer.domElement
canvas.setAttribute('aria-label','Rodrigo Morante em 3D. Arraste para girar e use a roda para aproximar.')
host.append(canvas)
const scene=new T.Scene(),camera=new T.PerspectiveCamera(30,1,.01,20)
const orbit=new OrbitControls(camera,canvas)
Object.assign(orbit,{minDistance:.46,maxDistance:9,maxPolarAngle:Math.PI*.6,zoomSpeed:.86,rotateSpeed:.61})
const render=()=>renderer.render(scene,camera)
const hemi=new T.HemisphereLight(0xfbf9ff,0xf4d5bd,1.36),key=new T.DirectionalLight(0xffefe1,2.1),fill=new T.DirectionalLight(0xe5f2ff,.68),rim=new T.DirectionalLight(0xffe6ce,1.5)
key.position.set(3.3,5,4);fill.position.set(-3,1,1);rim.position.set(-3,4,-4)
scene.add(hemi,key,fill,rim)
const cast=new T.DirectionalLight(0xffffff,.12)
cast.position.set(-2,8,1.6)
cast.castShadow=true
cast.shadow.mapSize.set(1024,1024)
cast.shadow.radius=4
cast.shadow.bias=-.00012
Object.assign(cast.shadow.camera,{top:1.5,left:-1.5,right:1.5,bottom:-1.5,near:5,far:11})
cast.shadow.camera.updateProjectionMatrix()
scene.add(cast)
const floor=new T.Mesh(new T.PlaneGeometry(12,12),new T.ShadowMaterial({color:0x394557,opacity:.15}))
floor.rotation.x=-Math.PI/2
floor.receiveShadow=true
scene.add(floor)
const views={corpo:[-.21,.93,.01,3.99,.15],frente:[0,.93,.01,3.99,.08],perfil:[Math.PI/2,.94,.01,3.99,.08],costas:[Math.PI,.94,.01,3.99,.1],rosto:[.125,1.657,.02,.992,.015]}
const buttons=[...document.querySelectorAll('button')]
let selected='corpo'
function pose(id){
  const [angle,y,z,r,dy]=views[id]
  const radius=r*Math.max(1,(id==='rosto'?.92:.4)/camera.aspect)
  orbit.target.set(0,y,z)
  camera.position.set(Math.sin(angle)*radius,y+dy,z+Math.cos(angle)*radius)
  orbit.update()
  selected=id
  buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pose===id)))
  render()
}
for(const b of buttons)b.onclick=()=>pose(b.dataset.pose)
orbit.addEventListener('change',render)
orbit.addEventListener('start',()=>{selected='';buttons.forEach(b=>b.setAttribute('aria-pressed','false'))})
function resize(){
 const w=host.clientWidth,h=host.clientHeight
 renderer.setSize(w,h,false)
 camera.aspect=w/h
 camera.updateProjectionMatrix()
 if(selected)pose(selected)
 else render()
}
new ResizeObserver(resize).observe(host)
const data=Uint8Array.from(atob(document.getElementById('modelo').textContent.trim()),c=>c.charCodeAt(0))
new GLTFLoader().parse(data.buffer,'',({scene:model})=>{
 model.traverse(m=>{if(m.isMesh)m.castShadow=true})
 scene.add(model)
 renderer.shadowMap.needsUpdate=true
 resize()
 msg.hidden=true
 document.body.dataset.ready='true'
},fail)
