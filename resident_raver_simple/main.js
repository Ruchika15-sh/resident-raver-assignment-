
// main.js - simple platformer without any external engine
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const KEYS = { left:false, right:false, jump:false, shoot:false, switch:false };
window.addEventListener('keydown', e=>{
  if(e.key === 'ArrowLeft') KEYS.left = true;
  if(e.key === 'ArrowRight') KEYS.right = true;
  if(e.key === 'x' || e.key === 'X') KEYS.jump = true;
  if(e.key === 'c' || e.key === 'C') KEYS.shoot = true;
  if(e.key === 'Tab') { e.preventDefault(); KEYS.switch = true; }
});
window.addEventListener('keyup', e=>{
  if(e.key === 'ArrowLeft') KEYS.left = false;
  if(e.key === 'ArrowRight') KEYS.right = false;
  if(e.key === 'x' || e.key === 'X') KEYS.jump = false;
  if(e.key === 'c' || e.key === 'C') KEYS.shoot = false;
  if(e.key === 'Tab') KEYS.switch = false;
});

const GRAVITY = 900;
const TILE_SIZE = 32;

// simple level: 20x11 tiles (640x352)
const level = [
  "                                                                                ",
  "                                                                                ",
  "                                                                                ",
  "                                                                                ",
  "                                                                                ",
  "                                                                                ",
  "                                                                                ",
  "                                                                                ",
  "            ####                ####                                           ",
  "   P                        E        ##         E                              ",
  "############################  ############################   ##################",
];

// Entities arrays
let bullets = [];
let grenades = [];
let enemies = [];
let particles = [];
let camera = { x:0, y:0 };

// Player
const player = {
  x: 40, y: 0, w: 16, h: 28,
  vx:0, vy:0, speed: 140, jump: 360,
  onGround:false, flip:false,
  health: 10, invincible:false, invTimer:0,
  weapon:0, totalWeapons:2, activeWeapon:'bullet', fireCooldown:0
};

// Parse level for collision boxes and entities
const tiles = [];
for(let r=0;r<level.length;r++){
  tiles[r]=level[r].split('');
  for(let c=0;c<tiles[r].length;c++){
    const ch = tiles[r][c];
    if(ch==='P'){ player.x = c*TILE_SIZE + 8; player.y = r*TILE_SIZE - player.h; tiles[r][c]=' '; }
    if(ch==='E'){ enemies.push({x:c*TILE_SIZE,y:r*TILE_SIZE-28,w:16,h:28,vx:40,dir:1,alive:true}); tiles[r][c]=' '; }
  }
}

function rectsCollide(a,b){ return a.x < b.x+b.w && a.x+a.w > b.x && a.y < b.y+b.h && a.y+a.h > b.y; }

function tileAt(px,py){ // return true if solid
  const c = Math.floor(px / TILE_SIZE), r = Math.floor(py / TILE_SIZE);
  if(r<0||r>=tiles.length||c<0||c>=tiles[0].length) return false;
  return tiles[r][c]==='#';
}

function worldCollide(obj){
  // simple AABB collision with tiles, push out
  // check horizontal
  if(obj.vx!==0){
    const sign = Math.sign(obj.vx);
    const nextX = obj.x + obj.vx * dt;
    const probeX = sign>0 ? nextX + obj.w : nextX;
    const top = obj.y+1, bottom = obj.y+obj.h-1;
    if(tileAt(probeX, top) || tileAt(probeX, bottom)){
      // snap to tile edge
      const tileC = Math.floor((probeX)/TILE_SIZE);
      if(sign>0) obj.x = tileC*TILE_SIZE - obj.w - 0.001;
      else obj.x = (tileC+1)*TILE_SIZE + 0.001;
      obj.vx = 0;
    } else obj.x = nextX;
  }
  // vertical
  if(obj.vy!==0){
    const sign = Math.sign(obj.vy);
    const nextY = obj.y + obj.vy * dt;
    const probeY = sign>0 ? nextY + obj.h : nextY;
    const left = obj.x+1, right = obj.x+obj.w-1;
    if(tileAt(left, probeY) || tileAt(right, probeY)){
      const tileR = Math.floor((probeY)/TILE_SIZE);
      if(sign>0){ obj.y = tileR*TILE_SIZE - obj.h - 0.001; obj.vy = 0; obj.onGround = true; }
      else { obj.y = (tileR+1)*TILE_SIZE + 0.001; obj.vy = 0; }
    } else { obj.y = nextY; obj.onGround = false; }
  }
}

// game loop
let last = performance.now();
let accumulator = 0;
let fpsCounter = 0, fpsTime=0;

function update(now){
  dt = Math.min(0.033, (now - last)/1000);
  last = now;

  // player input
  let accel = player.onGround ? player.speed : player.speed*0.6;
  if(KEYS.left){ player.vx = -accel; player.flip = true; }
  else if(KEYS.right){ player.vx = accel; player.flip = false; }
  else player.vx = 0;

  if(KEYS.jump && player.onGround){ player.vy = -player.jump; player.onGround = false; }

  // switching weapons with Tab (edge detect)
  if(KEYS.switch){
    player.weapon = (player.weapon+1) % player.totalWeapons;
    player.activeWeapon = player.weapon===0 ? 'bullet' : 'grenade';
    KEYS.switch = false;
  }

  // shooting (edge detect)
  if(KEYS.shoot && player.fireCooldown<=0){
    if(player.activeWeapon==='bullet'){
      bullets.push({x:player.x + (player.flip? -6: player.w+6), y:player.y+10, vx: player.flip? -250:250, w:6,h:3});
      player.fireCooldown = 0.2;
    } else {
      grenades.push({x:player.x + (player.flip? -6: player.w+6), y:player.y+6, vx: player.flip? -160:160, vy:-200, w:6,h:6, bounce:0});
      player.fireCooldown = 0.4;
    }
  }
  player.fireCooldown = Math.max(0, player.fireCooldown - dt);

  // physics
  player.vy += GRAVITY * dt;
  // clamp
  if(player.vy>1000) player.vy=1000;
  worldCollide(player);

  // bullets
  for(let i=bullets.length-1;i>=0;i--){
    const b = bullets[i];
    b.x += b.vx * dt;
    // collision with tiles
    if(tileAt(b.x,b.y) || tileAt(b.x+b.w,b.y) || tileAt(b.x,b.y+b.h) || tileAt(b.x+b.w,b.y+b.h)){
      bullets.splice(i,1); continue;
    }
    // collision with enemies
    for(let e of enemies){
      if(e.alive && rectsCollide(b,{x:e.x,y:e.y,w:e.w,h:e.h})){
        e.alive = false; bullets.splice(i,1); break;
      }
    }
  }

  // grenades
  for(let i=grenades.length-1;i>=0;i--){
    const g = grenades[i];
    g.vy += GRAVITY * dt;
    const nextX = g.x + g.vx * dt;
    const nextY = g.y + g.vy * dt;
    // bounce logic on tile collision
    if(tileAt(nextX, g.y) || tileAt(nextX+g.w, g.y) || tileAt(nextX, g.y+g.h) || tileAt(nextX+g.w, g.y+g.h)){
      g.vx = -g.vx * 0.6; g.bounce++; g.x += g.vx*dt;
    } else g.x = nextX;
    if(tileAt(g.x, nextY) || tileAt(g.x+g.w, nextY) || tileAt(g.x, nextY+g.h) || tileAt(g.x+g.w, nextY+g.h)){
      g.vy = -g.vy * 0.5; g.bounce++; g.y += g.vy*dt;
    } else g.y = nextY;
    if(g.bounce>5){
      // explode: kill nearby enemies
      for(let e of enemies){ if(e.alive && Math.hypot((e.x+e.w/2)-(g.x+g.w/2),(e.y+e.h/2)-(g.y+g.h/2))<64) e.alive=false; }
      grenades.splice(i,1);
    }
  }

  // enemies movement simple patrol; avoid falling off edges
  for(let e of enemies){
    if(!e.alive) continue;
    // check edge ahead
    const aheadX = e.x + (e.dir>0 ? e.w+2 : -2);
    const belowY = e.y + e.h + 2;
    if(!tileAt(aheadX, belowY)){
      e.dir *= -1;
    }
    e.x += e.vx * e.dir * dt / 1;
    // simple collision with player
    if(rectsCollide(e, player) && !player.invincible){
      player.health -= 3; player.invincible=true; player.invTimer = 1.2;
      if(player.health<=0){ // respawn
        player.x = 40; player.y = 0; player.health = 10;
        for(let ee of enemies) ee.alive = true;
      }
    }
  }

  // invincibility timer
  if(player.invincible){ player.invTimer -= dt; if(player.invTimer<=0) player.invincible=false; }

  // camera follow
  camera.x = Math.max(0, player.x - canvas.width/2 + player.w/2);

  render();
  requestAnimationFrame(update);
}

function render(){
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.save();
  ctx.translate(-camera.x, 0);

  // draw tiles
  for(let r=0;r<tiles.length;r++) for(let c=0;c<tiles[r].length;c++){
    if(tiles[r][c]==='#'){ ctx.fillStyle='#444'; ctx.fillRect(c*TILE_SIZE, r*TILE_SIZE, TILE_SIZE, TILE_SIZE); }
  }

  // draw player
  ctx.fillStyle = player.invincible ? 'rgba(255,255,0,0.7)' : '#7ad';
  ctx.fillRect(player.x, player.y, player.w, player.h);

  // bullets
  ctx.fillStyle = '#ffea92';
  for(let b of bullets) ctx.fillRect(b.x, b.y, b.w, b.h);

  // grenades
  ctx.fillStyle = '#aaffaa';
  for(let g of grenades) ctx.fillRect(g.x, g.y, g.w, g.h);

  // enemies
  for(let e of enemies){
    if(e.alive){ ctx.fillStyle='#b75'; ctx.fillRect(e.x, e.y, e.w, e.h); }
    else { ctx.fillStyle='rgba(180,180,180,0.6)'; ctx.fillRect(e.x, e.y, e.w, e.h); }
  }

  // HUD
  ctx.resetTransform();
  ctx.fillStyle='#fff'; ctx.font='14px monospace';
  ctx.fillText('Health: '+player.health, 10, 20);
  ctx.fillText('Weapon: '+player.activeWeapon, 10, 38);
  ctx.fillText('Enemies alive: '+enemies.filter(e=>e.alive).length, 10, 56);

  ctx.restore();
}

// start loop
requestAnimationFrame(update);
