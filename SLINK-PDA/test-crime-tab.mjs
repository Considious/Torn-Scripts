import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const read = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const panel = read('./src/40-war.part');
const source=read('./src/00-crime-panel.part');
const shell=read('./src/90-shell-bootstrap.part');
const mount=panel.slice(panel.indexOf('const pdaCrimeTab='),panel.indexOf('function alertSettingsHtml'));
class Node {
  constructor(tagName){Object.assign(this,{tagName,dataset:{},style:{},children:[],classList:{add(){}}});}
  append(...nodes){this.children.push(...nodes);}
  setAttribute(key,value){this[key]=value;}
  querySelector(selector){assert.equal(selector,'fieldset');return this;}
}
const saved = new Map();
const location = { pathname:'/page.php', search:'?sid=crimes', hash:'#/pickpocketing' };
const storage = { getItem:key=>saved.get(key), setItem:(key, value)=>saved.set(key,value) };
let renders = 0;

function start(sessionStorage) {
  const context={URLSearchParams,global:{location,sessionStorage},document:{createElement:tag=>new Node(tag)},
    dataState:{settings:{alerts:{forgeryHelperEnabled:false}}},normalizePdaAlertTypes:()=>({}),crimeUniqueProgressRowsPda:()=>[],
    renderAlerts(){renders++;}};
  const api=runInNewContext(source+'\nconst crimePanel=SLINK_CRIME_PANEL;\n'+mount+
    '\n({crimePanel,pdaCrimeTab,renderPdaCrimeTools})',context);
  function draw(alerts=[]){
    const root=new Node('div');
    api.renderPdaCrimeTools(root,api.crimePanel.view(alerts,api.pdaCrimeTab));
    return root;
  }
  return {current:api.pdaCrimeTab.current,draw,
    click:(id='forgery')=>draw().children[0].children.find(node=>node.dataset.crimeTab===id).onclick()};
}

let tab = start(storage);
assert.equal(tab.current(),'pickpocket');
tab.click();
assert.equal(renders,1);
assert.equal(tab.current(),'forgery');
location.hash = '#/arson';
assert.equal(start(storage).current(),'forgery', 'A PDA runtime reload restores the explicit selection.');
const blocked = start({ getItem(){ throw Error('Blocked'); }, setItem(){ throw Error('Blocked'); } });
assert.equal(blocked.current(),'arson');
blocked.click();
assert.equal(blocked.current(),'forgery', 'Selection still works if session storage is unavailable.');

const defaults=read('./src/00-runtime-core.part').split('\n').find(line=>line.startsWith('alerts:{')&&line.includes('crimeUniqueDoneDay'));
const settings=runInNewContext('({'+defaults+'}).alerts',{
  settingsSource:{alerts:{forgeryHelperEnabled:false}},alertSnoozes:{},normalizePdaAlertTypes:()=>({})
});
for(const name of ['arson','cracking','disposal','scamming','pickpocket','hustling','forgery'])
  assert.equal(settings[name+'HelperEnabled'],name!=='forgery',name);

const tools=start(storage);
const toggle=tools.draw().children.find(node=>node.tagName==='label').children[0];
assert.equal(toggle.checked,false);
assert.equal(toggle['data-forgery-helper-enabled'],'');
tools.click('uniques');
assert.equal(tools.draw().children.at(-1).children.length,8);
const classify=shell.split('\n').find(line=>line.startsWith('function classifyNavigationAlert('));
for(const count of [2,1,0]){
  const allAlerts=[{id:'medicalCooldown'},...[{id:'arsonUnique'},{id:'clusterRing'}].slice(0,count)];
  const context={allAlerts,crimes:true,isPdaCrimeAlert:id=>['arsonUnique','clusterRing'].includes(id),pdaPlugins:new Map()};
  const unique=tools.draw(allAlerts).children[0].children.find(button=>button.dataset.crimeTab==='uniques');
  assert.equal(unique.children.length,count?1:0);
  if(count)assert.equal(unique.children[0].textContent,String(count));
  assert.equal(runInNewContext(classify+"\nclassifyNavigationAlert({id:'arsonUnique'})",context),'crimes');
}
