import {conservatorySources,conservatoryHosts,createConservatories} from './conservatories.mjs';
import {prioritySources,priorityHosts,createPrioritySchools} from './priority-schools.mjs';
import {pacificSources,pacificHosts,createPacific} from './pacific.mjs';
import {load} from 'cheerio';
import {createHash} from 'node:crypto';
import {safeUrl,endTime,dayKey} from '../dist/core.js';
import {expansionSources,expansionHosts,createExpansion} from './expansion.mjs';
import {europeanSources,europeanHosts,createEuropean} from './european.mjs';
import {americanSources,americanHosts,createAmerican} from './american.mjs';
import {createFetcher} from './http.mjs';
import {internationalSources,internationalHosts,createInternational} from './international.mjs';
import {campusSources,campusHosts,createCampus} from './campus.mjs';
import {greatLakesSources,greatLakesHosts,createGreatLakes} from './great-lakes.mjs';
import {auditedSources,auditedHosts,createAudited} from './audited.mjs';
import {wikiMineSources,wikiMineHosts,createWikiMine} from './wiki-mine.mjs';
export const DAY=86400000;
// Keep enough recent data for today's listings in every viewer's time zone,
// including 25-hour DST days. The browser applies the exact local-midnight cutoff.
export const keepForDisplay=(event,now)=>endTime(event)>now||Date.parse(event.start)>=+now-2*DAY;
export const clean=value=>load(`<body>${value||''}</body>`)('body').text().replace(/\s+/g,' ').trim();
export const sources=[
 ...prioritySources,
 ...pacificSources,
 ...conservatorySources,
 ...auditedSources,
 ...greatLakesSources,
 ...campusSources,
 ...internationalSources,
 ...americanSources,
 ...europeanSources,
 ...expansionSources,
 ...wikiMineSources,
 {id:'curtis',name:'Curtis Institute of Music',url:'https://www.curtis.edu/curtis-performances/watch-listen/',timezone:'America/New_York'},
 {id:'cim',name:'Cleveland Institute of Music',url:'https://www.cim.edu/concerts-events',timezone:'America/New_York'},
 {id:'eastman',name:'Eastman School of Music',url:'https://www.esm.rochester.edu/live/',timezone:'America/New_York'},
 {id:'colburn',name:'Colburn School',url:'https://colburnschool.edu/livestream/',timezone:'America/Los_Angeles'},
 {id:'msm',name:'Manhattan School of Music',url:'https://www.msmnyc.edu/livestream/',timezone:'America/New_York'},
 {id:'northwestern',name:'Northwestern Bienen School of Music',url:'https://www.music.northwestern.edu/live',timezone:'America/Chicago'},
 {id:'rice',name:'Rice Shepherd School of Music',url:'https://music.rice.edu/events',timezone:'America/Chicago'},
 {id:'sfcm',name:'San Francisco Conservatory of Music',url:'https://www.sfcm.edu/experience/performance-calendar',timezone:'America/Los_Angeles'},
 {id:'weimar',name:'Franz Liszt University of Music Weimar',url:'https://www.hfm-weimar.de/en/visiting/events/calendar',timezone:'Europe/Berlin'},
 {id:'lawrence',name:'Lawrence University Conservatory of Music',url:'https://www.lawrence.edu/academics/ensembles-performances/performances/webcasts/',timezone:'America/Chicago'},
 {id:'boston',name:'Boston Conservatory at Berklee',url:'https://bostonconservatory.berklee.edu/events',timezone:'America/New_York'},
 {id:'oberlin',name:'Oberlin Conservatory of Music',url:'https://www.oberlin.edu/conservatory/on-stage/live-webcasts',timezone:'America/New_York'},
 {id:'liechtenstein',name:'Music Academy in Liechtenstein',url:'https://www.kulmag.live/de/Partner/2/musikakademie-in-liechtenstein',timezone:'Europe/Vaduz'}
];
// Adapters may exist without being scheduled (host blocks, flaky runners, etc.).
export const candidateSources=[];
export function zonedTime(local,zone){
 const m=local?.trim().match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/);
 if(!m)throw new Error(`Missing or ambiguous date: ${local}`);
 const parts=m.slice(1).map(Number);parts[5] ||= 0;
 const target=Date.UTC(parts[0],parts[1]-1,...parts.slice(2));
 const formatter=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 const asWall=ms=>{const p=Object.fromEntries(formatter.formatToParts(ms).map(p=>[p.type,p.value]));return Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second);};
 let guess=target;for(let i=0;i<3;i++)guess+=target-asWall(guess);
 if(asWall(guess)!==target || asWall(guess-DAY/24)===target || asWall(guess+DAY/24)===target)throw new Error(`Nonexistent or ambiguous local time: ${local}`);
 // Also rejects dates that Date.UTC would silently normalize.
 const normalized=new Date(target).toISOString().slice(0,19);
 if(normalized!==`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]||'00'}`)throw new Error('Invalid calendar date');
 return new Date(guess).toISOString();
}
export function clock24(value){const m=value.toLowerCase().replaceAll('.','').match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);if(!m||+m[1]<1||+m[1]>12||+(m[2]||0)>59)throw new Error('Unrecognized clock time');return `${String(+m[1]%12+(m[3]==='pm'?12:0)).padStart(2,'0')}:${m[2]||'00'}:00`;}
export function kind(title){if(/jazz/i.test(title))return 'Jazz';if(/orchestra|philharmonia|sinfonietta|symphony/i.test(title))return 'Orchestra';if(/quartet|\bchamber\b|trio|virtuosi/i.test(title))return 'Chamber';if(/opera|chorale|choir|chorus/i.test(title))return 'Voice & choral';if(/master\s?class|symposium/i.test(title))return 'Masterclass';if(/recital|faculty artist series/i.test(title))return 'Recital';return 'Concert';}
export function normalize(raw,source,now){
 const event={...raw,source:source.id,institution:source.name,timezone:source.timezone,title:clean(raw.title).replace(/^SOLD OUT:?\s*/i,''),program:clean(raw.program).slice(0,300),type:raw.type||kind(raw.title),free:true,replay:'unknown',last_verified_at:now.toISOString(),stale:false};
 event.id=raw.id||`${source.id}-${createHash('sha256').update(raw.event_url+'|'+raw.start.slice(0,10)).digest('hex').slice(0,16)}`;
 if(!/^[a-z0-9_-]{1,100}$/i.test(event.id)||!event.title||event.title.length>300)throw new Error('Invalid title or identifier');
 for(const key of ['event_url','stream_url']){event[key]=safeUrl(event[key]);if(!event[key])throw new Error(`Unsafe ${key}`);}
 if(!Number.isFinite(Date.parse(event.start))||!/(Z|[+-]\d\d:\d\d)$/.test(event.start))throw new Error('Start must include a time zone');
 if(event.end && (!Number.isFinite(Date.parse(event.end))||new Date(event.end)<=new Date(event.start)))throw new Error('Invalid end time');
 return event;
}
const allowedHosts=new Set([...campusHosts,...internationalHosts,...americanHosts,...expansionHosts,...europeanHosts,...wikiMineHosts,'www.curtis.edu','www.cim.edu','www.esm.rochester.edu','colburnschool.edu','www.colburnschool.edu','www.msmnyc.edu','www.music.northwestern.edu','music.northwestern.edu','music.rice.edu','www.sfcm.edu','sfcm.edu','www.hfm-weimar.de','hfm-weimar.de','www.kulmag.live','kulmag.live','www.lawrence.edu','bostonconservatory.berklee.edu','calendar.oberlin.edu','www.oberlin.edu']);
for(const host of greatLakesHosts)allowedHosts.add(host);
for(const host of auditedHosts)allowedHosts.add(host);
for(const host of conservatoryHosts)allowedHosts.add(host);
for(const host of priorityHosts)allowedHosts.add(host);
for(const host of pacificHosts)allowedHosts.add(host);
export function makeFetcher(requestLimit){return createFetcher({allowedHosts,pacedHosts:allowedHosts,requestLimit});}
export function curtisCandidates(payload,now){
 if(payload.success!==true||!Array.isArray(payload.data))throw new Error('Curtis feed format changed');
 return payload.data.filter(e=>e.date>=new Date(+now-DAY).toISOString().slice(0,10)&&e.date<=new Date(+now+45*DAY).toISOString().slice(0,10)&&e.categories?.includes('broadcast')&&e.categories?.includes('free')&&!/cancelled|canceled|postponed/i.test(e.title));
}
async function curtis(get,now){
 const entries=curtisCandidates(await get('https://www.curtis.edu/wp-json/curtis/v1/events',true),now),events=[];
 for(const item of entries){
  const url=new URL(item.url,'https://www.curtis.edu').href,$=load(await get(url));
  if(!$('.module__title').length)throw new Error('Curtis event layout changed');
  if(/cancelled|canceled|postponed/i.test($('.module__title').text()))continue;
  const program=$('.module__table tr').toArray().map(row=>{const composer=clean($(row).find('th').text());return composer?composer+' — '+clean($(row).find('td > span').first().text()):'';}).filter(Boolean).join('; ');
  const direct=$('main a').toArray().find(a=>/watch|livestream/i.test($(a).text())&&/youtube\.com\/watch|vimeo\.com\/\d/.test($(a).attr('href')||''));
  events.push({id:`curtis-${item.id}`,title:item.title,type:item.categories.includes('student-recital')?'Recital':kind(item.title),start:zonedTime(item.datetime,'America/New_York'),end:null,program,event_url:url,stream_url:direct?$(direct).attr('href'):'https://www.youtube.com/c/curtisinstitute',watch_kind:direct?'direct':'channel',evidence_url:url,evidence:'Official event is categorized Broadcast and Free.'});
 }
 return events;
}
const cancelled=text=>/\bcancelled\b|\bcanceled\b|\bpostponed\b/i.test(text);
export function parseCim(html,url){
 const $=load(html),area=$('article.article-detail');if(!area.length||!area.find('.atc_date_start').length)throw new Error('CIM event layout changed');
 const title=clean(area.find('h1').text());if(cancelled(title))return null;
 const stream=area.find('.livestream a[href]').first().attr('href');if(!stream)return null;
 const zone=clean(area.find('.atc_timezone').text());if(zone!=='America/New_York')throw new Error('Unexpected CIM time zone');
 const repertoire=area.find('h3').filter((i,x)=>/repertoire/i.test($(x).text())).next('ul').find('li').toArray().map(x=>clean($(x).text())).join('; ');
 return {title,start:zonedTime(clean(area.find('.atc_date_start').text()),zone),end:zonedTime(clean(area.find('.atc_date_end').text()),zone),program:repertoire,event_url:url,stream_url:stream,watch_kind:'direct',evidence_url:url,evidence:'Official event page provides a public Watch the performance live link.'};
}
async function cim(get,now){
 // Listing teasers omit stream destinations. Walk dated pages within bounded limits;
 // absence of a player on one page says nothing about subsequent pages.
 let next='https://www.cim.edu/concerts-events',page=0;const seen=new Set(),events=[];
 while(next){
  if(++page>10)throw new Error('CIM pagination exceeded safety limit');
  const $=load(await get(next)),cards=$('.event-teaser');
  if(!cards.length&&!/no events/i.test($('main').text()))throw new Error('CIM calendar layout changed');
  let allBeyond=cards.length>0;
  for(const card of cards.toArray()){
   if(cancelled($(card).find('.event-teaser-title').text()))continue;
   const href=$(card).find('.event-teaser-title a').attr('href');if(!href)throw new Error('CIM event link missing');
   const url=new URL(href,next).href;if(seen.has(url))continue;seen.add(url);
   if(seen.size>80)throw new Error('CIM detail-page budget exceeded');
   const html=await get(url),$detail=load(html);
   const event=parseCim(html,url);
   const rawStart=clean($detail('.atc_date_start').text());
   if(zonedTime(rawStart,'America/New_York')<new Date(+now+45*DAY).toISOString())allBeyond=false;
   if(event)events.push(event);
  }
  // A page without streams does not rule out broadcasts on later pages.
  const href=$('a[rel="next"]').attr('href');next=href&&!allBeyond?new URL(href,next).href:null;
 }
 return events;
}
const months=['January','February','March','April','May','June','July','August','September','October','November','December'];
export function namedDate(text,year){const m=text.match(/(January|February|March|April|May|June|July|August|September|October|November|December)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?/);if(!m)throw new Error('Unrecognized date');return `${m[3]||year}-${String(months.indexOf(m[1])+1).padStart(2,'0')}-${m[2].padStart(2,'0')}`;}
export function parseEastman(html,now){
 const $=load(html),items=$('.streamed-events li');if(!$('.streamed-events').length)throw new Error('Eastman livestream list missing');
 return items.toArray().map(li=>{
  const item=$(li),dateText=clean(item.find('strong').text()),body=clean(item.text());
  const candidates=[now.getUTCFullYear()-1,now.getUTCFullYear(),now.getUTCFullYear()+1].map(year=>namedDate(dateText,year));
  const date=candidates.find(date=>{const d=new Date(date+'T12:00:00Z');return Math.abs(+d-now)<180*DAY && dateText.startsWith(new Intl.DateTimeFormat('en-US',{weekday:'long',timeZone:'UTC'}).format(d));});
  if(!date)throw new Error('Eastman date year could not be resolved safely');
  const title=clean(item.find('.event-link').text()),url=item.find('.event-link').attr('href'),stream=item.find('.streamed-event').attr('href');
  if(!title||!url||!stream)throw new Error('Eastman event is incomplete');
  return {title,start:zonedTime(date+'T'+clock24(body.split('@')[1]||''),'America/New_York'),end:null,program:'',event_url:new URL(url,'https://www.esm.rochester.edu').href,stream_url:new URL(stream,'https://www.esm.rochester.edu').href,watch_kind:'venue',evidence_url:'https://www.esm.rochester.edu/live/',evidence:'Included in the official upcoming live streamed events list.'};
 });
}
export function parseColburn(html){
 const $=load(html),items=$('h3.event__title');if(!items.length)throw new Error('Colburn livestream list missing');
 return items.toArray().map(h=>{const heading=$(h),body=clean(heading.next('.em__event__date').text()),title=clean(heading.text()),url=heading.find('a').attr('href');
  if(!/\b20\d\d\b/.test(body))throw new Error('Colburn year missing');
  return {title,start:zonedTime(namedDate(body)+'T'+clock24(body),'America/Los_Angeles'),end:null,program:'',event_url:url,stream_url:'https://colburnschool.edu/livestream/',watch_kind:'venue',evidence_url:'https://colburnschool.edu/livestream/',evidence:'Included on the official livestream page.'};
 });
}
export function parseMsm(html){
 const $=load(html),section=$('.livestream-section[data-list="upcoming"]'),heading=$('.browseCollection_list > h3').filter((i,h)=>clean($(h).text())==='Upcoming Events').first();
 if(!section.length&&!heading.length)throw new Error('MSM upcoming livestream list missing');
 const items=section.length?section.find('.livestream-grid > .livestream-item'):heading.nextUntil('h3','.newsBlock');
 if(section.length&&(!section.find('.livestream-grid').length||(!items.length&&!/no upcoming events/i.test(section.text()))))throw new Error('MSM upcoming livestream layout changed');
 return items.toArray().map(block=>{
  const item=$(block),title=clean(item.find('h2').html()?.replace(/<br\s*\/?>/gi,' — ')),date=clean(item.find('date').text()),time=clean(item.find('time').text()),url=item.find('a.livestream-item-link,h2 a').first().attr('href');
  if(!/\b20\d\d\b/.test(date)||!title||!url)throw new Error('MSM event fields missing');
  // The site prints EST year-round; its published New York wall clock is authoritative.
  return {title,start:zonedTime(namedDate(date)+'T'+clock24(time),'America/New_York'),end:null,program:'',event_url:url,stream_url:url,watch_kind:'direct',evidence_url:'https://www.msmnyc.edu/livestream/',evidence:'Listed as an upcoming event on the official livestream index.'};
 }).filter(e=>!/cancelled|canceled|postponed/i.test(e.title));
}
function streamLink(href,base){return href&&href.trim()&&!href.trim().startsWith('#')?safeUrl(new URL(href,base).href):null;}
export function parseNorthwestern(html){
 const $=load(html),area=$('#upcoming-events-slider');
 if(!area.length)throw new Error('Northwestern livestream list missing');
 const cards=area.find('.event-slide');
 if(!cards.length&&!/no (upcoming |scheduled )?(events|performances)/i.test(area.text()))throw new Error('Northwestern livestream layout changed');
 return cards.toArray().flatMap(card=>{
  const item=$(card),title=clean(item.find('.event-title').text());
  if(cancelled(title))return [];
  const stream=streamLink(item.find('.event-btns a').filter((i,a)=>/^Watch Live$/i.test(clean($(a).text()))).first().attr('href'),'https://www.music.northwestern.edu');
  if(!stream)return [];
  const date=clean(item.find('.date').text()),href=item.find('.event-title').attr('href');
  if(!title||!href||!/\b20\d\d\b/.test(date)||!/(CDT|CST)\b/.test(date))throw new Error('Northwestern event fields missing');
  const url=new URL(href,'https://www.music.northwestern.edu').href;
  return [{title,start:zonedTime(namedDate(date)+'T'+clock24(date),'America/Chicago'),end:null,program:'',event_url:url,stream_url:stream,watch_kind:'venue',evidence_url:'https://www.music.northwestern.edu/live',evidence:'Official livestream schedule provides a Watch Live venue link.'}];
 });
}
export function riceStart(html){
 const $=load(html),area=$('.event-sidebar').first(),date=clean(area.find('.event-date').text());
 const m=date.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{1,2}),?\s+(\d{4})\b/);
 if(!m)throw new Error('Rice event date missing');
 const month=months.findIndex(value=>value.startsWith(m[1]))+1;
 // Rice's datetime attributes label local wall times +00:00. Use the printed date and Central clock.
 return zonedTime(`${m[3]}-${String(month).padStart(2,'0')}-${m[2].padStart(2,'0')}T${clock24(clean(area.find('.event-time').text()))}`,'America/Chicago');
}
export function parseRice(html,url){
 const $=load(html),area=$('.event-sidebar').first(),heading=$('#block-views-block-event-info-date');
 if(!area.length||!heading.find('h1').length)throw new Error('Rice event layout changed');
 const title=clean(heading.find('h1').text());
 if(cancelled(title+' '+$('.event-status').text()))return null;
 const stream=streamLink(area.find('.livestream-info a.stream-link').attr('href'),url);
 if(!stream)return null;
 if(!/\bC[DS]?T\b/.test(area.find('.stream-time').text()))throw new Error('Rice stream time zone missing');
 const type=clean(heading.find('.event-type').text());
 return {title,type:kind(type+' '+title),start:riceStart(html),end:null,program:clean($('.field--name-field-repertoire .field__item').html()?.replace(/<br\s*\/?>/gi,'; ')),event_url:url,stream_url:stream,watch_kind:new URL(stream).hostname==='music.rice.edu'?'venue':'direct',evidence_url:url,evidence:'Official event page provides a View Livestream link and Central Time.'};
}
function riceListingDate(item,now){
 // Listing day headings ("Tue, Sep 29") omit the year; pick the nearest candidate within ±180 days.
 const heading=clean(item.closest('.divider').find('h3').first().text());
 const m=heading.match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{1,2})\b/i);
 if(!m)return null;
 const month=months.findIndex(v=>v.toLowerCase().startsWith(m[1].slice(0,3).toLowerCase()))+1;
 if(!month)return null;
 const day=m[2].padStart(2,'0'),y=now.getUTCFullYear();
 return [y-1,y,y+1].map(year=>`${year}-${String(month).padStart(2,'0')}-${day}`)
  .sort((a,b)=>Math.abs(Date.parse(a+'T12:00:00Z')-+now)-Math.abs(Date.parse(b+'T12:00:00Z')-+now))[0];
}
async function rice(get,now){
 // P0 scrape budget: prefer listing dates + stream-icon filter; skip detail fetches past the horizon.
 const first=dayKey(new Date(+now-DAY),'America/Chicago'),last=dayKey(new Date(+now+45*DAY),'America/Chicago');
 let next='https://music.rice.edu/events',page=0;const seen=new Set(),pages=new Set(),events=[];
 while(next){
  if(++page>20||pages.has(next))throw new Error('Rice pagination exceeded safety limit');pages.add(next);
  const $=load(await get(next)),area=$('.view-calendar-example.view-display-id-listing'),cards=area.find('.event-wrapper-link');
  if(!area.length||(!cards.length&&!area.find('.view-empty').length))throw new Error('Rice calendar layout changed');
  const broadcasts=cards.filter((i,card)=>$(card).find('.stream-icon').length&&!cancelled($(card).find('.event-title,.event-status').text()));
  let allBeyond=broadcasts.length>0;
  for(const card of broadcasts.toArray()){
   const item=$(card);if(cancelled(item.find('.event-title,.event-status').text()))continue;
   const href=item.attr('href');if(!href)throw new Error('Rice event link missing');
   const url=new URL(href,next).href;
   // /content/ links describe festivals or several performances, not one dated concert.
   if(new URL(url).pathname.startsWith('/content/')){allBeyond=false;continue;}
   if(seen.has(url))throw new Error('Rice calendar repeated an event across pages');seen.add(url);
   const listed=riceListingDate(item,now);
   if(listed){
    if(listed>last)continue;
    if(listed<first){allBeyond=false;continue;}
    allBeyond=false;
   }
   if(seen.size>100)throw new Error('Rice detail-page budget exceeded');
   // Only inspect marked broadcasts; other cards can point to undated, multi-performance landing pages.
   const html=await get(url),start=riceStart(html);
   if(Date.parse(start)<+now+45*DAY)allBeyond=false;
   if(dayKey(new Date(start),'America/Chicago')<first)continue;
   if(Date.parse(start)>=+now+45*DAY)continue;
   const event=parseRice(html,url);if(event)events.push(event);
  }
  const href=area.find('a[rel="next"]').attr('href');next=href&&!allBeyond?new URL(href,next).href:null;
 }
 return events;
}
export function parseSfcm(html,url){
 const $=load(html),area=$('article.event').first(),title=clean(area.find('h1').text());
 if(!area.length||!title)throw new Error('SFCM event layout changed');
 if(cancelled(title))return null;
 const stream=streamLink(area.find('.event-cta-live-stream').first().attr('href'),url);if(!stream)return null;
 // Some SFCM "Livestream" buttons lead to a partner's ticket-sales page. Admit public video links only.
 if(!['vimeo.com','www.vimeo.com','youtube.com','www.youtube.com','youtu.be'].includes(new URL(stream).hostname))return null;
 const date=clean(area.find('.event__info time').first().text());
 if(!/\b20\d\d\b/.test(date))throw new Error('SFCM event date missing');
 const start=zonedTime(namedDate(date)+'T'+clock24(date),'America/Los_Angeles');
 const calendarHref=area.find('.add-cal-event [data-addtocal-type="google"] a').attr('href');
 if(!calendarHref)throw new Error('SFCM calendar metadata missing');
 const params=new URL(calendarHref).searchParams,dates=params.get('dates')?.split('/');
 if(params.get('ctz')!=='America/Los_Angeles'||dates?.length!==2||dates.some(d=>!/^\d{8}T\d{6}$/.test(d)))throw new Error('SFCM calendar metadata changed');
 const convert=value=>zonedTime(value.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})$/,'$1-$2-$3T$4:$5:$6'),'America/Los_Angeles');
 if(convert(dates[0])!==start)throw new Error('SFCM displayed date disagrees with calendar');
 const body=area.find('.field--name-body'),programHeading=body.find('h2,h3,h4').filter((i,e)=>/^Program$/i.test(clean($(e).text()))).first();
 const program=programHeading.nextUntil('h2,h3,h4,h5,h6','p').toArray().map(p=>clean($(p).text())).filter(Boolean).join('; ');
 return {title,type:kind(area.find('.entity-categories').first().text()+' '+title),start,end:convert(dates[1]),program,event_url:url,stream_url:stream,watch_kind:'direct',evidence_url:url,evidence:'Public event page provides a video livestream link and calendar dates.'};
}
async function sfcm(get,now){
 const first=dayKey(new Date(+now-DAY),'America/Los_Angeles'),last=dayKey(new Date(+now+45*DAY),'America/Los_Angeles'),events=[],seen=new Set();
 const month=new Date(first.slice(0,7)+'-01T12:00:00Z');
 while(month.toISOString().slice(0,7)<=last.slice(0,7)){
  const index=`https://www.sfcm.edu/experience/performance-calendar?calendar_event_month=${String(month.getUTCMonth()+1).padStart(2,'0')}&calendar_event_year=${month.getUTCFullYear()}`;
  const $=load(await get(index)),area=$('.view-sfcm-calendar'),links=area.find('.performance-title a');
  if(!area.length||(!links.length&&!area.find('.view-empty').length))throw new Error('SFCM calendar layout changed');
  for(const link of links.toArray()){
   const href=$(link).attr('href');if(!href)throw new Error('SFCM event link missing');
   const url=new URL(href,index).href;if(seen.has(url))continue;seen.add(url);
   const row=$(link).closest('.performance-row'),day=clean(row.find('.compact-listing__date-date').first().text()),monthName=clean(row.find('.compact-listing__date-month').first().text());
   if(!/^\d{1,2}$/.test(day)||monthName!==months[month.getUTCMonth()].slice(0,3))throw new Error('SFCM calendar row date missing');
   const date=`${month.toISOString().slice(0,7)}-${day.padStart(2,'0')}`;if(date<first||date>last||cancelled($(link).text()))continue;
   // P0: listing rows omit livestream CTAs; bound detail fetches until a filtered feed exists.
   if(seen.size>80)throw new Error('SFCM detail-page budget exceeded');
   const event=parseSfcm(await get(url),url);if(event)events.push(event);

  }
  month.setUTCMonth(month.getUTCMonth()+1);
 }
 return events;
}
const occurrenceId=(source,url,start,title='')=>`${source}-${createHash('sha256').update([url,start,title].join('|')).digest('hex').slice(0,16)}`;
const lawrenceIndex='https://www.lawrence.edu/academics/ensembles-performances/performances/webcasts/';
export function parseLawrence(html){
 const $=load(html),headings=$('h2').filter((i,h)=>/Term\s+20\d\d\s+Events/i.test($(h).text())),events=[];
 if(!headings.length)throw new Error('Lawrence term schedule missing');
 const watch=$('a[href]').filter((i,a)=>/Watch a live webcast/i.test($(a).text())).first();
 const stream=streamLink(watch.attr('href'),lawrenceIndex);
 if(!stream||!['vimeo.com','www.vimeo.com'].includes(new URL(stream).hostname))throw new Error('Lawrence webcast link missing');
 for(const heading of headings.toArray()){
  const year=clean($(heading).text()).match(/\b(20\d\d)\b/)[1];
  for(const p of $(heading).nextUntil('h2','p').toArray()){
   const item=$(p).clone();item.find('s,del').remove();
   for(const chunk of (item.html()||'').split(/(?:<br\s*\/?>\s*){2,}/i)){
    const block=load(chunk),date=clean(block('strong').first().text());if(!date)continue;
    // Parse each double-break-delimited entry independently so one cancellation cannot erase the term.
    const titleBlock=load(chunk);titleBlock('strong').first().remove();const name=clean(titleBlock('body').html());
    if(cancelled(name+' '+date)||!name)continue;
    if(!/\bC[DS]T\b/.test(date))throw new Error('Lawrence time zone missing');
    const localDate=namedDate(date,year),weekday=new Intl.DateTimeFormat('en-US',{weekday:'long',timeZone:'UTC'}).format(new Date(localDate+'T12:00:00Z'));
    if(!date.startsWith(weekday))throw new Error('Lawrence weekday disagrees with term year');
    const start=zonedTime(localDate+'T'+clock24(date),'America/Chicago');
    events.push({id:occurrenceId('lawrence',lawrenceIndex,start,name),title:name,start,end:null,program:'',event_url:lawrenceIndex,stream_url:stream,watch_kind:'channel',evidence_url:lawrenceIndex,evidence:'Listed in the official term webcast schedule; canceled and struck-through entries excluded.'});
   }
  }
 }
 return events;
}
function schemaEvents($){
 return $('script[type="application/ld+json"]').toArray().flatMap(s=>{
  const data=JSON.parse($(s).text());return (Array.isArray(data)?data:data['@graph']||[data]).filter(e=>[e['@type']].flat().includes('Event'));
 });
}
function easternStart(value){
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/.test(value||''))throw new Error('Eastern event start is missing an explicit offset');
 const start=zonedTime(value.slice(0,19),'America/New_York');
 if(Date.parse(start)!==Date.parse(value))throw new Error('Event offset disagrees with New York time');
 return start;
}
const bostonIndex='https://bostonconservatory.berklee.edu/events';
export function parseBoston(html,url){
 const $=load(html),area=$('article.node--type-event'),title=clean(area.find('h1').text());
 if(!area.length||!title)throw new Error('Boston event layout changed');
 if(cancelled(title+' '+area.find('.field--name-field-event-instance-status').text()))return null;
 if(!area.find('.field--name-field-event-types .field__item').toArray().some(e=>clean($(e).text())==='Music'))return null;
 const stream=streamLink(area.find('[id*="-field-event-live-stream-link-"] a').first().attr('href'),url);
 if(!stream||new URL(stream).hostname!=='bostonconservatory.berklee.edu')return null;
 const records=schemaEvents($),times=area.find('.field--name-field-event-instance-date time');
 // Multi-performance pages can stream only one date. Omit them until date-specific evidence is available.
 if(records.length!==1||times.length!==1)return null;
 const record=records[0];if(/Cancelled|Canceled|Postponed/i.test(record.eventStatus||''))return null;
 if(record.isAccessibleForFree!==true)return null;
 const virtual=[record.location].flat().find(l=>l?.['@type']==='VirtualLocation');
 if(!virtual||streamLink(virtual.url,url)!==stream)return null;
 const start=easternStart(record.startDate);
 if(start!==easternStart(times.attr('datetime')))throw new Error('Boston displayed date disagrees with event metadata');
 const body=clean(area.find('.field--name-body').text());
 if(/(?:not|no longer)\s+(?:be\s+)?(?:livestreamed|streamed)|no\s+livestream/i.test(body))return null;
 return {id:occurrenceId('boston',url,start),title,start,end:null,program:record.description||'',event_url:url,stream_url:stream,watch_kind:'venue',evidence_url:url,evidence:'Official free Music event has a Watch link matching its virtual-location metadata and a single dated performance.'};
}
async function boston(get,now){
 // P0 scrape budget: teasers rarely expose Watch links; bound pagination and detail fetches.
 let next=bostonIndex;const pages=new Set(),seen=new Set(),events=[];
 while(next){
  if(pages.size>=6||pages.has(next))throw new Error('Boston pagination exceeded safety limit');pages.add(next);
  const $=load(await get(next)),area=$('.view-events.view-display-id-page'),cards=area.find('.views-row .event.teaser');
  if(!area.length||(!cards.length&&!area.find('.view-empty').length))throw new Error('Boston calendar layout changed');
  let allBeyond=cards.length>0;
  for(const card of cards.toArray()){
   const item=$(card),times=item.find('.field--name-field-event-instance-date time').toArray().map(t=>Date.parse(easternStart($(t).attr('datetime'))));
   if(!times.length)throw new Error('Boston calendar date missing');
   if(times.some(t=>t<+now+45*DAY))allBeyond=false;
   if(!times.some(t=>t>=+now-DAY&&t<+now+45*DAY)||cancelled(item.find('.title,.field--name-field-event-instance-status').text()))continue;
   const url=streamLink(item.find('.title a').attr('href'),bostonIndex);
   if(!url||new URL(url).hostname!=='bostonconservatory.berklee.edu')throw new Error('Boston event URL changed');
   if(seen.has(url))continue;seen.add(url);if(seen.size>80)throw new Error('Boston event budget exceeded');
   const event=parseBoston(await get(url),url);if(event)events.push(event);
  }
  const href=area.find('a[rel="next"]').attr('href');next=href&&!allBeyond?new URL(href,next).href:null;
 }
 return events;
}
const oberlinIndex='https://calendar.oberlin.edu/search/events?event_types%5B%5D=19263%2C17936&search=webcast';
export function parseOberlin(html,url){
 const $=load(html),area=$('.em-about_description'),records=schemaEvents($).filter(e=>e.url===url);
 if(!area.length||records.length!==1)throw new Error('Oberlin event layout changed');
 const record=records[0];if(cancelled(record.name+' '+(record.eventStatus||''))||/EventCancelled|EventPostponed/i.test(record.eventStatus||''))return null;
 const link=area.find('a[href]').filter((i,a)=>/^Watch the webcast$/i.test(clean($(a).text()))).first();
 if(!link.length||/\bnot\b|\bno longer\b/i.test(link.closest('p').text()))return null;
 const stream=streamLink(link.attr('href'),url);
 if(!stream||new URL(stream).hostname!=='www.oberlin.edu'||!new URL(stream).pathname.startsWith('/livestream/'))return null;
 const start=easternStart(record.startDate);
 return {id:occurrenceId('oberlin',url,start),title:record.name,start,end:null,program:(record.description||'').split(/Program:\s*/i)[1]?.split(/-----|View the .* program/)[0]||'',event_url:url,stream_url:stream,watch_kind:'venue',evidence_url:url,evidence:'Official event provides an affirmative Watch the webcast link to an Oberlin venue player. Date-only end metadata is not treated as an end time.'};
}
async function oberlin(get,now){
 let next=oberlinIndex;const pages=new Set(),seen=new Set(),events=[];
 while(next){
  if(pages.size>=15||pages.has(next))throw new Error('Oberlin pagination exceeded safety limit');pages.add(next);
  const $=load(await get(next)),records=schemaEvents($);
  if(!$('.em-search-pagination').length&&!/no (events|results)/i.test($('main').text()))throw new Error('Oberlin search layout changed');
  for(const record of records){
   const start=Date.parse(easternStart(record.startDate));if(start<+now-DAY||start>=+now+45*DAY)continue;
   const url=streamLink(record.url,next);if(!url||new URL(url).hostname!=='calendar.oberlin.edu'||!new URL(url).pathname.startsWith('/event/'))throw new Error('Oberlin event URL changed');
   if(seen.has(url))continue;seen.add(url);if(seen.size>80)throw new Error('Oberlin event budget exceeded');
   const event=parseOberlin(await get(url),url);if(event)events.push(event);
  }
  // Search is relevance-ordered: do not stop at an old event or one beyond the horizon.
  const href=$('.em-search-pagination a').filter((i,a)=>$(a).find('.em-pagination-right-arrow').length||/next page/i.test($(a).text()+' '+($(a).attr('aria-label')||''))).first().attr('href');
  next=href?new URL(href,next).href:null;
 }
 return events;
}
const cancelledEuropean=text=>cancelled(text)||/\babgesagt\b|\bentfällt\b|\bverschoben\b/i.test(text);
function europeanDate(text){
 const m=text.match(/\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/);
 if(!m)throw new Error('European event date missing');
 return `${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;
}
function europeanClock(text){const m=text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);if(!m)throw new Error('European event time missing');return `${m[1].padStart(2,'0')}:${m[2]}:00`;}
const liechtensteinIndex='https://www.kulmag.live/de/Partner/2/musikakademie-in-liechtenstein';
export function liechtensteinCandidates(html){
 const $=load(html),area=$('#body_konzerte_divKonzerte');
 if(!area.length||clean(area.find('#body_konzerte_hTitle').text())!=='Live-Streams')throw new Error('Liechtenstein livestream section missing');
 const cards=area.find('a[id*="_repKonzerte_aLink_"]');
 const germanMonths=['Januar','Februar','März','April','Mai','Juni','Juli','August','September','Oktober','November','Dezember'];
 return cards.toArray().flatMap(card=>{
  const item=$(card),title=clean(item.find('.titel').text()).replaceAll('\u00ad','');
  if(cancelledEuropean(title)||clean(item.find('[id*="_spanFree_"]').text())!=='Gratis')return [];
  const date=clean(item.find('.datum').text()),m=date.match(/^(\d{1,2})\.\s*([A-Za-zÄä]+)\s+(\d{4})/),month=m&&germanMonths.indexOf(m[2])+1;
  if(!title||!month)throw new Error('Liechtenstein event fields missing');
  const url=streamLink(item.attr('href'),liechtensteinIndex);
  if(!url||!['kulmag.live','www.kulmag.live'].includes(new URL(url).hostname)||!/^\/de\/Konzerte\/\d+\//.test(new URL(url).pathname))throw new Error('Liechtenstein event URL changed');
  return [{title,url,start:zonedTime(`${m[3]}-${String(month).padStart(2,'0')}-${m[1].padStart(2,'0')}T${europeanClock(date)}`,'Europe/Vaduz')}];
 });
}
export function parseLiechtenstein(html,candidate){
 const $=load(html),title=clean($('#body_divTitel').text()).replaceAll('\u00ad','');
 if(!title||!$('#body_divKonzert').length)throw new Error('Liechtenstein event layout changed');
 if(cancelledEuropean(title))return null;
 // Verify the event belongs to the academy; other Kulmag partners have separate schedules.
 const partner=$('#body_aPartner').attr('href');
 if(!partner||!/^\/de\/partner\/2\//i.test(new URL(partner,candidate.url).pathname))throw new Error('Liechtenstein event partner changed');
 const date=clean($('#body_divZeit').text());
 const start=zonedTime(europeanDate(date)+'T'+europeanClock(date),'Europe/Vaduz');
 if(start!==candidate.start||title!==candidate.title)throw new Error('Liechtenstein schedule disagrees with event details');
 const program=$('#body_divKapitel h3,#body_divKapitel h4').toArray().map(e=>clean($(e).text())).filter(t=>t!=='Programm').join('; ');
 return {id:`liechtenstein-${new URL(candidate.url).pathname.split('/')[3]}`,title,type:/quintett|quartett|trio/i.test(title)?'Chamber':kind(title),start,end:null,program,event_url:candidate.url,stream_url:candidate.url,watch_kind:'direct',evidence_url:liechtensteinIndex,evidence:'Listed in the academy’s official broadcast partner’s Live-Streams section and explicitly marked Gratis (free); date checked against event details.'};
}
async function liechtenstein(get,now){
 const candidates=liechtensteinCandidates(await get(liechtensteinIndex)).filter(c=>Date.parse(c.start)>=+now-DAY&&Date.parse(c.start)<+now+45*DAY),events=[];
 if(candidates.length>60)throw new Error('Liechtenstein event budget exceeded');
 for(const candidate of candidates){const event=parseLiechtenstein(await get(candidate.url),candidate);if(event)events.push(event);}
 return events;
}
const weimarIndex='https://www.hfm-weimar.de/en/visiting/events/calendar';
export function parseWeimar(html,url){
 const $=load(html),area=$('.eventlist.event-id'),title=clean(area.find('.joVeranstaltungsTeaserHeadline').text());
 if(!area.length||!title)throw new Error('Weimar event layout changed');
 if(cancelledEuropean(title+' '+area.find('.description').text()))return null;
 // Only explicit broadcast announcements qualify; ordinary free concerts are excluded.
 const broadcast=area.find('p').filter((i,p)=>/\b(?:auch\s+)?im\s+livestream\b/i.test(clean($(p).text()))&&!/\bkein\w*\b|\bnicht\b/i.test(clean($(p).text()))).first();
 const href=broadcast.find('a[href]').first().attr('href');if(!href)return null;
 const declared=new URL(href,url);if(!['hfm-weimar.de','www.hfm-weimar.de','youtube.com','www.youtube.com','youtu.be'].includes(declared.hostname))return null;
 // Official announcements direct viewers to the homepage, which hosts the player when live.
 if(declared.protocol==='http:')declared.protocol='https:';
 const stream=safeUrl(declared.href);if(!stream)return null;
 const start=zonedTime(europeanDate(clean(area.find('.day').text()))+'T'+europeanClock(clean(area.find('.time').text())),'Europe/Berlin');
 const paragraphs=area.find('.joVeranstaltungsTeaserinnenabstand p').toArray(),at=paragraphs.findIndex(p=>/^Repertoire:$/i.test(clean($(p).text())));
 const program=at<0?'':paragraphs.slice(at+1).map(p=>clean($(p).text())).filter(Boolean).join('; ');
 return {title,type:/Competition/i.test(title)?'Competition':kind(title),start,end:null,program,event_url:url,stream_url:stream,watch_kind:'venue',watch_note:declared.hostname.endsWith('hfm-weimar.de')?'The school hosts the live player on its homepage when broadcasting.':'',evidence_url:url,evidence:'Official event explicitly announces a livestream and links the public viewing destination.'};
}
async function weimar(get,now){
 const first=dayKey(now,'Europe/Berlin'),last=dayKey(new Date(+now+45*DAY),'Europe/Berlin'),html=await get(weimarIndex),$=load(html),pages=[{url:weimarIndex,html}],monthsSeen=new Set([first.slice(0,7)]);
 if(!$('.joEventJahr').length||!$('.eventlist').length)throw new Error('Weimar calendar layout changed');
 for(const a of $('a.nextmonth').toArray()){
  const url=new URL($(a).attr('href'),weimarIndex),stamp=Number(url.searchParams.get('tx_jobase_pi5[loadDate]'));
  if(!Number.isFinite(stamp)||stamp<=0)throw new Error('Weimar month navigation changed');
  const month=dayKey(new Date(stamp*1000),'Europe/Berlin').slice(0,7);
  if(month<=first.slice(0,7)||month>last.slice(0,7)||monthsSeen.has(month))continue;
  monthsSeen.add(month);pages.push({url:url.href,html:await get(url.href)});
 }
 const expected=new Date(first.slice(0,7)+'-01T12:00:00Z');
 while(expected.toISOString().slice(0,7)<=last.slice(0,7)){if(!monthsSeen.has(expected.toISOString().slice(0,7)))throw new Error('Weimar calendar is missing a month');expected.setUTCMonth(expected.getUTCMonth()+1);}
 const seen=new Set(),events=[];
 for(const page of pages){
  const p=load(page.html);if(!p('.eventlist').length)throw new Error('Weimar month layout changed');
  for(const a of p('.eventlist a[href*="/detail/"]').toArray()){
   const item=p(a),date=europeanDate(clean(item.find('.joVeranstaltungsTeaserAdresse').text()));
   if(date<first||date>last||cancelledEuropean(item.find('.joVeranstaltungsTeaserHeadline').text()))continue;
   const url=new URL(item.attr('href'),page.url).href;if(seen.has(url))continue;seen.add(url);
   if(seen.size>80)throw new Error('Weimar event budget exceeded');
   const event=parseWeimar(await get(url),url);if(event)events.push(event);
  }
 }
 return events;
}
export const expansion=createExpansion({clean,zonedTime,clock24,namedDate,DAY});
export const european=createEuropean({clean,zonedTime,DAY});
export const american=createAmerican({clean,zonedTime,clock24,namedDate,DAY});
export const international=createInternational({clean,zonedTime,kind,DAY});
export const campus=createCampus({clean,zonedTime,clock24,namedDate,DAY});
export const greatLakes=createGreatLakes({clean,zonedTime,clock24,namedDate,DAY});
export const audited=createAudited({clean,zonedTime,clock24,namedDate,DAY});
export const conservatories=createConservatories({clean,zonedTime,clock24,namedDate,DAY});
export const prioritySchools=createPrioritySchools({clean,zonedTime,clock24,namedDate,DAY});
export const pacific=createPacific({clean,zonedTime,clock24,namedDate,kind,DAY});
export const wikiMine=createWikiMine({clean,zonedTime,clock24,namedDate,DAY});
export const adapters={...wikiMine.adapters,...pacific.adapters,...prioritySchools.adapters,...conservatories.adapters,...audited.adapters,...greatLakes.adapters,...campus.adapters,...international.adapters,...american.adapters,...european.adapters,...expansion.adapters,curtis,cim,eastman:async(get,now)=>parseEastman(await get('https://www.esm.rochester.edu/live/'),now),colburn:async get=>parseColburn(await get('https://colburnschool.edu/livestream/')),msm:async get=>parseMsm(await get('https://www.msmnyc.edu/livestream/')),northwestern:async get=>parseNorthwestern(await get('https://www.music.northwestern.edu/live')),rice,sfcm,liechtenstein,weimar,lawrence:async get=>parseLawrence(await get(lawrenceIndex)),boston,oberlin};
export async function collect(previous={events:[],sources:[]},now=new Date(),registry=sources,get=makeFetcher(),handlers=adapters){
 const started=Date.now();
 const events=[],statuses=[];
 for(const source of registry){
  const sourceStarted=Date.now(),before=get?.stats?.().requests;
  const old=previous.sources.find(s=>s.id===source.id);
  try{const raw=await handlers[source.id](get,now),parsed=raw.map(e=>normalize(e,source,now));
   const active=parsed.filter(e=>keepForDisplay(e,now)&&new Date(e.start)<new Date(+now+45*DAY));
   events.push(...active);statuses.push({...source,status:'ok',last_success:now.toISOString(),count:active.length});
   console.log(`${source.name}: ${active.length} upcoming streams`);
  }catch(error){
   const kept=previous.events.filter(e=>e.source===source.id&&keepForDisplay(e,now)&&+now-Date.parse(e.last_verified_at)<14*DAY).map(e=>({...e,stale:true}));
   events.push(...kept);statuses.push({...source,status:'error',last_success:old?.last_success||null,consecutive_failures:old?.status==='error'?(old.consecutive_failures||1)+1:1,count:kept.length,error:String(error.message).slice(0,200)});
   console.error(`${source.name}: ${error.message}; retained ${kept.length}`);
  }
  if(before!==undefined)Object.assign(statuses.at(-1),{requests:get.stats().requests-before,duration_ms:Date.now()-sourceStarted});
 }
 const unique=new Map();for(const event of events)unique.set(event.id,event);
 return {schema_version:1,generated_at:now.toISOString(),horizon_days:45,...(get?.stats?{collection:{...get.stats(),duration_ms:Date.now()-started}}:{}),sources:statuses,events:[...unique.values()].sort((a,b)=>Date.parse(a.start)-Date.parse(b.start))};
}
