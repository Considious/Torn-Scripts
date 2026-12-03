(function installChristmasGarlandUi(global) {
  'use strict';

  const G=global.SLINK_CHRISTMAS_GARLAND;
  const rowsSelector='[data-garland-row],[class^="tileRow"],[class*=" tileRow"]';
  const endings={north:'n',top:'n',t:'n',east:'e',right:'e',r:'e',south:'s',bottom:'s',b:'s',west:'w',left:'w',l:'w'};
  const sideName={n:'north',e:'east',s:'south',w:'west'};
  const offsets=[[-1,0],[0,1],[1,0],[0,-1]];
  const side=value=>{
    const name=String(value||'').trim().toLowerCase();
    return name.length===1&&G.directions.includes(name)?name:Object.hasOwn(endings,name)?endings[name]:null;
  };

  function angle(node,image) {
    for (const raw of [node.dataset.rotation,node.dataset.garlandRotation,image?.dataset.rotation]) {
      if (raw!==undefined) {
        return /^-?\d+$/.test(raw)&&Number(raw)%90===0?Number(raw):null;
      }
    }
    for (const value of [node.style.transform,image?.style.transform,
      global.getComputedStyle(node).transform,image&&global.getComputedStyle(image).transform]) {
      if (!value||value==='none') continue;
      const explicit=value.match(/^rotate\((-?\d+(?:\.\d+)?)deg\)$/)?.[1];
      if (explicit!==undefined) return Number(explicit)%90===0?Number(explicit):null;
      const [,a,b]=value.match(/^matrix\(([-+\d.e]+),\s*([-+\d.e]+),/i)||[];
      if (a!==undefined) {
        const rotation=Math.atan2(Number(b),Number(a))*180/Math.PI,rounded=Math.round(rotation/90)*90;
        return Math.abs(rounded-rotation)<0.5?rounded:null;
      }
      return null;
    }
    return 0;
  }

  function readBoard(root,visible) {
    const board=root.matches('[data-garland-board],[class^="fixedSizeBoard"]')?root:
      root.querySelector('[data-garland-board],[class^="fixedSizeBoard"],[class*=" fixedSizeBoard"]')||root;
    const rows=[...board.querySelectorAll(rowsSelector)].filter(visible);
    if (!rows.length||rows.length>7) return null;
    const cells=[],ends=[];
    const grid=rows.map((row,y)=>{
      const tiles=[...row.children].filter(node=>node.matches('[data-garland-tile],[class^="tile"],[class*=" tile"]'));
      cells.push(tiles);
      return tiles.map((tile,x)=>{
        if (!visible(tile)) return undefined;
        const endpoint=side(tile.dataset.garlandEnd);
        if (endpoint) ends.push({row:y,col:x,side:endpoint});
        const image=tile.querySelector('img');
        const decoration=[tile.dataset.garlandTile,tile.className,image?.getAttribute('src'),image?.alt,tile.style.backgroundImage].filter(Boolean).join(' ');
        if (/\b(?:empty|blank)\b/i.test(decoration)||/^tile[_-]?(?:empty|blank)/i.test(decoration)) return null;
        const name=String(tile.dataset.garlandTile||'').toLowerCase();
        const known=['straight','angle','cross','tee','cap'];
        const kind=known.includes(name)?name:/straight/i.test(decoration)?'straight':
          /angle|elbow/i.test(decoration)?'angle':/cross/i.test(decoration)?'cross':null;
        if (!kind) return undefined;
        const rotation=angle(tile,image);
        return rotation===null?undefined:{kind,rotation};
      });
    });
    if (!grid[0].length||!grid.every(row=>row.length===grid[0].length&&!row.includes(undefined))) return null;
    for (const marker of root.querySelectorAll('[data-garland-end][data-row][data-col]')) {
      if (!visible(marker)||cells.some(row=>row.includes(marker))) continue;
      const direction=side(marker.dataset.garlandEnd);
      if (direction&&/^\d+$/.test(marker.dataset.row)&&/^\d+$/.test(marker.dataset.col)) {
        ends.push({row:Number(marker.dataset.row),col:Number(marker.dataset.col),side:direction});
      }
    }
    return {board,grid,cells,ends:[...new Map(ends.map(end=>[JSON.stringify(end),end])).values()]};
  }

  function create(root,helpers) {
    const {visible,element}=helpers;
    const marked=new Set();
    let panel,details,status,lastBoard,lastCells=[],lastGrid='',lastLayout='',manual=null;
    const events=new AbortController();
    function clearMarks() {
      for (const tile of marked) tile.removeAttribute('data-slink-garland-turns');
      marked.clear();
    }

    function annotate(cells,moves) {
      const active=new Set();
      for (const {row,col,turns} of moves) {
        const cell=cells[row][col];
        active.add(cell);
        if (cell.dataset.slinkGarlandTurns!==String(turns)) cell.dataset.slinkGarlandTurns=String(turns);
      }
      for (const node of marked) if (!active.has(node)) node.removeAttribute('data-slink-garland-turns');
      marked.clear();
      for (const node of active) marked.add(node);
    }

    function manualEnds(grid,known) {
      const choices=[];
      for (const [row,tiles] of grid.entries()) for (const [col,tile] of tiles.entries()) {
        if (!tile) continue;
        for (const [i,[dy,dx]] of offsets.entries()) {
          if (!grid[row+dy]?.[col+dx]) choices.push({row,col,side:G.directions[i]});
        }
      }
      const form=element('form');
      const pick=label=>{
        const wrap=element('label',label+' '),input=element('select');
        input.required=true;input.append(element('option','Choose a visible end',{value:''}));
        for (const [i,end] of choices.entries()) input.append(element('option',
          'Row '+(end.row+1)+', column '+(end.col+1)+' · '+sideName[end.side],{value:i}));
        wrap.append(input);form.append(wrap);return input;
      };
      const start=known.length?null:pick('First end'),finish=pick('Other end');
      form.append(element('button','Use these ends',{type:'submit'}));
      form.addEventListener('submit',event=>{
        event.preventDefault();
        manual=[known[0]||choices[Number(start.value)],choices[Number(finish.value)]];
        lastGrid='';update();
      });
      return form;
    }

    function update() {
      if (!visible(root)) {clearMarks();return;}
      if (!panel?.isConnected) {
        panel=element('section',undefined,{class:'slink-town-panel slink-page-note','aria-label':'SLINK Garland Assemble'});
        status=element('p','',{role:'status'});
        details=element('div');
        panel.append(element('h4','Garland Assemble assistant'),status,details);
        root.before(panel);lastGrid='';
      }
      const snapshot=readBoard(root,visible);
      if (!snapshot) {
        clearMarks();lastGrid='';status.textContent='Waiting for a recognizable Garland board.';details.replaceChildren();return;
      }
      const {board,grid,cells,ends}=snapshot;
      const layout=JSON.stringify(grid.map(row=>row.map(tile=>tile?.kind||null)));
      if (board!==lastBoard||layout!==lastLayout) {manual=null;lastGrid='';lastBoard=board;lastLayout=layout;}
      const chosen=ends.length===2?ends:manual;
      const key=JSON.stringify([grid,chosen,ends]);
      const tiles=cells.flat();
      if (key===lastGrid&&tiles.every((cell,index)=>lastCells[index]===cell)) return;
      lastGrid=key;lastCells=tiles;
      details.replaceChildren();
      if (!chosen) {
        clearMarks();
        status.textContent=ends.length>2?'Torn shows conflicting endpoints.':'Select the endpoints marked on the visible board.';
        if (ends.length<2) details.append(manualEnds(grid,ends));
        return;
      }
      const result=G.solve(grid,chosen);
      if (!result.moves) {
        clearMarks();
        status.textContent={invalid:'Check the endpoint positions and tile rotations.',unsolvable:'No connected arrangement matches this board.',
          limit:'This board exceeded the local search limit.'}[result.status];
        if (ends.length<2) details.append(manualEnds(grid,ends));
        return;
      }
      annotate(cells,result.moves);
      status.textContent=result.cost?result.cost+' clockwise quarter-turn'+(result.cost===1?'':'s')+' in total.'+
        (result.ambiguous?' More than one minimum-turn arrangement is possible.':''):'The visible tiles already form a connected path.';
      if (result.cost) {
        const list=element('ol');
        for (const move of result.moves.filter(move=>move.turns)) list.append(element('li',
          'Row '+(move.row+1)+', column '+(move.col+1)+' · '+move.turns+' clockwise'));
        details.append(list);
      }
      if (ends.length<2) details.append(manualEnds(grid,ends));
    }

    root.addEventListener('transitionend',update,{signal:events.signal});
    return {update,stop(){events.abort();clearMarks();panel?.remove();}};
  }

  global.SLINK_CHRISTMAS_GARLAND_UI=Object.freeze({create,readBoard});
})(globalThis);
