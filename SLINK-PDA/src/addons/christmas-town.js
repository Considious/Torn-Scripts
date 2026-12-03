(function installChristmasTown(global) {
  'use strict';

  const OBJECTS=Object.freeze({
    present:'Present',bronze:'Bronze chest',silver:'Silver chest',gold:'Gold chest',
    combination:'Combination chest',key:'Key',santa:'Santa',grinch:'Grinch',npc:'Other NPC',
    hazard:'Hazard',collectible:'Collectible'
  });
  const GAMES=Object.freeze({
    chest:'Combination chest',word:'Word Fixer',hangman:'Hangman',snowball:'Snowball Shooter',
    animals:'Santa Claws',wreath:'Christmas Wreath',garland:'Garland Assemble'
  });
  const SEARCHABLE_SOURCES=Object.freeze({
    present:'Map present',chest:'Keyed chest',combination:'Combination chest',
    santa:'Santa',minigame:'Mini-game',coupon:'Coupon redemption',other:'Other Christmas Town reward'
  });
  const ACTIVITIES=Object.freeze({
    santa:'Santa',wheel:'Spin the Wheel',presentPick:'Present Pick',gingerbread:'Gingerbread Men',pot:'Pot'
  });
  const COUPON_LIMIT=5;
  const HISTORICAL_DIGITS='123456789';
  const CHEST_ATTEMPTS=4;
  const defaults=Object.freeze({
    enabled:true,nearby:true,coordinates:false,accessibleNavigation:false,expand:false,contrast:false,compact:false,zoom:100,outline:2,
    earnings:true,daily:true,collection:true,common:false,rare:false,sound:false,vibration:false,alert:false,
    objects:Object.freeze(Object.fromEntries(Object.keys(OBJECTS).map(id=>[id,true]))),
    games:Object.freeze(Object.fromEntries(Object.keys(GAMES).map(id=>[id,true])))
  });

  function preferences(value={}) {
    const result={...defaults};
    for (const key of Object.keys(defaults)) if (typeof defaults[key]==='boolean'&&typeof value?.[key]==='boolean') result[key]=value[key];
    for (const [key,labels] of [['objects',OBJECTS],['games',GAMES]]) {
      result[key]=Object.fromEntries(Object.keys(labels).map(id=>[id,value?.[key]?.[id]!==false]));
    }
    for (const [key,low,high] of [['zoom',80,125],['outline',1,5]]) {
      if (Number.isInteger(value?.[key])&&value[key]>=low&&value[key]<=high) result[key]=value[key];
    }
    return result;
  }

  function classify(label='',image='',npc=false) {
    const name=String(label).trim().toLowerCase().replace(/[-_]/g,' ');
    const path=String(image).split(/[?#]/,1)[0];
    if (/^(?:mystery gift|present|christmas present)$/.test(name)||/\/(?:mysteryGift|mysteryGifts|presents|gifts)\//i.test(path)) return 'present';
    if (/^combination chest$/.test(name)||/\/combinationChest\//i.test(path)) return 'combination';
    if (/^(?:(?:gold(?:en)?|silver|bronze|chest) )?key$/.test(name)||/\/keys\//i.test(path)) return 'key';
    const chest=/^(gold(?:en)?|silver|bronze) chest$/.exec(name)?.[1];
    if (chest) return chest.startsWith('gold')?'gold':chest;
    const sprite=/\/chests\/([123])\.gif$/i.exec(path)?.[1];
    if (sprite) return ({1:'gold',2:'silver',3:'bronze'})[sprite];
    if (/^santa(?: claus)?$/.test(name)) return 'santa';
    if (/^(?:the )?grinch$/.test(name)) return 'grinch';
    if (/\b(?:snow globe|ornament|collectible)\b/.test(name)) return 'collectible';
    if (/^(?:visible )?(?:trap|hazard|spikes|thin ice)$/.test(name)) return 'hazard';
    return npc?'npc':null;
  }

  function location(from,to) {
    if (![from?.x,from?.y,to?.x,to?.y].every(Number.isSafeInteger)) return null;
    const dx=to.x-from.x,dy=to.y-from.y;
    const northSouth=dy<0?'north':dy>0?'south':'';
    const eastWest=dx<0?'west':dx>0?'east':'';
    return {direction:northSouth+eastWest||'here',distance:Math.max(Math.abs(dx),Math.abs(dy))};
  }

  function digits(value=HISTORICAL_DIGITS) {
    const chars=[...String(value)].sort().join('');
    return chars===HISTORICAL_DIGITS||chars==='0123456789'?chars:null;
  }

  const candidateSets=new Map();
  function chestCodes(alphabet=HISTORICAL_DIGITS) {
    const key=digits(alphabet);
    if (!key) return [];
    if (!candidateSets.has(key)) {
      const codes=[];
      for (const a of key) for (const b of key) for (const c of key) {
        if (a!==b&&a!==c&&b!==c) codes.push(a+b+c);
      }
      candidateSets.set(key,Object.freeze(codes));
    }
    return candidateSets.get(key);
  }

  function feedback(guess, code) {
    return [...guess].map((digit,index)=>digit===code[index]?'g':code.includes(digit)?'y':'r').join('');
  }

  function normalizedGuess(value) {
    return String(value??'').replace(/[\s-]/g,'');
  }

  const scores=new Map();
  function scoreTable(codes,alphabet) {
    if (!scores.has(alphabet)) {
      const size=codes.length;
      const table=new Uint8Array(size*size);
      const masks=codes.map(code=>[...code].reduce((mask,digit)=>mask|(1<<Number(digit)),0));
      for (let guess=0;guess<size;guess++) for (let answer=0;answer<size;answer++) {
        let result=0;
        for (let position=0;position<3;position++) {
          const digit=codes[guess][position];
          result=result*3+(digit===codes[answer][position]?2:(masks[answer]&(1<<Number(digit)))?1:0);
        }
        table[guess*size+answer]=result;
      }
      scores.set(alphabet,table);
    }
    return scores.get(alphabet);
  }

  function histogram(guess, answers, table, size) {
    const buckets=new Uint16Array(27);
    for (const answer of answers) buckets[table[guess*size+answer]]++;
    buckets[26]=0;
    return buckets;
  }

  function probe(answers, table, size, remaining) {
    const possible=new Set(answers),ranked=[];
    for (let guess=0;guess<size;guess++) {
      const buckets=histogram(guess,answers,table,size);
      let worst=0,sum=0,coverage=Number(possible.has(guess));
      for (const count of buckets) {
        if (count) coverage++;
        worst=Math.max(worst,count);
        sum+=count*count;
      }
      ranked.push({guess,worst,sum,coverage,inSet:possible.has(guess),sizes:[...buckets].sort((a,b)=>b-a).join(',')});
    }
    const tie=(a,b)=>a.worst-b.worst||a.sum-b.sum||Number(b.inSet)-Number(a.inSet)||a.guess-b.guess;
    ranked.sort((a,b)=>(remaining===2?b.coverage-a.coverage:0)||tie(a,b));
    if (remaining!==3||ranked[0].worst<remaining) return ranked[0];
    let best=null;
    const tested=new Set(),memo=new Map();
    const twoAttemptCoverage=group=>{
      if (group.length<=2) return group.length;
      const key=group.join(',');
      if (memo.has(key)) return memo.get(key);
      let best=0;
      for (let guess=0;guess<size&&best<group.length;guess++) {
        const buckets=histogram(guess,group,table,size);
        const coverage=buckets.reduce((sum,count)=>sum+Number(count>0),Number(group.includes(guess)));
        if (coverage>best) best=coverage;
      }
      memo.set(key,best);return best;
    };
    // Evaluate the strongest distinct partition shapes exactly for the remaining two moves.
    for (const move of ranked) {
      const key=move.sizes+':'+move.inSet;
      if (tested.has(key)) continue;
      tested.add(key);
      const groups=Array.from({length:26},()=>[]);
      for (const answer of answers) if (answer!==move.guess) groups[table[move.guess*size+answer]].push(answer);
      const covered=groups.reduce((sum,group)=>sum+twoAttemptCoverage(group),Number(move.inSet));
      if (!best||covered>best.coverage) best={...move,coverage:covered};
      if (covered===answers.length||tested.size===16) break;
    }
    return best;
  }

  function chest(history=[],alphabet=HISTORICAL_DIGITS,attempts=CHEST_ATTEMPTS) {
    const normalized=digits(alphabet),universe=chestCodes(normalized);
    const used=history.map(row=>({guess:normalizedGuess(row.guess),score:String(row.score||'').toLowerCase()}));
    const remaining=Math.max(0,attempts-used.length);
    const invalid=used.some(row=>!universe.includes(row.guess)||!/^[gyr]{3}$/.test(row.score));
    const result={used:used.length,remaining,candidates:[],solved:false,guess:null,guaranteed:false};
    if (!universe.length||invalid||used.length>attempts) return {...result,error:'Check the digits and feedback.'};
    const answers=[];
    for (const [index,code] of universe.entries()) {
      if (used.every(row=>feedback(row.guess,code)===row.score)) {
        result.candidates.push(code);answers.push(index);
      }
    }
    result.solved=answers.length===1&&used.some(row=>row.score==='ggg');
    if (!answers.length) return {...result,error:'No code matches this feedback.'};
    if (result.solved||!remaining) return result;
    if (answers.length===1||remaining===1) return {...result,guess:result.candidates[0],guaranteed:answers.length===1};
    // Before feedback, digit relabeling makes every legal first guess equivalent.
    if (!used.length) return {...result,guess:universe[0]};
    const best=probe(answers,scoreTable(universe,normalized),universe.length,remaining);
    return {...result,guess:universe[best.guess],
      guaranteed:best.worst<remaining||(remaining<4&&best.coverage===answers.length)};
  }

  const words=Object.freeze([...new Set((global.SLINK_CHRISTMAS_WORDS||[]).map(word=>word.toUpperCase()))]);
  const signature=value=>[...String(value).toUpperCase().replace(/[^A-Z]/g,'')].sort().join('');
  const anagrams=new Map();
  for (const word of words) {
    const key=signature(word);
    if (!anagrams.has(key)) anagrams.set(key,[]);
    anagrams.get(key).push(word);
  }

  function wordFixer(input) {
    return [...(anagrams.get(signature(input))||[])].sort();
  }

  function hangman(pattern,wrong='',attempted='',dictionary=words) {
    const normalized=String(pattern).trim().toUpperCase().replace(/[?•-]/g,'_').replace(/\s+/g,' ');
    if (!/^[A-Z_]+(?: [A-Z_]+)*$/.test(normalized)) return {words:[],letters:[]};
    const shown=new Set(normalized.replace(/[^A-Z]/g,''));
    const incorrect=new Set(String(wrong).toUpperCase().replace(/[^A-Z]/g,''));
    const tried=new Set([...shown,...incorrect,...String(attempted).toUpperCase().replace(/[^A-Z]/g,'')]);
    const candidateWords=dictionary.map(word=>word.toUpperCase()).filter(word=>word.length===normalized.length&&
      [...word].every((letter,i)=>!incorrect.has(letter)&&(normalized[i]==='_'?letter!==' '&&!shown.has(letter):normalized[i]===letter)));
    const letters=[];
    for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
      if (tried.has(letter)||!candidateWords.length) continue;
      const masks=new Map();
      let misses=0;
      for (const word of candidateWords) {
        const key=[...word].map((value,i)=>value===letter?i:'').filter(value=>value!=='').join(',');
        if (!key) misses++;
        masks.set(key,(masks.get(key)||0)+1);
      }
      const hits=candidateWords.length-misses;
      if (!hits) continue;
      const expected=[...masks.values()].reduce((sum,count)=>sum+count*count,0)/candidateWords.length;
      letters.push({letter,hits,score:expected+misses/candidateWords.length});
    }
    letters.sort((a,b)=>a.score-b.score||b.hits-a.hits||a.letter.localeCompare(b.letter));
    return {words:candidateWords.sort(),letters};
  }

  global.SLINK_CHRISTMAS_TOWN=Object.freeze({OBJECTS,GAMES,SEARCHABLE_SOURCES,ACTIVITIES,COUPON_LIMIT,HISTORICAL_DIGITS,
    CHEST_ATTEMPTS,preferences,classify,location,digits,chestCodes,chest,feedback,wordFixer,hangman});
})(globalThis);
