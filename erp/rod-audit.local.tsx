import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import Plan3D from './src/pages/App/RoomPlanner/Plan3D'
import {createItem,defaultLocks,attach,edges,createOpening} from './src/pages/App/RoomPlanner/plan'
import {parseFlorencaModelId} from './src/pages/App/RoomPlanner/florencaCatalog'
import {loadExternalModelTemplate,instantiateExternalModel} from './src/pages/App/RoomPlanner/gltfLibrary'
import {getTopDownCacheKey,useTopDownSnapshots} from './src/pages/App/RoomPlanner/topDownSnapshot'
import {measureMinObbGap} from './src/pages/App/RoomPlanner/doorCollision'
import {buildModel} from './src/pages/App/RoomPlanner/model'
import {setOpeningOpenFactor} from './src/pages/App/RoomPlanner/openingModels'
import {setFlorencaOpenFactor} from './src/pages/App/RoomPlanner/florencaModels'
import './src/pages/App/RoomPlanner/planner.css'
let controls:OrbitControls
const original=OrbitControls.prototype.update
OrbitControls.prototype.update=function(...params){controls=this;return original.apply(this,params)}
const poses={
  moldura:[-.213,.89,.26,-.155,.165,.355,.25],
  tampo:[-.091,.856,.263,-.21,.232,.51,-.072],
  conjunto:[0,1.115,.05,1.56,.86,4.45,0],
  frontal:[0,1.08,.05,-.10,.43,4.42,0],
  rodrigo:[0,.923,.003,-.28,.24,3.33,0],
  detalhe:[-.002,1.582,-.02,.045,.05,1.11,0],
  cozinha:[0,1.065,-.06,1.37,.96,5.14,0],
  emUso:[0,1.1,0,-1.36,.73,4.86,0],
  portas:[0,1,.1,-3.4,3.5,5.8,0],
}
const person=createItem('person',{x:0,y:0},'rodrigo',0)
const single=[person]
const kitchen=(unit,finish,x=0,y=0)=>{
  const modelId='florenca:'+unit+':'+finish
  const {module:m}=parseFlorencaModelId(modelId)!
  return createItem(m.kind,{x,y},'kitchen',0,{modelId,w:m.w,d:m.d,h:m.h})
}
const scene=[kitchen('cozinha-6p-320','canary',0,0),{...person,x:1.05,y:1.1,rotation:25}]
const room={type:'room',id:'room',name:'Entrada',x:0,y:0,w:4,d:3}
const door=attach(edges([room]),{x:2,y:0},createOpening('door','p','single'),.3)
async function examine(){
 const template=await loadExternalModelTemplate(person.modelId)
 const item=instantiateExternalModel(template,person)
 const box=new T.Box3().setFromObject(item)
 const meshes=[]
 item.traverse(n=>{if(n.isMesh)meshes.push(n)})
 const placed={...person,x:2.12,y:.55}
 const built=buildModel([room,door,placed],true,true)
 const binding=built.externalBindings[0]
 binding.holder.remove(binding.fallback);binding.holder.add(item)
 const {resolveSceneDoorLimits}=await import('./src/pages/App/RoomPlanner/doorCollision')
 const constraints=resolveSceneDoorLimits({...built,wallGroups:built.walls.map(w=>w.object)})
 const r=built.openingRoots.get('p')
 const art=r.userData.openingArticulations[0]
 const moving=[]
 art.target.traverse(n=>{if(n.isMesh)moving.push(n)})
 let gap=Infinity
 for(let i=0;i<=80;i++){
   setOpeningOpenFactor(r,i/80)
   built.model.updateMatrixWorld(true)
   gap=Math.min(gap,measureMinObbGap(moving,meshes))
 }
 return {dims:box.getSize(new T.Vector3()).toArray(),feet:box.min.y,meshes:meshes.length,skins:meshes.filter(m=>!!m.material.map).length, gap,limited:constraints.p,max:art.safeFactor}
}
window.examine=examine
function Editor(){
  const [shapes,set]=useState(single)
  const [open,setOpen]=useState(false)
  const snap=useTopDownSnapshots(single).get(getTopDownCacheKey(person))
  window.show=(what,finish='canary',opened=false)=>{
    set(what==='person'?single:what==='scene'?scene:[kitchen(what,finish)])
    setOpen(opened)
  }
  window.door=setOpen
  window.look=(view)=>{
    const [x,y,z,dx,dy,dz,rz]=poses[view]
    controls.minDistance=.15;controls.maxDistance=30
    controls.target.set(x,y,z)
    controls.object.position.set(x+dx,y+dy,z+dz)
    controls.update();controls.object.rotateZ(rz);controls.dispatchEvent({type:'change'})
  }
  return <><Plan3D shapes={shapes} fullHeight showItems wallView="none" locks={defaultLocks} allDoorsOpen={open} onSelectShape={()=>{}} onMoveShape={()=>{}}/>
    {snap?.baseUrl && <img src={snap.baseUrl} id="floor-symbol" style={{display:'none'}}/>}</>
}
createRoot(document.getElementById('root')!).render(<Editor/>)
