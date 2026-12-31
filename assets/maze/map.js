import { CELL } from './core.js?v=5';

// The workshop uses the compact training plan, the campaign has larger courtyards.
function layout(grid, height) {
  const step = Math.min(840/grid[0].length,(height-84)/grid.length);
  const left = (960-(grid[0].length-1)*step)/2, top = (height-(grid.length-1)*step)/2;
  return { left, top, step };
}

export function planCell(x, y, grid) {
  const { left,top,step } = layout(grid,660);
  return { c: Math.round((x-left)/step), r: Math.round((y-top)/step) };
}

export function drawPlan(canvas, game, yaw, trail = []) {
  const { grid, items, exit, bridges } = game.level;
  if (grid.length > 7) canvas.height = Math.round(960*(grid.length+1.5)/(grid[0].length+1.5));
  const { left,top,step } = layout(grid,canvas.height);
  const center = (c,r) => [left+c*step,top+r*step];
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.lineCap = 'square';
  ctx.textAlign = 'center';
  const open = (r,c) => grid[r]?.[c] !== undefined && grid[r][c] !== 1;
  // The old floor plan is faint. Ink in each location as the player visits it.
  for (const explored of [false,true]) {
    ctx.strokeStyle = explored ? '#af9860' : '#354a4b';
    ctx.lineWidth = step * (explored ? .43 : .68);
    const visible = (r,c) => open(r,c) && (!explored || game.visited.has(r*grid[0].length+c));
    grid.forEach((row,r) => row.forEach((tile,c) => {
      if (!visible(r,c)) return;
      const [x,y] = center(c,r);
      ctx.beginPath(); ctx.moveTo(x,y);
      ctx.lineTo(x + (visible(r,c+1) ? step : .01),y);
      if (visible(r+1,c)) { ctx.moveTo(x,y); ctx.lineTo(x,y+step); }
      ctx.stroke();
    }));
  }
  ctx.font = '22px "Microsoft YaHei", sans-serif';
  ctx.fillStyle = '#bfd7d8';
  grid.forEach((row,r) => row.forEach((tile,c) => {
    if (tile === 4) { const [x,y] = center(c,r); ctx.fillText('≈',x,y+7); }
  }));
  for (const b of bridges) {
    const [x,y] = center(b.x/CELL,b.z/CELL);
    ctx.clearRect(x-31,y-14,62,28);
    ctx.fillStyle = game.crossed.has(b) ? '#b6e3d7' : '#ffe5a0';
    for (const sign of [-1,1]) ctx.fillRect(x-32,y+sign*14-2,64,4);
    ctx.font = 'bold 24px "Microsoft YaHei", sans-serif';
    ctx.strokeStyle = '#091417'; ctx.lineWidth = 6;
    const label = game.crossed.has(b) ? '已越过' : '断桥';
    ctx.strokeText(label,x+82,y+9);
    ctx.fillText(label,x+82,y+9);
  }
  for (const { r,c,key } of game.level.shortcuts ?? []) {
    const [x,y] = center(c,r);
    const unlocked = game.found.has(key);
    ctx.fillStyle = unlocked ? '#10292b' : '#30282a';
    ctx.fillRect(x-25,y-16,50,32);
    ctx.font = 'bold 21px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = unlocked ? '#a8f5d9' : '#efb596';
    ctx.fillText(unlocked ? '通' : key === 'moon' ? '月闸' : '星闸',x,y+7);
  }
  if (trail.length) {
    ctx.save();
    ctx.strokeStyle = '#ff9c86'; ctx.lineWidth = 6; ctx.lineJoin = 'round';
    ctx.setLineDash([9,13]);
    ctx.beginPath();
    for (const at of trail) ctx.lineTo(...center(at % grid[0].length, Math.floor(at/grid[0].length)));
    ctx.stroke();
    ctx.restore();
  }
  for (const marker of [...items,exit]) {
    const [x,y] = center(marker.c,marker.r);
    const done = game.found.has(marker.id);
    ctx.fillStyle = '#142123';
    ctx.beginPath(); ctx.arc(x,y,22,0,Math.PI*2); ctx.fill();
    ctx.fillStyle = done ? '#b6c9bc' : '#ffe5a0';
    ctx.font = 'bold 31px Georgia, serif';
    ctx.fillText(done ? '✓' : marker === exit ? '♜' : '◇',x,y+10);
    ctx.font = '28px "Microsoft YaHei", sans-serif';
    const labelY = y + (marker.r === grid.length-1 ? 52 : -31);
    ctx.strokeStyle = '#101e20'; ctx.lineWidth = 6;
    ctx.strokeText(marker.name,x,labelY);
    ctx.fillText(marker.name,x,labelY);
  }
  if (game.hunter && game.hunter.mode !== 'shadow' && game.banishedAt == null) {
    ctx.save();
    if (game.hunter.reappear > 0) ctx.globalAlpha = 1-game.hunter.reappear/1.2;
    const [x,y] = center(game.hunter.x/CELL,game.hunter.z/CELL);
    if (game.hunter.mode === 'warn') {
      const target = game.hunter.intercept;
      ctx.beginPath(); ctx.arc(...center(target.x/CELL,target.z/CELL),23,0,Math.PI*2);
      ctx.lineWidth = 6; ctx.strokeStyle = '#ff6c55'; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(x,y,18,0,Math.PI*2);
    ctx.fillStyle = '#ff8874'; ctx.fill();
    ctx.strokeStyle = '#401c1a'; ctx.lineWidth = 5; ctx.stroke();
    ctx.beginPath(); ctx.arc(x,y,6,0,Math.PI*2);
    ctx.fillStyle = '#401c1a'; ctx.fill();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(...center(game.x/CELL,game.z/CELL)); ctx.rotate(yaw);
  ctx.beginPath(); ctx.moveTo(0,-20);ctx.lineTo(14,15);ctx.lineTo(0,8);ctx.lineTo(-14,15);ctx.closePath();
  ctx.strokeStyle = '#151e21'; ctx.lineWidth = 6; ctx.stroke(); ctx.fillStyle = '#fffbdc'; ctx.fill();
  ctx.restore();
}

export function drawCompass(canvas,yaw) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0,0,640,92);
  ctx.textAlign = 'center';
  ctx.font = '29px Georgia, serif';
  const tick = yaw / Math.PI * 16, mid = Math.round(tick);
  for (let i = mid-6; i <= mid+6; i++) {
    const dx = (i-tick)*53;
    ctx.globalAlpha = Math.max(0,Math.min(1,(320-Math.abs(dx))/102));
    ctx.fillStyle = i%32 === 0 ? '#ffdb99' : '#fffbe5';
    ctx.fillRect(319+dx,50,2,i%4 ? 6 : 14);
    if (i%4 === 0) ctx.fillText(['N','NE','E','SE','S','SW','W','NW'][(i/4%8+8)%8],320+dx,39);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffdfa9';
  ctx.beginPath(); ctx.moveTo(320,67);ctx.lineTo(327,79);ctx.lineTo(313,79);ctx.fill();
}
