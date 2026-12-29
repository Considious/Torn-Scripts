// Original summaries of contract objectives. Reference list and mechanics cross-checked against
// Mephiles/torntools_extension f6d42e56, mission-hints.ts and Torn forum thread 16130409.
// Variable targets, amounts and deadlines always come from the player's contract.
(function(g){
  'use strict';
  const key=title=>String(title??'').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  const guide=new Map([
    ["A Good Day to Get Hard", "Build a streak of 3–10 wins. Pick manageable opponents before starting so a loss doesn’t reset your streak."],
    ["A Kimpossible Task", "Beat your target with melee and temporary weapons only. Keep your guns holstered."],
    ["A Problem at the Tracks", "Beat three assigned opponents with fists or melee weapons. Avoid damaging them with other weapons even during setup."],
    ["A Thor Loser", "Use Duke’s hammer to hit 6–14 different body areas. Repeated hits to the same spot won’t advance the count."],
    ["Against the Odds", "Win against both listed players. Keep track of which one you’ve beaten."],
    ["An Honorary Degree", "Win the assigned fight without firing a gun. Equipped firearms can stay in their slots."],
    ["Army of One", "Start three fights against the same target. Wear each of Duke’s two masks once and go unmasked once. Wins are optional."],
    ["Bakeout Breakout", "Combine the lock pick with a fruitcake and send the resulting special fruitcake to a jailed player."],
    ["Bare Knuckle", "Beat the target unarmed and unarmored. Remove your gear and let lingering damage effects expire first."],
    ["Batshit Crazy", "Deal the requested damage with Penelope, the weapon Duke gives you. Track damage rather than wins."],
    ["Battering Ram", "Attack the same assigned opponent three times. A loss still counts as an attack."],
    ["Big Tub of Muscle", "Beat the high-strength opponent. Plan for heavy hits and prioritize avoiding damage."],
    ["Birthday Surprise", "Buy the specific item Duke requests, box and gift-wrap it, then send Duke the present. Check the item name before spending."],
    ["Bonnie and Clyde", "Beat the named player and their spouse. The profile’s relationship link identifies your second opponent."],
    ["Bountiful", "Claim 2–5 bounties. Check that each bounty is still live and choose Hospitalize after the win."],
    ["Bounty on the Mutiny", "Place a bounty on the assigned player. Allow time for someone else to claim it."],
    ["Bring It", "Join a group that defeats Duke. Get your attack in before the group finishes him."],
    ["Candy from Babies", "Earn $50,000–$250,000 in bounty payouts. Multiple successful claims can cover the total."],
    ["Charity Work", "Successfully mug both assigned players. Check the payout after each fight."],
    ["Cracking Up", "Defeat the target and interrogate them for the safe code. Repeat if necessary, open Duke’s safe and return its contents."],
    ["Critical Education", "Land 3–9 critical hits. Look for criticals in the attack log to track progress."],
    ["Cut Them Down to Size", "Beat someone at least your level. A player at exactly your level qualifies."],
    ["Dirty Little Secret", "Bounty the assigned player, wait for a claim, then attack the claimant. Check the contract for the claimant’s ID."],
    ["Double Jeopardy", "Place a bounty and defeat that same player yourself. You don’t need to wait for a claim."],
    ["Drug Problem", "Beat the 4–7 players Duke names. Budget energy for each separate fight."],
    ["Emotional Debt", "Hit the target with tear gas or pepper spray. Equip the temporary item first."],
    ["Estranged", "Injure the target’s leg. A hit to a foot can also count."],
    ["Family Ties", "Hospitalize the assigned player three times. Leave time for them to get out between fights."],
    ["Field Trip", "Win the stated amount on three different casino games. Check the payout requirement and your token balance first."],
    ["Fireworks", "Fire 250–1,250 rounds. A large magazine and a high rate of fire can reduce the number of fights."],
    ["Forgotten Bills", "Beat the player named in the contract. Check their status before committing energy."],
    ["Frenzy", "Win 5–15 attacks that you initiate. Defensive victories won’t advance this contract."],
    ["Get Things Jumping", "Deal damage and take damage. Pick a fight where both sides can land hits."],
    ["Graffiti", "Land a pepper spray hit on the assigned player. A hit can count even if the spray has no effect."],
    ["Guardian", "Win the fight against Duke’s chosen opponent."],
    ["Hammer Time", "Beat the target with a single hammer. Dual hammers are a different weapon."],
    ["Hands Off", "Beat 3–5 designated players. Check the remaining names before repeating a fight."],
    ["Hare, Meet Tortoise!", "Beat an unusually fast opponent. Smoke or a flash grenade can help reduce their speed."],
    ["Hide and Seek", "Use Duke’s clues to identify the correct player among 3–5 candidates, then beat that player."],
    ["Hiding in Plain View", "Defeat the target abroad. Check their destination and time your flight before departing."],
    ["High Fliers", "Defeat three players abroad. Compare the destinations with your remaining contract time."],
    ["Hobgoblin", "Pick one player and beat them five times. Choose someone you can fight repeatedly."],
    ["Immovable Object", "Beat a high-defense target. Plan for low damage and check that you can finish within the turn limit."],
    ["Inside Job", "Beat the target, then choose Secrete to plant Duke’s item. Check the finishing options before leaving."],
    ["Introduction: Duke", "Complete ten Duke contracts. Check your completed count before planning the next batch."],
    ["Keeping Up Appearances", "Mug the assigned player and send the stolen amount back to them. Record the payout."],
    ["Kiss of Death", "Win against the assigned player and choose Kiss on the finishing screen."],
    ["Lack of Awareness", "Beat the listed opponent. Match the player ID to the contract."],
    ["Lost and Found", "Put the target in hospital for the required 12 hours. Check the remaining time on the contract."],
    ["Loud and Clear", "Use 3–11 explosive grenades in combat. Stock enough eligible temporary items before starting."],
    ["Loyal Customer", "Defeat the customer named by Duke."],
    ["Make It Slow", "Let the fight reach the minimum turn count, usually 5–9, before you win. Avoid an early finishing blow."],
    ["Marriage Counseling", "Beat the named player’s spouse. Follow their marriage link to find the actual target."],
    ["Massacrist", "Win against the player Duke identifies."],
    ["Meeting the Challenge", "Accumulate the requested cash through mugging. Count successful payouts toward the total."],
    ["Motivator", "Lose or stalemate on your first attempt against this player. A first-fight win spoils the objective."],
    ["New Kid on the Block", "Defeat five players of your choice. Pick opponents you can beat reliably."],
    ["No Man Is an Island", "Successfully mug two different people from the three listed. You can skip the toughest one."],
    ["No Second Chances", "Win the first fight against the assigned opponent. Prepare health, weapons and temporary items before starting."],
    ["Out of the Frying Pan", "Get jailed, use Felovax to move to hospital, then use Zylkene. Have both mission items ready."],
    ["Painleth Dentitht", "Beat the assigned player using a baseball bat. Check the weapon name before starting."],
    ["Party Tricks", "Beat a high-dexterity target. Favor accuracy if you’re struggling to land hits."],
    ["Pass the Word", "Message the assigned player with the required keyword. Check the spelling against Duke’s instructions."],
    ["Peak Experience", "Beat the designated opponent. Check their availability first."],
    ["Proof of the Pudding", "Use the requested weapon against the target, then send them that weapon type. Check the item before sending."],
    ["Rabbit Response", "Beat three assigned players within the stated 10–30 minute window. Check all three statuses before starting."],
    ["Reconstruction", "Equip a kitchen knife and leather gloves, beat the target, then dump both items. Double-check which copies you discard."],
    ["Red Faced", "Use a trout for the finishing blow. Bring the opponent’s life down before switching weapons."],
    ["Rising Costs", "Hit the opponent with a brick. A miss costs the item without completing the task."],
    ["Rolling in It", "Successfully mug the designated target. Look for a cash payout."],
    ["Safari", "Win a fight in South Africa using a rifle for every hit. Check the weapon class before flying."],
    ["Scammer", "Beat the player named by Duke. Check the mission for any additional finishing instructions."],
    ["Sellout Slayer", "Buy a gun, use it against 2–6 players, then sell it. Keep the same gun until the attack requirement is complete."],
    ["Sending a Message", "Defeat the assigned opponent in combat."],
    ["Show Some Muscle", "An attack on the named target is enough. You don’t need to win."],
    ["Sleep Aid", "Defeat the target specified by Duke."],
    ["Some People", "Pack an item into a parcel and send it to the named player. Check the recipient before confirming."],
    ["Standard Routine", "Beat the opponent with a clubbing weapon, punches or kicks. Check the weapon class first."],
    ["Stomach Upset", "Injure the target’s stomach. Check the attack log for the location of each hit."],
    ["Swan Step Too Far", "Find a discarded item in the dump and beat its previous owner. Keep searching if the first owner is too strong."],
    ["The Executive Game", "Win using punches and kicks only. Leave equipped weapons unused."],
    ["The Tattoo Artist", "Win with slashing or piercing weapons only. Confirm the weapon category before attacking."],
    ["Three-Peat", "Record three different finishes across your wins. Leave one opponent, mug one and hospitalize one."],
    ["Training Day", "Spend 250–1,250 energy on gym training. Check the required amount before using refills."],
    ["Tree Huggers", "Defeat the 5–8 players listed in the assignment. Plan enough energy for the full list."],
    ["Undercutters", "Beat all three named opponents. Check them off as you go."],
    ["Unwanted Attention", "Hospitalize four assigned players. Select Hospitalize on each victory screen."],
    ["Withdrawal", "Injure both arms of the assigned opponent. Hand hits can count toward the corresponding side."],
    ["Wrath of Duke", "Defeat all four players on Duke’s list."],
  ].map(([title,summary])=>[key(title),summary]));
  const hint=title=>guide.get(key(title))??null;
  const integer=v=>{const s=String(v??'').trim();if(!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(s))return null;const n=Number(s.replaceAll(',',''));return Number.isSafeInteger(n)?n:null;};
  const normalize=value=>String(value??'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const ammoAwards={
    hollowpoint:['Maimed','hollowammoused'], tracer:['Marked','tracerammoused'],
    piercing:['Penetrated','piercingammoused'], incendiary:['Scorched','incendiaryammoused']
  };
  const sources={
    ammo:'/v2/user/ammo', mods:'/v2/user/itemmods',
    inventory:'/user/?selections=inventory', progress:'/user/?selections=personalstats,honors'
  };
  function parse(raw){
    try{const result=JSON.parse(raw);return result?.basicType?result:null;}catch{return null;}
  }
  function reward(item,prices,account,now){
    const id=integer(item.image),quantity=integer(item.amount);
    const price=item.basicType==='Item'&&id&&quantity?prices.get(id):null;
    const age=now-price?.priceCheckedAt;
    const total=price?.priceAvailable===true&&price.marketPrice>0&&age>=0&&age<=86400000
      ? price.marketPrice*quantity:null;
    let owned=null;
    const progress=[];
    const type=normalize(item.ammoType||item.type);
    const award=Object.hasOwn(ammoAwards,type)?ammoAwards[type]:null;
    function addProgress(label,count,goal){
      if(count!==null&&count<goal)progress.push({label,count,goal});
    }
    if(item.basicType==='Ammo'){
      const caliber=integer(item.weapons?.[0]?.ammoType);
      if(Array.isArray(account.ammo?.ammo)&&caliber!==null){
        const ammo=account.ammo.ammo.find(entry=>integer(entry.id)===caliber);
        const match=ammo?.types?.find(entry=>normalize(entry.name)===type);
        owned=match?integer(match.quantity):0;
      }
      const stats=account.progress?.personalstats;
      const honors=account.progress?.honors;
      const dragon=type==='incendiary'&&/^12gauge/.test(normalize(item.title||item.name));
      if(dragon&&Array.isArray(honors)&&!honors.some(entry=>integer(entry?.id??entry)===951)){
        addProgress('Dragon’s Breath',0,1);
      }
      if(award){
        const special=integer(stats?.specialammoused);
        const tier=[[100,'Surplus'],[1000,'Bandolier'],[10000,'Quartermaster']].find(([goal])=>special!==null&&special<goal);
        if(tier)addProgress(tier[1],special,tier[0]);
        addProgress(award[0],integer(stats?.[award[1]]),2500);
      }
    }else if(item.basicType==='Item'&&id&&Array.isArray(account.inventory?.inventory)){
      owned=account.inventory.inventory.filter(entry=>integer(entry.ID??entry.id)===id)
        .reduce((sum,entry)=>sum+(integer(entry.quantity)??0),0);
    }else if(item.basicType==='Upgrade'&&Array.isArray(account.mods?.itemmods)){
      const name=normalize(item.name||item.title);
      owned=Number(account.mods.itemmods.some(entry=>normalize(entry.name||entry.title)===name));
    }
    return {total:Number.isFinite(total)?total:null,owned,progress};
  }
  function needs(item,own=true){
    if(item?.basicType==='Ammo')return [
      ...(own?['ammo']:[]),
      ...(Object.hasOwn(ammoAwards,normalize(item.ammoType||item.type))?['progress']:[])
    ];
    if(own&&item?.basicType==='Upgrade')return ['mods'];
    if(own&&item?.basicType==='Item')return ['inventory'];
    return [];
  }
  g.SLINK_MISSION_PREVIEW=Object.freeze({hint,integer,parse,reward,needs});
  if(!g.document||location.pathname!=='/page.php'||new URLSearchParams(location.search).get('sid')!=='missions')return;
  const ext=g.SLINK_EXTENSION,pda=g.SLINK_PDA_PLUGIN_API;
  const host=g.SLINK_PAGE_HOST,signal=host?.signal;
  let summaries=new Map();
  const money=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0});
  const inventoryCache=new Map();
  const offerSelector='ul.rewards-list li[data-ammo-info]';
  let queued=false,prices=new Map(),reading=false,dirty=false;
  const seen=new Set();
  function note(target,kind,text){
    let box=target.querySelector(':scope > [data-slink-mission-note="'+kind+'"]');
    if(!box){
      box=document.createElement(kind==='reward'?'div':'p');box.dataset.slinkMissionNote=kind;
      if(kind==='hint')globalThis.SLINK_TORN_COMPONENTS?.mark(box,'slink-page-note');
      target.append(box);
    }
    seen.add(box);
    if(box.dataset.summary!==text){box.dataset.summary=text;box.textContent=text;}
    return box;
  }
  function paint(){
    queued=false;if(signal?.aborted||document.visibilityState==='hidden')return;
    seen.clear();
    for(const card of document.querySelectorAll('.giver-cont-wrap [id^="mission"]:has(.title-black)')){
      if(!card.getClientRects().length)continue;
      const heading=card.querySelector('.title-black'),body=card.querySelector('.max-height-fix');
      if(!heading||!body?.getClientRects().length)continue;
      if(heading.closest('[id^="mission"]')!==card)continue;
      const candidates=[card.dataset.originalTitle,heading.dataset.originalTitle,heading.textContent,
        ...[...heading.childNodes].map(n=>n.textContent)];
      const text=candidates.map(hint).find(Boolean);
      note(body,'hint',text?'SLINK hint: '+text+' Check Torn’s exact requirements after acceptance.':'SLINK: No verified hint for this contract yet.');
    }
    const account=Object.fromEntries([...inventoryCache].map(([key,entry])=>[key,entry.data]));
    for(const offer of document.querySelectorAll(offerSelector)){
      if(!offer.getClientRects().length)continue;
      const target=offer.querySelector('.act-wrap'),item=parse(offer.dataset.ammoInfo);
      if(!target||!item)continue;
      const data=host?.rewards?summaries.get(offer.dataset.ammoInfo):reward(item,prices,account,Date.now());
      if(!data)continue;
      const parts=[];
      if(data.total!==null&&!offer.querySelector('.tt-mission-reward-total'))parts.push('Value: '+money.format(data.total));
      if(data.owned!==null&&!offer.querySelector('.tt-mission-reward-owned'))parts.push('Owned: '+data.owned.toLocaleString());
      if(!parts.length&&!data.progress.length)continue;
      const box=note(target,'reward',parts.join(' · '));
      const signature=JSON.stringify(data.progress);
      if(box.dataset.progress!==signature||box.querySelectorAll('progress').length!==data.progress.length){
        box.dataset.progress=signature;
        box.textContent=parts.join(' · ');
        for(const {label,count,goal} of data.progress){
          const line=document.createElement('div');
          const bar=document.createElement('progress');
          const labelText=label+' '+count.toLocaleString()+'/'+goal.toLocaleString();
          bar.max=goal;bar.value=count;bar.setAttribute('aria-label',labelText);
          line.append(labelText,bar);box.append(line);
        }
      }
    }
    for(const box of document.querySelectorAll('[data-slink-mission-note]'))if(!seen.has(box))box.remove();
  }
  function schedule(){if(!queued&&document.visibilityState!=='hidden'){queued=true;requestAnimationFrame(paint);}}
  async function refresh(){
    if(signal?.aborted||document.visibilityState==='hidden')return;
    if(reading){dirty=true;return;}
    reading=true;
    try{
      do{
        dirty=false;
        if(host?.rewards){
          const offers=[...new Set([...document.querySelectorAll(offerSelector)].map(el=>el.dataset.ammoInfo).filter(parse))];
          const results=offers.length?await host.rewards(offers):[];
          summaries=new Map(offers.map((raw,i)=>[raw,results[i]]));
          continue;
        }
        const items=ext?(await ext.core.storage.get('shared.providers.v1',{}))?.catalog?.items:pda?.missionPrices?.();
        prices=new Map((Array.isArray(items)?items:[]).map(item=>[Number(item.id),item]));
        const needed=new Set();
        for(const offer of document.querySelectorAll(offerSelector)){
          const item=parse(offer.dataset.ammoInfo);
          const own=!offer.querySelector('.tt-mission-reward-owned');
          for(const kind of needs(item,own))needed.add(kind);
        }
        await Promise.all([...needed].map(async key=>{
          if(Date.now()-(inventoryCache.get(key)?.at??0)<300000)return;
          const data=await Promise.resolve().then(()=>ext
            ? ext.core.messaging.send('missions.rewardData',{kind:key})
            : pda?.tornJson?.(sources[key],'SLINK PDA Mission Rewards')).catch(()=>null);
          inventoryCache.set(key,{data,at:Date.now()});
        }));
      }while(dirty&&!signal?.aborted);
    }catch{prices.clear();summaries.clear();}finally{reading=false;schedule();}
  }
  function start(){
    const style=document.createElement('style');
    style.textContent=`
      .rewards-list .act-wrap:has(> [data-slink-mission-note="reward"]){flex-wrap:wrap;height:auto;min-height:0}
      .rewards-list [data-slink-mission-note="reward"]{flex:0 0 100%;clear:both;display:block;padding:2px 5px;font-size:11px;line-height:1.25;overflow-wrap:anywhere}
      .rewards-list [data-slink-mission-note="reward"] progress{display:block;width:100%;height:5px}
    `;
    document.head.append(style);
    const zones='.giver-cont-wrap,.rewards-list';
    const root=document.querySelector('#mainContainer,.content-wrapper[role="main"],#mainwrap')||document.body;
    const relevant=n=>n.nodeType===1&&(n.matches(zones)||n.querySelector(zones));
    const observer=new MutationObserver(records=>{
      if(records.some(record=>{
        const target=record.target.nodeType===1?record.target:record.target.parentElement;
        if(target?.closest('[data-slink-mission-note]'))return false;
        if(record.type==='childList'&&[...record.addedNodes,...record.removedNodes].every(n=>n.matches?.('[data-slink-mission-note]')))return false;
        return target?.closest(zones)||record.type==='attributes'&&relevant(target)||
          record.type==='childList'&&[...record.addedNodes,...record.removedNodes].some(relevant);
      })){
        schedule();
        if(records.some(record=>record.attributeName==='data-ammo-info'||[...record.addedNodes].some(n=>relevant(n)||n.matches?.(offerSelector)||n.querySelector?.(offerSelector))))void refresh();
      }
    });
    observer.observe(root,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['hidden','style','class','aria-selected','data-original-title','data-ammo-info']});
    signal?.addEventListener('abort',()=>{
      observer.disconnect();style.remove();
      for(const box of seen)box.remove();
    },{once:true});
    g.addEventListener('hashchange',()=>{void refresh();},{signal});
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='hidden')void refresh();},{signal});
    g.chrome?.storage?.onChanged?.addListener(changes=>{if(ext&&Object.hasOwn(changes,ext.core.storage.fullKey('shared.providers.v1')))void refresh();});
    document.addEventListener('click',event=>{
      if(event.target.closest?.('.rewards-list .btn-rewards-action.yes')){
        inventoryCache.clear();host?.invalidate?.();
        setTimeout(()=>void refresh(),1000);
      }
    },{capture:true,signal});
    schedule();void refresh();
  }
  if(document.body)start();else document.addEventListener('DOMContentLoaded',start,{once:true});
})(globalThis);
