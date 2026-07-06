(() => {
  'use strict';
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });
  const menu = document.getElementById('menu');
  const hud = document.getElementById('hud');
  const playBtn = document.getElementById('playBtn');
  const botBtn = document.getElementById('botBtn');
  const nameInput = document.getElementById('name');
  const roomInput = document.getElementById('room');
  const roomLabel = document.getElementById('roomLabel');
  const statusEl = document.getElementById('status');
  const hpText = document.getElementById('hpText');
  const scoreboard = document.getElementById('scoreboard');
  const hitmarker = document.getElementById('hitmarker');
  const weapon = document.getElementById('weapon');
  const feed = document.getElementById('feed');
  const mini = document.getElementById('minimap');
  const chat = document.getElementById('chat');
  const fireTouch = document.getElementById('fireTouch');

  const miniCanvas = document.createElement('canvas');
  const miniCtx = miniCanvas.getContext('2d');
  mini.appendChild(miniCanvas);

  let W = 1, H = 1, DPR = 1;
  let ws = null;
  let myId = null;
  let connected = false;
  let localOnly = false;
  let map = [
    '111111111111111111111111',
    '100000000010000000000001',
    '101111011010111101111101',
    '100001010000100001000001',
    '111101010111101101011111',
    '100000010100000001000001',
    '101111110101111101111101',
    '100000000100000100000001',
    '101101111111010111101101',
    '100100000000010000001001',
    '100111101111111101111001',
    '100000100000000100000001',
    '101110101111110101011101',
    '100010100000000101000001',
    '101010111101111101011101',
    '100000000001000000000001',
    '111111111111111111111111'
  ];
  const mapW = () => map[0].length;
  const mapH = () => map.length;
  let players = new Map();
  let me = { id:'local', name:'ZD Player', x:2.5, y:2.5, yaw:0, hp:100, kills:0, deaths:0, color:'#d8b56d', alive:true };
  players.set(me.id, me);

  const keys = {};
  const mobile = { up:false, down:false, left:false, right:false };
  let last = performance.now();
  let bob = 0;
  let recoil = 0;
  let shotFlash = [];
  let notices = [];
  let deadUntil = 0;

  function resize() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = Math.floor(window.innerWidth * DPR);
    H = Math.floor(window.innerHeight * DPR);
    canvas.width = W; canvas.height = H;
    canvas.style.width = '100vw'; canvas.style.height = '100vh';
    const r = mini.getBoundingClientRect();
    miniCanvas.width = Math.floor(r.width * DPR); miniCanvas.height = Math.floor(r.height * DPR);
    miniCanvas.style.width = r.width + 'px'; miniCanvas.style.height = r.height + 'px';
  }
  window.addEventListener('resize', resize); resize();

  playBtn.addEventListener('click', startOnline);
  botBtn.addEventListener('click', () => startLocal());

  function startOnline() {
    localOnly = false;
    menu.classList.add('hidden');
    hud.classList.remove('hidden');
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${location.host}`;
    statusEl.textContent = 'Connecting...';
    ws = new WebSocket(url);
    ws.addEventListener('open', () => {
      connected = true;
      send({type:'join', name:nameInput.value || 'ZD Player', room:roomInput.value || 'ZD'});
      statusEl.textContent = 'Online';
      addFeed('Connected to server');
    });
    ws.addEventListener('message', e => onMessage(JSON.parse(e.data)));
    ws.addEventListener('close', () => { connected = false; statusEl.textContent = 'Disconnected'; addFeed('Disconnected'); });
    ws.addEventListener('error', () => { statusEl.textContent = 'Connection error'; });
    requestPointerSoon();
  }

  function startLocal() {
    localOnly = true;
    myId = 'local';
    me.id = myId;
    me.name = nameInput.value || 'ZD Player';
    me.x = 2.5; me.y = 2.5; me.yaw = 0; me.hp = 100; me.kills = 0; me.deaths = 0; me.alive = true;
    players = new Map([[me.id, me]]);
    for (let i = 0; i < 5; i++) players.set('bot'+i, makeBot(i));
    menu.classList.add('hidden'); hud.classList.remove('hidden'); roomLabel.textContent = 'LOCAL'; statusEl.textContent = 'Practice';
    addFeed('Local practice started');
    requestPointerSoon();
  }

  function makeBot(i) {
    const spawns = [{x:21.5,y:2.5},{x:21.5,y:14.5},{x:12.5,y:7.5},{x:4.5,y:9.5},{x:18.5,y:10.5}];
    return { id:'bot'+i, name:'Bot '+(i+1), x:spawns[i].x, y:spawns[i].y, yaw:Math.random()*6.28, hp:100, kills:0, deaths:0, color:['#8ef2ff','#ff7a90','#a7ff83','#c19cff','#ffce7a'][i], alive:true, bot:true, nextTurn:0 };
  }

  function send(obj) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); }

  function onMessage(msg) {
    if (msg.type === 'welcome') {
      myId = msg.id;
      map = msg.map || map;
      roomLabel.textContent = msg.room || 'ROOM';
      return;
    }
    if (msg.type === 'state') {
      const next = new Map();
      for (const p of msg.players) next.set(p.id, p);
      players = next;
      if (players.has(myId)) me = players.get(myId);
      return;
    }
    if (msg.type === 'hitmarker') showHit(msg.killed);
    if (msg.type === 'shot') shotFlash.push({ ...msg, life: 0.14 });
    if (msg.type === 'feed' || msg.type === 'notice') addFeed(msg.text);
    if (msg.type === 'chat') addFeed(`${msg.name}: ${msg.text}`);
  }

  function requestPointerSoon() { setTimeout(() => canvas.requestPointerLock?.(), 100); }
  canvas.addEventListener('click', () => { if (!document.pointerLockElement) canvas.requestPointerLock?.(); else shoot(); });
  document.addEventListener('pointerlockchange', () => {});
  document.addEventListener('mousemove', e => {
    if (document.pointerLockElement === canvas && me && me.alive) {
      me.yaw += e.movementX * 0.00225;
      me.yaw = norm(me.yaw);
    }
  });
  window.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      if (chat.classList.contains('show')) {
        const t = chat.value.trim();
        if (t) { localOnly ? addFeed(`${me.name}: ${t}`) : send({type:'chat', text:t}); }
        chat.value = ''; chat.classList.remove('show'); requestPointerSoon();
      } else { chat.classList.add('show'); chat.focus(); }
      return;
    }
    if (chat.classList.contains('show')) return;
    keys[e.code] = true;
    if (e.code === 'Space') e.preventDefault();
  });
  window.addEventListener('keyup', e => { keys[e.code] = false; });
  window.addEventListener('mousedown', e => { if (e.button === 0 && !chat.classList.contains('show')) shoot(); });

  document.querySelectorAll('[data-m]').forEach(btn => {
    const k = btn.dataset.m;
    btn.addEventListener('touchstart', e => { e.preventDefault(); mobile[k] = true; }, {passive:false});
    btn.addEventListener('touchend', e => { e.preventDefault(); mobile[k] = false; }, {passive:false});
  });
  fireTouch.addEventListener('touchstart', e => { e.preventDefault(); shoot(); }, {passive:false});
  let lastTouchX = null;
  canvas.addEventListener('touchstart', e => { if (e.touches[0]) lastTouchX = e.touches[0].clientX; }, {passive:true});
  canvas.addEventListener('touchmove', e => {
    if (e.touches[0] && lastTouchX !== null) {
      const x = e.touches[0].clientX;
      me.yaw += (x - lastTouchX) * 0.006;
      me.yaw = norm(me.yaw);
      lastTouchX = x;
    }
  }, {passive:true});

  function shoot() {
    if (!me || !me.alive || performance.now() < deadUntil) return;
    recoil = 1;
    weapon.classList.add('kick'); setTimeout(()=>weapon.classList.remove('kick'), 60);
    shotFlash.push({id:me.id, x:me.x, y:me.y, yaw:me.yaw, life:0.11});
    if (localOnly) {
      const hit = findLocalHit();
      if (hit) {
        hit.hp -= 34; showHit(hit.hp <= 0);
        if (hit.hp <= 0) { me.kills++; hit.deaths++; hit.x = 20.5*Math.random()+1.5; hit.y = 14*Math.random()+1.5; if (wallAt(hit.x,hit.y)) { hit.x=21.5; hit.y=2.5; } hit.hp=100; addFeed(`${me.name} eliminated ${hit.name}`); }
      }
    } else send({type:'shoot', yaw:me.yaw});
  }

  function showHit(kill) {
    hitmarker.classList.toggle('kill', !!kill);
    hitmarker.classList.add('show');
    setTimeout(()=> hitmarker.classList.remove('show'), 110);
  }
  function addFeed(text) {
    const div = document.createElement('div');
    div.className = 'feed-item'; div.textContent = text;
    feed.prepend(div); setTimeout(()=>div.remove(), 4200);
  }

  function loop(now) {
    const dt = Math.min(0.04, (now - last) / 1000); last = now;
    update(dt, now);
    render(now);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  function update(dt, now) {
    if (!hud.classList.contains('hidden') && me) {
      if (me.alive) moveLocal(dt);
      if (localOnly) updateBots(dt, now);
      if (!localOnly && connected && myId && me.alive) send({type:'update', x:me.x, y:me.y, yaw:me.yaw});
      hpText.textContent = Math.max(0, Math.round(me.hp || 0));
      updateScoreboard();
      renderMini();
    }
    recoil = Math.max(0, recoil - dt * 9);
    for (const s of shotFlash) s.life -= dt;
    shotFlash = shotFlash.filter(s => s.life > 0);
  }

  function moveLocal(dt) {
    const forward = (keys.KeyW || keys.ArrowUp || mobile.up ? 1 : 0) - (keys.KeyS || keys.ArrowDown || mobile.down ? 1 : 0);
    const strafe = (keys.KeyD || keys.ArrowRight || mobile.right ? 1 : 0) - (keys.KeyA || keys.ArrowLeft || mobile.left ? 1 : 0);
    const speed = (keys.ShiftLeft || keys.ShiftRight ? 5.4 : 4.3);
    let dx = 0, dy = 0;
    if (forward) { dx += Math.cos(me.yaw) * forward; dy += Math.sin(me.yaw) * forward; }
    if (strafe) { dx += Math.cos(me.yaw + Math.PI/2) * strafe; dy += Math.sin(me.yaw + Math.PI/2) * strafe; }
    const len = Math.hypot(dx, dy) || 1;
    dx = dx / len * speed * dt; dy = dy / len * speed * dt;
    tryMove(dx, dy);
    if (forward || strafe) bob += dt * 10; else bob *= 0.92;
  }
  function tryMove(dx, dy) {
    const nx = me.x + dx, ny = me.y + dy;
    if (canStand(nx, me.y)) me.x = nx;
    if (canStand(me.x, ny)) me.y = ny;
  }

  function updateBots(dt, now) {
    for (const p of players.values()) {
      if (!p.bot) continue;
      if (now > p.nextTurn) { p.yaw += (Math.random()-.5)*1.8; p.nextTurn = now + 400 + Math.random()*1200; }
      const dist = Math.hypot(me.x - p.x, me.y - p.y);
      if (dist < 8 && !rayBlocked(p.x,p.y,Math.atan2(me.y-p.y, me.x-p.x), dist)) {
        p.yaw = Math.atan2(me.y-p.y, me.x-p.x);
      }
      const sp = 1.8;
      const nx = p.x + Math.cos(p.yaw)*sp*dt;
      const ny = p.y + Math.sin(p.yaw)*sp*dt;
      if (canStand(nx, p.y)) p.x = nx; else p.yaw += 1.3;
      if (canStand(p.x, ny)) p.y = ny; else p.yaw += 1.3;
    }
  }

  function updateScoreboard() {
    const arr = [...players.values()].sort((a,b)=> (b.kills-a.kills) || (a.deaths-b.deaths));
    scoreboard.innerHTML = '<div class="score-row score-head"><span>PLAYER</span><span>K</span><span>D</span><span>HP</span></div>' +
      arr.map(p => `<div class="score-row ${p.id===myId?'me':''}"><span style="color:${p.color}">${escapeHtml(p.name)}</span><span>${p.kills||0}</span><span>${p.deaths||0}</span><span>${Math.max(0, Math.round(p.hp||0))}</span></div>`).join('');
  }

  function render(now) {
    const sky = ctx.createLinearGradient(0,0,0,H*0.55);
    sky.addColorStop(0,'#090d17'); sky.addColorStop(1,'#182033');
    ctx.fillStyle = sky; ctx.fillRect(0,0,W,H/2);
    const floor = ctx.createLinearGradient(0,H/2,0,H);
    floor.addColorStop(0,'#16120d'); floor.addColorStop(1,'#06070a');
    ctx.fillStyle = floor; ctx.fillRect(0,H/2,W,H/2);

    if (!me) return;
    const fov = Math.PI / 3.05;
    const strips = Math.ceil(W / 2);
    const stripW = W / strips;
    const zbuf = new Float32Array(strips);
    const bobOffset = Math.sin(bob) * 8 * DPR;
    const horizon = H * 0.505 + bobOffset + recoil * 15 * DPR;

    for (let i = 0; i < strips; i++) {
      const cameraX = (i / strips) * 2 - 1;
      const angle = me.yaw + Math.atan(cameraX * Math.tan(fov/2));
      const hit = castRay(me.x, me.y, angle, 24);
      const corrected = hit.dist * Math.cos(angle - me.yaw);
      zbuf[i] = corrected;
      const wallH = Math.min(H * 2, H / Math.max(0.05, corrected) * 0.95);
      const x = i * stripW;
      const y = horizon - wallH / 2;
      const shade = Math.max(0.16, 1 - corrected / 16) * (hit.side ? .78 : 1);
      const gold = Math.floor(160 * shade + 34);
      const blue = Math.floor(85 * shade + 24);
      ctx.fillStyle = `rgb(${gold},${Math.floor(128*shade+28)},${blue})`;
      ctx.fillRect(x, y, stripW + 1, wallH);
      ctx.fillStyle = `rgba(255,255,255,${0.035 * shade})`;
      ctx.fillRect(x, y, stripW + 1, 2 * DPR);
    }

    renderPlayers(fov, zbuf, horizon, strips, stripW);
    renderShotLines(fov, zbuf, horizon, strips, stripW);
    renderVignette();
    if (!me.alive) renderDeathOverlay();
  }

  function renderPlayers(fov, zbuf, horizon, strips, stripW) {
    const arr = [...players.values()].filter(p => p.id !== myId && p.alive !== false);
    arr.sort((a,b)=> Math.hypot(b.x-me.x,b.y-me.y) - Math.hypot(a.x-me.x,a.y-me.y));
    for (const p of arr) {
      const dx = p.x - me.x, dy = p.y - me.y;
      const dist = Math.hypot(dx, dy);
      const a = norm(Math.atan2(dy, dx) - me.yaw);
      if (Math.abs(a) > fov * .62 || dist < 0.15) continue;
      const screenX = W/2 + Math.tan(a) / Math.tan(fov/2) * W/2;
      const size = Math.min(H * 1.2, H / dist * 0.72);
      const col = Math.floor(screenX / stripW);
      if (col < 0 || col >= zbuf.length || zbuf[col] < dist - .25) continue;
      const x = screenX - size * .25;
      const y = horizon - size * .55;
      ctx.fillStyle = 'rgba(0,0,0,.35)';
      ctx.beginPath(); ctx.ellipse(screenX, y + size*.86, size*.22, size*.08, 0, 0, Math.PI*2); ctx.fill();
      const grd = ctx.createLinearGradient(x,y,x+size*.5,y+size);
      grd.addColorStop(0, p.color || '#fff'); grd.addColorStop(1, '#111');
      ctx.fillStyle = grd;
      roundRect(ctx, x, y, size*.5, size*.9, size*.08); ctx.fill();
      ctx.fillStyle = '#0b0d12';
      roundRect(ctx, x+size*.12, y+size*.15, size*.26, size*.12, 5*DPR); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = `${Math.max(12, size*.08)}px Arial`; ctx.textAlign='center';
      ctx.fillText(p.name || 'Player', screenX, y - 8*DPR);
      ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fillRect(screenX-size*.25, y-3*DPR, size*.5, 4*DPR);
      ctx.fillStyle = p.hp > 40 ? '#a7ff83' : '#ff5d73'; ctx.fillRect(screenX-size*.25, y-3*DPR, size*.5 * Math.max(0,p.hp||0)/100, 4*DPR);
    }
  }

  function renderShotLines(fov, zbuf, horizon, strips, stripW) {
    for (const s of shotFlash) {
      const sx = s.x, sy = s.y;
      const ex = sx + Math.cos(s.yaw)*5;
      const ey = sy + Math.sin(s.yaw)*5;
      const p1 = projectWorld(sx, sy, fov, horizon);
      const p2 = projectWorld(ex, ey, fov, horizon);
      if (!p1 || !p2) continue;
      ctx.strokeStyle = `rgba(255,225,160,${Math.min(1,s.life*7)})`;
      ctx.lineWidth = 2 * DPR;
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke();
    }
  }

  function projectWorld(x,y,fov,horizon) {
    const dx = x - me.x, dy = y - me.y;
    const dist = Math.hypot(dx,dy);
    const a = norm(Math.atan2(dy,dx) - me.yaw);
    if (Math.abs(a) > fov*.75) return null;
    return { x: W/2 + Math.tan(a)/Math.tan(fov/2)*W/2, y: horizon - H/Math.max(.2,dist)*.15 };
  }

  function renderVignette() {
    const g = ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*.25,W/2,H/2,Math.max(W,H)*.7);
    g.addColorStop(0,'rgba(0,0,0,0)'); g.addColorStop(1,'rgba(0,0,0,.58)');
    ctx.fillStyle = g; ctx.fillRect(0,0,W,H);
    if (me.hp < 45) { ctx.fillStyle = `rgba(255,0,50,${(45-me.hp)/160})`; ctx.fillRect(0,0,W,H); }
  }
  function renderDeathOverlay() {
    ctx.fillStyle = 'rgba(0,0,0,.58)'; ctx.fillRect(0,0,W,H);
    ctx.fillStyle = '#ff6b7d'; ctx.textAlign='center'; ctx.font = `${34*DPR}px Arial Black`;
    ctx.fillText('RESPAWNING...', W/2, H/2);
  }

  function renderMini() {
    const mw = miniCanvas.width, mh = miniCanvas.height;
    miniCtx.clearRect(0,0,mw,mh);
    const scale = Math.min(mw/mapW(), mh/mapH());
    miniCtx.save(); miniCtx.translate((mw-mapW()*scale)/2,(mh-mapH()*scale)/2);
    for (let y=0;y<mapH();y++) for (let x=0;x<mapW();x++) {
      miniCtx.fillStyle = map[y][x]==='1' ? 'rgba(216,181,109,.38)' : 'rgba(255,255,255,.045)';
      miniCtx.fillRect(x*scale,y*scale,scale-1,y?scale-1:scale);
    }
    for (const p of players.values()) {
      miniCtx.fillStyle = p.id===myId ? '#fff' : (p.color || '#8ef2ff');
      miniCtx.beginPath(); miniCtx.arc(p.x*scale, p.y*scale, p.id===myId?4*DPR:3*DPR, 0, Math.PI*2); miniCtx.fill();
    }
    miniCtx.restore();
  }

  function castRay(x, y, angle, maxDist) {
    let dist = 0, side = 0;
    const step = 0.025;
    let lastCellX = Math.floor(x), lastCellY = Math.floor(y);
    while (dist < maxDist) {
      const rx = x + Math.cos(angle) * dist;
      const ry = y + Math.sin(angle) * dist;
      const cx = Math.floor(rx), cy = Math.floor(ry);
      if (cy < 0 || cy >= mapH() || cx < 0 || cx >= mapW() || map[cy][cx] === '1') {
        side = cx !== lastCellX ? 1 : 0;
        return {dist, x:rx, y:ry, side};
      }
      lastCellX = cx; lastCellY = cy;
      dist += step;
    }
    return {dist:maxDist, x:x+Math.cos(angle)*maxDist, y:y+Math.sin(angle)*maxDist, side:0};
  }
  function wallAt(x,y) {
    const cx=Math.floor(x), cy=Math.floor(y);
    return cy<0 || cy>=mapH() || cx<0 || cx>=mapW() || map[cy][cx] === '1';
  }
  function canStand(x,y) {
    const r=.22;
    return !wallAt(x-r,y-r) && !wallAt(x+r,y-r) && !wallAt(x-r,y+r) && !wallAt(x+r,y+r);
  }
  function rayBlocked(x,y,a,maxDist) {
    for (let d=.1; d<maxDist; d+=.08) if (wallAt(x+Math.cos(a)*d,y+Math.sin(a)*d)) return true;
    return false;
  }
  function findLocalHit() {
    let best = null;
    for (const p of players.values()) {
      if (p.id === myId || p.alive === false) continue;
      const dx=p.x-me.x, dy=p.y-me.y, dist=Math.hypot(dx,dy);
      if (dist > 12) continue;
      const diff = Math.abs(norm(Math.atan2(dy,dx)-me.yaw));
      if (diff < Math.max(.04,.24/dist) && !rayBlocked(me.x,me.y,Math.atan2(dy,dx),dist)) if(!best || dist < best.dist) best={...p, ref:p, dist};
    }
    return best ? players.get(best.id) : null;
  }
  function norm(a) { while (a > Math.PI) a -= Math.PI*2; while (a < -Math.PI) a += Math.PI*2; return a; }
  function escapeHtml(str) { return String(str).replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c])); }
  function roundRect(ctx,x,y,w,h,r) {
    ctx.beginPath(); ctx.moveTo(x+r,y); ctx.arcTo(x+w,y,x+w,y+h,r); ctx.arcTo(x+w,y+h,x,y+h,r); ctx.arcTo(x,y+h,x,y,r); ctx.arcTo(x,y,x+w,y,r); ctx.closePath();
  }
})();
