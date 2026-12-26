// physics.js — custom lightweight physics (no engine): gravity, ground following,
// swimming buoyancy, circle/AABB colliders in a spatial grid, separation steering
// and gravity projectiles (arrows, spear throws, Guardian energy bolts).
import * as THREE from 'three';

export class ColliderGrid {
  constructor(cell=8){ this.cell=cell; this.map=new Map(); this.all=[]; }
  key(x,z){ return Math.floor(x/this.cell)+','+Math.floor(z/this.cell); }
  add(c){ // {x,z,r} circle or {x,z,hw,hd} box
    c.idx=this.all.length; this.all.push(c);
    const r=c.r||Math.max(c.hw||0,c.hd||0);
    const minx=Math.floor((c.x-r)/this.cell), maxx=Math.floor((c.x+r)/this.cell);
    const minz=Math.floor((c.z-r)/this.cell), maxz=Math.floor((c.z+r)/this.cell);
    for(let i=minx;i<=maxx;i++) for(let j=minz;j<=maxz;j++){
      const k=i+','+j; if(!this.map.has(k)) this.map.set(k,[]);
      this.map.get(k).push(c);
    }
    return c;
  }
  near(x,z,rad){
    const out=[]; const cell=this.cell;
    const minx=Math.floor((x-rad)/cell), maxx=Math.floor((x+rad)/cell);
    const minz=Math.floor((z-rad)/cell), maxz=Math.floor((z+rad)/cell);
    for(let i=minx;i<=maxx;i++) for(let j=minz;j<=maxz;j++){
      const arr=this.map.get(i+','+j); if(arr) out.push(...arr);
    }
    return out;
  }
  // Push a position (THREE.Vector3-like) out of colliders. Returns true if hit.
  resolve(pos, radius){
    let hit=false;
    for(const c of this.near(pos.x,pos.z,radius+3)){
      if(c.zone && c.zone!==pos.userZone) continue;
      if(c.hw){ // AABB
        const dx=pos.x-c.x, dz=pos.z-c.z;
        const px=(c.hw+radius)-Math.abs(dx), pz=(c.hd+radius)-Math.abs(dz);
        if(px>0 && pz>0){
          if(px<pz) pos.x += dx>0?px:-px; else pos.z += dz>0?pz:-pz;
          hit=true;
        }
      } else {
        const dx=pos.x-c.x, dz=pos.z-c.z;
        const d2=dx*dx+dz*dz, rr=c.r+radius;
        if(d2<rr*rr && d2>1e-6){
          const d=Math.sqrt(d2); pos.x=c.x+dx/d*rr; pos.z=c.z+dz/d*rr; hit=true;
        }
      }
    }
    return hit;
  }
}

// One actor step: horizontal wish-velocity + gravity + ground/water.
export function stepActor(pos, vel, dt, opts){
  // opts: {groundY(x,z), waterY, onGround, jump()...}
  vel.y -= 22*dt;                       // gravity
  pos.addScaledVector(vel, dt);
  const gy = opts.groundY(pos.x,pos.z);
  const inWater = pos.y < opts.waterY + 0.25 && gy < opts.waterY - 0.3;
  if(inWater){ // buoyancy: float chest-deep, damp vertical motion
    vel.y *= 0.82;
    const target = Math.max(gy+0.4, opts.waterY-0.85);
    if(pos.y < target){ pos.y = Math.min(target, pos.y + dt*2.2); vel.y = Math.max(vel.y,0); }
    opts.swimming = true;
  } else opts.swimming = false;
  if(pos.y <= gy){
    const fallSpeed = -vel.y;
    pos.y = gy; vel.y = 0; opts.onGround = true; opts.landed = fallSpeed;
  } else opts.onGround = false;
  return opts;
}

export function separation(pos, others, radius){
  const push=new THREE.Vector3();
  for(const o of others){
    if(o===pos.userData) continue;
    const dx=pos.x-o.x, dz=pos.z-o.z, d2=dx*dx+dz*dz, rr=radius*2;
    if(d2<rr*rr && d2>1e-4){ const d=Math.sqrt(d2); push.x+=dx/d*(rr-d)*0.5; push.z+=dz/d*(rr-d)*0.5; }
  }
  pos.add(push);
}

// Gravity projectiles, pooled meshes. onHit(proj, hitObject|null, point)
export class Projectiles {
  constructor(scene){
    this.items=[]; this.scene=scene;
    this.geo=new THREE.ConeGeometry(0.09,0.55,6); this.geo.rotateX(Math.PI/2);
    this.mat=new THREE.MeshBasicMaterial({ color:0xd8c49a });
    this.boltGeo=new THREE.SphereGeometry(0.22,10,10);
    this.boltMat=new THREE.MeshBasicMaterial({ color:0x55ddff });
  }
  spawn(origin, dir, speed, kind='arrow', onHit=null, dmg=20){
    let m;
    if(kind==='bolt'){ m=new THREE.Mesh(this.boltGeo,this.boltMat); }
    else { m=new THREE.Mesh(this.geo,this.mat); }
    m.position.copy(origin);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1), dir.clone().normalize());
    const light = kind==='bolt' ? new THREE.PointLight(0x55ccff, 18, 14) : null;
    if(light) m.add(light);
    this.scene.add(m);
    this.items.push({ mesh:m, vel:dir.clone().normalize().multiplyScalar(speed), kind, onHit, dmg, life:5 });
  }
  update(dt, groundY, hitTest){
    for(let i=this.items.length-1;i>=0;i--){
      const p=this.items[i];
      p.vel.y -= (p.kind==='bolt'?4:14)*dt;
      p.mesh.position.addScaledVector(p.vel,dt);
      if(p.kind!=='bolt' && p.vel.lengthSq()>0.1){
        const look=p.mesh.position.clone().add(p.vel);
        p.mesh.lookAt(look);
      }
      p.life-=dt;
      let dead = p.life<=0;
      const gy=groundY(p.mesh.position.x,p.mesh.position.z);
      if(p.mesh.position.y<=gy+0.05) dead=true;
      if(!dead && hitTest){
        const hit=hitTest(p.mesh.position, p);
        if(hit){ p.onHit && p.onHit(p, hit); dead=true; }
      }
      if(dead){
        if(dead && p.mesh.position.y<=gy+0.05 && p.kind==='bolt'){ /* splash handled by onHit miss */ p.onHit && p.onHit(p,null); }
        this.scene.remove(p.mesh); this.items.splice(i,1);
      }
    }
  }
}
