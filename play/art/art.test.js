import test from 'node:test'
import assert from 'node:assert/strict'
import { drawPerson, drawRoom, poseFrames, canonicalFrame, ROOM_BLOCKS, TRIM } from './index.js'

// Records occupied rectangles and bounds independent of a particular browser or GPU.
function recorder(width,height) {
  let transform=[0,0,1,1]
  const stack=[], commands=[], mask=new Uint8Array(width*height)
  return {
    commands,mask,
    save(){stack.push(transform.slice())},
    restore(){transform=stack.pop()},
    translate(x,y){ transform[0]+=transform[2]*x; transform[1]+=transform[3]*y },
    scale(a,b){ transform[2]*=a; transform[3]*=b },
    fillRect(x,y,w,h){
      const [tx,ty,sx,sy]=transform
      const l=tx+Math.min(x*sx,(x+w)*sx), t=ty+y*sy
      const r=l+w*Math.abs(sx), b=t+h*sy
      assert.ok(l>=0&&r<=width&&t>=0&&b<=height, JSON.stringify([l,t,r,b]))
      commands.push([l,t,r,b,this.fillStyle])
      for(let j=t;j<b;j++) mask.fill(1,j*width+l,j*width+r)
    },
    restored(){assert.equal(stack.length,0);assert.deepEqual(transform,[0,0,1,1])}
  }
}

const states=['walk','idle','working','blocked','meeting','coffee','review','offline','pending','stale']
const dirs=['N','E','S','W']
test('six rooms draw within bounds and allow the central aisle',()=>{
  assert.equal(TRIM.length,6)
  for(let i=0;i<6;i++) {
    const c=recorder(384,288)
    drawRoom(c,i)
    c.restored()
    assert.ok(c.commands.some(a=>a.at(-1)===TRIM[i]))
  }
  assert.ok(ROOM_BLOCKS.every(([x,y,w,h])=>x+w<=160||x>=224||y+h<=128))
})

test('all 2240 person frames fit the atlas and restore the transform',()=>{
  for(let i=0;i<7;i++) for(const dir of dirs) for(const state of states) for(let f=0;f<8;f++) {
    const c=recorder(48,56)
    drawPerson(c,i,dir,state,f)
    c.restored()
  }
})

test('half-size idle masks differ by identity in each direction',()=>{
  for(const dir of dirs) {
    const masks=new Set()
    for(let i=0;i<7;i++) {
      const c=recorder(48,56)
      drawPerson(c,i,dir,'idle',0)
      masks.add(c.mask.filter((_,j)=>!(j%2)&&!(Math.floor(j/48)%2)).join(''))
    }
    assert.equal(masks.size,7,dir)
  }
})

test('compact atlas covers the full loop without changing any draw commands',()=>{
  let count=0
  for(let i=0;i<7;i++) for(const dir of dirs) for(const state of states) {
    const cells=new Map()
    for(const f of poseFrames[state]){
      const c=recorder(48,56)
      drawPerson(c,i,dir,state,f)
      cells.set(f,c.commands)
      count++
    }
    for(let f=0;f<8;f++){
      const c=recorder(48,56)
      drawPerson(c,i,dir,state,f)
      assert.deepEqual(c.commands,cells.get(canonicalFrame(state,f)))
    }
  }
  assert.equal(count,588)
  assert.ok(Math.ceil(count/28)*60<=2048 && 28*52<=2048)
})

test('department decor differs by geometry even when trim colors are removed',()=>{
  const rooms=TRIM.map((_,i)=>{
    const c=recorder(384,288)
    drawRoom(c,i)
    return c.commands
  })
  // Sample the north wall, lounge, equipment and entrance runner separately.
  for(const [x,y,w,h] of [[0,0,384,56],[16,176,80,64],[304,60,64,68],[146,208,92,52]]){
    const shapes=rooms.map(commands=>commands
      .filter(([l,t,r,b])=>l<x+w&&t<y+h&&r>x&&b>y)
      .map(a=>a.slice(0,4).join(',')).join('|'))
    assert.equal(new Set(shapes).size,6,`region at ${x},${y}`)
  }
})

test('half-scale rooms use integer edges and preserve workstation and movement geometry',()=>{
  assert.deepEqual(ROOM_BLOCKS,[
    [0,0,384,64],[0,64,16,224],[368,64,16,224],[0,272,160,16],[224,272,160,16],
    [128,80,128,48],[16,80,64,48],[16,176,80,64],[304,80,64,48],[320,208,48,48]
  ])
  for(let i=0;i<6;i++){
    const c=recorder(192,144)
    drawRoom(c,i,192,144)
    c.restored()
    assert.ok(c.commands.every(a=>a.slice(0,4).every(Number.isInteger)))
    assert.ok(c.commands.some(([x,y,u,v])=>x===64&&y===40&&u===128&&v===64))
  }
})
