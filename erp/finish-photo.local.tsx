import React,{useState} from 'react'
import {createRoot} from 'react-dom/client'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import Plan3D from './src/pages/App/RoomPlanner/Plan3D'
import {createItem,defaultLocks} from './src/pages/App/RoomPlanner/plan'
import {parseFlorencaModelId} from './src/pages/App/RoomPlanner/florencaCatalog'
import './src/pages/App/RoomPlanner/planner.css'

let controls:OrbitControls
const original=OrbitControls.prototype.update
OrbitControls.prototype.update=function(...params){controls=this;return original.apply(this,params)}
const poses={
  moldura:[-.213,.899,.26,-.155,.165,.355,.25],
  tampo:[-.091,.856,.263,-.21,.232,.51,-.072],
  frente:[-.164,.894,.26,0,.033,.47,0],
  borda:[-.01,.872,.269,0,.148,.56,0],
  aereo:[-.52,1.887,.053,.02,.065,1.39,0],
  conjunto:[0,1.115,.05,1.56,.86,4.45,0],
  brilho:[0,1.1,.05,-.10,.43,4.3,0],
}
function Editor(){
  const [variant,set]=useState('canary')
  const [unit,setUnit]=useState('paneleiro-vidro-50')
  const [open,setOpen]=useState(false)
  const modelId='florenca:'+unit+':'+variant
  const {module:m}=parseFlorencaModelId(modelId)!
  const item=createItem(m.kind,{x:0,y:0},'study',0,{modelId,w:m.w,d:m.d,h:m.h})
  window.kitchen=(name,finish,opened=false)=>{setUnit(name);set(finish);setOpen(opened)}
  window.look=(view)=>{
    const [x,y,z,dx,dy,dz,rz]=poses[view]
    controls.minDistance=.15;controls.maxDistance=30
    controls.target.set(x,y,z)
    controls.object.position.set(x+dx,y+dy,z+dz)
    controls.update()
    controls.object.rotateZ(rz)
    controls.dispatchEvent({type:'change'})
  }
  return <Plan3D shapes={[item]} fullHeight showItems wallView="none" locks={defaultLocks} allDoorsOpen={open} onSelectShape={()=>{}} onMoveShape={()=>{}}/>
}
createRoot(document.getElementById('root')!).render(<Editor/>)
