import fs from 'node:fs';
import vm from 'node:vm';
import { runtime as source, extractFunction } from './test-support/runtime.mjs';

const assert = (condition, message) => { if (!condition) throw new Error(message); };
assert(!source.includes('TRAVEL_SAFETY_SCOPE'), 'Headless travel safety must not require a feature grant.');
assert(source.includes('globalThis.SLINK_TRAVEL_SAFETY.assessTrip('), 'Round-trip calculation or 10% buffer is missing.');
assert(source.includes('button[aria-label^="Travel to "]'), 'Generic Torn Travel button matching is missing.');
assert(source.includes('data-slink-travel-dialog'), 'Travel conflict dialog is missing.');
assert(source.includes("document.addEventListener('click', handleTravelSafetyClick, true)"), 'Capture-phase travel interception is missing.');
const core=vm.createContext({});
vm.runInContext(fs.readFileSync(new URL('./src/00-travel-safety.part',import.meta.url),'utf8'),core);
const travel=core.SLINK_TRAVEL_SAFETY;
const context={travelSafetyParseDurationMs:travel.parseDurationMs,travelSafetyRoundTripMs:travel.roundTripMs,
 travelSafetyNormalizeCrime:travel.normalizeCrime, travelSafetyAssessment:(oneWayMs,crime,now)=>travel.assessTrip({oneWayMs,crime,now})};
const now=1800000000000, minute=60000;
assert(context.travelSafetyParseDurationMs('0h 27m')===27*minute,'Torn one-way datetime must parse');
assert(context.travelSafetyParseDurationMs('00:27')===27*minute,'Visible one-way clock must parse');
assert(context.travelSafetyRoundTripMs(27*minute)===Math.ceil(27*minute*2.2),'Return journey needs the 10% buffer');
const crime=context.travelSafetyNormalizeCrime({organizedcrime:{id:7,ready_at:(now+50*minute)/1000}});
assert(context.travelSafetyAssessment(27*minute,crime,now).blocked,'A late return must be warned');
assert(!context.travelSafetyAssessment(20*minute,crime,now).blocked,'A safe return must not be blocked');
assert(!context.travelSafetyAssessment(27*minute,null,now).blocked,'Unknown OC state must not block a flight');
assert(!context.travelSafetyAssessment(27*minute,{...crime,executedAt:now-1},now).blocked,'Executed OCs must not block flights');
const stalled=travel.normalizeCrime({ready_at:now+minute,slots:[{user:null}]});
assert(stalled.waiting && !travel.assessTrip({oneWayMs:27*minute,crime:stalled,now}).blocked,'Stalled OC must not block travel');
new Function(source);
console.log('PDA travel safety checks passed.');
