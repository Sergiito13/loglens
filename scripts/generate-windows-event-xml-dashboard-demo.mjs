import fs from 'node:fs';
const base=Date.parse('2026-12-27T06:00:00Z'), ns='http://schemas.microsoft.com/win/2004/08/events/event';
const routine=[['Microsoft-Windows-Kernel-General',12,'System'],['Service Control Manager',7036,'System'],['Microsoft-Windows-WindowsUpdateClient',19,'System'],['Application',1000,'Application'],['Microsoft-Windows-TaskScheduler',102,'Microsoft-Windows-TaskScheduler/Operational']];
const rows=['<?xml version="1.0" encoding="UTF-8"?>','<Events>'];
for(let i=0;i<212;i++){
 const incident=(i>=35&&i<49)||(i>=110&&i<134)||(i>=180&&i<190);
 const [provider,id,channel]=incident?(i<70?['Service Control Manager',7031,'System']:i<150?['Microsoft-Windows-Disk',153,'System']:['Application Error',1000,'Application']):routine[i%routine.length];
 const level=incident?(i%5===0?3:i%11===0?1:2):i%31===0?0:4;
 const computer=i%4===0?'LAB-DB-02':'LAB-WIN-01';
 const msg=incident?'Synthetic incident: operation failed or retry scheduled':'Synthetic routine operation';
 rows.push('<Event xmlns="'+ns+'">','  <System><Provider Name="'+provider+'"/><EventID>'+id+'</EventID><Level>'+level+'</Level><TimeCreated SystemTime="'+new Date(base+i*35000).toISOString()+'"/><EventRecordID>'+(9000+i)+'</EventRecordID><Channel>'+channel+'</Channel><Computer>'+computer+'</Computer></System>','  <RenderingInfo><Message>'+msg+'</Message></RenderingInfo>','</Event>');
}
rows.push('<Event xmlns="'+ns+'"><System><Provider Name="Demo" /></System></Event>','</Events>');
fs.writeFileSync(process.argv[2],rows.join('\n')+'\n');