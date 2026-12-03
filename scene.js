import * as THREE from 'three';

// CONFIGurable constants
export const CONFIG = {
  room: { width: 15.8, height: 5.6, depth: 9.0 },
  window: { width: 6, height: 3.2, centerY: 2.8 },
  shark: { lengthInWindows: 80, eyeInWindows: 0.2, speed: 16.2, // lengthinWindws: 10
    radius: 410.08, clearance: 20, radialVariation: 200.0, //3.7
    depthVariation: 2.1, tailAmplitude: 10.4, tailFrequency: 0.08, // Default tail freq, amp: (2.8, 0.58)
    waveCycles: 0.85, eyeIntensity: 98.0, startAngle: -0.52 },
  water: { color: 0x06183b, density: 0.001, eyeDensity: 0.01, //water densite 0.105
    fadeStart: 0, fadeEnd: 1007, particles: 2000 }, //particles: 500, fadeend 933
  camera: { eyeHeight: 2.8, distance: 4.9, fov: 53, sensitivity: 0.003 },
  // Story telemetry is independent of the visual simulation's world units.
  display: { width: 3.6, height: 2.25, x: 5.46, centerY: 2.8,
    radiusLabel: '41.08km', velocityLabel: '8.02km/hr', heartRate: 4 },
  shimmer: { enabled: true, strength: 0.0035, frequency: 30.0, speed: 0.8 },
};
const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);
const W = CONFIG.window.width;
const L = W * CONFIG.shark.lengthInWindows;
const S = L / 60; // The sculpted reference shark spans 60 units nose to tail.
const waterColor = new THREE.Color(CONFIG.water.color);
const scene = new THREE.Scene();
scene.background = waterColor.clone();
const renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.prepend(renderer.domElement);
const camera = new THREE.PerspectiveCamera(CONFIG.camera.fov, window.innerWidth / window.innerHeight, 0.1, 1200);
camera.position.set(0, CONFIG.camera.eyeHeight, CONFIG.camera.distance);
const room = new THREE.Group(); scene.add(room);
const water = new THREE.Group(); scene.add(water);
const debug = { value: 0 }; // uniform: 1 removes attenuation in study mode
const animatedMeshes = [];

const shimmerTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });

const shimmerUniforms = { uScene: { value: shimmerTarget.texture }, uResolution: { value: new THREE.Vector2() },
  uTime: { value: 0 }, uStrength: { value: CONFIG.shimmer.strength }, uFrequency: { value: CONFIG.shimmer.frequency },
  uSpeed: { value: CONFIG.shimmer.speed }
};
let viewportGlass;

function resizeShimmer() {
  renderer.getDrawingBufferSize( shimmerUniforms.uResolution.value);
  const { x, y } = shimmerUniforms.uResolution.value;
  shimmerTarget.setSize(x, y);
}

resizeShimmer();

const mat = (color, roughness = 0.45, metalness = 0) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });
const wallMat = mat(0xe0e7eb, 0.3, 0.12);
const panelMat = mat(0xcbd4db, 0.36, 0.12);
const trimMat = mat(0x353e47, 0.34, 0.48);
const seamMat = mat(0x182129, 0.54, 0.1);
const floorMat = mat(0xa7b0b8, 0.45, 0.22);
const lightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.9, 2.1) });
const darkWaterMat = new THREE.MeshBasicMaterial({ color: waterColor, side: THREE.BackSide, depthWrite: false });

function box(parent, name, size, position, material, shadows = true) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  m.name = name; m.position.set(...position);
  m.castShadow = shadows; m.receiveShadow = shadows;
  parent.add(m); return m;
}

function createObservationRoom() {
  const { width: w, height: h, depth: d } = CONFIG.room;
  //old
  //const { width: vw, height: vh, centerY: cy } = CONFIG.window;
  // new
  const { 
    width: windowWidth, 
    height: windowHeight, 
    centerY: cy 
  } = CONFIG.window;

  const vw = windowWidth + .72;
  const vh = windowHeight + .72;
  // new
  
  const b = cy - vh / 2, t = cy + vh / 2, side = (w - vw) / 2;
  box(room, 'Floor', [w + .4, .25, d + .4], [0, -.125, d/2], floorMat);
  box(room, 'Ceiling', [w + .4, .25, d + .4], [0, h+.125, d/2], wallMat);
  box(room, 'Rear wall', [w, h, .3], [0, h/2, d], wallMat);
  for (const sign of [-1, 1]) {
    box(room, 'Side wall', [.3,h,d], [sign*w/2,h/2,d/2], wallMat);
    box(room, 'Forward wall flank', [side,h,.38], [sign*(vw/2+side/2),h/2,0], wallMat);
    // Inset-looking wall panels, narrow seams, low and high service rails.
    for(let i=0;i<4;i++) {
      const length=(d-.55)/4, z=.28+length*(i+.5);
      box(room,'Side panel',[.07,h-1.15,length-.055], [sign*(w/2-.19),h/2,z], i%2 ? wallMat : panelMat);
      box(room,'Panel joint',[.085,h-1.1,.035],[sign*(w/2-.21),h/2,z-length/2],seamMat);
    }
    for (const y of [.27,h-.27]) {
      box(room,'Side structural rail',[.23,.34,d-.15],[sign*(w/2-.13),y,d/2],trimMat);
    }
    box(room,'Floor edge track',[.12,.022,d-.2],[sign*(w/2-.55),.012,d/2],trimMat);
    box(room,'Ceiling recessed channel',[.48,.10,d-.7],[sign*(w/2-1.0),h-.05,d/2],trimMat);
    for(let i=0;i<3;i++) {
      const z=.65+(d-1.3)*(i+.5)/3;
      box(room,'Ceiling light diffuser',[.27,.035,(d-1.3)/3-.18], [sign*(w/2-1),h-.115,z],lightMat,false);
    }
    box(room,'Forward pilaster',[.32,h,.32],[sign*(w/2-.4),h/2,.29],trimMat);
    box(room,'Forward white panel',[Math.max(.1,side-.75),h-1.2,.10], [sign*(vw/2+side/2-.05),h/2,.23],panelMat);
  }
  box(room,'Window wall below opening',[vw,b,.38],[0,b/2,0],wallMat);
  box(room,'Window wall above opening',[vw,h-t,.38],[0,(t+h)/2,0],wallMat);
  box(room,'Lower front rail',[w-.6,.15,.22],[0,.28,.23],trimMat);
  box(room,'Upper front rail',[w-.6,.16,.22],[0,h-.28,.23],trimMat);
  for(let i=1;i<5;i++) box(room,'Floor panel joint',[w-1.25,.006,.022],[0,.006,i*d/5],seamMat,false);
  for(let i=0;i<3;i++) {
    const pw=(w-.8)/3;
    box(room,'Rear service panel',[pw-.05,h-1.1,.075],[-w/2+.4+pw*(i+.5),h/2,d-.20],panelMat);
  }
  for(const y of [.27,h-.27]) box(room,'Rear rail',[w,.34,.22],[0,y,d-.18],trimMat);
  createViewport();
}

function createVitalsDisplay() {
  const cfg = CONFIG.display;
  const terminal = new THREE.Group();
  terminal.name = 'Florence vitals and Tina messages';
  terminal.position.set(cfg.x, cfg.centerY, .28);
  room.add(terminal);

  const bezel = mat(0x252c32, .35, .4);
  const mounting = mat(0x414a50, .55, .3);
  box(terminal, 'Display wall mount', [cfg.width-.25, cfg.height-.25, .12],
    [0,0,.06], mounting);
  box(terminal, 'Display housing', [cfg.width+.12, cfg.height+.12, .16],
    [0,0,.17], bezel);

  const canvas = document.createElement('canvas');
  canvas.width = 1600; canvas.height = 1000;
  const ctx = canvas.getContext('2d');
  // cached so only the wave is redrawn.
  const base = document.createElement('canvas');
  base.width = canvas.width; base.height = canvas.height;
  const g = base.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(cfg.width, cfg.height),
    new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }));
  screen.name = 'Live telemetry and unsent message';
  screen.position.z = .252; // Slightly in front of housing, no coplanar faces.
  terminal.add(screen);

  function fill(c, color, x, y, w, h) {
    c.fillStyle = color; c.fillRect(x,y,w,h);
  }
  function text(c, str, x, y, size=35, color='#dce4e8', weight=400, align='left') {
    c.font = `${weight} ${size}px Arial, sans-serif`;
    c.textAlign = align; c.textBaseline = 'alphabetic';
    c.fillStyle = color; c.fillText(str,x,y);
  }
  function round(c,x,y,w,h,r,color,stroke=null) {
    c.beginPath(); c.moveTo(x+r,y); c.arcTo(x+w,y,x+w,y+h,r);
    c.arcTo(x+w,y+h,x,y+h,r); c.arcTo(x,y+h,x,y,r);
    c.arcTo(x,y,x+w,y,r); c.closePath();
    c.fillStyle=color; c.fill();
    if(stroke){c.strokeStyle=stroke;c.lineWidth=2;c.stroke();}
  }
  function line(c,x1,y1,x2,y2,color,width=2) {
    c.beginPath(); c.moveTo(x1,y1); c.lineTo(x2,y2);
    c.strokeStyle=color; c.lineWidth=width; c.stroke();
  }
  function bubble(lines, x, y, w, outgoing=false) {
    const h=lines.length*46+32;
    round(g,x,y,w,h,23,outgoing?'#225889':'#28323b');
    lines.forEach((s,i)=>text(g,s,x+24,y+48+i*46,37,'#f1f5f7',400));
  }
  const graph={x:48,y:230,w:772,h:350};

  function drawInterface() {
    fill(g,'#0a0f13',0,0,1600,1000);
    fill(g,'#10181e',0,0,1600,108);
    text(g,'FLORENCE',40,67,51,'#f1f5f6',700);
    //text(g,'VITALS / OBSERVATION',400,65,30,'#91a4ae',600);
    g.beginPath();g.arc(1518,54,9,0,TAU);g.fillStyle='#51d88b';g.fill();
    text(g,'LIVE',1492,65,30,'#79e9a6',600,'right');
    line(g,0,108,1600,108,'#35444b');
    line(g,868,108,868,1000,'#35444b');

    text(g,'NORMAL',48,176,35,'#dce6e9',600);
    text(g,`${cfg.heartRate} BPM`,820,176,35,'#66ed99',700,'right');
    fill(g,'#000000',graph.x,graph.y,graph.w,graph.h);
    for(let x=graph.x;x<=graph.x+graph.w;x+=24)
      line(g,x,graph.y,x,graph.y+graph.h,'#24282b',1);
    for(let y=graph.y;y<=graph.y+graph.h;y+=25)
      line(g,graph.x,y,graph.x+graph.w,y,'#24282b',1);
    g.strokeStyle='#41484b';g.lineWidth=2;g.strokeRect(graph.x,graph.y,graph.w,graph.h);
    //text(g,'ECG',48,616,26,'#879ba4',500);
    text(g,'10 s',820,616,26,'#879ba4',500,'right');
    line(g,48,645,820,645,'#34414a');

    const stats=[['Radius: ',cfg.radiusLabel],['Velocity: ',cfg.velocityLabel],
                 ['Status: ',`Good`]]; //Good is the characteristic boss response
    stats.forEach(([label,value],i)=>{
      const y=718+93*i;
      text(g,label,48,y,40,'#b1c1c8',400);
      text(g,value,820,y,44,'#eaf4f6',600,'right');
      if(i<stats.length-1)line(g,48,y+26,820,y+26,'#263239',1);
    });

    fill(g,'#131a20',870,109,730,891);
    fill(g,'#19232b',870,109,730,100);
    g.beginPath();g.arc(930,159,30,0,TAU);g.fillStyle='#344650';g.fill();
    text(g,'T',930,171,33,'#e1edf1',600,'center');
    text(g,'Tina',985,173,45,'#f0f5f7',700);
    line(g,870,209,1600,209,'#35444b');
    text(g,'Tina',908,250,25,'#96aab4',500);
    bubble(['Why do you always','want us to be...'],906,267,610);
    bubble(['Closer?'],1310,410,252,true);
    text(g,'Tina',908,546,25,'#96aab4',500);
    bubble(['Yeah. How close is close?','How close is enough?'],906,563,650);

    line(g,870,786,1600,786,'#35444b');
    text(g,'UNSENT DRAFT',912,822,25,'#96aab4',600);
    round(g,904,840,658,128,33,'#202b33','#52636d');
    text(g,'Close enough for us to',930,888,37,'#eef4f6');
    text(g,'breathe the same air.',930,936,37,'#eef4f6');
    g.beginPath();g.arc(1510,904,31,0,TAU);g.fillStyle='#2b77b6';g.fill();
    line(g,1510,921,1510,885,'#ffffff',4);
    line(g,1497,898,1510,885,'#ffffff',4);
    line(g,1510,885,1523,898,'#ffffff',4);
  }
  drawInterface();

  //Gaussian waveform
  const gaussian = (p,mean,sigma) => Math.exp(-.5*((p-mean)/sigma)**2);
  function ecg(t) {
    const period=60/cfg.heartRate;
    const p=((t%period)+period)%period/period;
    return .12*gaussian(p,.17,.025)-.17*gaussian(p,.275,.012)
      +1.03*gaussian(p,.30,.010)-.30*gaussian(p,.33,.015)
      +.25*gaussian(p,.49,.065)+.008*Math.sin(t*7);
  }
  let previous=-Infinity;
  function update(time) {
    if(time-previous<1/24)return;
    previous=time;
    ctx.drawImage(base,0,0);
    ctx.save();ctx.beginPath();ctx.rect(graph.x+2,graph.y+2,graph.w-4,graph.h-4);ctx.clip();
    ctx.beginPath();
    for(let x=0;x<graph.w-3;x++){
      const t=time-10+10*x/(graph.w-4);
      const y=graph.y+graph.h*.64-ecg(t)*graph.h*.50;
      if(x===0)ctx.moveTo(graph.x+2+x,y);else ctx.lineTo(graph.x+2+x,y);
    }
    ctx.strokeStyle='#38f579';ctx.lineWidth=4;ctx.lineJoin='round';ctx.lineCap='round';
    ctx.shadowColor='#27ef71';ctx.shadowBlur=7;ctx.stroke();ctx.restore();
    texture.needsUpdate=true;
  }
  update(0);

  return { update };
}

function createRefreshmentTable() {
  const table = new THREE.Group();
  table.name = 'Refreshment table';
  const { width:w, depth:d } = CONFIG.room;
  table.position.set(w/2 - 2.15, 0, d - 1.75);
  room.add(table);

  const metalMat = mat(0x56616a, .34, .55);
  const topMat = mat(0x6f7a82, .32, .45);
  const plateMat = mat(0xf1f2f0, .72, .02);
  const hamMat = mat(0xb26b70, .78, .02);
  const fatMat = mat(0xe8c8bf, .7, .02);
  const beetMat = mat(0x6a1031, .75, .04);
  const beetStemMat = mat(0x70804c, .7, .02);
  const cakeMat = mat(0xe8dac3, .9, .02);
  const frostingMat = mat(0xf3eee7, .92, .01);
  const candleMat = mat(0xf0df9f, .85, .02);
  const wickMat = mat(0x1c1c1c, .95, .01);
  const juiceMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4a53f, roughness: 0.08, metalness: 0.0,
    transmission: 0.78, transparent: true, opacity: 0.75,
    thickness: 0.4, ior: 1.34
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xeaf3f7, roughness: 0.03, metalness: 0.0,
    transmission: 0.96, transparent: true, opacity: 0.28,
    thickness: 0.2, ior: 1.48
  });

  function dish(x, z) {
    const plate = new THREE.Group();
    plate.position.set(x, 1.1, z);
    table.add(plate);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(.31, .33, .05, 28), plateMat);
    rim.castShadow = true; rim.receiveShadow = true; plate.add(rim);
    const center = new THREE.Mesh(new THREE.CylinderGeometry(.25, .27, .018, 28), plateMat);
    center.position.y = .018; center.castShadow = true; center.receiveShadow = true; plate.add(center);
    return plate;
  }

  const foot = new THREE.Mesh(new THREE.CylinderGeometry(.36, .42, .05, 28), metalMat);
  foot.position.y = .025; foot.castShadow = true; foot.receiveShadow = true; table.add(foot);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(.13, .16, .96, 24), metalMat);
  base.position.y = .48; base.castShadow = true; base.receiveShadow = true; table.add(base);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(.18, .20, .06, 24), metalMat);
  collar.position.y = .96; collar.castShadow = true; collar.receiveShadow = true; table.add(collar);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(.86, .90, .09, 42), topMat);
  top.position.y = 1.04; top.castShadow = true; top.receiveShadow = true; table.add(top);

  const hamPlate = dish(-.34, -.12);
  const ham = new THREE.Mesh(new THREE.SphereGeometry(.17, 24, 18), hamMat);
  ham.scale.set(1.25, .55, .95); ham.position.set(-.02, .06, .02);
  ham.castShadow = true; ham.receiveShadow = true; hamPlate.add(ham);
  const hamFat = new THREE.Mesh(new THREE.TorusGeometry(.11, .022, 10, 28, Math.PI * 1.2), fatMat);
  hamFat.rotation.x = Math.PI / 2; hamFat.rotation.z = .45; hamFat.position.set(.05, .1, .02);
  hamFat.castShadow = true; hamFat.receiveShadow = true; hamPlate.add(hamFat);
  for (const [x,z,r] of [[-.13,-.02,.11],[.08,-.06,.10],[.02,.10,.09]]) {
    const slice = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .03, 24), hamMat);
    slice.rotation.z = .18; slice.position.set(x, .035, z); slice.castShadow = true; slice.receiveShadow = true; hamPlate.add(slice);
  }

  const beetsPlate = dish(.30, -.10);
  for (const [x,z,s] of [[-.11,-.03,.085],[.02,-.09,.095],[.10,.02,.085],[-.02,.10,.10],[.00,.01,.07]]) {
    const beet = new THREE.Mesh(new THREE.SphereGeometry(s, 20, 16), beetMat);
    beet.scale.y = .72; beet.position.set(x, .05 + s*.18, z); beet.castShadow = true; beet.receiveShadow = true; beetsPlate.add(beet);
  }
  for (const [x,z] of [[-.11,-.03],[.10,.02],[-.02,.10]]) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .08, 8), beetStemMat);
    stem.position.set(x, .12, z); stem.rotation.z = .4; stem.castShadow = true; beetsPlate.add(stem);
  }

  const cakePlate = dish(-.22, .28);
  const cake = new THREE.Mesh(new THREE.CylinderGeometry(.16, .17, .12, 28), cakeMat);
  cake.position.y = .08; cake.castShadow = true; cake.receiveShadow = true; cakePlate.add(cake);
  const frosting = new THREE.Mesh(new THREE.CylinderGeometry(.155, .165, .035, 28), frostingMat);
  frosting.position.y = .155; frosting.castShadow = true; frosting.receiveShadow = true; cakePlate.add(frosting);
  const dollop = new THREE.Mesh(new THREE.SphereGeometry(.055, 18, 14), frostingMat);
  dollop.scale.y = .72; dollop.position.set(.02, .19, -.015); dollop.castShadow = true; dollop.receiveShadow = true; cakePlate.add(dollop);
  for (const [x,z] of [[-.06,-.04],[.06,-.04],[-.05,.05],[.05,.05]]) {
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .11, 12), candleMat);
    candle.position.set(x, .235, z); candle.castShadow = true; cakePlate.add(candle);
    const wick = new THREE.Mesh(new THREE.CylinderGeometry(.003, .003, .018, 6), wickMat);
    wick.position.set(x, .298, z); wick.castShadow = false; cakePlate.add(wick);
  }

  const glassGroup = new THREE.Group();
  glassGroup.position.set(.37, 1.03, .26);
  table.add(glassGroup);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(.09, .075, .28, 24, 1, true), glassMat);
  cup.position.y = .15; cup.castShadow = true; cup.receiveShadow = true; glassGroup.add(cup);
  const bottom = new THREE.Mesh(new THREE.CylinderGeometry(.073, .073, .012, 24), glassMat);
  bottom.position.y = .01; bottom.castShadow = true; bottom.receiveShadow = true; glassGroup.add(bottom);
  const juice = new THREE.Mesh(new THREE.CylinderGeometry(.074, .062, .19, 24), juiceMat);
  juice.position.y = .11; juice.castShadow = true; juice.receiveShadow = true; glassGroup.add(juice);

  return table;
}

// Aunt Betty's letters: fifty thin rectangular envelopes on the floor.
function createLetterStack() {
  const stack = new THREE.Group();
  stack.name = 'Stack of letters';
  stack.position.set(-CONFIG.room.width / 2 + 2.72, 0, 2.82);
  room.add(stack);

  const letterCount = 50;
  const letterWidth = 1.84, letterDepth = 1.74;
  const letterThickness = .012; // 50 x .012 = .60 world units
  const paper = mat(0xf2efe7, .92, 0);
  const geometry = new THREE.BoxGeometry(letterWidth, letterThickness, letterDepth);

  // Only the upper face of the final letter has printed text.
  const canvas = document.createElement('canvas');
  canvas.width = 1360;
  canvas.height = 960;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f2efe7';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#303030';
  ctx.font = '34px Georgia, "Times New Roman", serif';
  ctx.textBaseline = 'top';
  const paragraphs = [
    "Didn't want to trouble you. I know you have your own life. Wished I could have seen you, but I know you are busy. I'm going to the Yttang-67 Loop. I have an old grammar school friend there. I hope she remembers me.",
    'Take care.',
    'Your aunt Betty.'
  ];
  // Wrap at measured glyph widths, preserving the supplied paragraphs.
  const margin = 100, maxWidth = canvas.width - 2 * margin;
  let y = 100;
  for (const paragraph of paragraphs) {
    let line = '';
    for (const word of paragraph.split(' ')) {
      const next = line ? line + ' ' + word : word;
      if (line && ctx.measureText(next).width > maxWidth) {
        ctx.fillText(line, margin, y);
        y += 51;
        line = word;
      } else line = next;
    }
    ctx.fillText(line, margin, y);
    y += 102;
  }
  // red test
  //ctx.fillStyle = '#ff0000';
  //ctx.fillRect(0, 0, canvas.width, canvas.height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const printedPaper = new THREE.MeshStandardMaterial({map: texture, roughness: .92, metalness: 0});
  // BoxGeometry faces: +X, -X, +Y, -Y, +Z, -Z.
  const topMaterials = [paper, paper, printedPaper, paper, paper, paper];

  // Seeded randomness keeps the same disorder on every reload.
  let state = 71267;
  function rand() {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  }
  for (let i = 0; i < letterCount; i++) {
    const isTop = i === letterCount - 1;
    const letter = new THREE.Mesh(
      geometry,
      isTop
      ? new THREE.MeshBasicMaterial({
          map: texture,
          toneMapped: false
        })
      : paper
    );
    letter.name = isTop ? 'Aunt Betty - top letter' : `Letter ${i + 1}`;
    letter.position.set((rand() - .5) * .09, (i + .5) * letterThickness, (rand() - .5) * .09);
    letter.rotation.y = (rand() - .5) * .55;
    if (isTop) {
      letter.rotation.y = 90 * (Math.PI / 180);
    }
    letter.castShadow = true;
    letter.receiveShadow = true;
    stack.add(letter);
  }
  return stack;
}

function createViewport() {
  const { width:w,height:h,centerY:y }=CONFIG.window;
  for(const sign of [-1,1]) {
    box(room,'Window structural jamb',[.36,h/*+.72*/,.73],[sign*(w/2+.18),y,.13],trimMat);
    box(room,'Inner window gasket',[.075,h+.12,.13],[sign*(w/2+.0375),y,.53],seamMat); //Combat z-fighting issue
    box(room,'Horizontal window beam',[w+.72,.36,.73],[0,y+sign*(h/2+.18),.13],trimMat);
    box(room,'Horizontal gasket',[w,.075,.13],[0,y+sign*(h/2+.0375),.53],seamMat);
    for(const xs of [-1,1]) for(let j=0;j<4;j++) {
      const bolt=new THREE.Mesh(new THREE.CylinderGeometry(.045,.045,.035,12),panelMat);
      bolt.rotation.x=Math.PI/2;
      bolt.position.set(xs*(w/2+.18),y+sign*(h/2-.14-j*.23),.505);
      room.add(bolt);
    }
  }
  // A very faint tinted pane and edge sheen; no fake underwater image.
  // const glassMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,
  //   uniforms:{}, vertexShader:`varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  //   fragmentShader:`varying vec2 vUv; void main(){
  //     vec2 edge=min(vUv,1.-vUv);
  //     float rim=1.-smoothstep(0.,.055,min(edge.x,edge.y));
  //     float band=(vUv.y-.93)/.023;
  //     float sheen=exp(-band*band)*0.021;
  //     gl_FragColor=vec4(.31,.46,.51,.018+rim*.08+sheen);
  //   }`});
  // const glass=new THREE.Mesh(new THREE.PlaneGeometry(w,h),glassMat);
  // glass.position.set(0,y,.12); glass.renderOrder=10; room.add(glass);

  const glassMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: shimmerUniforms,
    vertexShader: `
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = projectionMatrix *
                          modelViewMatrix *
                          vec4(position, 1.0);
        }
    `,

    fragmentShader: `
        varying vec2 vUv;

        uniform sampler2D uScene;
        uniform vec2 uResolution;
        uniform float uTime;
        uniform float uStrength;
        uniform float uFrequency;
        uniform float uSpeed;

        void main() {
            // Screen-space texture coordinates
            vec2 screenUV =
                gl_FragCoord.xy / uResolution;

            float t = uTime * uSpeed;

            // Interference between traveling waves
            float dx =
                sin(vUv.y * uFrequency + t) +
                0.5 * sin(vUv.x * uFrequency * 1.7 - t);

            float dy =
                cos(vUv.x * uFrequency * 0.8 - t) +
                0.5 * sin(vUv.y * uFrequency * 1.3 + t);

            // Reduce distortion near the window frame
            vec2 edge = min(vUv, 1.0 - vUv);

            float mask = smoothstep(
                0.0, 0.08, min(edge.x, edge.y)
            );

            vec2 distortion =
                vec2(dx, dy) * uStrength * mask;

            // Sample the scene at distorted coordinates
            vec3 col = texture2D(
                uScene,
                screenUV + distortion
            ).rgb;

            gl_FragColor = vec4(col, 1.0);

            #include <tonemapping_fragment>
            #include <colorspace_fragment>
        }
    `
  });

  viewportGlass = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glassMat);
  viewportGlass.position.set(0, y, 0.12);
  viewportGlass.renderOrder = 10;
  room.add(viewportGlass);
}

function createUnderwaterMaterial(material, density=CONFIG.water.density) {
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, {
      uWaterColor:{value:waterColor}, uDensity:{value:density},
      uFadeStart:{value:CONFIG.water.fadeStart}, uFadeEnd:{value:CONFIG.water.fadeEnd},
      uStudy:debug
    });
    shader.vertexShader='varying vec3 vWaterWorld;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>',
      '#include <project_vertex>\n vWaterWorld = (modelMatrix * vec4(transformed,1.0)).xyz;');
    shader.fragmentShader=`varying vec3 vWaterWorld;
      uniform vec3 uWaterColor; uniform float uDensity,uFadeStart,uFadeEnd,uStudy;\n`+shader.fragmentShader;
    shader.fragmentShader=shader.fragmentShader.replace('#include <tonemapping_fragment>',`
      float totalRay = length(vWaterWorld-cameraPosition);
      float fraction = clamp(-vWaterWorld.z / max(cameraPosition.z-vWaterWorld.z,0.0001),0.0,1.0);
      float waterDist = totalRay*fraction;
      float transmission = exp(-uDensity*waterDist)*(1.0-smoothstep(uFadeStart,uFadeEnd,waterDist));
      transmission=mix(transmission,1.0,uStudy);
      gl_FragColor.rgb=mix(uWaterColor,gl_FragColor.rgb,transmission);
      #include <tonemapping_fragment>`);
  };
  material.customProgramCacheKey=()=> 'florence-water-v1';
  return material;
}

function createUnderwaterEnvironment(){
  const shell=new THREE.Mesh(new THREE.SphereGeometry(520,24,16),darkWaterMat);
  shell.position.set(0,0,-100); shell.renderOrder=-100; water.add(shell);
  const n=CONFIG.water.particles, pos=new Float32Array(n*3), seed=new Float32Array(n);
  let state=7219;
  const rand=()=>{state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296;};
  for(let i=0;i<n;i++){
    pos[i*3]=(rand()-.5)*42; pos[i*3+1]=(rand()-.5)*20+2.8;
    pos[i*3+2]=-1-rand()*43; seed[i]=rand()*TAU;
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(pos,3));
  g.setAttribute('aSeed',new THREE.BufferAttribute(seed,1));
  const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,
    uniforms:{uTime:{value:0},uStudy:debug,uDensity:{value:CONFIG.water.density},uPixelRatio:{value:renderer.getPixelRatio()}},
    vertexShader:`attribute float aSeed; uniform float uTime,uDensity,uPixelRatio; varying float vAlpha;
      void main(){vec3 p=position; p.x+=sin(uTime*.12+aSeed)*.24; p.y+=cos(uTime*.16+aSeed)*.21;
      vec4 mv=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(16./max(-mv.z,1.),.65,2.2)*uPixelRatio;
      vAlpha=.22*exp(-uDensity*max(-p.z,0.))*(.6+.4*sin(aSeed+uTime*.3));}`,
    fragmentShader:`uniform float uStudy; varying float vAlpha; void main(){
      float a=1.-smoothstep(.1,.5,length(gl_PointCoord-.5));
      gl_FragColor=vec4(.45,.60,.63,a*vAlpha*(1.-uStudy));}`});
  const points=new THREE.Points(g,m); points.name='Suspended silt';water.add(points);
  return m;
}

const PROFILE = [
  [-24, .42,.59, .05],[-22,.70,.83,.06],[-19,1.03,1.14,.03],
  [-15,1.6,1.68,0],[-9,2.6,2.65,0],[-2,3.55,3.55,.08],
  [6,4.25,4.13,.13],[13,4.60,4.30,.12],[19,4.48,3.92,-.02],
  [23,4.08,3.18,-.18],[26,3.35,2.40,-.33],[28,2.4,1.62,-.43],
  [29.4,1.25,.87,-.44],[30,0,0,-.43]
];
function profile(x){
  let i=0; while(i<PROFILE.length-2 && x>PROFILE[i+1][0]) i++;
  const a=PROFILE[i], b=PROFILE[i+1], h=b[0]-a[0];
  const t=THREE.MathUtils.clamp((x-a[0])/h,0,1);
  function slope(j,k){
    if(j===0)return (PROFILE[1][k]-PROFILE[0][k])/(PROFILE[1][0]-PROFILE[0][0]);
    if(j===PROFILE.length-1)return (PROFILE[j][k]-PROFILE[j-1][k])/(PROFILE[j][0]-PROFILE[j-1][0]);
    const d0=(PROFILE[j][k]-PROFILE[j-1][k])/(PROFILE[j][0]-PROFILE[j-1][0]);
    const d1=(PROFILE[j+1][k]-PROFILE[j][k])/(PROFILE[j+1][0]-PROFILE[j][0]);
    return d0*d1<=0?0:2*d0*d1/(d0+d1);
  }
  return [1,2,3].map(k=>(2*t**3-3*t*t+1)*a[k]+(t**3-2*t*t+t)*h*slope(i,k)+(-2*t**3+3*t*t)*b[k]+(t**3-t*t)*h*slope(i+1,k));
}

function indexedGeometry(positions,indices){
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setIndex(indices);g.computeVertexNormals();return g;
}
function createSharkGeometry(){
  const p=[],idx=[], rings=112, sides=48;
  // Nonduplicated ring seam, closed at both ends. The tiny terminal rings.
  for(let i=0;i<=rings;i++){
    const x=-24+(53.985*i/rings), [w,h,cy]=profile(x);
    for(let j=0;j<sides;j++){
      const a=TAU*j/sides;
      p.push(x*S,(cy+h*Math.sin(a))*S,w*Math.cos(a)*S);
    }
  }
  for(let i=0;i<rings;i++)for(let j=0;j<sides;j++){
    const a=i*sides+j,b=i*sides+(j+1)%sides,c=a+sides,d=b+sides;
    idx.push(a,c,b,b,c,d);
  }
  const rear=p.length/3; p.push(-24*S,.05*S,0);
  const nose=p.length/3; p.push(30*S,-.43*S,0);
  for(let j=0;j<sides;j++){
    const k=(j+1)%sides;
    idx.push(rear,j,k,nose,rings*sides+k,rings*sides+j);
  }
  return indexedGeometry(p,idx);
}

function finGeometry(stations,thicknessAxis){
  const p=[], idx=[], ring=20, steps=(stations.length-1)*5;
  for(let i=0;i<=steps;i++){
    const f=i/steps*(stations.length-1), j=Math.min(stations.length-2,Math.floor(f)), t=f-j;
    const a=stations[j], b=stations[j+1], v=a.map((n,k)=>THREE.MathUtils.lerp(n,b[k],t));
    const [lead,trail,y,z,thick]=v;
    for(let k=0;k<ring;k++){
      const angle=TAU*k/ring, chord=(lead+trail)/2+(lead-trail)/2*Math.cos(angle);
      const off=thick*Math.sin(angle);
      p.push(chord*S,(y+off*thicknessAxis[0])*S,(z+off*thicknessAxis[1])*S);
    }
  }
  for(let i=0;i<steps;i++)for(let j=0;j<ring;j++){
    const a=i*ring+j,b=i*ring+(j+1)%ring,c=a+ring,d=b+ring;
    idx.push(a,b,c,b,d,c);
  }
  const root=p.length/3; p.push((stations[0][0]+stations[0][1])/2*S,stations[0][2]*S,stations[0][3]*S);
  const last=stations.at(-1),tip=p.length/3;p.push((last[0]+last[1])/2*S,last[2]*S,last[3]*S);
  for(let j=0;j<ring;j++){
    const k=(j+1)%ring;idx.push(root,k,j,tip,steps*ring+j,steps*ring+k);
  }
  let volume=0;
  for(let i=0;i<idx.length;i+=3){
    const a=idx[i]*3,b=idx[i+1]*3,c=idx[i+2]*3;
    volume+=p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1])+p[a+1]*(p[b+2]*p[c]-p[b]*p[c+2])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c]);
  }
  if(volume<0)for(let i=0;i<idx.length;i+=3){[idx[i+1],idx[i+2]]=[idx[i+2],idx[i+1]];}
  return indexedGeometry(p,idx);
}

function addDeformingMesh(parent,name,geometry,material){
  const m=new THREE.Mesh(geometry,material);m.name=name;parent.add(m);
  const attr=geometry.getAttribute('position');attr.setUsage(THREE.DynamicDrawUsage);
  m.frustumCulled=false; 
  animatedMeshes.push({geometry,rest:attr.array.slice()});return m;
}
function surfacePoint(x,angle,offset=.045){
  const [w,h,y]=profile(x);
  return new THREE.Vector3(x*S,(y+(h+offset)*Math.sin(angle))*S,(w+offset)*Math.cos(angle)*S);
}
function createShark(){
  const root=new THREE.Group();root.name='The shark';water.add(root);
  const skin=createUnderwaterMaterial(mat(0x11191e,.34,.08));
  const fins=createUnderwaterMaterial(mat(0x10171c,.42,.04));
  const lines=createUnderwaterMaterial(mat(0x03070a,.78));
  const eyeMat=createUnderwaterMaterial(new THREE.MeshBasicMaterial({color:new THREE.Color().setScalar(CONFIG.shark.eyeIntensity)}),CONFIG.water.eyeDensity);
  const rimMat=createUnderwaterMaterial(mat(0x05090c,.4));
  addDeformingMesh(root,'Continuous fusiform body',createSharkGeometry(),skin);
  function fin(name,stations,axis){addDeformingMesh(root,name,finGeometry(stations,axis),fins);}
  fin('Dorsal fin',[[14,-1,3.5,0,.8],[12,-.3,5.0,0,.57],[9,1,7.7,0,.32],[5.5,2.5,10.0,0,.14],[3.2,3.0,11.0,0,.025]],[0,1]);
  fin('Second dorsal fin',[[-12,-18,1.1,0,.45],[-13.5,-17.5,2.6,0,.23],[-16.3,-16.5,4.0,0,.025]].map(a=>[Math.max(a[0],a[1]),Math.min(a[0],a[1]),...a.slice(2)]),[0,1]);
  for(const side of [-1,1]){
    fin('Pectoral fin',[[17,5,-2.3,side*3.1,.74],[14,4,-3.0,side*5.5,.55],[10,2,-4.1,side*8.3,.35],[5,-.7,-5.0,side*10.6,.17],[.2,-.2,-5.5,side*12.0,.025]],[1,0]);
    fin('Pelvic fin',[[-5,-14,-2.0,side*1.6,.45],[-7.5,-14,-2.8,side*3.2,.28],[-12.5,-13,-3.5,side*5,.03]],[1,0]);
  }
  fin('Upper caudal lobe',[[-20,-25,0,0,.58],[-21,-27,2.5,0,.51],[-23,-28.5,5.6,0,.32],[-26.3,-29.6,8.5,0,.16],[-29.7,-30,10.0,0,.025]],[0,1]);
  fin('Lower caudal lobe',[[-21,-25,0,0,.54],[-22.3,-27,-2.0,0,.42],[-24.7,-28.6,-4.3,0,.24],[-28.8,-29.2,-6.5,0,.025]],[0,1]);
  for(const side of [-1,1]){
    const eyeX=23.5, eyeY=.9, [ew,eh,ey]=profile(eyeX);
    const surf=ew*Math.sqrt(1-((eyeY-ey)/eh)**2);
    const radius=W*CONFIG.shark.eyeInWindows/2;
    // The eye is a shallow convex emissive disk embedded into the flank.
    for(const [name,material,factor,depth,offset] of [['Eye socket',rimMat,1.14,.48,.04],['White eye',eyeMat,1,.38,.31]]){
      const m=new THREE.Mesh(new THREE.SphereGeometry(1,36,24),material);
      m.name=name;
      //m.scale.set(radius*factor,radius*factor,depth*S);
      m.scale.set(radius*factor,radius*factor,depth*radius);

      //m.position.set(eyeX*S,eyeY*S,side*(surf+offset)*S);
      m.position.set(eyeX*S,eyeY*S,side*(surf * S +offset * radius));
      m.rotation.y=side*.19;root.add(m);
    }
    for(let g=0;g<5;g++){
      const pts=[];
      for(let j=0;j<=18;j++){
        const t=j/18, angle=.65-1.38*t;
        const x=17.6-g*1.04-.65*Math.sin(Math.PI*t);
        pts.push(surfacePoint(x,side===1?angle:Math.PI-angle,.055));
      }
      addDeformingMesh(root,'Gill slit',new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),24,.062*S,6,false),lines);
    }
  }
  const mouth=[];
  for(let j=0;j<=60;j++){
    const a=.28+(Math.PI-.56)*j/60;
    mouth.push(surfacePoint(21.8+6.15*Math.pow(Math.sin(a),.85),-a,.055));
  }
  addDeformingMesh(root,'Closed mouth seam',new THREE.TubeGeometry(new THREE.CatmullRomCurve3(mouth),64,.067*S,6,false),lines);
  return root;
}

function updateSharkArticulation(time){
  const cfg=CONFIG.shark;
  function wave(x){
    const s=THREE.MathUtils.clamp((L/2-x)/L,0,1);
    const u=Math.max(0,(s-.30)/.70);
    return cfg.tailAmplitude*S*u*u*Math.sin(TAU*(cfg.waveCycles*s-cfg.tailFrequency*time));
  }
  const eps=.02*S;
  const cache=new Map();
  for(const {geometry,rest} of animatedMeshes){
    const a=geometry.attributes.position.array;
    for(let i=0;i<rest.length;i+=3){
      const x=rest[i],y=rest[i+1],z=rest[i+2];
      let v=cache.get(x);
      if(!v){const dz=(wave(x+eps)-wave(x-eps))/(2*eps),norm=1/Math.hypot(1,dz);v=[wave(x),dz*norm,norm];cache.set(x,v);}
      a[i]=x-z*v[1]; a[i+1]=y; a[i+2]=v[0]+z*v[2];
    }
    geometry.attributes.position.needsUpdate=true; geometry.computeVertexNormals();
  }
}

function createTrajectory(){
  const c=CONFIG.shark, period=TAU*5, steps=12000;
  const path=new Float64Array(steps+1);
  const centerZ=-(c.radius+c.clearance*S);
  function sample(theta,target){
    const r=c.radius+c.radialVariation*(.62*Math.sin(.6*theta+.7)+.38*Math.sin(1.4*theta-.3));
    return target.set(r*Math.sin(theta),CONFIG.window.centerY+c.depthVariation*(.62*Math.sin(.4*theta+.8)+.38*Math.sin(1.2*theta)),centerZ+r*Math.cos(theta));
  }
  const a=new THREE.Vector3(),b=new THREE.Vector3();sample(c.startAngle,a);
  for(let i=1;i<=steps;i++){
    sample(c.startAngle+period*i/steps,b);path[i]=path[i-1]+a.distanceTo(b);a.copy(b);
  }
  const total=path[steps];
  function thetaAtDistance(d){
    d=((d%total)+total)%total; let lo=0,hi=steps;
    while(hi-lo>1){const m=(lo+hi)>>1;if(path[m]<=d)lo=m;else hi=m;}
    const f=(d-path[lo])/(path[hi]-path[lo]);
    return c.startAngle+period*(lo+f)/steps;
  }
  return {sample,thetaAtDistance,total,period};
}
const trajectory=createTrajectory();
const tangent=new THREE.Vector3(),sideAxis=new THREE.Vector3(),upAxis=new THREE.Vector3();
const p0=new THREE.Vector3(),p1=new THREE.Vector3(),basis=new THREE.Matrix4();
function updateSharkTrajectory(shark,distance){
  const t=trajectory.thetaAtDistance(distance);
  trajectory.sample(t,shark.position);
  trajectory.sample(t-.0001,p0);trajectory.sample(t+.0001,p1);
  tangent.subVectors(p1,p0).normalize();sideAxis.crossVectors(tangent,UP).normalize();
  upAxis.crossVectors(sideAxis,tangent).normalize();
  basis.makeBasis(tangent,upAxis,sideAxis);shark.quaternion.setFromRotationMatrix(basis);
}

function setupLighting(){
  scene.add(new THREE.HemisphereLight(0xd6e8f4,0x303943,.66));
  const exterior=new THREE.DirectionalLight(0x95b8cd,1.45);
  exterior.position.set(-18,22,8); exterior.target.position.set(0,0,-16);
  scene.add(exterior,exterior.target);
  // Small pool of illumination directly outside the observation window.
  const spill=new THREE.SpotLight(0xa6c3d0,240,45,Math.PI/3,.8,2);
  spill.position.set(0,4.5,-.45);spill.target.position.set(0,1.7,-17);scene.add(spill,spill.target);
  const {width:w,height:h,depth:d}=CONFIG.room;
  for(const side of [-1,1])for(const z of [d*.28,d*.72]){
    const light=new THREE.PointLight(0xe9f3ff,42,11,2);
    light.position.set(side*(w/2-1.05),h-.38,z);room.add(light);
  }
  const ceiling=new THREE.SpotLight(0xe4eeff,85,14,Math.PI/3,.8,2);
  ceiling.position.set(0,h-.35,d*.58);ceiling.target.position.set(0,0,d*.58);
  ceiling.castShadow=true;ceiling.shadow.mapSize.set(1024,1024);
  ceiling.shadow.bias=-.0002;ceiling.shadow.normalBias=.025;
  room.add(ceiling,ceiling.target);
  const fill=new THREE.PointLight(0xe4efff,15,10,2);fill.position.set(0,2.6,d-.65);room.add(fill);
}

const studyCamera=new THREE.PerspectiveCamera(45,camera.aspect,.1,600); //.1 -> .5 to combat z-fighting
const studyScene=new THREE.Scene();studyScene.background=new THREE.Color(0x26333e);
const studyAmbient=new THREE.HemisphereLight(0xe1efff,0x48515d,2.1);studyScene.add(studyAmbient);
const studyKey=new THREE.DirectionalLight(0xd8edff,3.2);studyKey.position.set(20,35,45);studyScene.add(studyKey);
const studyGrid=new THREE.GridHelper(120*S,24,0x64788a,0x3c4a55);studyGrid.position.y=-13*S;studyScene.add(studyGrid);
let study=false, studyYaw=.12,studyPitch=.24;
let yaw=0,pitch=0,drag=null;
const euler=new THREE.Euler(0,0,0,'YXZ');
const status=document.getElementById('status');
function setStatus(){if(status)status.textContent=study?'SHARK STUDY · DRAG TO ORBIT · B RETURN · R RESET · H HIDE CONTROLS':'DRAG TO LOOK · R RESET · B SHARK STUDY · H HIDE CONTROLS';}
function setupCameraControls(shark){
  const canvas=renderer.domElement;canvas.tabIndex=0;canvas.style.cursor='grab';
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);canvas.style.cursor='grabbing';});
  canvas.addEventListener('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY;
    if(study){studyYaw-=dx*CONFIG.camera.sensitivity;studyPitch=THREE.MathUtils.clamp(studyPitch+dy*CONFIG.camera.sensitivity,-1.2,1.2);}
    else{yaw-=dx*CONFIG.camera.sensitivity;pitch=THREE.MathUtils.clamp(pitch-dy*CONFIG.camera.sensitivity,-1.45,1.45);}
  });
  function end(e){if(drag?.id===e.pointerId){drag=null;canvas.style.cursor='grab';}}
  for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,end);
  // window.addEventListener('keydown',e=>{
  //   if(e.repeat)return;
  //   //if(e.key.toLowerCase()==='r'){yaw=pitch=0;studyYaw=.12;studyPitch=.24;}
  //   //if(e.key.toLowerCase()==='h'&&status)status.hidden=!status.hidden;
  //   if(e.key.toLowerCase()==='b'){
  //     study=!study;debug.value=study?1:0;
  //     if(study){studyScene.add(shark);shark.position.set(0,0,0);shark.quaternion.identity();}
  //     else water.add(shark);
  //     setStatus();
  //   }
  // });
}
function updateCameras(){
  euler.set(pitch,yaw,0);camera.quaternion.setFromEuler(euler);
  const r=94*S;studyCamera.position.set(r*Math.sin(studyYaw)*Math.cos(studyPitch),r*Math.sin(studyPitch),r*Math.cos(studyYaw)*Math.cos(studyPitch));
  studyCamera.lookAt(0,0,0);
}

function initScene(){
  createObservationRoom();
  createRefreshmentTable();
  createLetterStack();
  const vitals = createVitalsDisplay();
  const particles=createUnderwaterEnvironment();
  const shark=createShark();setupLighting();setupCameraControls(shark);
  let last=performance.now(),time=0,distance=0;
  updateSharkTrajectory(shark,0);updateSharkArticulation(0);updateCameras();
  window.addEventListener('resize',()=>{
    camera.aspect=studyCamera.aspect=window.innerWidth/window.innerHeight;
    camera.updateProjectionMatrix();studyCamera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));renderer.setSize(window.innerWidth,window.innerHeight);
    particles.uniforms.uPixelRatio.value=renderer.getPixelRatio();
    resizeShimmer();
  });
  renderer.setAnimationLoop(now=>{
    const dt=Math.max(0,Math.min((now-last)/1000,.1));last=now;
    time+=dt;distance+=CONFIG.shark.speed*dt;
    updateSharkArticulation(time);
    if(!study)updateSharkTrajectory(shark,distance);
    particles.uniforms.uTime.value=time;updateCameras();
    //(study?studyScene:scene,study?studyCamera:camera);

    if (!study) vitals.update(time);
    shimmerUniforms.uTime.value = time;

    if (study) { renderer.render(studyScene, studyCamera);
    } else if (CONFIG.shimmer.enabled) {
      viewportGlass.visible = false;
      renderer.setRenderTarget(shimmerTarget);
      renderer.render(scene, camera);
      viewportGlass.visible = true;
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    } else {
      viewportGlass.visible = false;
      renderer.render(scene, camera);
    }
  });
}
initScene();
