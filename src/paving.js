// Run the same eight spokes as the map through every district. The brass
// inlay at the foot of the clock is part of the ground material so it picks
// up wetness, worn stone normals, street lighting and the full shadow field.
import { CanvasTexture, SRGBColorSpace } from 'three';
import { mulberry32 } from './util.js';

const turn = Math.PI * 2;

export function compassRose() {
  const canvas = document.createElement('canvas');
  const w = (canvas.width = canvas.height = 1024);
  const c = canvas.getContext('2d');
  c.translate(w / 2, w / 2);
  const ivory = '#d8c7a2',
    marigold = '#c48a3e',
    coal = '#222a32',
    verdigris = '#44706f',
    grout = '#423628';
  const circle = (r, fill, stroke, width = 1) => {
    c.beginPath();
    c.arc(0, 0, r, 0, turn);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke();
    }
  };
  const facet = (points, fill, stroke = grout, width = 1.8) => {
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.closePath();
    c.lineWidth = width;
    c.fillStyle = fill;
    c.fill();
    if (stroke) {
      c.strokeStyle = stroke;
      c.stroke();
    }
  };
  const wheel = (n, f) => {
    c.save();
    for (let i = 0; i < n; i++) {
      f(i);
      c.rotate(turn / n);
    }
    c.restore();
  };
  c.fillStyle = coal;
  c.fillRect(-512, -512, w, w);
  circle(492, grout, ivory, 10);
  circle(479, verdigris, marigold, 9);
  circle(444, coal, grout, 11);
  wheel(120, (i) => {
    c.fillStyle = i % 5 === 0 ? ivory : grout;
    c.fillRect(-1.5, 444, 3, 34);
    if (i % 5 === 0)
      facet(
        [
          [0, 438],
          [8, 422],
          [0, 400],
          [-8, 422],
        ],
        marigold,
      );
  });
  circle(387, ivory, marigold, 7);
  circle(366, verdigris, grout, 5);
  wheel(72, (i) => {
    facet(
      [
        [0, 366],
        [14, 355],
        [0, 340],
        [-14, 355],
      ],
      i % 3 ? coal : ivory,
    );
  });
  circle(337, coal, marigold, 9);
  circle(320, '#384952', ivory, 3);
  circle(188, null, ivory, 5);
  circle(173, null, marigold, 5);
  wheel(16, (i) => {
    if (i % 2 === 0) return;
    facet(
      [
        [0, 285],
        [41, 104],
        [0, 72],
      ],
      verdigris,
    );
    facet(
      [
        [0, 285],
        [-41, 104],
        [0, 72],
      ],
      '#afab89',
    );
  });
  wheel(8, (i) => {
    const n = i % 2 ? 315 : 395;
    facet(
      [
        [0, -n],
        [56, -112],
        [0, -45],
      ],
      i === 0 ? '#be4231' : marigold,
    );
    facet(
      [
        [0, -n],
        [-56, -112],
        [0, -45],
      ],
      i === 0 ? '#ec8260' : ivory,
    );
    facet(
      [
        [-56, -112],
        [0, -45],
        [56, -112],
        [0, -163],
      ],
      coal,
    );
    facet(
      [
        [0, -151],
        [19, -112],
        [0, -95],
        [-19, -112],
      ],
      ivory,
    );
  });
  circle(92, grout, marigold, 7);
  circle(78, marigold, ivory, 5);
  wheel(16, () =>
    facet(
      [
        [0, 78],
        [10, 42],
        [-10, 42],
      ],
      ivory,
    ),
  );
  circle(43, verdigris, coal, 5);
  circle(24, marigold, ivory, 5);
  // Vary individual mosaic tesserae, seeded so restarting preserves wear.
  const rnd = mulberry32(12217);
  for (let r = 6; r < 490; r += 12) {
    const step = turn / Math.ceil((r * turn) / 21);
    const start = rnd() * step;
    for (let u = start; u < start + turn - step * 0.5; u += step) {
      c.beginPath();
      c.arc(0, 0, r, u, u + step);
      c.arc(0, 0, r + 12, u + step, u, true);
      c.closePath();
      c.fillStyle = rnd() < 0.15 ? 'rgba(255,239,180,.17)' : 'rgba(24,16,12,' + rnd() * 0.24 + ')';
      c.fill();
      c.lineWidth = 0.97;
      c.strokeStyle = 'rgba(28,22,19,.43)';
      c.stroke();
    }
  }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = 'bold 43px Georgia,serif';
  c.fillStyle = ivory;
  wheel(4, (i) => {
    c.fillStyle = coal;
    c.fillRect(-30, -441, 60, 48);
    c.fillStyle = ivory;
    c.fillText('NESW'[i], 0, -416);
  });
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  map.name = 'Meridian mosaic';
  return map;
}

export const inlay = /* glsl */ `
  vec2 st=vWPos.xz;
  float radiusCity=length(st);
  vec2 rose=st-vec2(0.,22.);
  float roseDist=length(rose);
  vec2 roseUV=rose*vec2(1.,-1.)/18. +.5;
  vec2 roseDx=dFdx(roseUV),roseDy=dFdy(roseUV);
  // Pixel footprint prevents distant gutters and individual mortar joints
  // turning into sparkling lines at grazing angles.
  float pixel=max(.003,max(length(dFdx(st)),length(dFdy(st))));
  float brass=0.;
  if(radiusCity<218. || (abs(st.x)<10. && st.y>0. && st.y<386.)){
    vec2 q=abs(st);
    float along=max(q.x,q.y),across=min(q.x,q.y);
    float diag=(along-across)*.70710678;
    float radial=min(across,diag);
    float ring=abs(mod(radiusCity-2.,24.)-12.);
    float east=step(diag,across);
    float station=mix(along,(along+across)*.70710678,east);
    float central=1.-smoothstep(29.,38.,radiusCity);
    float isMain=step(abs(st.x),9.)*step(0.,st.y);
    float laneDist=radial-(4.23+1.06*isMain);
    float ringDist=ring-3.26;
    float borderRoad=min(laneDist,ringDist);
    if(radiusCity<49. || radiusCity>197.)borderRoad=laneDist;
    float verge=smoothstep(-1.65,.09,borderRoad);
    float drain=abs(borderRoad+.14);
    float footprint=clamp(pixel*.91,.019,.54);
    float gutter=1.-smoothstep(.115,.225+footprint,drain);
    float stoneEdge=1.-smoothstep(.16,.2+footprint,abs(borderRoad-.49));
    float region=mix(1.,1.-smoothstep(193.,211.,radiusCity),1.-isMain);
    float road=region*(1.-central);
    float joints=smoothstep(.015,.042+footprint,abs(fract(station*.93)-.5));
    vec3 tint=mix(vec3(.72,.71,.69),vec3(1.14,1.1,1.04),verge);
    tint*=mix(1.,.37,gutter);
    tint=mix(tint,vec3(1.58,1.56,1.49),stoneEdge*joints);
    cb*=mix(vec3(1.),tint,road);
    float trail=abs(radial-1.44-.22*sin(station*.117));
    cb*=1.-road*.27*(1.-smoothstep(.09,.38+footprint,trail));
    puddles=max(puddles,road*gutter*uWet*.96);
    // Inlaid circle that joins the avenue to the market square.
    float rim=abs(radiusCity-32.);
    float curbStone=(1.-smoothstep(.16,.23+footprint,abs(rim-.74)))*region;
    cb=mix(cb,vec3(.38,.3,.17)*(1.+.31*macro),curbStone);
    cb*=1.-.34*(1.-smoothstep(.5,.72+footprint,rim))*region;
    float mosaic=1.-smoothstep(8.28,8.8+min(.28,pixel),roseDist);
    if(mosaic>.0){
      vec3 enamel=textureGrad(uRose,roseUV,roseDx,roseDy).rgb;
      brass=smoothstep(.24,.6,enamel.r)*mosaic;
      cb=mix(cb,enamel*(.54+1.32*cob.r+.2*macro),mosaic);
    }
  }`;
