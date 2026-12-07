'use strict';
// A dependency-free planner. Dates use local calendar days, avoiding UTC shifts.
const STORAGE_KEY = 'unco-study-planner-v1';
const $ = id => document.getElementById(id);
const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const dayNames = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const statuses = {todo:'To do',inprogress:'In progress',done:'Done'};
const dateKey = date => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`;
const parseDate = value => new Date(`${value}T12:00:00`);
const todayKey = () => dateKey(new Date());
const formatDate = value => parseDate(value).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
const uid = () => globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
let state = {classes:[],assignments:[]};
let calendarDate = parseDate(todayKey());
let noticeTimer;
function notify(message){ $('notice').textContent = message; clearTimeout(noticeTimer); noticeTimer=setTimeout(()=>$('notice').textContent='',6500); }
function validState(data){
  const str=(v,max)=>typeof v==='string'&&v.length<=max;
  const validDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(parseDate(v))&&dateKey(parseDate(v))===v;
  if(!data||!Array.isArray(data.classes)||!Array.isArray(data.assignments)||data.classes.length>500||data.assignments.length>10000)return false;
  const ids=new Set();
  for(const c of data.classes){
    if(!str(c.id,100)||!c.id||ids.has(c.id)||!str(c.name,100)||!c.name.trim()||!str(c.code,30)||!c.code.trim()||!/^#[0-9a-f]{6}$/i.test(c.color)||!str(c.professor,100)||!str(c.location,100)||!Array.isArray(c.days)||!c.days.every(d=>Number.isInteger(d)&&d>=0&&d<=6)||typeof c.time!=='string'||(c.time!==''&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(c.time)))return false;
    ids.add(c.id);
  }
  const assignmentIds=new Set();
  return data.assignments.every(a=>{if(!str(a.id,100)||!a.id||assignmentIds.has(a.id)||!str(a.name,150)||!a.name.trim()||!ids.has(a.classId)||!validDate(a.due)||!['High','Medium','Low'].includes(a.priority)||!Object.hasOwn(statuses,a.status))return false;assignmentIds.add(a.id);return true;});
}
function save(){try{localStorage.setItem(STORAGE_KEY,JSON.stringify(state));return true;}catch{notify('Browser storage is unavailable or full. Export a backup before closing this page.');return false;}}
function courseFor(id){return state.classes.find(c=>c.id===id);}
function timeLabel(time){if(!time)return 'Time not set';const [h,m]=time.split(':').map(Number);return new Date(2000,0,1,h,m).toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'});}
function scheduleLabel(c){return c.days.length?`${[1,2,3,4,5,6,0].filter(d=>c.days.includes(d)).map(d=>dayNames[d]).join(', ')} · ${timeLabel(c.time)}`:'No recurring meetings';}
function empty(title,detail){return `<div class="empty"><strong>${escapeHTML(title)}</strong>${escapeHTML(detail)}</div>`;}
function renderDashboard(){
  const pending=state.assignments.filter(a=>a.status!=='done').sort((a,b)=>a.due.localeCompare(b.due));
  const done=state.assignments.length-pending.length;
  const overdue=pending.filter(a=>a.due<todayKey()).length;
  const percent=state.assignments.length?Math.round(done/state.assignments.length*100):0;
  $('classCount').textContent=state.classes.length;$('openCount').textContent=pending.length;$('doneCount').textContent=done;
  $('overdueCount').textContent=overdue?`${overdue} overdue · you’ve got this`:'No overdue assignments';
  $('overdueCount').className=overdue?'overdue':'';
  $('progressBar').value=percent;$('progressText').textContent=`${percent}%`;
  $('heroTitle').textContent=!state.classes.length?'A fresh start for your semester.':pending.length?`One task at a time. You’ve got this.`:'A little breathing room. Well earned.';
  $('heroText').textContent=!state.classes.length?'Add your first class, then give your deadlines a home.':pending.length?`${pending.length} open assignment${pending.length===1?'':'s'} across ${state.classes.length} class${state.classes.length===1?'':'es'}. Start with your next deadline.`:'Your list is clear. Add what’s coming next and stay a step ahead.';
  const meetings=state.classes.filter(c=>c.days.includes(new Date().getDay())).sort((a,b)=>a.time.localeCompare(b.time));
  $('todaySchedule').innerHTML=meetings.length?meetings.map(c=>`<li class="list-item"><div><strong>${escapeHTML(c.name)}</strong><small>${escapeHTML(c.code)} · ${escapeHTML(c.location||'Location not set')}</small></div><span>${escapeHTML(timeLabel(c.time))}</span></li>`).join(''):`<li>${empty('No classes scheduled today','A little room to study, catch up, or recharge.')}</li>`;
  $('upcomingAssignments').innerHTML=pending.length?pending.slice(0,4).map(a=>`<li class="list-item"><div><strong>${escapeHTML(a.name)}</strong><small>${escapeHTML(courseFor(a.classId).code)}</small></div><span class="${a.due<todayKey()?'overdue':''}">${a.due<todayKey()?'Overdue · ':''}${escapeHTML(formatDate(a.due))}</span></li>`).join(''):`<li>${empty('You’re all caught up','New deadlines will appear here.')}</li>`;
}
function renderClasses(){
  $('classList').innerHTML=state.classes.length?state.classes.map(c=>`<article class="card course-card" style="--course-color:${c.color}"><span class="course-code">${escapeHTML(c.code)}</span><h3>${escapeHTML(c.name)}</h3><p>${escapeHTML(c.professor||'Professor not set')}</p><p>${escapeHTML(c.location||'Location not set')}</p><p>${escapeHTML(scheduleLabel(c))}</p><div class="form-actions"><button class="secondary small-button" data-edit-class="${escapeHTML(c.id)}" aria-label="Edit ${escapeHTML(c.name)}">Edit</button><button class="secondary small-button danger" data-delete-class="${escapeHTML(c.id)}" aria-label="Delete ${escapeHTML(c.name)}">Delete</button></div></article>`).join(''):empty('Your semester starts here','Add your first class using the form. Then start planning your assignments.');
  const selected=$('assignmentClass').value;
  $('assignmentClass').innerHTML='<option value="">Select a class</option>'+state.classes.map(c=>`<option value="${escapeHTML(c.id)}">${escapeHTML(c.code)} · ${escapeHTML(c.name)}</option>`).join('');
  if(courseFor(selected))$('assignmentClass').value=selected;
  $('assignmentSubmit').disabled=!state.classes.length;
  $('assignmentHint').textContent=state.classes.length?'':'Add a class first to create an assignment.';
}
function renderAssignments(){
  const query=$('searchAssignments').value.toLowerCase().trim();const filter=$('statusFilter').value;
  const list=state.assignments.filter(a=>(filter==='all'||a.status===filter)&&`${a.name} ${courseFor(a.classId).code} ${courseFor(a.classId).name}`.toLowerCase().includes(query)).sort((a,b)=>a.due.localeCompare(b.due));
  $('assignmentList').innerHTML=list.length?list.map(a=>`<tr class="${a.status==='done'?'completed':''}"><td><strong>${escapeHTML(a.name)}</strong></td><td>${escapeHTML(courseFor(a.classId).code)}</td><td class="${a.due<todayKey()&&a.status!=='done'?'overdue':''}">${escapeHTML(formatDate(a.due))}${a.due<todayKey()&&a.status!=='done'?'<br><small>Overdue</small>':''}</td><td><span class="priority ${a.priority.toLowerCase()}">${a.priority}</span></td><td><select data-status="${escapeHTML(a.id)}" aria-label="Status for ${escapeHTML(a.name)}">${Object.entries(statuses).map(([key,label])=>`<option value="${key}" ${a.status===key?'selected':''}>${label}</option>`).join('')}</select></td><td><button class="secondary small-button" data-edit-assignment="${escapeHTML(a.id)}" aria-label="Edit ${escapeHTML(a.name)}">Edit</button><button class="secondary small-button danger" data-delete-assignment="${escapeHTML(a.id)}" aria-label="Delete ${escapeHTML(a.name)}">Delete</button></td></tr>`).join(''):`<tr><td colspan="6">${empty(state.assignments.length?'No matches found':'A clean slate',state.assignments.length?'Try a different search or status filter.':'Create an assignment above to start tracking your work.')}</td></tr>`;
}
function eventsFor(date){
  const meetings=state.classes.filter(c=>c.days.includes(date.getDay())).sort((a,b)=>a.time.localeCompare(b.time)).map(c=>({label:`${timeLabel(c.time)} · ${c.code}`,color:c.color,done:false}));
  const deadlines=state.assignments.filter(a=>a.due===dateKey(date)).map(a=>({label:`Due: ${a.name}`,color:courseFor(a.classId).color,done:a.status==='done'}));
  return [...meetings,...deadlines];
}
function renderCalendar(){
  const view=$('calendarView').value;let start=new Date(calendarDate);let count;
  if(view==='month'){start=new Date(calendarDate.getFullYear(),calendarDate.getMonth(),1,12);const offset=start.getDay();const days=new Date(calendarDate.getFullYear(),calendarDate.getMonth()+1,0).getDate();count=Math.ceil((offset+days)/7)*7;start.setDate(start.getDate()-offset);$('calendarTitle').textContent=calendarDate.toLocaleDateString(undefined,{month:'long',year:'numeric'});}
  else if(view==='week'){start.setDate(start.getDate()-start.getDay());count=7;const end=new Date(start);end.setDate(end.getDate()+6);$('calendarTitle').textContent=`${formatDate(dateKey(start))} – ${formatDate(dateKey(end))}`;}
  else{count=1;$('calendarTitle').textContent=calendarDate.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric',year:'numeric'});}
  const cells=[];
  for(let i=0;i<count;i++){const date=new Date(start);date.setDate(start.getDate()+i);const events=eventsFor(date);cells.push(`<div class="calendar-cell ${date.getMonth()!==calendarDate.getMonth()&&view==='month'?'outside':''} ${dateKey(date)===todayKey()?'is-today':''}" aria-label="${escapeHTML(formatDate(dateKey(date)))}"><span class="date-number">${date.getDate()}${dateKey(date)===todayKey()?' · Today':''}</span>${events.map(e=>`<div class="calendar-event ${e.done?'done':''}" style="--course-color:${e.color}">${escapeHTML(e.label)}${e.done?' ✓':''}</div>`).join('')}${!events.length&&view==='day'?empty('A clear day','No class meetings or assignment deadlines.') : ''}</div>`);}
  $('calendarContent').innerHTML=view==='day'?`<div class="day-view">${cells.join('')}</div>`:`<div class="calendar-grid">${dayNames.map(d=>`<div class="weekday">${d}</div>`).join('')}${cells.join('')}</div>`;
}
function render(){renderClasses();renderDashboard();renderAssignments();renderCalendar();}
function resetClass(){ $('classForm').reset();$('classId').value='';$('classFormTitle').textContent='Add a class';$('classSubmit').textContent='Add class';$('cancelClass').hidden=true; }
function resetAssignment(){ $('assignmentForm').reset();$('assignmentId').value='';$('assignmentFormTitle').textContent='Create an assignment';$('assignmentSubmit').textContent='Add assignment';$('cancelAssignment').hidden=true; }
$('classForm').addEventListener('submit',event=>{
  event.preventDefault();const name=$('className').value.trim(),code=$('courseCode').value.trim();if(!name||!code){notify('Enter a class name and course code.');return;}
  const id=$('classId').value;const course={id:id||uid(),name,code,color:$('classColor').value,professor:$('professor').value.trim(),location:$('location').value.trim(),days:[...document.querySelectorAll('#meetingDays input:checked')].map(el=>Number(el.value)),time:$('classTime').value};
  if(id)state.classes=state.classes.map(c=>c.id===id?course:c);else state.classes.push(course);
  const saved=save();resetClass();render();if(saved)notify(id?'Class updated.':'Class added.');
});
$('assignmentForm').addEventListener('submit',event=>{
  event.preventDefault();const name=$('assignmentName').value.trim();if(!name){notify('Enter an assignment name.');return;}if(!courseFor($('assignmentClass').value)){notify('Select an existing class.');return;}
  const id=$('assignmentId').value,existing=state.assignments.find(a=>a.id===id);
  const assignment={id:id||uid(),name,classId:$('assignmentClass').value,due:$('dueDate').value,priority:$('priority').value,status:existing?.status||'todo'};
  const next={...state,assignments:id?state.assignments.map(a=>a.id===id?assignment:a):[...state.assignments,assignment]};
  if(!validState(next)){notify('Please check the assignment date and fields.');return;}state=next;
  const saved=save();resetAssignment();render();if(saved)notify(id?'Assignment updated.':'Assignment added.');
});
$('cancelClass').addEventListener('click',resetClass);$('cancelAssignment').addEventListener('click',resetAssignment);
document.addEventListener('click',event=>{
  const button=event.target.closest('button');if(!button)return;
  if(button.dataset.editClass){const c=courseFor(button.dataset.editClass);$('classId').value=c.id;$('className').value=c.name;$('courseCode').value=c.code;$('classColor').value=c.color;$('professor').value=c.professor;$('location').value=c.location;$('classTime').value=c.time;document.querySelectorAll('#meetingDays input').forEach(el=>el.checked=c.days.includes(Number(el.value)));$('classFormTitle').textContent='Edit class';$('classSubmit').textContent='Save changes';$('cancelClass').hidden=false;$('className').focus();}
  if(button.dataset.deleteClass){const id=button.dataset.deleteClass;const count=state.assignments.filter(a=>a.classId===id).length;if(!confirm(`Delete this class${count?` and its ${count} assignment(s)`:''}? This cannot be undone.`))return;state.classes=state.classes.filter(c=>c.id!==id);state.assignments=state.assignments.filter(a=>a.classId!==id);resetClass();resetAssignment();const saved=save();render();if(saved)notify('Class deleted.');}
  if(button.dataset.editAssignment){const a=state.assignments.find(a=>a.id===button.dataset.editAssignment);$('assignmentId').value=a.id;$('assignmentName').value=a.name;$('assignmentClass').value=a.classId;$('dueDate').value=a.due;$('priority').value=a.priority;$('assignmentFormTitle').textContent='Edit assignment';$('assignmentSubmit').textContent='Save changes';$('cancelAssignment').hidden=false;$('assignmentName').focus();}
  if(button.dataset.deleteAssignment){if(!confirm('Delete this assignment? This cannot be undone.'))return;state.assignments=state.assignments.filter(a=>a.id!==button.dataset.deleteAssignment);resetAssignment();const saved=save();render();if(saved)notify('Assignment deleted.');}
});
$('assignmentList').addEventListener('change',event=>{const id=event.target.dataset.status;if(!id)return;state.assignments.find(a=>a.id===id).status=event.target.value;const saved=save();renderDashboard();renderAssignments();renderCalendar();document.querySelector(`[data-status="${CSS.escape(id)}"]`)?.focus();if(saved)notify('Progress updated.');});
$('statusFilter').addEventListener('change',renderAssignments);$('searchAssignments').addEventListener('input',renderAssignments);
function moveCalendar(direction){const view=$('calendarView').value;if(view==='month'){calendarDate.setDate(1);calendarDate.setMonth(calendarDate.getMonth()+direction);}else calendarDate.setDate(calendarDate.getDate()+direction*(view==='week'?7:1));renderCalendar();}
$('previousDate').addEventListener('click',()=>moveCalendar(-1));$('nextDate').addEventListener('click',()=>moveCalendar(1));$('todayDate').addEventListener('click',()=>{calendarDate=parseDate(todayKey());renderCalendar();});$('calendarView').addEventListener('change',renderCalendar);
$('exportData').addEventListener('click',()=>{const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,...state},null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download=`unco-planner-${todayKey()}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);notify('Backup exported.');});
$('importData').addEventListener('click',()=>$('importFile').click());
$('importFile').addEventListener('change',async event=>{const file=event.target.files[0];if(!file)return;try{if(file.size>5000000)throw Error();const data=JSON.parse(await file.text());if(!validState(data))throw Error();if(!confirm(`Replace your current planner with ${data.classes.length} classes and ${data.assignments.length} assignments from this backup?`))return;state={classes:data.classes,assignments:data.assignments};const saved=save();resetClass();resetAssignment();render();if(saved)notify('Backup imported.');}catch{notify('This file is not a valid planner backup. Your current data was not changed.');}finally{event.target.value='';}});
function activeNav(){const hash=location.hash||'#dashboard';document.querySelectorAll('nav a').forEach(link=>{link.classList.toggle('active',link.hash===hash);if(link.hash===hash)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');});}
window.addEventListener('hashchange',activeNav);
window.addEventListener('focus',()=>{renderDashboard();renderCalendar();$('currentDate').textContent=new Date().toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',year:'numeric'});});
try{const raw=localStorage.getItem(STORAGE_KEY);if(raw){const data=JSON.parse(raw);if(!validState(data))throw Error();state={classes:data.classes,assignments:data.assignments};}}catch{notify('Saved data could not be loaded. Import a backup if you have one; changes will create a new saved planner.');}
$('currentDate').textContent=new Date().toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',year:'numeric'});
render();activeNav();
