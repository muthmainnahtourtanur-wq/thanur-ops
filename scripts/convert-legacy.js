import {clone,cleanState} from '../lib/common.js';
export function convertLegacy(old,defaults){
 const s={...clone(defaults),...clone(old)};
 for(const field of ['airlines','hotels','checkpoints','itemTypes','siskopatuhExport'])if(!s[field])s[field]=clone(defaults[field]);
 if(s.securitySettings)delete s.securitySettings.e2eeSecret;
 const cp=s.checkpoints[0]||'Check-in';
 for(const b of s.batches){
  b.archivedDocs ||= [];
  if(!b.hotelList)b.hotelList=Object.entries(b.rooms||{}).map(([city,rooms])=>({id:`${b.id}-h-${city}`,region:city.toLowerCase().includes('mad')?'MADINAH':'MEKAH',name:city.toLowerCase().includes('mad')?(b.hotelMadinah||'Madinah'):(b.hotelMakkah||'Makkah'),dateRange:'',includeMuthowif:true,rooms:clone(rooms).map(r=>({...r,remark:r.remark||''}))}));
  for(const p of b.jamaah){
   p.hubunganKeluarga ||= p.statusKeluarga||'JAMAAH';p.attendanceByCheckpoint ||= {[cp]:!!p.hadir};p.attendanceTimeByCheckpoint ||= p.lastScanTime?{[cp]:p.lastScanTime}:{};p.docs ||= {};p.baggageTags ||= [];
   for(const tag of p.baggageTags)tag.checkpoint ||= tag.lastLocation||'';
   for(const slot of ['pasporHal1','pasporHal2','ktp','kk','pasFoto']){const url=p.docs[slot+'Url'];if(url&&!p.docs[slot])p.docs[slot]={name:p.docs[slot+'Name']||slot,dataUrl:url,type:url.startsWith('data:image')?'image/jpeg':'application/pdf'};}
  }
 }
 return cleanState(s);
}
