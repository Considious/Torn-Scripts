(function installChristmasGarland(global) {
  'use strict';

  const directions='nesw';
  const offsets=[[-1,0],[0,1],[1,0],[0,-1]];
  const shapes={straight:10,angle:3,cross:15,tee:11,cap:1};
  const opposite=direction=>(direction+2)%4;
  const port=(mask,direction)=>Boolean(mask&(1<<direction));
  const rotate=mask=>((mask<<1)|(mask>>3))&15;
  const directionIndex=value=>typeof value==='string'&&value.length===1?directions.indexOf(value.toLowerCase()):-1;

  function tileOptions(tile) {
    let mask=shapes[tile.kind],rotation=tile.rotation??0;
    if (!Object.hasOwn(shapes,tile.kind)||!Number.isInteger(rotation)||rotation%90) return [];
    rotation=((rotation/90)%4+4)%4;
    for (let i=0;i<rotation;i++) mask=rotate(mask);
    const choices=[];
    for (let turns=0;turns<4;turns++,mask=rotate(mask)) {
      if (choices.some(choice=>choice.mask===mask)) break;
      choices.push({mask,turns});
    }
    return choices;
  }

  function solve(grid,ends) {
    if (!Array.isArray(grid)||!grid.length||grid.length>7||!Array.isArray(grid[0])||
        !grid[0].length||grid[0].length>7||!grid.every(row=>Array.isArray(row)&&row.length===grid[0].length)||
        !Array.isArray(ends)||ends.length!==2) return {status:'invalid'};
    const width=grid[0].length,height=grid.length,tiles=grid.flat();
    const index=(row,col)=>row*width+col;
    function neighbor(cell,direction) {
      const [dr,dc]=offsets[direction],row=Math.floor(cell/width)+dr,col=cell%width+dc;
      return row>=0&&row<height&&col>=0&&col<width&&tiles[index(row,col)]?index(row,col):-1;
    }
    const endpoints=new Set(),positions=[];
    for (const end of ends) {
      const {row,col}=end||{},direction=directionIndex(end?.side);
      if (!Number.isInteger(row)||!Number.isInteger(col)||row<0||row>=height||col<0||col>=width||direction<0) {
        return {status:'invalid'};
      }
      const cell=index(row,col),edge=cell*4+direction;
      if (!tiles[cell]||neighbor(cell,direction)!==-1||endpoints.has(edge)) return {status:'invalid'};
      endpoints.add(edge);positions.push(cell);
    }
    const initial=tiles.map((tile,cell)=>tile?tileOptions(tile).filter(option=>offsets.every((_,direction)=>
      neighbor(cell,direction)!==-1||port(option.mask,direction)===endpoints.has(cell*4+direction))):null);
    if (tiles.some(tile=>tile&&!tileOptions(tile).length)) return {status:'invalid'};

    function reduce(domains) {
      let changed;
      do {
        changed=false;
        for (let cell=0;cell<tiles.length;cell++) {
          if (!tiles[cell]) continue;
          const domain=domains[cell];
          if (!domain.length) return false;
          for (let direction=0;direction<4;direction++) {
            const other=neighbor(cell,direction);
            if (other===-1) continue;
            const allowed=domains[cell].filter(option=>domains[other].some(next=>
              port(option.mask,direction)===port(next.mask,opposite(direction))));
            if (!allowed.length) return false;
            if (allowed.length!==domains[cell].length) {domains[cell]=allowed;changed=true;}
          }
        }
      } while (changed);
      return true;
    }

    function connected(domains) {
      const pending=[positions[0]],visited=new Set(pending);
      while(pending.length) {
        const cell=pending.pop();
        if (cell===positions[1]) return true;
        for (let direction=0;direction<4;direction++) {
          if (!port(domains[cell][0].mask,direction)) continue;
          const other=neighbor(cell,direction);
          if (other!==-1&&!visited.has(other)) {visited.add(other);pending.push(other);}
        }
      }
      return false;
    }

    let best=null,cost=Infinity,ties=0,states=0,limited=false;
    function visit(domains) {
      if (++states>5000) {limited=true;return;}
      if (!reduce(domains)) return;
      let bound=0,branch=-1;
      for (let cell=0;cell<tiles.length;cell++) {
        const domain=domains[cell];
        if (!domain) continue;
        bound+=domain[0].turns;
        if (domain.length>1&&(branch<0||domain.length<domains[branch].length)) branch=cell;
      }
      if (bound>cost||bound===cost&&ties>=2) return;
      if (branch===-1) {
        if (!connected(domains)) return;
        if (bound<cost) {best=domains;cost=bound;ties=0;}
        ties++;
        return;
      }
      for (const option of domains[branch]) {
        const next=domains.slice();next[branch]=[option];
        visit(next);
        if (limited) return;
      }
    }
    visit(initial);
    if (limited) return {status:'limit'};
    if (!best) return {status:'unsolvable'};
    const moves=best.flatMap((domain,cell)=>domain?[{row:Math.floor(cell/width),col:cell%width,turns:domain[0].turns}]:[]);
    return {status:cost?'solution':'aligned',moves,cost,ambiguous:ties>1};
  }

  global.SLINK_CHRISTMAS_GARLAND=Object.freeze({solve,directions});
})(globalThis);
