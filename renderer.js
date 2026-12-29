const COLORS = ['#1875bb', '#d07918', '#7b61ae', '#268c70', '#d14d62', '#5897a8'];
const $ = id => document.getElementById(id);
const today = new Date(); let shown = new Date(today.getFullYear(), today.getMonth(), 1); let selected = '';
let sources = JSON.parse(localStorage.getItem('camera-sources') || '[]'); let files = {};
const pad = n => String(n).padStart(2, '0'); const dateKey = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const safe = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cameraName = (file, source, index) => file?.camera || source.name || `Camera ${index+1}`;
const cameraColor = (name, index) => { const channel=String(name).match(/^CAM(\d+)$/i); return COLORS[channel ? (Number(channel[1])-1)%COLORS.length : index%COLORS.length]; };
function render(){
  $('monthTitle').textContent = shown.toLocaleDateString(undefined,{month:'long',year:'numeric'});
  const start = new Date(shown.getFullYear(),shown.getMonth(),1); const offset = (start.getDay()+6)%7;
  const days = new Date(shown.getFullYear(),shown.getMonth()+1,0).getDate(); const count = Math.ceil((offset+days)/7)*7;
  $('calendar').innerHTML = Array.from({length:count},(_,i)=>{ const n=i-offset+1; if(n<1||n>days)return '<div class="day outside"></div>'; const d=new Date(shown.getFullYear(),shown.getMonth(),n), key=dateKey(d); const present=[]; sources.forEach((s,index)=>{if(s.type==='url')present.push({name:s.name||`Camera ${index+1}`,index});else (files[s.id]||[]).filter(f=>f.date===key).forEach(f=>present.push({name:cameraName(f,s,index),index}));}); const unique=[...new Map(present.map(c=>[c.name,c])).values()]; const dots=unique.map(c=>`<i class="dot" title="${safe(c.name)}" style="background:${cameraColor(c.name,c.index)}"></i>`).join(''); return `<button class="day ${key===dateKey(today)?'today':''} ${key===selected?'selected':''}" data-date="${key}"><span class="day-number">${n}</span><span class="dots">${dots}</span></button>`;}).join('');
  document.querySelectorAll('.day[data-date]').forEach(b=>b.onclick=()=>{selected=b.dataset.date; render(); renderRecordings();});
  const cameras=new Map(); sources.forEach((s,i)=>{if(s.type==='url')cameras.set(s.name||`Camera ${i+1}`,i);else (files[s.id]||[]).forEach(f=>{const name=cameraName(f,s,i);if(!cameras.has(name))cameras.set(name,i);});});
  $('legend').innerHTML=[...cameras].map(([name,index])=>`<span class="legend-item"><i class="dot" style="background:${cameraColor(name,index)}"></i>${safe(name)}</span>`).join('') || '<span class="legend-item">Add a source to see recordings on the calendar.</span>';
  $('sourceSummary').textContent=sources.length?`${sources.length} camera ${sources.length===1?'source':'sources'} saved`:'No camera sources yet';
}
function renderRecordings(){
  if(!selected){$('dayTitle').textContent='Pick a day';$('recordingCount').textContent='';$('recordings').innerHTML='<div class="empty-state">Recording days are marked with colored dots on the calendar.</div>';return;}
  $('dayTitle').textContent=new Date(`${selected}T12:00:00`).toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric',year:'numeric'});
  let items=[]; sources.forEach((s,i)=>{if(s.type==='url'){items.push({s,i,url:s.path.replaceAll('{date}',selected),name:selected,remote:true});}else (files[s.id]||[]).filter(f=>f.date===selected).forEach(f=>items.push({s,i,...f}));});
  $('recordingCount').textContent=items.length?`${items.length} ${items.length===1?'recording':'recordings'}`:'';
  $('recordings').innerHTML=items.length?items.map((v,j)=>`<article class="recording"><span class="camera-badge" style="background:${COLORS[v.i%COLORS.length]}18;color:${COLORS[v.i%COLORS.length]}">▣</span><div class="recording-info"><strong>${safe(v.camera||v.s.name||`Camera ${v.i+1}`)}</strong><small>${safe(v.name)}</small></div><button class="play-button" style="background:${COLORS[v.i%COLORS.length]}" data-play="${j}" aria-label="Play recording">▶</button></article>`).join(''):'<div class="empty-state">No recordings found for this date. Check the camera folder or URL pattern.</div>';
  document.querySelectorAll('[data-play]').forEach(b=>b.onclick=async()=>{const v=items[Number(b.dataset.play)], camera=v.camera||v.s.name||'Camera'; if(v.remote){$('videoPlayer').src=v.url;$('playerCamera').textContent=camera;$('playerName').textContent=selected;$('playerDialog').showModal();}else{const url=await window.cameraApp.openVideo(v.path);if(url){$('videoPlayer').src=url;$('playerCamera').textContent=camera;$('playerName').textContent=v.name;$('playerDialog').showModal();}}});
}
async function scan(){
  files={};
  await Promise.all(sources.filter(s=>s.type==='folder').map(async s=>{files[s.id]=await window.cameraApp.scanFolder(s.path);}));
  // Folder sources can overlap (for example, the same DVR directory added
  // once for each camera). Keep each physical video only once in the UI.
  const seen=new Set();
  sources.filter(s=>s.type==='folder').forEach(s=>{
    files[s.id]=(files[s.id]||[]).filter(f=>{
      const key=String(f.path).replaceAll('\\','/').toLowerCase();
      if(seen.has(key))return false;
      seen.add(key);return true;
    });
  });
  render();renderRecordings();
}
function rowHTML(s={}){return `<div class="source-row"><div class="field"><label>Camera name</label><input data-name value="${safe(s.name||'')}" placeholder="Camera 5"></div><div class="field path-cell"><label>Folder path or video URL pattern</label><div class="path-field"><input data-path value="${safe(s.path||'')}" placeholder="C:\\Recordings or https://host/{date}.mp4"><button type="button" class="browse">Browse</button></div></div><button type="button" class="remove" title="Remove camera">Remove</button><input type="hidden" data-type value="${s.type==='url'?'url':'folder'}"></div>`;}
function openSettings(){ $('sourceList').innerHTML=sources.map(rowHTML).join(''); if(!sources.length)$('sourceList').innerHTML=rowHTML({name:'Camera 1'}); wireRows();$('saveStatus').textContent='';$('sourceDialog').showModal(); }
function wireRows(){document.querySelectorAll('.source-row').forEach(row=>{row.querySelector('.browse').onclick=async()=>{const folder=await window.cameraApp.pickFolder();if(folder){row.querySelector('[data-path]').value=folder;row.querySelector('[data-type]').value='folder';}};row.querySelector('[data-path]').oninput=e=>{row.querySelector('[data-type]').value=/^https?:\/\//i.test(e.target.value)?'url':'folder';};row.querySelector('.remove').onclick=()=>{row.remove();};});}
$('prevMonth').onclick=()=>{shown=new Date(shown.getFullYear(),shown.getMonth()-1,1);render();}; $('nextMonth').onclick=()=>{shown=new Date(shown.getFullYear(),shown.getMonth()+1,1);render();}; $('todayButton').onclick=()=>{shown=new Date(today.getFullYear(),today.getMonth(),1);selected=dateKey(today);render();renderRecordings();};
$('settingsOpen').onclick=openSettings;$('addSource').onclick=openSettings;$('newSource').onclick=()=>{$('sourceList').insertAdjacentHTML('beforeend',rowHTML({name:`Camera ${$('sourceList').children.length+1}`}));wireRows();};
$('saveSources').onclick=()=>{sources=[...document.querySelectorAll('.source-row')].map(r=>({id:crypto.randomUUID(),name:r.querySelector('[data-name]').value.trim(),path:r.querySelector('[data-path]').value.trim(),type:r.querySelector('[data-type]').value})).filter(s=>s.path);localStorage.setItem('camera-sources',JSON.stringify(sources));$('sourceDialog').close();scan();};
$('closePlayer').onclick=()=>{$('videoPlayer').pause();$('videoPlayer').removeAttribute('src');$('videoPlayer').load();$('playerDialog').close();};
scan(); if(!selected)renderRecordings();
