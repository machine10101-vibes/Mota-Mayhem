import * as THREE from 'three';

// One small face per occupied station. Only redraw at a change of percent,
// timing window or focus. The outer arc reads at a distance, the icon up close.
const plane = new THREE.PlaneGeometry(1,1);
const palette = ['#67d8ff','#acfa78','#ffc150','#ff886a','#d6afff'];
export function makeMeter(parent) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearFilter;
  map.generateMipmaps = false;
  const group = new THREE.Mesh(plane,new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false}));
  parent.add(group);
  return {group,ctx:canvas.getContext('2d'),map};
}
export function drawMeter(meter, progress, status, selected) {
  const pct = Math.min(100, Math.floor(progress*100));
  const key = pct + status*101 + (selected ? 505 : 0);
  if (key === meter.key) return;
  meter.key = key;
  const c = meter.ctx;
  const ink = palette[status];
  const circle = (radius,width,color,ratio=1) => {
    c.beginPath();
    c.arc(48,48,radius,-Math.PI/2,2*Math.PI*ratio-Math.PI/2);
    c.strokeStyle=color; c.lineWidth=width; c.stroke();
  };
  c.clearRect(0,0,96,96);
  c.lineCap='round';
  circle(23,46,'#102626');
  if (selected) circle(45,5,'#fff3a9');
  circle(35,9,'#37514f');
  circle(35,9,ink,Math.max(0.01,progress));
  c.fillStyle = ink;
  if (status === 1) {
    c.lineWidth=9; c.strokeStyle=ink; c.lineJoin='round';
    c.beginPath(); c.moveTo(32,48); c.lineTo(44,59); c.lineTo(65,36); c.stroke();
  } else {
    const alarm = status === 2 || status === 3;
    c.textAlign='center'; c.textBaseline='middle';
    c.font=alarm ? 'bold 52px Arial' : 'bold 34px Arial';
    c.fillText(alarm ? '!' : String(pct),48,50);
  }
  if (selected) {
    c.fillStyle='#fff3a9'; c.beginPath();
    c.moveTo(38,88); c.lineTo(58,88); c.lineTo(48,96); c.fill();
  }
  meter.map.needsUpdate=true;
}
