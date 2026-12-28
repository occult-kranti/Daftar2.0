// All room measurements use world pixels, top-left origin. Furniture shadows are walkable.
export const ROOM_BLOCKS = [
  [0,0,384,64],[0,64,16,224],[368,64,16,224],[0,272,160,16],[224,272,160,16],
  [128,80,128,48],[16,80,64,48],[16,176,80,64],[304,80,64,48],[320,208,48,48]
]
export const TRIM = ['#DDA83B','#549667','#9675CC','#438BAF','#D57B41','#318986']
const ink='#29313a', paper='#fff4d8', ivory='#efdebb', oak='#bb784d', walnut='#71483b',
  steel='#667678', tin='#a5b5a9', shade='rgba(38,35,49,0.18)', deep='#434852'

function brush(c) {
  return (x,y,w,h,color) => {
    c.fillStyle=color
    c.fillRect(x,y,w,h)
  }
}

function fern(r,x,y) {
  r(x-6,y,16,3,shade)
  r(x-5,y-7,10,8,walnut)
  r(x-4,y-6,7,6,'#d3754c')
  r(x-6,y-8,12,3,walnut)
  r(x-6,y-8,11,2,'#ffa56a')
  r(x-4,y-7,3,1,paper)
  for (const [u,v] of [[-9,-15],[4,-16],[-4,-21],[0,-13],[-7,-12]]) {
    r(x+u,y+v,6,5,'#27544b')
    r(x+u+1,y+v-2,4,6,'#498558')
    r(x+u,y+v,4,2,'#8db653')
    r(x+u+1,y+v-1,2,1,'#c2d67b')
    r(x+u+3,y+v+2,1,2,'#35705a')
  }
}

function print(r,x,y) {
  r(x+1,y+1,9,7,shade)
  r(x,y,9,7,paper)
  r(x+1,y+1,4,1,oak)
  r(x+1,y+3,7,1,tin)
  r(x+1,y+5,5,1,tin)
}

function mark(r,i,x,y,color,scale=1) {
  // Chip, checklist tick, brush, lens, ledger bars, dispatch envelope.
  const cuts=[
    [[1,1,6,2],[1,5,6,2],[1,3,2,2],[5,3,2,2],[2,0,1,1],[5,0,1,1],[2,7,1,1],[5,7,1,1],[0,2,1,1],[0,5,1,1],[7,2,1,1],[7,5,1,1]],
    [[0,3,2,2],[1,4,2,2],[2,5,2,2],[3,4,2,2],[4,3,2,2],[5,2,2,2],[6,1,2,2]],
    [[1,0,6,3],[1,2,6,2],[2,4,4,1],[3,5,2,3],[0,0,1,1],[7,0,1,1]],
    [[1,0,4,1],[0,1,1,4],[1,5,4,1],[5,1,1,4],[4,4,2,2],[5,5,2,2],[6,6,2,2]],
    [[0,5,2,3],[3,3,2,5],[6,0,2,8]],
    [[0,1,8,1],[0,6,8,1],[0,2,1,4],[7,2,1,4],[1,2,2,1],[5,2,2,1],[3,3,2,1]]
  ]
  for(const [u,v,w,h] of cuts[i]) r(x+u*scale,y+v*scale,w*scale,h*scale,color)
  if(i===2){
    r(x+scale,y+scale,6*scale,scale,"#efa667")
    r(x+2*scale,y+2*scale,scale,scale,"#efa667")
  }
}

function disk(r,x,y,size,color) {
  for(let dy=-size;dy<=size;dy++){
    const dx=Math.floor(Math.sqrt(size*size-dy*dy))
    r(x-dx,y+dy,2*dx+1,1,color)
  }
}

function carpet(r,i,trim) {
  const ground=['#48515a','#abc48c','#a697c5','#7697a9','#d9ad85','#add1bf'][i]
  // A common runner leaves a clear aisle in every department.
  r(73,92,46,42,'#73574530')
  r(74,92,44,42,ground)
  for(const x of [75,115]) r(x,96,2,38,ivory)
  mark(r,i,84,104, i===0?trim:paper,3)
  if(i===2) {
    // Circular drafting template.
    for(const [radius,color] of [[46,deep],[44,trim],[42,ivory],[41,ground],[35,'#80749f'],[33,ground],[27,'#80749f'],[25,ground]]) {
      disk(r,96,60,radius,color)
    }
    return
  }
  r(50,38,94,63,shade)
  r(49,36,94,63,deep)
  r(50,37,92,61,trim)
  r(52,39,88,57,ivory)
  r(53,40,86,55,ground)
  if(i===0) {
    for(const x of [55,134]) for(const y of [42,89]) {
      r(x,y,3,3,trim)
      r(x+1,y+1,1,1,paper)
    }
    for(const x of [59,131]) {
      r(x,57,2,31,trim)
      r(x-1,54,4,4,ivory)
      r(x===59?59:112,87,21,2,trim)
      r(x===59?78:110,86,4,4,ivory)
    }
  } else if(i===1) {
    for(const x of [58,129]) for(let y=44;y<93;y+=11){
      r(x+1,y-3,1,11,trim)
      r(x-2,y,3,2,trim)
      r(x+2,y+3,4,2,trim)
      r(x-3,y-1,2,2,ivory)
    }
    for(let x=72;x<132;x+=16) mark(r,i,x,84,'#e5efc9')
  } else if(i===3) {
    for(let x=56;x<138;x+=8) r(x,41,1,53,'#fff4d837')
    for(let y=43;y<94;y+=8) r(54,y,84,1,'#fff4d837')
    for(const x of [57,130]) for(const y of [45,89]){
      r(x,y,6,2,paper)
      r(x+2,y-2,2,6,paper)
    }
  } else if(i===4) {
    for(let y=44;y<94;y+=6) r(54,y,84,1,'#f7d7ac')
    for(const x of [61,119,130]) r(x,40,1,55,'#b88b67')
  } else {
    for(let y=43;y<93;y+=4) for(let x=55;x<135;x+=8) r(x+y%8-2,y,3,1,'#fff3dd75')
    for (const x of [55,127]) mark(r,i,x,84,paper)
  }
  for(let x=54;x<138;x+=4) r(x,98,2,2,ivory)
}

function northWall(r,i,trim) {
  const frame=[deep,'#42705c','#534863','#55687e','#744538','#316466'][i]
  r(3,3,185,29,walnut)
  r(3,4,185,25,frame)
  r(3,21,185,8,trim)
  for(let x=6;x<188;x+=6) r(x,21,1,8,shade)
  r(3,19,185,1,walnut)
  r(3,20,185,1,paper)
  r(3,29,185,1,oak)
  for(const x of [46,112]) {
    if(i===2) {
      r(x,5,34,20,walnut)
      r(x+1,6,32,18,paper)
      r(x+3,8,28,14,x===46?'#efb378':'#75aca3')
      disk(r,x+(x===46?12:22),15,6,x===46?trim:'#ebc46c')
      r(x+5,17,22,4,x===46?'#754861':'#4d6075')
      r(x+6,10,2,5,paper)
      continue
    }
    const sky=i===3?'#f8b889':i===0?'#f3cd8e':'#a5cfcc'
    r(x,5,34,19,walnut)
    r(x+1,6,32,17,ivory)
    r(x+2,7,30,15,sky)
    if(i===3) {
      r(x+2,7,30,4,'#e7938f')
      disk(r,x+21,14,4,'#fff4b1')
      for(let k=0;k<15;k++) r(x+2+k*2,20-Math.round(4*Math.abs(Math.sin(k/3))),2,2+Math.round(4*Math.abs(Math.sin(k/3))),'#867284')
    } else {
      r(x+5,10,8,1,paper)
      r(x+9,9,2,1,paper)
      for(let k=0;k<7;k++){
        const size=(k*7+i*3)%5+3
        r(x+2+4*k,22-size,4,size,i===1?'#739e6b':'#8faaa6')
      }
    }
    r(x+16,6,2,17,paper)
    if(i!==3) r(x+2,13,30,1,paper)
    r(x-2,23,38,2,paper)
    r(x-1,25,36,1,oak)
    if(i===1) {
      for(let k=0;k<8;k++) {
        const u=x+k*4
        const len=(k*5)%9+3
        r(u,5,1,len,'#307154')
        r(u-1,4+len,3,3,'#55925d')
        r(u-1,4+len,2,1,'#bbd68a')
      }
    } else if(i===4) {
      for(let k=0;k<8;k++) r(x+1+k*4,5,4,5,k%2?trim:paper)
    } else if(i!==3) {
      for(let y=5;y<10;y+=2) r(x,y,34,1,i===0?trim:'#d6ac7c')
    }
  }
  // Punched enamel department plaque.
  r(84,5,24,24,shade)
  r(84,4,23,23,ink)
  r(85,5,21,21,ivory)
  r(86,6,19,19,trim)
  mark(r,i,88,8,ink,2)
  if(i===0||i===5) {
    disk(r,24,14,9,walnut)
    disk(r,24,14,7,paper)
    r(23,9,2,6,ink)
    r(24,14,5,1,ink)
    r(23,13,2,2,trim)
  } else {
    for(let x=12;x<42;x+=10) {
      r(x,7,8,10,ivory)
      r(x+1,8,6,8,trim)
      r(x+2,9+(x%3),4,2,paper)
    }
  }
  r(150,6,30,12,walnut)
  r(151,7,28,10,oak)
  if(i===5) {
    r(151,7,28,10,ivory)
    for(let x=154;x<178;x+=5)r(x,8,1,9,tin)
    for(let j=0;j<3;j++)r(152+j*6,8+j*3,9,2,[trim,oak,steel][j])
    return
  }
  for(let x=153;x<175;x+=8){
    r(x,8+(x%3),6,6,x===161?trim:paper)
    r(x+2,8+(x%3),2,1,deep)
  }
}

function lounge(r,i,trim){
  r(11,91,39,31,shade)
  if(i===1 || i===3 || i===4) {
    r(9,88,38,30,walnut)
    r(10,89,36,22,oak)
    r(10,89,36,1,ivory)
    r(11,91,34,18, i===1?steel:'#5f8277')
    r(11,112,34,4,'#94593e')
    r(24,113,8,1,ivory)
    if(i===1) {
      // Three devices, one geometric calibration target.
      for(const [x,y,w,h] of [[12,83,20,15],[33,87,10,18],[20,98,7,10]]) {
        r(x,y,w,h,ink)
        r(x+1,y+1,w-2,h-3,'#addece')
        r(x+2,y+2,w-4,2,trim)
        r(x+2,y+5,w-4,1,paper)
        r(x+2,y+h-2,2,1,ivory)
      }
    } else if(i===3){
      // Open folio, bookmark and magnifying glass.
      r(12,91,31,18,walnut)
      for(const x of [13,28]){
        r(x,89,14,17,ivory)
        r(x,88,13,16,paper)
        for(let y=91;y<103;y+=3) r(x+2,y,8,1,tin)
      }
      r(24,88,2,20,trim)
      disk(r,33,98,6,ink)
      disk(r,33,98,4,'#92bcc5')
      r(31,96,3,1,paper)
      for(let j=0;j<7;j++)r(36+j,101+j,3,3,ink)
    } else {
      // Mechanical printing calculator and brass coin stacks.
      r(13,89,19,20,ink)
      r(14,90,17,18,ivory)
      r(17,81,11,11,paper)
      for(let y=83;y<91;y+=2)r(20,y,6,1,steel)
      r(15,92,15,4,deep)
      for(let y=97;y<108;y+=4)for(let x=15;x<30;x+=4)
        r(x,y,3,3,x===27?trim:steel)
      for(const [x,y,n] of [[34,99,5],[37,107,2]]){
        for(let j=0;j<n;j++){
          r(x,y-j*2,7,2,walnut)
          r(x,y-j*2,7,1,'#ffca42')
        }
        r(x+1,y-n*2+1,5,1,paper)
      }
    }
    return
  }
  if(i===5) {
    // Dispatch counter with green blotter, brass bell, stamp and outgoing tray.
    r(9,87,38,32,walnut)
    r(10,88,36,19,'#d8985c')
    r(10,88,36,1,paper)
    r(11,90,21,14,trim)
    print(r,13,93)
    print(r,18,95)
    r(32,90,12,8,walnut)
    print(r,33,88)
    r(32,95,12,1,'#ffc267')
    disk(r,37,102,4,'#f4b538')
    r(36,98,2,2,paper)
    r(32,104,11,2,ink)
    r(27,98,3,5,walnut)
    r(26,102,5,2,ink)
    r(11,109,34,7,trim)
    r(19,111,18,2,ivory)
    return
  }
  // Engineering and product critique lounges.
  const leather=i===0?walnut:'#67517e'
  r(9,86,38,33,ink)
  r(10,87,36,30,leather)
  r(11,88,34,22,trim)
  r(11,88,34,2,'#fff8ce80')
  r(11,98,34,2,shade)
  for(let x=14;x<42;x+=14) {
    r(x,100,13,12,trim)
    r(x,100,13,2,'#fff7e555')
    r(x+6,92,2,2,shade)
    if(i===0) {
      for(let j=0;j<3;j++)r(x+j*4,91+j%2*3,2,2,walnut)
    }
  }
  for(const x of [10,42]){
    r(x,96,4,19,deep)
    r(x,96,4,13,trim)
    r(x,96,4,2,'#fff7de88')
  }
  if(i===2) {
    disk(r,19,99,6,'#e5afcd')
    disk(r,36,99,6,'#e9d7af')
    disk(r,36,99,2,trim)
  } else if(i===0) print(r,17,103)
}

export function drawRoom(ctx,deptIndex,w=384,h=288) {
  const i=deptIndex, trim=TRIM[i], r=brush(ctx)
  ctx.save()
  ctx.scale(w/192,h/144)
  r(2,3,190,141,'#4f4544')
  r(0,0,191,143,ink)
  r(1,1,189,140,walnut)
  r(7,27,178,111,'#bdad94')
  for(let y=28;y<138;y+=8) {
    for(let x=8;x<184;x+=8) {
      r(x,y,8,8,((y-28+x)%16)?'#e3d2ae':'#ebdcbf')
      r(x,y,8,1,'#d8c5a4')
      r(x,y,1,8,'#d8c5a4')
      if ((x*7+y*13)%72===0) r(x+2,y+2,2,1,'#f8ebd0')
    }
  }
  r(7,29,177,6,shade)
  r(8,33,3,104,shade)

  carpet(r,i,trim)
  northWall(r,i,trim)

  if(i===3||i===5) {
    // Reference library and dispatch pigeonholes.
    r(10,41,32,25,shade)
    r(8,33,32,30,walnut)
    r(9,34,30,5,oak)
    for(const y of [40,50]){
      r(10,y,28,9,'#513737')
      if(i===3) {
        const spines=[trim,ivory,'#bc6e47','#8ca4a6','#dfa647']
        for(let x=11;x<37;x+=3) {
          const h=5+(x+y)%4
          r(x,y+9-h,2,h,spines[(x+y)%5])
          r(x,y+7,2,1,paper)
        }
      } else {
        for(let x=10;x<38;x+=7) {
          r(x,y,1,9,oak)
          for(let j=0;j<(x+y)%4;j++)r(x+1,y+7-2*j,5,1,ivory)
        }
      }
    }
    if(i===3) fern(r,20,37)
    else print(r,16,31)
  } else if(i===2) {
    // Drafting supplies and sketchpads.
    r(10,42,32,24,shade)
    r(8,40,32,23,walnut)
    r(9,41,30,10,oak)
    for(let j=0;j<4;j++) {
      r(12+4*j,28+j%2*4,3,16,TRIM[j])
      r(13+4*j,26+j%2*4,1,2,ink)
    }
    r(11,40,17,11,deep)
    r(12,41,15,8,trim)
    for(let y=37;y<51;y+=4){
      r(28,y,10,4,walnut)
      r(29,y,9,3,paper)
    }
    r(10,53,28,7,oak)
    r(20,55,8,2,ivory)
  } else if(i===1) {
    // Charging dock, connector leads and spare test phones.
    r(10,43,32,23,shade)
    r(9,39,30,24,deep)
    r(10,40,28,14,tin)
    for(let x=11;x<38;x+=9){
      r(x,33,8,17,ink)
      r(x+1,35,6,11,'#436467')
      r(x+2,39,4,4,ivory)
      r(x+3,38,2,1,ivory)
      r(x+2,41,4,2,trim)
      r(x+3,48,2,7,ivory)
      r(x+3,56,2,2,trim)
    }
  } else {
    // Filing system and loose folders.
    for(let j=0;j<2;j++) {
      const x=8+16*j
      r(x+2,41,16,25,shade)
      r(x,35,16,28,ink)
      r(x+1,36,14,25,steel)
      r(x+1,36,14,6,tin)
      r(x+1,36,14,1,paper)
      for(let y=43;y<60;y+=6){
        r(x+1,y,13,5,'#859592')
        r(x+4,y+1,7,2,deep)
        r(x+5,y+1,5,1,ivory)
        r(x+1,y,2,2,trim)
      }
    }
    if(i===0) {
      // Scope with square wave and brass dials.
      r(11,26,27,17,ink)
      r(12,27,25,15,ivory)
      r(13,28,16,12,'#234b4d')
      for(let k=0;k<3;k++){
        const x=14+5*k
        r(x,31,3,1,'#92efbe')
        r(x,31,1,6,'#92efbe')
        r(x+2,31,1,6,'#92efbe')
        r(x+2,36,3,1,'#92efbe')
      }
      for(const y of [31,37]){
        disk(r,33,y,2,deep)
        r(33,y-1,1,2,trim)
      }
    } else {
      fern(r,17,40)
      print(r,26,33)
    }
  }
  // Office equipment changes with the team.
  r(154,42,31,24,shade)
  r(152,39,32,24,walnut)
  r(153,40,30,8,oak)
  r(153,40,30,1,ivory)
  for(let x=153;x<182;x+=15){
    r(x,49,14,12,'#a26a49')
    r(x+2,50,10,1,'#d69761')
    r(x+5,53,4,2,walnut)
    r(x+5,53,4,1,'#ffcd72')
  }
  if(i===1) {
    // QA fixture monitor.
    r(154,25,28,22,ink)
    r(156,27,24,17,'#285554')
    for(let j=0;j<6;j++) r(158+j*3,29,3,9,[paper,tin,'#f1c965','#6ab6c1','#986ea8',trim][j])
    r(158,39,9,3,paper)
    r(167,39,9,3,ink)
  } else if (i===2) {
    // Swatch board.
    r(153,26,29,21,walnut)
    r(154,27,27,19,paper)
    for(let j=0;j<6;j++) r(156+j%3*8,29+Math.floor(j/3)*8,7,7,TRIM[j])
  } else if(i===3) {
    // Reading globe.
    r(167,36,2,10,walnut)
    r(160,44,16,2,walnut)
    disk(r,168,32,11,walnut)
    disk(r,168,32,10,trim)
    r(162,27,6,3,'#88c183')
    r(160,29,8,4,'#88c183')
    r(162,32,6,2,'#88c183')
    r(166,38,2,2,'#88c183')
    r(169,24,4,2,ivory)
    r(171,28,4,1,'#88c183')
    r(167,43,2,2,'#d79a41')
    r(161,44,14,1,'#f4bd54')
    r(165,32,5,6,'#88c183')
    r(172,29,5,4,'#88c183')
  } else if(i===4){
    // Vault.
    r(153,30,30,33,ink)
    r(154,31,28,29,steel)
    r(156,33,24,25,deep)
    r(157,34,22,23,ink)
    disk(r,167,45,9,trim)
    disk(r,167,45,7,deep)
    disk(r,167,45,4,steel)
    r(166,39,2,13,ivory)
    r(161,44,13,2,ivory)
    r(166,44,2,2,trim)
    for(const y of [36,51])r(178,y,3,5,tin)
  } else if(i===0){
    r(153,31,30,31,ink)
    for(let j=0;j<5;j++) {
      r(155,33+j*5,26,4,deep)
      r(157,34+j*5,12,1,tin)
      r(175,34+j*5,3,2,j%2?trim:'#80dea1')
    }
  } else {
    // Archival printer.
    r(155,31,25,15,ink)
    r(156,32,23,5,tin)
    r(156,37,23,7,steel)
    for(let j=0;j<2;j++){
      r(157,38+j*3,20,2,ink)
      r(175,38+j*3,2,1,trim)
    }
    print(r,162,26)
    print(r,162,41)
  }
  lounge(r,i,trim)
  if(i===5) {
    r(161,109,23,19,shade)
    r(160,107,23,19,walnut)
    for(const [x,y,w] of [[161,113,21],[164,102,17]]){
      r(x,y,w,11,walnut)
      r(x+1,y,w-2,10,'#c37f50')
      r(x+1,y,w-2,4,'#edb46a')
      r(x+5,y,3,10,ivory)
      r(x+w-6,y+5,4,4,paper)
      r(x+w-5,y+6,2,1,steel)
    }
  } else fern(r,172,124)
  workstation(r,trim,i)
  for(const x of [0,184]){
    r(x,0,7,139,ink)
    r(x+1,1,5,137,'#a8724e')
    r(x+2,2,3,135,'#e9bd82')
    r(x+1,2,1,135,paper)
    for(let y=10;y<138;y+=32) r(x+1,y,5,2,walnut)
  }
  r(0,0,191,5,ink)
  r(1,1,189,3,oak)
  r(2,1,187,1,ivory)
  r(80,136,32,8,'#e7d6b6')
  r(80,140,32,2,trim)
  for(const x of [0,112]){
    r(x,134,80,9,ink)
    r(x+1,135,78,6,walnut)
    r(x+1,135,78,3,trim)
    r(x+1,135,78,1,ivory)
    for(let u=x+4;u<x+76;u+=12) r(u,139,7,1,oak)
  }
  ctx.restore()
}

function workstation(r,trim,i) {
  r(66,43,64,24,shade)
  r(64,40,64,24,walnut)
  r(65,41,62,21,'#9a5a3b')
  r(65,41,62,15,'#da9659')
  r(65,41,62,1,'#ffda8f')
  r(65,56,62,1,ivory)
  r(66,58,60,2,oak)
  r(69,61,6,3,ink)
  r(117,61,6,3,ink)
  r(81,58,30,6,walnut)
  // CRT, tiny phosphor scan lines and mechanical keys.
  r(87,45,20,4,shade)
  r(89,44,14,4,steel)
  r(84,30,24,16,deep)
  r(85,31,22,14,ivory)
  r(85,31,22,1,paper)
  r(86,32,20,11,ink)
  r(87,33,18,9,'#274d4d')
  // Decorative screens carry no live task data.
  if(i===0) {
    for(let j=0;j<4;j++) r(88+j%2*2,34+j*2,[10,7,12,3][j],1,j===3?paper:'#76d9a5')
  } else if(i===1) {
    for(let x=89;x<103;x+=5) {
      r(x,34,4,6,tin)
      r(x+1,35,2,3,ivory)
    }
  } else if(i===2) {
    for(let j=0;j<3;j++) disk(r,91+j*5,37,2,[ivory,trim,'#f2ac67'][j])
  } else if(i===3) {
    for(const [x,y] of [[90,37],[96,35],[101,39]]) {
      r(x,y,3,1,ivory)
      r(x+1,y-1,1,3,ivory)
    }
  } else if(i===4) {
    for(let x=89;x<104;x+=5)r(x,34,1,7,tin)
    for(let y=34;y<42;y+=3)r(89,y,14,1,tin)
  } else {
    mark(r,i,92,33,paper)
  }
  r(103,44,2,1,trim)
  r(86,49,20,6,walnut)
  r(86,49,20,5,ivory)
  for(let x=87;x<105;x+=2) for(const y of [50,52]) r(x,y,1,1,steel)
  r(108,50,3,4,ivory)
  print(r,72,46)
  // Gooseneck task lamp.
  r(67,46,5,2,walnut)
  r(68,33,2,13,deep)
  r(69,32,7,2,deep)
  r(74,33,5,2,ink)
  r(72,35,9,3,trim)
  r(72,38,9,1,paper)
  for(let j=0;j<4;j++) r(72-j,39+j*3,9+2*j,3,'#fff0a526')
  r(117,45,5,4,walnut)
  r(119,43,4,4,paper)
  r(115,41,6,7,paper)
  r(116,42,4,2,walnut)
  // Empty swivel chair. Person's feet pivot at (96,80).
  r(87,78,21,3,shade)
  r(94,71,4,7,deep)
  r(88,76,16,2,deep)
  r(88,78,3,2,ink)
  r(101,78,3,2,ink)
  r(86,62,20,12,ink)
  r(87,63,18,9,trim)
  r(88,63,16,1,'#fff7d888')
  r(88,68,16,1,shade)
}

// Hair, face, jacket, lining and highlights.
const uniforms=[
  ['#612f2b','#ffc38b','#e0a02e','#a45926','#b55531'],
  ['#443637','#b9754f','#518566','#265349','#736265'],
  ['#352442','#ffc495','#9169cb','#523783','#805c8c'],
  ['#262c42','#be7052','#3d88ac','#2d5367','#445582'],
  ['#453344','#f9a978','#d87832','#824227','#854e49'],
  ['#99582e','#ffbf89','#455471','#292f45','#eb9c40'],
  ['#493242','#ef9269','#319991','#165451','#934457']
]

// Double-sized pixel grid. This rig bakes into transparent atlas cells without a runtime clock.
function head(r,i,dir,profile) {
  const [hair,skin,coat,lining,light]=uniforms[i]
  const back=dir==='N'
  if(i===0){
    r(-4,-24,5,5,ink)
    r(-3,-25,3,6,ink)
    r(-3,-24,3,4,hair)
    r(-3,-24,2,1,light)
    r(-3,-21,4,1,coat)
  } else if(i===2) {
    r(-5,-25,10,1,ink)
    r(-6,-24,1,8,ink)
    r(5,-24,1,8,ink)
  } else if(i===6) {
    r(-7,-20,4,6,ink)
    r(-6,-19,4,4,light)
    for(let j=0;j<5;j++) r(-7+j,-23+j,1,2,j===0?ink:'#f5ba47')
  }
  r(-5,-19,10,8,ink)
  r(-4,-20,8,10,ink)
  r(-3,-21,6,2,ink)
  r(-4,-18,8,7,hair)
  r(-3,-19,6,2,hair)
  r(-2,-20,4,2,hair)
  r(-3,-19,3,1,light)
  r(-4,-18,2,1,light)
  if(!back){
    const x=profile?0:-3
    r(x,-16,4-x,5,skin)
    r(x,-16,4-x,1,shade)
    r(x-1,-14,1,2,skin)
    r(x,-16,1,2,hair)
    r(x+1,-17,2,2,hair)
    r(2,-15,1,2,ink)
    if(!profile) r(-2,-15,1,2,ink)
    r(1,-12,1,1,walnut)
    r(3,-13,1,1,'#e57b56')
    if(!profile)r(-3,-13,1,1,'#e57b56')
    if(i===1){
      r(x,-12,4-x,2,hair)
      r(1,-12,2,1,skin)
      r(x,-13,1,2,hair)
    }
    if(i===6) {
      r(-4,-14,1,3,ink)
      r(-4,-11,4,1,ink)
    }
  } else {
    r(-4,-14,2,2,light)
    r(-3,-12,5,1,light)
  }
  if(i===2 || i===6) {
    for(const x of (profile?[-3]:[-6,4])) {
      r(x,-17,3,5,ink)
      r(x+1,-16,1,3,coat)
      r(x+1,-16,1,1,paper)
    }
  } else if(i===4) {
    r(-5,-20,10,3,ink)
    r(-4,-21,8,2,ink)
    r(-4,-20,8,3,coat)
    r(-5,-18,14,2,ink)
    r(-4,-18,12,1,lining)
    r(-2,-20,2,2,paper)
  }
}

function outfit(r,i,back) {
  if(i===3) {
    r(-5,-11,10,2,'#fad990')
    for(let j=0;j<7;j++) r(-6-Math.floor(j/2),-10+j,4,1,j<6?'#f59e4d':walnut)
    r(-8,-6,2,1,paper)
  }
  if(i===5){
    for(let j=0;j<5;j++) r(3-j*2,-10+j,2,1,'#c28543')
    r(-8,-8,6,6,walnut)
    r(-7,-7,4,4,'#b9723f')
    r(-7,-6,4,1,walnut)
    r(-6,-6,2,1,'#ffdb69')
    r(5,-10,4,4,'#f7bb37')
    r(6,-9,2,2,ink)
    r(6,-6,1,4,'#f7bb37')
    r(7,-4,2,1,'#f7bb37')
  } else if(i===6 && !back) {
    r(1,-8,3,3,paper)
    r(1,-8,3,1,oak)
  }
}

// Keep only these frame keys in the GPU sheet. The remaining ticks share them.
export const poseFrames = {
  walk:[0,1,2,3,4,5,6,7], idle:[0,3], working:[0,1,3], meeting:[0,1],
  blocked:[0], coffee:[0], review:[0], offline:[0], pending:[0], stale:[0]
}
export function canonicalFrame(state,frame) {
  const f=Math.floor(frame)&7
  switch(state) {
    case 'walk': return f
    case 'idle': return f>=3&&f<=5?3:0
    case 'working': return f===1||f===3?f:0
    case 'meeting': return f===1?1:0
    default: return 0
  }
}

export function drawPerson(ctx,personIndex,dir='S',state='idle',frame=0) {
  const i=personIndex, [,skin,coat,lining]=uniforms[i]
  const profile=dir==='E'||dir==='W', back=dir==='N', walk=state==='walk'
  const f=canonicalFrame(state,frame), stride=walk?[4,2,0,-2,-4,-2,0,2][f]:0
  const lift=walk?Number(f%4===2):Number(state==='idle'&&f>=3&&f<=5)
  const nod=state==='meeting'&&f===1
  const work=state==='working', blocked=state==='blocked'
  ctx.save()
  ctx.translate(24,50)
  ctx.scale(dir==='W'?-2:2,2)
  const r=brush(ctx)
  r(-4,-1,8,2,shade)
  r(-3,-2,6,1,shade)
  r(-3,1,6,1,shade)
  for(const s of [-1,1]){
    const phase=(f+(s===1?0:4))&7
    const reach=walk?[4,0,-4,-4,-3,-1,1,3][phase]:0
    const x=profile?reach-1:s===-1?-4:1
    const swing=walk&&phase>=3&&phase<=6
    const y=profile?(swing?-1:0):Math.round(s*stride/2)*(back?-1:1)
    r(x,-6,3,6+y,ink)
    r(x,-5,2,3+y,s===-1?ink:deep)
    r(x,y-2,profile?4:3,2,ink)
    r(x+1,y-2,2,1,s===-1?walnut:oak)
  }
  ctx.translate(profile&&work?1:0,-lift)
  const half=i===1?7:4
  r(-half,-11,2*half+(i===1?1:0),4,ink)
  r(-half+1,-10,2*half-1,2,coat)
  r(-4,-11,9,8,ink)
  r(-3,-10,7,6,coat)
  r(-3,-5,7,1,lining)
  if(!back){
    r(0,-10,2,3,paper)
    r(0,-8,1,3,lining)
  }
  for(const side of [-1,1]){
    const x=side===-1?-6:4
    const tap=work&&((side===1&&f===1)||(side===-1&&f===3))
    const raised=side===1&&['coffee','review','meeting'].includes(state)
    const y=blocked?-13:raised?-11:work?(tap?-7:-9):-6
    const tx=blocked?x+side*2:x+(profile&&walk?-stride*side:0)
    r(x,-10,3,4,lining)
    r(x,-10,2,2,coat)
    r(Math.min(x,tx),Math.min(y,-9),Math.abs(tx-x)+2,Math.abs(y+9)+1,lining)
    r(tx,y,2,2,skin)
  }
  if(state==='offline') {
    r(-5,-8,10,3,lining)
    r(-4,-8,2,1,skin)
    r(2,-7,2,1,skin)
  }
  outfit(r,i,back)
  ctx.translate(0,nod||work||state==='offline'?1:0)
  ctx.save()
  if(i===0||i===2) ctx.translate(0,1)
  head(r,i,dir,profile)
  ctx.restore()
  if(state==='review'){
    r(4,-15,7,8,ink)
    r(5,-14,5,6,paper)
    r(6,-13,3,1,steel)
    r(6,-11,2,1,steel)
    r(4,-10,2,2,skin)
  } else if(state==='coffee'){
    r(6,-12,3,3,walnut)
    r(7,-11,1,1,ivory)
    r(3,-13,4,5,paper)
    r(4,-13,2,1,walnut)
    r(5,-9,2,2,skin)
  }
  ctx.restore()
}

export function drawPortrait(ctx,index) {
  ctx.save()
  const crop=new Path2D()
  crop.rect(0,0,48,48)
  ctx.clip(crop)
  ctx.translate(-6,0)
  ctx.scale(1.25,1.25)
  drawPerson(ctx,index,'S')
  ctx.restore()
}
