/* Alunify app logic. Sign-in and shared data run through Supabase. */

var STAFF=[{id:"m",name:"Maya",role:"All breeds"},{id:"j",name:"Jo",role:"Small and medium dogs"},{id:"d",name:"Dre",role:"All breeds, hand-stripping"}];
var SVC={};
var BASE={S:60,M:75,L:100},COAT={Short:.8,Medium:1,Long:1.2,Doodle:1.4};
var STATUS=["Booked","Confirmed","Checked in","In progress","Ready","Completed","No-show"];
var START=480,END=1020,PX=88/60;
function key(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}
function off(n){var d=new Date();d.setHours(12,0,0,0);d.setDate(d.getDate()+n);return key(d)}
function pd(k){return new Date(k+"T12:00:00")}
function addDays(k,n){var d=pd(k);d.setDate(d.getDate()+n);return key(d)}
function hm(m){var h=Math.floor(m/60),mm=m%60;return (h%12||12)+":"+String(mm).padStart(2,"0")+(h<12?" am":" pm")}
function sizeOf(w){return w<20?"S":w<50?"M":"L"}
var SIZE={S:"Small",M:"Medium",L:"Large"};
/* ---------- Organization types: what changes between grooming, vet, and rescue ---------- */
var TYPE="grooming",CFG=null,settings={};
var TYPES={};
function first(p){return String(p.owner||"").split(" ")[0]}
function stLabel(s){return (CFG.status&&CFG.status[s])||s}
TYPES.grooming={label:"Grooming",kind:"cal",animal:"pet",Animal:"Pet",Animals:"Pets",ownerL:"Owner",provider:"groomer",sched:"Schedule",
svc:{"Full groom":1,"Maintenance groom":.8,"De-shed treatment":.9,"Bath and brush":.6,"Wash and dry":.55,"Nail trim and tidy":.25,"Puppy intro":.5,"Other":.75},
est:function(p,svc){var m=BASE[sizeOf(p.w)]*COAT[p.coat||"Medium"]*CFG.svc[svc]+(svc=="Nail trim and tidy"?0:p.over||0);return Math.max(15,Math.round(m/5)*5)},
why:function(p,sg){return SIZE[sizeOf(p.w)]+", "+p.coat+" coat"+(p.over?", plus "+p.over+" min from past visits":"")},
coat:true,species:false,handling:true,src:false,microchip:false,ageMode:"year",
flags:["Anxious","Bites if rushed","Muzzle","Reactive to other dogs","Dislikes dryers","Needs two people","Nervous with clippers","Heavy shedder"],
notesL:"Grooming notes",dogsL:"Around other dogs",verb:"grooming",vaxMode:"simple",
repeat:[4,6,8],everyDef:6,setEvery:true,
qs:[{q:"Any new skin problems, scratching, or sore spots since the last visit?",bad:"Yes",save:"issue",short:"New skin problems or sore spots"},{q:"Any new allergies or reactions to food, treats, or products?",bad:"Yes",save:"allergy",short:"New allergies or reactions"},{q:"Any medication, illness, injury, or surgery in the last 30 days?",bad:"Yes",save:"medical",short:"Recent medication, illness, injury, or surgery"},{q:"Any flea or tick treatment or concerns?",bad:"Yes",save:null,short:"Flea or tick concerns"}],
shave:true,wt:false,reason:false,
cond:{label:"Matting",opts:["None","Mild","Moderate","Severe"],toConc:0},
obs:[["Fleas or ticks seen","Skin all over","Other","Fleas or ticks seen at check-in"],["Skin redness or rash","Skin all over","Rash","Redness or rash seen at check-in"],["Lumps or bumps","Skin all over","Lump or bump","Lump found at check-in"],["Ear odor or discharge","Ears","Irritation","Ear odor or discharge at check-in"],["Eye discharge","Eyes","Irritation","Eye discharge at check-in"],["Limping or stiffness","Legs","Sensitivity","Limping or stiffness at check-in"],["Seems unwell or very stressed","","",""]],
conc:[["Matting","","Other","Brushing at home most days, especially behind the ears and under the legs, helps prevent mats."],["Skin irritation","","Irritation","Please watch it and let us know if it gets worse."],["Rash or redness","","Rash","Please watch it and call your vet if it spreads."],["Ear problem","Ears","Irritation","A vet check or ear cleaning may help."],["Fleas or ticks","Skin all over","Other","Please treat your pet and home for fleas and ticks."],["Lump or bump","","Lump or bump","Please have a vet take a look.",true],["Limping or sore","Legs","Sensitivity","Please watch for stiffness and talk to your vet if it continues."],["Teeth or breath","","Other","A dental check at the vet may help."],["Overgrown nails","Paws","Other","Regular nail trims every few weeks keep paws comfortable."],["Other","","Other",""]],
behL:"How was the visit?",beh:[["Great","{n} was a star today."],["Good","{n} did well today."],["Challenging","{n} found today a bit challenging, so we took extra breaks."]],behDef:1,
next:[4,6,8],nextL:"Recommend next visit in",nextTxt:"We recommend booking again in {n} weeks.",
didL:"What we did (blade, style)",visitNoteL:"Visit note (blade, style, behavior, matting)",
coTitle:"Check out",coBtn:"Check out and write visit report",coSub:"Note anything the owner should know, then send the report.",
intro:function(p){return "Hi "+first(p)+"! "+p.name+" is all done and ready for pickup."},
extra:function(){return []},
rem:[[48,"48-hour reminder",function(p,a){return "Hi "+first(p)+"! "+p.name+" is booked "+hm2(a.date)+" at "+hm(a.start)+". Reply C to confirm or R to reschedule."}],[2,"2-hour reminder",function(p,a){return p.name+"’s appointment is today at "+hm(a.start)+". See you soon!"}]],
nudge:function(p){return "It’s been a while since "+p.name+"’s last groom. Grab a spot: alunify.example/book"}};
TYPES.vet={roles:["Clinician","Head clinician","Support","Assistant","Vet tech","Head vet tech"],label:"Vet",kind:"cal",animal:"patient",Animal:"Patient",Animals:"Patients",ownerL:"Owner",provider:"provider",sched:"Schedule",
svc:{"Wellness exam":30,"Sick visit":30,"Vaccines":20,"Dental cleaning":90,"Recheck":20,"Surgery consult":30,"Lab work":20,"Other":30},
est:function(p,svc){return Math.max(15,Math.round((CFG.svc[svc]+(p.over||0))/5)*5)},
why:function(p,sg){return (p.species||"Dog")+", "+SIZE[sizeOf(p.w)].toLowerCase()+(p.over?", plus "+p.over+" min from past visits":"")},
coat:false,species:true,handling:true,src:false,microchip:true,ageMode:"year",
flags:["Anxious","Bites if rushed","Muzzle","Fear aggressive","Reactive to other animals","Needs sedation","Needs two people","Hard to restrain"],
notesL:"Clinical notes",dogsL:"Around other animals",verb:"the exam",vaxMode:"list",
repeat:[26,52],everyDef:52,setEvery:false,
qs:[{q:"Any vomiting, diarrhea, coughing, or change in eating, drinking, or energy?",bad:"Yes",save:"medical",short:"Digestive, breathing, or energy changes"},{q:"Any new skin problems, scratching, lumps, or limping?",bad:"Yes",save:"issue",short:"New skin problems, lumps, or limping"},{q:"Any new medications, supplements, or diet changes?",bad:"Yes",save:"medical",short:"Medication or diet change"},{q:"Any known allergies or reactions to medications or vaccines?",bad:"Yes",save:"allergy",short:"Allergy or reaction"},{q:"Any fleas, ticks, or recent travel?",bad:"Yes",save:null,short:"Fleas, ticks, or travel"}],
shave:false,wt:true,reason:true,
cond:{label:"Overall condition today",opts:["Normal","Mild concern","Needs attention","Urgent"],toConc:null},
obs:[["Fleas or ticks seen","Skin all over","Other","Fleas or ticks seen at check-in"],["Skin redness or rash","Skin all over","Rash","Redness or rash seen at check-in"],["Lumps or bumps","Skin all over","Lump or bump","Lump found at check-in"],["Ear odor or discharge","Ears","Irritation","Ear odor or discharge at check-in"],["Eye discharge","Eyes","Irritation","Eye discharge at check-in"],["Limping or stiffness","Legs","Sensitivity","Limping or stiffness at check-in"],["Dental or gum problems","Face","Other","Dental or gum problems seen at check-in"],["Labored breathing or coughing","","",""],["Seems unwell or very stressed","","",""]],
conc:[["Dental disease","Face","Other","A dental cleaning may be recommended."],["Ear infection","Ears","Irritation","Please give the ear medication as directed."],["Skin condition","","Irritation","Please follow the treatment plan and watch for changes."],["Weight concern","","Other","We recommend a diet and exercise plan."],["Lump or bump","","Lump or bump","We will monitor it and recheck as advised.",true],["Limping or pain","Legs","Sensitivity","Please limit activity and call us if it gets worse."],["Heart or breathing concern","","Other","Please call us right away if breathing gets worse.",true],["Other","","Other",""]],
behL:"How was the patient?",beh:[["Calm","{n} was calm and cooperative today."],["Nervous","{n} was a bit nervous today, so we went slowly."],["Difficult","{n} was difficult to handle today. Please tell us anything that helps."]],behDef:0,
next:[2,4,12,26,52],nextL:"Recommend follow-up in",nextTxt:"We recommend a follow-up visit in {n} weeks.",
didL:"Findings and treatment",visitNoteL:"Visit note (exam findings, treatment, medications)",
coTitle:"Check out",coBtn:"Check out and write visit summary",coSub:"Note anything the owner should know, then send the summary.",
intro:function(p){return "Hi "+first(p)+"! "+p.name+" is all done and ready for pickup."},
extra:function(){return []},
rem:[[48,"48-hour reminder",function(p,a){return "Hi "+first(p)+"! "+p.name+" has an appointment "+hm2(a.date)+" at "+hm(a.start)+". Reply C to confirm or R to reschedule."}],[2,"2-hour reminder",function(p,a){return p.name+"’s appointment is today at "+hm(a.start)+". See you soon!"}]],
nudge:function(p){return p.name+" is due for a checkup. Book a visit: alunify.example/book"}};

TYPES.rescue={roles:["Volunteer","Staff","Lead staff"],label:"Rescue / Surgery",kind:"day",animal:"animal",Animal:"Animal",Animals:"Animals",ownerL:"Owner or caretaker",provider:"surgeon",sched:"Clinic days",
svc:{"Spay":45,"Neuter":20,"Spay (pregnant or in heat)":60,"Neuter (undescended testicle)":45,"Vaccines only":10,"Other procedure":30,"Surgery":45},
addons:["Rabies vaccine","Other vaccines","Microchip","Ear tip","Flea or parasite treatment","Nail trim","Pain medication to go home"],
est:function(p,svc){return CFG.svc[svc]||30},
why:function(p,sg){return (p.species||"Cat")+", "+(p.w?p.w+" lb":"weight not recorded")},
coat:false,species:true,handling:false,src:true,microchip:true,ageMode:"approx",
flags:["Feral or fractious","Needs sedation first","Fearful","Pregnant","In heat","Nursing","Ear tipped already","FIV or FeLV positive"],
notesL:"Surgical notes",dogsL:"Around other animals",verb:"surgery",vaxMode:"list",
repeat:[],everyDef:0,setEvery:false,
qs:[{q:"Was food withheld as instructed (fasting)?",bad:"No",save:null,short:"Not fasted as instructed"},{q:"Is the consent form signed?",bad:"No",save:null,short:"Consent not signed",must:true},{q:"Is the animal pregnant, in heat, or nursing?",bad:"Yes",save:"medical",short:"Pregnant, in heat, or nursing"},{q:"Any signs of illness (sneezing, coughing, vomiting, diarrhea, discharge)?",bad:"Yes",save:"medical",short:"Signs of illness"},{q:"Any past reaction to anesthesia or medication, or known allergies?",bad:"Yes",save:"allergy",short:"Anesthesia reaction or allergy"}],
shave:false,wt:true,reason:false,
cond:{label:"Body condition",opts:["Healthy","Thin","Underweight","Overweight"],toConc:null},
obs:[["Fleas or ticks seen","Skin all over","Other","Fleas or ticks seen at intake"],["Ear mites or discharge","Ears","Irritation","Ear mites or discharge seen at intake"],["Eye or nose discharge","Eyes","Irritation","Eye or nose discharge seen at intake"],["Wounds or abscess","Skin all over","Other","Wound or abscess seen at intake"],["Limping","Legs","Sensitivity","Limping seen at intake"],["Labored breathing or coughing","","",""],["Seems unwell","","",""]],
conc:[["Fleas or parasites","","Other","Please treat for fleas and parasites as advised."],["Upper respiratory signs","","Irritation","Watch for sneezing or discharge and call us if it worsens."],["Ear problem","Ears","Irritation","Treatment was given. Please watch the ears."],["Dental disease","Face","Other","A dental check may help."],["Wound","","Other","Keep it clean and call us if it looks worse."],["Other","","Other",""]],
behL:"Surgery outcome",beh:[["Smooth","{n} came through surgery smoothly."],["Minor concerns","{n} had minor concerns during surgery. Please read the notes below."],["Complications","{n} had complications. We are contacting you directly."]],behDef:0,
next:[1,2],nextL:"Recheck in",nextTxt:"We recommend a recheck in {n} weeks if there are any concerns.",
didL:"Procedure and treatments given",visitNoteL:"Surgical note (procedure, medications, findings)",
coTitle:"Discharge",coBtn:"Discharge and write post-op report",coSub:"Record how surgery went and send post-op care to the owner or caretaker.",
status:{"Checked in":"Dropped off","In progress":"In surgery or recovery","Ready":"Ready for pickup"},
intro:function(p){return "Hi "+first(p)+"! "+p.name+" is out of surgery and ready for pickup."},
extra:function(){return ["Post-op care (edit to match your clinic's instructions): keep indoors and quiet for 10 to 14 days, no running or jumping, check the incision daily, no bathing, and prevent licking or chewing. Offer a small meal tonight. Call us if you see swelling, discharge, bleeding, or if the animal stops eating or drinking."]},
rem:[[48,"48-hour reminder",function(p,a){return "Hi "+first(p)+"! "+p.name+" is booked for surgery "+hm2(a.date)+". Reply C to confirm or R to reschedule."}],[14,"Fasting reminder",function(p,a){return "Reminder: please withhold food from "+p.name+" after tonight's cutoff and bring them at "+hm(a.start)+" on "+hm2(a.date)+"."}]],
nudge:null};

/* ---------- Vaccine records: photo or document upload (Supabase Storage) ---------- */
var VBUCKET="vax-records",VMAX=5*1024*1024;
function vxName(v){return esc(v[0])}
function compressImg(f){return new Promise(function(res,rej){
if(f.type=="application/pdf"){if(f.size>VMAX)return rej(new Error("That PDF is over 5 MB."));return res(f)}
if(!/^image\//.test(f.type))return rej(new Error("Use a photo or a PDF."));
var u=URL.createObjectURL(f),im=new Image();
im.onload=function(){var s=Math.min(1,1600/Math.max(im.width,im.height)),c=document.createElement("canvas");c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);c.getContext("2d").drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);
c.toBlob(function(b){if(!b)return rej(new Error("Couldn’t read that photo."));if(b.size>VMAX)return rej(new Error("That photo is too large."));res(b)},"image/jpeg",.8)};
im.onerror=function(){URL.revokeObjectURL(u);rej(new Error("Couldn’t read that photo. Try a JPEG or PNG, or a PDF."))};im.src=u})}
async function upFile(pid,f){var b=await compressImg(f),pdf=f.type=="application/pdf",nm=String(f.name||"record").replace(/[^A-Za-z0-9._-]/g,"_").replace(/\.[^.]*$/,"")+(pdf?".pdf":".jpg"),
path=ORG+"/"+pid+"/"+Date.now()+"-"+nm,r=await sb.storage.from(VBUCKET).upload(path,b,{contentType:pdf?"application/pdf":"image/jpeg"});
if(r.error)throw r.error;return{path:path,name:nm,type:pdf?"pdf":"img"}}
async function viewVax(pid,i){var p=P(pid),f=p&&p.vax[i]&&p.vax[i][2];if(!f)return;var w=window.open("","_blank");
try{var r=await sb.storage.from(VBUCKET).createSignedUrl(f.path,300);if(r.error)throw r.error;if(w)w.location=r.data.signedUrl;else location.href=r.data.signedUrl}
catch(e){if(w)w.close();alert("Couldn’t open that record. Check your connection and try again.")}}
function vxRows(p){return p.vax.map(function(v,i){var s=v[1]?(v[1]<off(0)?'<span class="chip w">Expired</span>':v[1]<=off(30)?'<span class="chip a">Expires soon</span>':'<span class="chip o">Current</span>'):'<span class="chip">No expiry</span>';
var nm=v[2]?'<button class="btn sm" style="min-height:0;padding:2px 8px" onclick="viewVax(\''+p.id+'\','+i+')" aria-label="Open record for '+vxName(v)+'">'+vxName(v)+'</button>':vxName(v);
return '<tr><td>'+nm+'</td><td>'+(v[3]?hm2(v[3])+', '+v[3].slice(0,4):'')+'</td><td>'+(v[1]?hm2(v[1])+', '+v[1].slice(0,4):'')+'</td><td>'+s+'</td><td>'+(v[2]?'':'<button class="btn sm" style="min-height:0" onclick="vxAttach(\''+p.id+'\','+i+')">Attach</button>')+'<button class="btn sm" style="min-height:0" onclick="vxDel(\''+p.id+'\','+i+')" aria-label="Remove '+vxName(v)+'">Remove</button></td></tr>'}).join("")}
function vaxSec(p){return '<h3>Vaccine records</h3>'+(p.vax.length?'':'<div class="note w">No vaccine record on file.</div>')+(p.vax.length?'<table><tr><th>Record (tap to open)</th><th>Given</th><th>Expires</th><th>Status</th><th></th></tr>'+vxRows(p)+'</table>':'')+'<button class="btn sm" style="margin-top:8px" onclick="vxForm(\''+p.id+'\')">'+(CFG.vaxMode=="simple"?'Add or update a record':'Add vaccine record')+'</button><div id="vx_msg"></div>'}
function vxRowH(n,simple){var i=n;return '<div class="card vxr" style="padding:10px;margin:8px 0">'+(simple?'<b class="vx_nm" data-n="'+esc(simple)+'">'+esc(simple)+'</b>':'<label for="vxn'+i+'">Record name</label><input class="vx_nm" id="vxn'+i+'" placeholder="e.g. Rabies, Bordetella, FVRCP">')+'<div class="row"><div><label for="vxg'+i+'">Date given</label><input class="vx_g" id="vxg'+i+'" type="date"></div><div><label for="vxe'+i+'">Expires</label><input class="vx_e" id="vxe'+i+'" type="date"></div></div><label for="vxf'+i+'">Photo or PDF of the record (optional)</label><input class="vx_f" id="vxf'+i+'" type="file" accept="image/*,application/pdf"></div>'}
var VXN=0;
function vxBlock(){VXN=0;if(CFG.vaxMode=="simple")return ["Rabies","Bordetella"].map(function(n){return vxRowH(VXN++,n)}).join("");return '<div id="vx_list">'+vxRowH(VXN++)+'</div><button class="btn sm" onclick="vxMore()">Add another record</button>'}
function vxMore(){$("#vx_list").insertAdjacentHTML("beforeend",vxRowH(VXN++))}
function vxRead(root){var out=[];(root||document).querySelectorAll(".vxr").forEach(function(r){var nm=r.querySelector(".vx_nm"),n=clean(nm.dataset&&nm.dataset.n?nm.dataset.n:nm.value),g=r.querySelector(".vx_g").value,e=r.querySelector(".vx_e").value,f=r.querySelector(".vx_f").files[0];
if(!n&&!g&&!e&&!f)return;out.push({n:n,g:g,e:e,f:f})});return out}
async function vxBuild(pid,rows){var vax=[];for(var i=0;i<rows.length;i++){var r=rows[i],fo=null;if(r.f)fo=await upFile(pid,r.f);vax.push([r.n||"Vaccine",r.e||"",fo,r.g||""])}return vax}
function vxForm(pid){openSheet('<h2>Vaccine records</h2><p style="color:var(--mute)">'+(CFG.vaxMode=="simple"?'Add the expiry date and a photo of the record.':'Name each record, add the dates, and attach a photo or PDF.')+'</p><div id="vx_sheet">'+vxBlock()+'</div><div id="vx_err"></div><button class="btn p" style="width:100%;margin-top:10px" onclick="vxSave(\''+pid+'\')">Save records</button>')}
async function vxSave(pid){var p=P(pid),rows=vxRead($("#vx_sheet"));if(!rows.length)return fail("vx_err","Add at least one record.");
if(rows.some(function(r){return !r.n}))return fail("vx_err","Name every record.");
try{$("#vx_err").innerHTML='<div class="note o">Saving…</div>';var nv=await vxBuild(pid,rows);
nv.forEach(function(v){var k=p.vax.findIndex(function(o){return o[0].toLowerCase()==v[0].toLowerCase()});if(k>=0&&CFG.vaxMode=="simple")p.vax[k]=[v[0],v[1]||p.vax[k][1],v[2]||p.vax[k][2],v[3]||p.vax[k][3]];else p.vax.push(v)});
save();closeSheet();render()}catch(e){fail("vx_err",esc(e.message||"Upload failed. Try again."))}}
function vxAttach(pid,i){openSheet('<h2>Attach record</h2><p>'+vxName(P(pid).vax[i])+'</p><input id="vx_one" type="file" accept="image/*,application/pdf"><div id="vx_err"></div><button class="btn p" style="width:100%;margin-top:10px" onclick="vxAttachSave(\''+pid+'\','+i+')">Upload</button>')}
async function vxAttachSave(pid,i){var f=$("#vx_one").files[0];if(!f)return fail("vx_err","Choose a photo or PDF.");try{$("#vx_err").innerHTML='<div class="note o">Uploading…</div>';P(pid).vax[i][2]=await upFile(pid,f);save();closeSheet();render()}catch(e){fail("vx_err",esc(e.message||"Upload failed."))}}
function vxDel(pid,i){var p=P(pid),v=p.vax[i];if(!confirm("Remove "+v[0]+"?"))return;if(v[2]&&v[2].path)sb.storage.from(VBUCKET).remove([v[2].path]);p.vax.splice(i,1);save();render()}

/* ---------- Clinic-day roster (rescue / surgery) ---------- */
function capOf(d){var c=settings&&settings.caps&&settings.caps[d||view.day];return +(c||(settings&&settings.cap))||20}
function dayCount(d){return appts.filter(function(a){return a.date==d&&a.status!="No-show"&&a.svc!="Surgery"}).length}
function dayV(){var day=appts.filter(function(a){return a.date==view.day&&a.svc!="Surgery"}).sort(function(a,b){return a.start-b.start}),cap=capOf(),n=day.filter(function(a){return a.status!="No-show"}).length;
var d=pd(view.day),label=d.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"});
var h='<div class="top"><h1>'+label+'</h1><button class="btn" onclick="go(-1)" aria-label="Previous day">‹</button><button class="btn" onclick="view.day=off(0);render()">Today</button><button class="btn" onclick="go(1)" aria-label="Next day">›</button><button class="btn p" onclick="book()">Book surgery</button></div>';
h+='<div class="row" style="margin-bottom:10px;gap:8px">';for(var i=-3;i<=3;i++){var k=addDays(view.day,i),c=dayCount(k),ck=capOf(k);h+='<button class="btn pill'+(i==0?' on':'')+(c>=ck?' full':'')+'" onclick="view.day=\''+k+'\';render()"><b>'+pd(k).toLocaleDateString("en-US",{weekday:"short"})+' '+pd(k).getDate()+'</b><small>'+c+' / '+ck+'</small></button>'}h+='</div>';
var by={};day.forEach(function(a){if(a.status!="No-show"){by[a.svc]=(by[a.svc]||0)+1}});
h+='<div class="card"><p style="margin:0"><b>'+n+' of '+cap+' spots booked</b>'+(n>=cap?' <span class="chip w">Full</span>':'')+'</p>'+(Object.keys(by).length?'<p style="margin:6px 0 0;color:var(--mute)">'+Object.keys(by).map(function(k){return by[k]+' '+k.toLowerCase()}).join(" · ")+'</p>':'')+(U.role=="admin"?'<button class="btn sm" style="margin-top:8px" onclick="capForm()">Set capacity for this day</button>':'')+'</div>';
if(!day.length)return h+'<p class="empty">No animals booked for this day. Book a surgery to get started.</p>';
h+='<div class="card" style="margin-top:10px">'+day.map(function(a){var p=P(a.pet),flag=flagged(p,a.date);return '<button class="ap s-'+a.status.replace(" ","-")+(flag?" flag":"")+'" style="position:static;display:block;width:100%;text-align:left;margin:6px 0;height:auto;padding:10px" onclick="detail(\''+a.id+'\')"><b>'+esc(p.name)+' · '+esc(p.species||"Cat")+(p.w?' · '+p.w+' lb':'')+'</b>'+esc(a.svc)+(a.add&&a.add.length?' + '+a.add.length+' add-on'+(a.add.length>1?'s':''):'')+'<br>Drop-off '+hm(a.start)+' · '+esc(stLabel(a.status))+' · '+esc(p.owner)+(p.src?' · '+esc(p.src):'')+'</button>'}).join("")+'</div>';
return h}
function capForm(){var d=pd(view.day).toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"}),own=settings.caps&&settings.caps[view.day];
openSheet('<h2>Capacity for '+d+'</h2><p style="color:var(--mute)">How many animals can you take on this day? Other days keep their own capacity.</p><label for="cp_n">Animals this day</label><input id="cp_n" type="number" min="1" max="200" value="'+capOf(view.day)+'"><label style="display:flex;align-items:center;gap:8px;font-weight:600;margin-top:10px"><input type="checkbox" id="cp_d" style="width:22px;min-height:22px">Also use this as the default for days I have not set (now '+(+settings.cap||20)+')</label><div id="cp_err"></div><button class="btn p" style="width:100%;margin-top:10px" onclick="capSave()">Save</button>'+(own?'<button class="btn" style="width:100%;margin-top:8px" onclick="capClear()">Reset this day to the default</button>':''))}
function capSave(){var n=Math.round(+$("#cp_n").value);if(!(n>=1&&n<=200))return fail("cp_err","Enter a number from 1 to 200.");settings.caps=settings.caps||{};settings.caps[view.day]=n;if($("#cp_d").checked)settings.cap=n;save();closeSheet();render()}
function capClear(){if(settings.caps)delete settings.caps[view.day];save();closeSheet();render()}
var BK_PRE=null;
function bookD(pid){var h='<h2>Book surgery</h2><label for="bq">Find animal</label><input id="bq" type="search" placeholder="Search owner, name, or phone" oninput="bFilter()" autocomplete="off"><div id="bm" style="color:var(--mute);font-size:13px;margin-top:4px"></div><label for="bp">'+CFG.Animal+'</label><select id="bp" size="4" onchange="bPet();chkD()">'+petOpts("",pid||view.pet)+'</select>'+refSel();
h+='<label for="bs">Procedure</label><select id="bs" onchange="chkD()">'+Object.keys(CFG.svc).map(function(k){return '<option>'+k+'</option>'}).join("")+'</select>';
h+='<div class="row"><div><label for="bd">Surgery date</label><input id="bd" type="date" value="'+view.day+'" onchange="chkD()"></div><div><label for="bt">Drop-off time</label><select id="bt">';for(var t=420;t<=720;t+=15)h+='<option value="'+t+'"'+(t==480?' selected':'')+'>'+hm(t)+'</option>';
h+='</select></div></div><div id="bk_sg" style="display:none"><label for="bk_sn">If surgery, what procedure?</label><textarea id="bk_sn" rows="3" placeholder="e.g. Spay, pregnant. Watch for anesthesia sensitivity."></textarea><p style="color:var(--mute);font-size:13px;margin:4px 0">Surgery bookings appear on the Surgery calendar, not on clinic days.</p></div><div id="bk_ad"><label>Add-ons</label><div>'+CFG.addons.map(function(f){return '<label style="display:inline-flex;align-items:center;gap:6px;margin:4px 12px 4px 0;font-weight:600"><input type="checkbox" class="bk_ad" value="'+f+'" style="width:auto;min-height:0">'+f+'</label>'}).join("")+'</div></div><div id="bn"></div><button class="btn p" style="width:100%;margin-top:10px" onclick="confirmBookD()">Book it</button>';openSheet(h);if(BK_PRE){$("#bs").value=BK_PRE.svc;if(BK_PRE.date)$("#bd").value=BK_PRE.date;BK_PRE=null}chkD()}
function chkD(){var sv=$("#bs").value;$("#bk_sg").style.display=sv=="Surgery"?"":"none";$("#bk_ad").style.display=sv=="Surgery"?"none":"";var pid=$("#bp").value;if(!pid){$("#bn").innerHTML='<div class="note w">No animal matches. Try another name or phone, or add the animal in the '+CFG.Animals+' tab.</div>';return}
var p=P(pid),d=$("#bd").value,svc=$("#bs").value,n=[],cnt=d?dayCount(d):0;
if(d&&cnt>=capOf(d))n.push('<div class="note w">That day is full ('+cnt+' of '+capOf(d)+'). You can still book it, or pick another day.</div>');else if(d)n.push('<div class="note o">'+cnt+' of '+capOf(d)+' spots booked that day.</div>');
if(/^Spay/.test(svc)&&p.sex=="Male")n.push('<div class="note w">'+esc(p.name)+' is recorded as male. Check the procedure.</div>');
if(/^Neuter/.test(svc)&&p.sex=="Female")n.push('<div class="note w">'+esc(p.name)+' is recorded as female. Check the procedure.</div>');
if(p.fixed&&/^(Spay|Neuter)/.test(svc))n.push('<div class="note w">'+esc(p.name)+' is already recorded as spayed or neutered.</div>');
var vi=vaxIssues(p,d||off(0)).filter(function(x){return !/^No vaccine/.test(x)});if(vi.length)n.push('<div class="note a">Vaccine note: '+vi.join(", ")+'.</div>');
$("#bn").innerHTML=n.join("")}
function confirmBookD(){var pid=$("#bp").value,d=$("#bd").value;if(!pid||!d)return;var p=P(pid),svc=$("#bs").value,sn=clean($("#bk_sn").value),ad=svc=="Surgery"?[]:[].slice.call(document.querySelectorAll(".bk_ad:checked")).map(function(x){return x.value});if(svc=="Surgery"&&!sn)return fail("bn","Add what procedure the surgery is for.");
appts.push({id:"a"+Date.now(),pet:pid,staff:"",date:d,start:+$("#bt").value,dur:CFG.est(p,svc),svc:svc,status:"Booked",rec:0,note:"",add:ad,snote:svc=="Surgery"?sn:""});view.day=d;view.tab=svc=="Surgery"?"surg":"sched";if(svc=="Surgery")view.sm=d.slice(0,7)+"-01";save();closeSheet();render()}

/* ---------- Surgery calendar (rescue): free-text notes on a month calendar, separate from clinic days ---------- */
var surgs=[],SG_EDIT=null;
function surgBk(k){return appts.filter(function(a){return a.date==k&&a.svc=="Surgery"&&a.status!="No-show"}).sort(function(a,b){return a.start-b.start})}
function surgItems(k){var l=surgBk(k).map(function(a){var p=P(a.pet);return{time:a.start,text:(p?p.name:"Unknown")+" · "+(a.snote||"Surgery"),bk:1}}).concat(refsOn(k).map(function(r){return{time:r.sched_start==null?"":r.sched_start,text:r.payload.animal.name+" at "+r.to_name+" · "+wlab(r.work_status),bk:1}})).concat(surgOn(k).map(function(s){return{time:s.time,text:s.text}}));return l.sort(function(a,b){return (a.time===""?9999:a.time)-(b.time===""?9999:b.time)})}
function surgOn(k){return surgs.filter(function(s){return s.date==k}).sort(function(a,b){return (a.time===""?9999:a.time)-(b.time===""?9999:b.time)})}
function surgV(){var m=view.sm||(view.sm=off(0).slice(0,7)+"-01"),f=pd(m),y=f.getFullYear(),mo=f.getMonth(),st=new Date(y,mo,1-f.getDay(),12),today=off(0);
var h='<div class="top"><h1>'+f.toLocaleDateString("en-US",{month:"long",year:"numeric"})+'</h1><button class="btn" onclick="surgMove(-1)" aria-label="Previous month">‹</button><button class="btn" onclick="view.sm=off(0).slice(0,7)+\'-01\';render()">Today</button><button class="btn" onclick="surgMove(1)" aria-label="Next month">›</button><button class="btn p" onclick="BK_PRE={svc:\'Surgery\',date:\''+(today.slice(0,7)==m.slice(0,7)?today:m)+'\'};book()">Book surgery</button><button class="btn" onclick="surgDay(\''+(today.slice(0,7)==m.slice(0,7)?today:m)+'\')">Add note</button></div>';
h+='<p style="color:var(--mute);margin-top:-6px">Surgeries booked from an animal’s profile, plus notes. Bold entries are booked surgeries. This is separate from the clinic days roster.</p><div class="scal">'+["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(function(d){return '<div class="sh">'+d+'</div>'}).join("");
for(var i=0;i<42;i++){var d=new Date(st.getFullYear(),st.getMonth(),st.getDate()+i,12),k=key(d);if(i>=35&&d.getMonth()!=mo)break;
var ns=surgItems(k);h+='<button class="sc'+(d.getMonth()!=mo?' out':'')+(k==today?' now':'')+'" onclick="surgDay(\''+k+'\')" aria-label="'+d.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"})+', '+ns.length+' note'+(ns.length==1?'':'s')+'"><b>'+d.getDate()+'</b>'+ns.slice(0,3).map(function(s){return '<span class="sn"'+(s.bk?' style="font-weight:700"':'')+'>'+(s.time===""?'':hm(s.time).replace(":00","")+' ')+esc(s.text)+'</span>'}).join("")+(ns.length>3?'<span class="sn">+'+(ns.length-3)+' more</span>':'')+'</button>'}
return h+'</div>'}
function surgMove(n){var f=pd(view.sm||off(0).slice(0,7)+"-01");f.setMonth(f.getMonth()+n);view.sm=key(f).slice(0,7)+"-01";render()}
function bkHtml(k){var b=surgBk(k);return (refsOn(k).length?'<h3>At partner clinics</h3>'+refsOn(k).map(refLine).join(""):'')+(b.length?'<h3>Booked surgeries</h3>'+b.map(function(a){var p=P(a.pet)||{name:"Unknown",owner:""};return '<div class="card" style="padding:10px;margin:8px 0"><b>'+esc(p.name)+' · '+hm(a.start)+'</b> <span class="chip">'+esc(a.status)+'</span><p style="margin:4px 0;white-space:pre-wrap">'+esc(a.snote||"")+'</p><small style="color:var(--mute)">'+esc(p.owner)+'</small><br><button class="btn sm" onclick="detail(\''+a.id+'\')">Open</button>'+(p.id?' <button class="btn sm" onclick="view.pet=\''+p.id+'\';view.tab=\'pets\';closeSheet();render()">Profile</button>':'')+'</div>'}).join(""):'')+'<button class="btn sm" style="margin:6px 0" onclick="BK_PRE={svc:\'Surgery\',date:\''+k+'\'};book()">Book a surgery for an animal</button><h3 style="margin-top:12px">Notes</h3>'}
function surgDay(k){SG_EDIT=null;var ns=surgOn(k);
var h='<h2>'+pd(k).toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"})+'</h2>'+bkHtml(k)+(ns.length?ns.map(function(s){return '<div class="card" style="padding:10px;margin:8px 0"><b>'+(s.time===""?'No time set':hm(s.time))+'</b><p style="margin:4px 0;white-space:pre-wrap">'+esc(s.text)+'</p>'+(s.by?'<small style="color:var(--mute)">Added by '+esc(s.by)+'</small><br>':'')+'<button class="btn sm" onclick="surgEdit(\''+s.id+'\')">Edit</button> <button class="btn sm" onclick="surgDel(\''+s.id+'\')">Delete</button></div>'}).join(""):'<p class="empty" style="padding:0">No notes for this day yet.</p>');
h+='<h3 id="sg_h" style="margin-top:14px">Add a note</h3><label for="sg_tm">Time (optional)</label><select id="sg_tm"><option value="">No time</option>';for(var t=360;t<=1080;t+=15)h+='<option value="'+t+'">'+hm(t)+'</option>';
h+='</select><label for="sg_t">Note</label><textarea id="sg_t" rows="3" placeholder="e.g. Spay, tabby cat, trap T-14, caretaker bringing at 8"></textarea><div id="sg_err"></div><button class="btn p" id="sg_b" style="width:100%;margin-top:10px" onclick="surgSave(\''+k+'\')">Add note</button>';openSheet(h)}
function surgEdit(id){var s=surgs.find(function(x){return x.id==id});if(!s)return;SG_EDIT=id;$("#sg_tm").value=s.time===""?"":String(s.time);$("#sg_t").value=s.text;$("#sg_h").textContent="Edit note";$("#sg_b").textContent="Save changes";$("#sg_t").focus()}
function surgSave(k){var t=clean($("#sg_t").value),tm=$("#sg_tm").value;if(!t)return fail("sg_err","Write a note first.");tm=tm===""?"":+tm;
if(SG_EDIT){var s=surgs.find(function(x){return x.id==SG_EDIT});if(s){s.text=t;s.time=tm}}else surgs.push({id:"s"+Date.now(),date:k,time:tm,text:t,by:U?U.name:""});
save();render();surgDay(k)}
function surgDel(id){var s=surgs.find(function(x){return x.id==id});if(!s||!confirm("Delete this note?"))return;surgs=surgs.filter(function(x){return x.id!=id});save();render();surgDay(s.date)}
/* ---------- Partner clinics and referrals ---------- */
var PARTNERS=[],REFS=[],PCODE="";
async function loadPartners(){try{var r=await sb.rpc("my_partners");PARTNERS=r.error?[]:(r.data||[])}catch(e){PARTNERS=[]}}
async function loadRefs(){try{var r=await sb.from("referrals").select("*").order("created_at",{ascending:false});REFS=r.error?[]:(r.data||[])}catch(e){REFS=[]}}
async function loadRefsRender(){await loadRefs();softRender()}
function pendingIn(){return REFS.filter(function(r){return r.to_org==ORG&&r.status=="pending"})}
function updateNav(){var n=pendingIn().length,a=$("#navRefs"),b=$("#navPart");if(!a)return;a.style.display=(PARTNERS.length||REFS.length)?"":"none";a.innerHTML="<b>📨</b>Referrals"+(n?' <span class="chip w">'+n+'</span>':"");b.style.display=U&&U.role=="admin"?"":"none"}
function ptLabel(t){return (TYPES[t]||TYPES.grooming).label}
function when(k,t){return hm2(k)+(t!==""&&t!=null?" at "+hm(+t):"")}
function refSel(){if(!PARTNERS.length)return '';return '<label for="bpt">Book with</label><select id="bpt" onchange="refPick()"><option value="">This clinic (our schedule)</option>'+PARTNERS.map(function(o){return '<option value="'+o.id+'">'+esc(o.name)+' ('+ptLabel(o.org_type)+')</option>'}).join("")+'</select>'}
function refPick(){var v=$("#bpt").value;if(!v)return;var pid=$("#bp").value;if(!pid){$("#bpt").value="";var n=$("#bn");if(n)n.innerHTML='<div class="note w">Choose an animal first, then pick the clinic.</div>';return}refForm(pid,v)}
function refPayload(p,svc,date,time,notes){return{animal:{pid:p.id,name:p.name,species:p.species||"",breed:p.breed,w:p.w,sex:p.sex,fixed:!!p.fixed,age:age(p),born:p.born,ageTxt:p.ageTxt||"",coat:p.coat||"",flags:p.t.slice(),allergies:p.allergies.map(function(a){return a.cause+": "+a.effect}),medical:p.medical.filter(function(m){return !m.done}).map(function(m){return m.cond+(m.note?" ("+m.note+")":"")}),issues:p.issues.filter(function(m){return !m.done}).map(function(x){return x.area+", "+x.type+(x.note?" ("+x.note+")":"")}),vax:p.vax.map(function(v){return [v[0],v[1]||""]})},owner:{name:p.owner,phone:p.phone,phone2:p.phone2||""},request:{service:svc,date:date,time:time,notes:notes}}}
function refForm(pid,to){var p=P(pid),o=PARTNERS.find(function(x){return x.id==to});if(!p||!o)return;
var ex={vet:"e.g. Wellness exam, dental cleaning",rescue:"e.g. Spay, neuter, vaccines",grooming:"e.g. Full groom, nail trim"}[o.org_type]||"What do you need?";
var h='<h2>Request a booking at '+esc(o.name)+'</h2><p style="color:var(--mute)">'+esc(p.name)+' · '+esc(p.owner)+'. The clinic has to approve this before it goes on their schedule.</p>';
h+='<label for="rf_to">Clinic</label><select id="rf_to" onchange="refForm(\''+pid+'\',this.value)">'+PARTNERS.map(function(x){return '<option value="'+x.id+'"'+(x.id==to?' selected':'')+'>'+esc(x.name)+'</option>'}).join("")+'</select>';
h+='<label for="rf_s">What do you need?</label><input id="rf_s" placeholder="'+ex+'"><div class="row"><div><label for="rf_d">Preferred date</label><input id="rf_d" type="date" value="'+off(1)+'"></div><div><label for="rf_t">Preferred time (optional)</label><select id="rf_t"><option value="">Any time</option>';
for(var t=420;t<=1020;t+=30)h+='<option value="'+t+'">'+hm(t)+'</option>';
h+='</select></div></div><label for="rf_n">Notes for the clinic</label><textarea id="rf_n" rows="3" placeholder="Anything they should know"></textarea>';
h+='<div class="note o"><b>This shares:</b> name, species, breed, age, weight, sex, temperament flags, allergies, medical conditions, current issues, vaccine names and dates, and the owner’s name and phone. Nothing else.</div><label style="display:flex;gap:8px;align-items:flex-start;font-weight:600"><input type="checkbox" id="rf_c" style="width:22px;min-height:22px;margin-top:2px">The owner agrees to share this information with this clinic.</label><div id="rf_err"></div><button class="btn p" style="width:100%;margin-top:10px" onclick="refSend(\''+pid+'\')">Send request</button><button class="btn" style="width:100%;margin-top:8px" onclick="book(\''+pid+'\')">Back to our own schedule</button>';
openSheet(h)}
async function refSend(pid){var p=P(pid),to=$("#rf_to").value,s=clean($("#rf_s").value),d=$("#rf_d").value,t=$("#rf_t").value,n=clean($("#rf_n").value);
if(!s)return fail("rf_err","Say what you need.");if(!d)return fail("rf_err","Choose a preferred date.");if(!$("#rf_c").checked)return fail("rf_err","Confirm the owner agrees to share this information.");
$("#rf_err").innerHTML='<div class="note o">Sending…</div>';
var r=await sb.rpc("referral_send",{p_to:to,p_payload:refPayload(p,s,d,t===""?"":+t,n)});if(r.error)return fail("rf_err",esc(r.error.message));
await loadRefs();closeSheet();view.tab="refs";render()}
var WL={Ready:"Ready for pickup"},WLR={Booked:"Scheduled",Confirmed:"Confirmed","Checked in":"Dropped off","In progress":"In surgery or recovery",Ready:"Ready for pickup",Completed:"Completed"};
function wlab(s){return (TYPE=="rescue"?WLR[s]:WL[s])||s}
function refsOn(k){return REFS.filter(function(r){return r.from_org==ORG&&r.status=="accepted"&&r.sched_date==k})}
function refLine(r){return '<div class="card" style="padding:10px;margin:8px 0"><b>'+esc(r.payload.animal.name)+' · '+(r.sched_start==null?'':(TYPE=="rescue"?"Drop-off ":"")+hm(r.sched_start))+'</b> <span class="chip '+(r.work_status=="Ready"||r.work_status=="Completed"?"o":"a")+'">'+esc(wlab(r.work_status))+'</span><p style="margin:4px 0">At <b>'+esc(r.to_name)+'</b> · '+esc(r.payload.request.service)+'</p>'+(r.work_note?'<p style="margin:4px 0"><b>Clinic notes:</b> '+esc(r.work_note)+'</p>':'')+(r.payload.animal.pid&&P(r.payload.animal.pid)?'<button class="btn sm" onclick="view.pet=\''+r.payload.animal.pid+'\';view.tab=\'pets\';closeSheet();render()">Profile</button>':'')+'</div>'}
function partStrip(){var l=refsOn(view.day);return l.length?'<div class="note o" style="margin-bottom:10px"><b>At partner clinics today:</b> '+l.map(function(r){return esc(r.payload.animal.name)+' at '+esc(r.to_name)+(r.sched_start==null?'':', '+(TYPE=="rescue"?"drop-off ":"")+hm(r.sched_start))+' ('+esc(wlab(r.work_status))+')'}).join('; ')+'</div>':''}
function refSec(p){var l=REFS.filter(function(r){return r.from_org==ORG&&r.payload.animal.pid==p.id&&(r.status=="pending"||r.status=="accepted")});if(!l.length)return '';return '<h3 style="margin-top:16px">At partner clinics</h3>'+l.map(function(r){return '<div class="card" style="padding:10px;margin:8px 0"><b>'+esc(r.to_name)+'</b> · '+esc(r.payload.request.service)+'<br>'+(r.sched_date?hm2(r.sched_date)+(r.sched_start==null?'':' at '+hm(r.sched_start)):'Requested '+hm2(r.payload.request.date))+' <span class="chip '+(r.status=="pending"?"a":r.work_status=="Ready"||r.work_status=="Completed"?"o":"a")+'">'+(r.status=="pending"?"Waiting for approval":esc(wlab(r.work_status)))+'</span>'+(r.work_note?'<p style="margin:4px 0"><b>Clinic notes:</b> '+esc(r.work_note)+'</p>':'')+'</div>'}).join("")}
function refCard(r,incoming){var a=r.payload.animal,o=r.payload.owner,q=r.payload.request;
return '<div class="card" style="padding:12px;margin:8px 0"><div class="row" style="align-items:center"><b>'+esc(a.name)+' · '+esc(a.species||"")+' '+esc(a.breed||"")+'</b><span class="chip '+(r.status=="pending"?'a':r.status=="accepted"?'o':'w')+'" style="flex:0">'+(r.status=="pending"?'Waiting for approval':r.status=="accepted"?esc(wlab(r.work_status)):cap(r.status))+'</span></div>'
+'<p style="margin:6px 0">'+(incoming?'From <b>'+esc(r.from_name)+'</b>':'To <b>'+esc(r.to_name)+'</b>')+' · wants <b>'+esc(q.service)+'</b> on '+when(q.date,q.time)+'</p>'
+(r.reply_note?'<p style="margin:4px 0"><b>Reply:</b> '+esc(r.reply_note)+'</p>':'')+(r.work_note?'<p style="margin:4px 0"><b>Clinic notes:</b> '+esc(r.work_note)+'</p>':'')+'</div>'}
function refsV(){var inc=REFS.filter(function(r){return r.to_org==ORG}),out=REFS.filter(function(r){return r.from_org==ORG}),pend=inc.filter(function(r){return r.status=="pending"});
var h='<div class="top"><h1>Referrals</h1></div><p style="color:var(--mute);margin-top:-6px">Requests between you and your partner clinics. Start one from Book, by choosing a partner clinic.</p>';
h+='<h3>Requests to approve</h3>'+(pend.length?pend.map(function(r){var a=r.payload.animal,o=r.payload.owner,q=r.payload.request;
return '<div class="card" style="padding:12px;margin:8px 0"><b>'+esc(a.name)+' · '+esc(a.species||"")+' '+esc(a.breed||"")+'</b><p style="margin:6px 0">From <b>'+esc(r.from_name)+'</b> · wants <b>'+esc(q.service)+'</b> on '+when(q.date,q.time)+'</p><p style="margin:4px 0">'+esc(a.age||"")+' · '+(a.w?a.w+' lbs · ':'')+esc(a.sex||"")+(a.fixed?', fixed':'')+' · Owner: '+esc(o.name)+' '+esc(o.phone)+'</p>'
+(a.flags&&a.flags.length?'<p style="margin:4px 0"><b>Handling:</b> '+a.flags.map(esc).join(", ")+'</p>':'')+(a.allergies&&a.allergies.length?'<p style="margin:4px 0"><b>Allergies:</b> '+a.allergies.map(esc).join("; ")+'</p>':'')+(a.medical&&a.medical.length?'<p style="margin:4px 0"><b>Medical:</b> '+a.medical.map(esc).join("; ")+'</p>':'')+(a.issues&&a.issues.length?'<p style="margin:4px 0"><b>Current issues:</b> '+a.issues.map(esc).join("; ")+'</p>':'')+(q.notes?'<p style="margin:4px 0"><b>Notes:</b> '+esc(q.notes)+'</p>':'')
+'<button class="btn p" onclick="refAccept(\''+r.id+'\')">Accept and schedule</button> <button class="btn" onclick="refDecline(\''+r.id+'\')">Decline</button></div>'}).join(""):'<p class="empty" style="padding:0">Nothing waiting for approval.</p>');
h+='<h3 style="margin-top:16px">Sent by us</h3>'+(out.length?out.map(function(r){return refCard(r,false).replace(/<\/div>$/,(r.status=="pending"?'<button class="btn sm" onclick="refCancel(\''+r.id+'\')">Cancel request</button>':'')+'</div>')}).join(""):'<p class="empty" style="padding:0">You have not sent any requests yet.</p>');
var done=inc.filter(function(r){return r.status!="pending"}).slice(0,15);
h+='<h3 style="margin-top:16px">Answered requests</h3>'+(done.length?done.map(function(r){return refCard(r,true)}).join(""):'<p class="empty" style="padding:0">None yet.</p>');return h}
function refDecline(id){openSheet('<h2>Decline request</h2><label for="rd_n">Reason (optional, sent to them)</label><input id="rd_n" placeholder="e.g. Fully booked that week"><div id="rd_err"></div><button class="btn p" style="width:100%;margin-top:10px" onclick="refDeclineSave(\''+id+'\')">Decline</button>')}
async function refDeclineSave(id){var r=await sb.rpc("referral_respond",{p_id:id,p_accept:false,p_note:clean($("#rd_n").value)});if(r.error)return fail("rd_err",esc(r.error.message));await loadRefs();closeSheet();render()}
async function refCancel(id){if(!confirm("Cancel this request?"))return;var r=await sb.rpc("referral_cancel",{p_id:id});if(r.error){alert(r.error.message);return}await loadRefs();render()}
function refAccept(id){var r=REFS.find(function(x){return x.id==id});if(!r)return;var q=r.payload.request,a=r.payload.animal,keys=Object.keys(CFG.svc),svc=keys.find(function(k){return k!="Other"&&q.service.toLowerCase().indexOf(k.toLowerCase().split(" ")[0])>-1})||(keys.indexOf("Other")>-1?"Other":keys[0]);
var h='<h2>Schedule '+esc(a.name)+'</h2><p style="color:var(--mute)">From '+esc(r.from_name)+', wants '+esc(q.service)+'. Pick when it goes on your schedule.</p><label for="ra_s">'+(CFG.kind=="day"?"Procedure":"Appointment type")+'</label><select id="ra_s" onchange="refChk()">'+keys.map(function(k){return '<option'+(k==svc?' selected':'')+'>'+k+'</option>'}).join("")+'</select>';
if(CFG.kind=="cal")h+='<label for="ra_g">'+CFG.provider.charAt(0).toUpperCase()+CFG.provider.slice(1)+'</label><select id="ra_g" onchange="refChk()">'+STAFF.filter(function(s){return s.on}).map(function(s){return '<option value="'+s.id+'">'+s.name+'</option>'}).join("")+'</select>';
h+='<div class="row"><div><label for="ra_d">Date</label><input id="ra_d" type="date" value="'+q.date+'" onchange="refChk()"></div><div><label for="ra_t">'+(CFG.kind=="day"?"Drop-off time":"Start")+'</label><select id="ra_t" onchange="refChk()">';
var def=q.time!==""&&q.time!=null?+q.time:(CFG.kind=="day"?480:540);for(var t=(CFG.kind=="day"?420:START);t<=(CFG.kind=="day"?720:960);t+=15)h+='<option value="'+t+'"'+(t==def||(t<def&&t+15>def)?' selected':'')+'>'+hm(t)+'</option>';
h+='</select></div></div><label for="ra_n">Note back to them (optional)</label><input id="ra_n" placeholder="e.g. Bring records, no food after midnight"><div id="ra_w"></div><div id="ra_err"></div><button class="btn p" style="width:100%;margin-top:10px" onclick="refAcceptSave(\''+id+'\')">Accept and add to schedule</button>';
REFACC=id;openSheet(h);refChk()}
var REFACC=null;
function refVals(){var r=REFS.find(function(x){return x.id==REFACC}),a=r.payload.animal,svc=$("#ra_s").value,fake={w:+a.w||1,coat:COAT[a.coat]?a.coat:"Medium",over:0,species:a.species};return{r:r,svc:svc,staff:$("#ra_g")?$("#ra_g").value:"",date:$("#ra_d").value,start:+$("#ra_t").value,dur:CFG.est(fake,svc)}}
function refChk(){if(!$("#ra_s"))return;var v=refVals(),n=[];if(CFG.kind=="cal"&&conflict(v))n.push('<div class="note w">That '+CFG.provider+' already has an appointment then. Pick another time.</div>');
if(CFG.kind=="day"&&v.date&&dayCount(v.date)>=capOf(v.date))n.push('<div class="note w">That day is full ('+dayCount(v.date)+' of '+capOf(v.date)+'). You can still accept it.</div>');$("#ra_w").innerHTML=n.join("")}
async function refAcceptSave(id){var v=refVals(),r=v.r,a=r.payload.animal,o=r.payload.owner,q=r.payload.request;if(!v.date)return fail("ra_err","Choose a date.");if(CFG.kind=="cal"&&!v.staff)return fail("ra_err","Add a "+CFG.provider+" in the Team tab first.");if(CFG.kind=="cal"&&conflict(v))return fail("ra_err","That time is taken. Pick another.");
var note="Booked "+when(v.date,v.start)+($("#ra_n").value.trim()?" · "+clean($("#ra_n").value):"");$("#ra_err").innerHTML='<div class="note o">Saving…</div>';
var rs=await sb.rpc("referral_respond",{p_id:id,p_accept:true,p_note:note,p_date:v.date,p_start:v.start});if(rs.error)return fail("ra_err",esc(rs.error.message));
var dg=String(o.phone).replace(/\D/g,""),p=pets.find(function(x){return String(x.phone).replace(/\D/g,"")==dg&&x.name.toLowerCase()==String(a.name).toLowerCase()});
if(!p){p={id:"r"+r.id,name:a.name,breed:a.breed||"Unknown",w:+a.w||1,coat:CFG.coat?(COAT[a.coat]?a.coat:"Medium"):"",born:+a.born||new Date().getFullYear()-2,owner:o.name,phone:o.phone,t:(a.flags||[]).slice(),notes:"Referred from "+r.from_name+(q.notes?". "+q.notes:"."),over:0,every:0,vax:(a.vax||[]).map(function(x){return [x[0],x[1]||"",null,""]}),last:null,lastNote:"",phone2:o.phone2||"",ecName:"",ecPhone:"",ecRel:"",extra:[],sex:a.sex||"",fixed:!!a.fixed,sens:[],nails:"",dogs:"",
allergies:(a.allergies||[]).map(function(s){var k=s.indexOf(": ");return{cause:k>-1?s.slice(0,k):s,effect:k>-1?s.slice(k+2):"Not specified"}}),medical:(a.medical||[]).map(function(s){return{cond:s,note:"Referred",date:off(0),done:false}}),issues:(a.issues||[]).map(function(s){return{area:"Skin all over",type:"Other",note:s,date:off(0),done:false}}),species:CFG.species?(a.species||"Dog"):undefined,src:CFG.src?"Referred from "+r.from_name:undefined};if(CFG.ageMode=="approx"&&a.ageTxt)p.ageTxt=a.ageTxt;pets.push(p)}
var ap={id:"a"+Date.now(),pet:p.id,staff:v.staff,date:v.date,start:v.start,dur:v.dur,svc:v.svc,status:"Booked",rec:0,note:"Referral from "+r.from_name+": "+q.service+(q.notes?" ("+q.notes+")":""),ref:r.id,refSent:"Booked"};if(v.svc=="Surgery")ap.snote=q.service+(q.notes?": "+q.notes:"");appts.push(ap);
view.day=v.date;view.tab=v.svc=="Surgery"&&CFG.kind=="day"?"surg":"sched";if(view.tab=="surg")view.sm=v.date.slice(0,7)+"-01";save();await loadRefs();closeSheet();render()}
var RSYNC=false;
async function syncRefs(){if(RSYNC||!sb||!ORG)return;RSYNC=true;try{var ch=false;for(var i=0;i<appts.length;i++){var a=appts[i];if(a.ref&&a.refSent!=a.status){var r=await sb.rpc("referral_progress",{p_id:a.ref,p_work:a.status,p_note:(a.status=="Ready"||a.status=="Completed")&&a.co&&a.co.did?a.co.did:null});if(!r.error){a.refSent=a.status;ch=true}}}if(ch){save();await loadRefs()}}catch(e){}RSYNC=false}
/* Partners tab (admins only) */
function partV(){var h='<div class="top"><h1>Partner clinics</h1></div><p style="color:var(--mute);margin-top:-6px">Link up with another clinic on Alunify so you can send each other booking requests. Each request has to be approved before it goes on a schedule.</p>';
h+='<div class="card"><h3 style="margin-top:0">Your partner code</h3><p style="margin:4px 0;color:var(--mute)">Give this code to another clinic’s admin. They enter it under Link a partner. Only admins can see it.</p><div id="pt_code">'+(PCODE?'<p style="font-size:22px;font-weight:700;letter-spacing:1px;margin:8px 0">'+esc(PCODE)+'</p>':'')+'</div><button class="btn sm" onclick="partShow()">'+(PCODE?'Refresh':'Show my code')+'</button> <button class="btn sm" onclick="partNew()">Make a new code</button></div>';
h+='<div class="card" style="margin-top:10px"><h3 style="margin-top:0">Link a partner</h3><label for="pt_in">Their partner code</label><input id="pt_in" placeholder="PRT-XXXXXXXX" autocomplete="off"><div id="pt_msg"></div><button class="btn p" style="margin-top:8px" onclick="partLink()">Link</button></div>';
h+='<h3 style="margin-top:16px">Your partners</h3>'+(PARTNERS.length?PARTNERS.map(function(o){return '<div class="card" style="padding:12px;margin:8px 0"><div class="row" style="align-items:center"><div><b>'+esc(o.name)+'</b> <span class="chip">'+ptLabel(o.org_type)+'</span></div><button class="btn sm" style="flex:0" onclick="partUnlink(\''+o.id+'\')">Remove</button></div></div>'}).join(""):'<p class="empty" style="padding:0">No partners yet.</p>');return h}
async function partShow(){var r=await sb.rpc("partner_code_get");if(r.error){alert(r.error.message);return}PCODE=r.data;render()}
async function partNew(){if(!confirm("Make a new code? The old code stops working for new links. Existing partners stay linked."))return;var r=await sb.rpc("partner_code_new");if(r.error){alert(r.error.message);return}PCODE=r.data;render()}
async function partLink(){var c=clean($("#pt_in").value);if(!c)return fail("pt_msg","Enter their partner code.");var r=await sb.rpc("partner_link",{p_code:c});if(r.error)return fail("pt_msg",esc(r.error.message));await loadPartners();await loadRefs();render();var m=$("#pt_msg");if(m)m.innerHTML='<div class="note o">Linked with '+esc(r.data)+'.</div>'}
async function partUnlink(id){if(!confirm("Remove this partner? Existing requests stay on record."))return;var r=await sb.rpc("partner_unlink",{p_org:id});if(r.error){alert(r.error.message);return}await loadPartners();render()}
var pets,appts,sent,view={tab:"sched",day:off(0),pet:"p1",q:""};
function seed(){
pets=[
{id:"p1",name:"Biscuit",breed:"Goldendoodle",w:52,coat:"Doodle",born:2020,owner:"Priya Nair",phone:"(559) 555-0142",t:["Anxious","Dislikes dryers"],notes:"Sensitive ears. Owner wants a teddy-bear face.",over:20,every:6,vax:[["Rabies",off(200)],["Bordetella",off(-12)],["DHPP",off(300)]],last:off(-40),lastNote:"#5 blade body, scissor face. Matting behind ears (mild)."},
{id:"p2",name:"Mochi",breed:"Shih Tzu",w:14,coat:"Long",born:2018,owner:"Dana Whitfield",phone:"(559) 555-0177",t:["Loves treats"],notes:"Short topknot, no bows.",over:0,every:6,vax:[["Rabies",off(90)],["Bordetella",off(120)]],last:off(-41),lastNote:"#7 blade, topknot. Great behavior."},
{id:"p3",name:"Tank",breed:"Bernese Mountain Dog",w:105,coat:"Long",born:2019,owner:"Luis Ortega",phone:"(559) 555-0119",t:["Needs two people","Heavy shedder"],notes:"Bath, blow-out, and de-shed only.",over:30,every:8,vax:[["Rabies",off(40)],["Bordetella",off(60)]],last:off(-58),lastNote:"De-shed treatment, 2 passes. Hip pain, use the ramp."},
{id:"p4",name:"Pickles",breed:"Miniature Schnauzer",w:16,coat:"Medium",born:2021,owner:"Kim Tran",phone:"(559) 555-0188",t:["Bites if rushed","Muzzle"],notes:"Muzzle on for nails and face.",over:10,every:5,vax:[["Rabies",off(150)],["Bordetella",off(18)]],last:off(-34),lastNote:"Hand-stripped back, clippers on legs."},
{id:"p5",name:"Luna",breed:"Cavapoo",w:18,coat:"Doodle",born:2022,owner:"Priya Nair",phone:"(559) 555-0142",t:[],notes:"Puppy cut, 1 inch.",over:0,every:6,vax:[["Rabies",off(250)],["Bordetella",off(80)]],last:off(-20),lastNote:"1 inch all over. First time sitting still."},
{id:"p6",name:"Rex",breed:"German Shepherd",w:78,coat:"Medium",born:2017,owner:"Tom Briggs",phone:"(559) 555-0133",t:["Reactive to other dogs"],notes:"Book first slot of the day.",over:15,every:8,vax:[["Rabies",off(-3)],["Bordetella",off(30)]],last:off(-65),lastNote:"Bath and de-shed."},
{id:"p7",name:"Nori",breed:"Pomeranian",w:7,coat:"Long",born:2023,owner:"Aiko Mori",phone:"(559) 555-0160",t:["Nervous with clippers"],notes:"Scissor only if possible.",over:0,every:6,vax:[["Rabies",off(200)],["Bordetella",off(45)]],last:off(-30),lastNote:"Scissor trim, bath."}];
appts=[
{id:"a1",pet:"p6",staff:"m",date:off(0),start:480,dur:105,svc:"Bath and brush",status:"Checked in",rec:0,note:""},
{id:"a2",pet:"p2",staff:"j",date:off(0),start:510,dur:60,svc:"Full groom",status:"In progress",rec:6,note:""},
{id:"a3",pet:"p1",staff:"m",date:off(0),start:630,dur:165,svc:"Full groom",status:"Confirmed",rec:6,note:""},
{id:"a4",pet:"p4",staff:"d",date:off(0),start:600,dur:90,svc:"Full groom",status:"Confirmed",rec:5,note:""},
{id:"a5",pet:"p7",staff:"j",date:off(0),start:660,dur:60,svc:"Full groom",status:"Booked",rec:6,note:""},
{id:"a6",pet:"p3",staff:"d",date:off(0),start:780,dur:150,svc:"Bath and brush",status:"Booked",rec:8,note:""},
{id:"a7",pet:"p5",staff:"j",date:off(1),start:540,dur:75,svc:"Full groom",status:"Booked",rec:6,note:""},
{id:"a8",pet:"p6",staff:"m",date:off(3),start:480,dur:105,svc:"Bath and brush",status:"Booked",rec:8,note:""}];
sent={}}
function P(id){return pets.find(function(p){return p.id==id})}
function est(p,svc){return CFG.est(p,svc)}
function vaxIssues(p,date){if(!p.vax.length)return ["No vaccine record on file"];return p.vax.filter(function(v){return v[1]&&v[1]<=date}).map(function(v){return v[0]+(v[1]<off(0)?" expired ":" expires ")+hm2(v[1])})}
function setType(t){TYPE=TYPES[t]?t:"grooming";CFG=TYPES[TYPE];SVC=CFG.svc;QS=CFG.qs.map(function(q){return q.q});OBS=CFG.obs;CONC=CFG.conc;FLAGS=CFG.flags;
var n=document.querySelectorAll("nav button");n.forEach(function(b){if(b.dataset.t=="pets")b.innerHTML="<b>🐾</b>"+CFG.Animals;if(b.dataset.t=="sched")b.innerHTML="<b>📅</b>"+CFG.sched;if(b.dataset.t=="surg")b.style.display=CFG.kind=="day"?"":"none"});if(CFG.kind!="day"&&view.tab=="surg")view.tab="sched";
var sb2=document.querySelector(".sub");if(sb2)sb2.textContent=CFG.label+" scheduler"}
function tpw(c,id){var e=$("#"+id);if(e)e.type=c.checked?"text":"password"}
function pwT(id){return '<label style="display:flex;align-items:center;gap:8px;font-weight:600;margin:6px 0;min-height:32px"><input type="checkbox" style="width:20px;min-height:20px" onchange="tpw(this,\''+id+'\')">Show password</label>'}
function badOf(q){var o=CFG.qs.find(function(z){return z.q==q});return o?o.bad:"Yes"}
function extraLine(p){return (p.src?'<br>Source: '+esc(p.src)+(p.trap?' · Trap '+esc(p.trap):'')+(p.colony?' · '+esc(p.colony):''):'')+(p.chip?'<br>Microchip: '+esc(p.chip):'')}
function ageField(){if(CFG.ageMode=="approx")return '<div><label for="np_y">Approximate age</label><select id="np_y"><option value="">Choose</option>'+AGES.map(function(a,i){return '<option value="'+i+'">'+a[0]+'</option>'}).join("")+'</select></div>';return '<div><label for="np_y">Birth year</label><input id="np_y" type="number" min="1995" max="'+new Date().getFullYear()+'" inputmode="numeric"></div>'}
var AGES=[["Under 6 months",0],["6 months to 1 year",1],["1 to 3 years",2],["3 to 7 years",5],["7 years or older",9]];
function ageYear(){var v=$("#np_y").value;if(CFG.ageMode=="approx")return v===""?0:new Date().getFullYear()-AGES[+v][1];return +v}
function typeFields(){var h='';if(CFG.species)h+='<label for="np_sp">Species</label><select id="np_sp"><option>'+(TYPE=="rescue"?"Cat":"Dog")+'</option><option>'+(TYPE=="rescue"?"Dog":"Cat")+'</option><option>Other</option></select>';
if(CFG.src)h+='<label for="np_src">Where is this animal from?</label><select id="np_src"><option>Owned pet</option><option>Community cat (TNR)</option><option>Rescue or foster animal</option></select><div class="row"><div><label for="np_tr">Trap number (optional)</label><input id="np_tr"></div><div><label for="np_co">Colony location (optional)</label><input id="np_co"></div></div>';
if(CFG.microchip)h+='<label for="np_mc">Microchip number (optional)</label><input id="np_mc" inputmode="numeric">';return h}
function typeVals(){var o={};if(CFG.species)o.species=$("#np_sp").value;if(CFG.src){o.src=$("#np_src").value;o.trap=clean($("#np_tr").value);o.colony=clean($("#np_co").value)}if(CFG.microchip)o.chip=clean($("#np_mc").value);if(CFG.ageMode=="approx")o.ageTxt=AGES[+$("#np_y").value][0];return o}
function handlingH(){var h='';if(CFG.handling)h+='<label>Sensitive areas (go gently)</label><div>'+SENS.map(function(f){return '<label style="display:inline-flex;align-items:center;gap:6px;margin:4px 12px 4px 0;font-weight:600"><input type="checkbox" class="np_s" value="'+f+'" style="width:auto;min-height:0">'+f+'</label>'}).join("")+'</div><label for="np_nl">Nail trims</label><select id="np_nl"><option value="">Not assessed</option><option>Easy</option><option>Mild resistance</option><option>Strong resistance</option><option>Will not allow</option></select>';
return h+'<label for="np_dg">'+CFG.dogsL+'</label><select id="np_dg"><option value="">Not assessed</option><option>Comfortable</option><option>Nervous</option><option>Reactive, keep separated</option></select>'}
function rebookH(){if(!CFG.repeat.length)return '';return '<label for="np_e">Rebook</label><select id="np_e"><option value="0"'+(CFG.everyDef?'':' selected')+'>One time</option>'+CFG.repeat.map(function(n){return '<option value="'+n+'"'+(n==CFG.everyDef?' selected':'')+'>Every '+n+' weeks</option>'}).join("")+'</select>'}
function repH(){return '<option value="0">One time</option>'+CFG.repeat.map(function(n){return '<option value="'+n+'">Every '+n+' weeks</option>'}).join("")}
function condH(){return '<label for="ci_mt">'+CFG.cond.label+'</label><select id="ci_mt">'+CFG.cond.opts.map(function(o){return '<option>'+o+'</option>'}).join("")+'</select>'+(CFG.wt?'<label for="ci_wt">Weight today (lbs)</label><input id="ci_wt" type="number" min="0.5" step="0.1" inputmode="decimal">':'')}
function hm2(k){return pd(k).toLocaleDateString("en-US",{month:"short",day:"numeric"})}
function age(p){if(p.ageTxt)return p.ageTxt;var a=new Date().getFullYear()-p.born;return a+(a==1?" yr":" yrs")}
function tchips(p){return p.t.map(function(t){var bad=/bite|muzzle|reactive|two people/i.test(t);return '<span class="chip '+(bad?"w":"")+'">'+t+'</span>'}).join("")}
function flagged(p,date){return vaxIssues(p,date).length>0||p.medical.some(function(m){return !m.done})||p.issues.some(function(x){return !x.done})||/^Reactive/.test(p.dogs)||p.t.some(function(t){return /bite|muzzle|reactive/i.test(t)})}
function futureAppt(pid){return appts.some(function(a){return a.pet==pid&&a.date>=off(0)&&a.status!="No-show"})}

function render(){if(!gate())return;$("#navTeam").style.display=U.role=="admin"?"":"none";updateNav();
document.querySelectorAll("nav button").forEach(function(b){b.classList.toggle("on",b.dataset.t==view.tab)});
var m=$("#main");m.innerHTML=who()+(view.tab=="sched"?partStrip()+sched():view.tab=="refs"?refsV():view.tab=="part"&&U.role=="admin"?partV():view.tab=="surg"&&CFG.kind=="day"?surgV():view.tab=="pets"?petsV():view.tab=="team"&&U.role=="admin"?teamV():msgs())}
function $(s){return document.querySelector(s)}

function sched(){if(CFG.kind=="day")return dayV();if(!STAFF.some(function(s){return s.on}))return '<div class="top"><h1>Schedule</h1></div><div class="card"><p>No '+CFG.provider+'s yet. '+(U.role=="admin"?'Add employees in the Team tab and tick “Appears on the calendar as a '+CFG.provider+'”.':'Ask an admin to add a '+CFG.provider+'.')+'</p></div>';
var day=appts.filter(function(a){return a.date==view.day});
var d=pd(view.day),label=d.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"});
var h='<div class="top"><h1>'+label+'</h1><button class="btn" onclick="go(-1)" aria-label="Previous day">‹</button><button class="btn" onclick="view.day=off(0);render()">Today</button><button class="btn" onclick="go(1)" aria-label="Next day">›</button>'+(view.staff?'<button class="btn" onclick="pickStaff(null)">Show all staff</button>':'')+'<button class="btn p" onclick="book()">Book appointment</button></div>';
var vis=STAFF.filter(function(s){return (!view.staff||view.staff==s.id)&&(s.on||day.some(function(a){return a.staff==s.id}))});
h+='<div class="row" style="margin-bottom:10px;gap:8px">'+STAFF.filter(function(s){return s.on}).map(function(s){var n=day.filter(function(a){return a.staff==s.id}).length;return '<button class="btn pill'+(view.staff==s.id?' on':'')+'" style="--sc:var(--st-'+s.id+')" aria-pressed="'+(view.staff==s.id)+'" onclick="pickStaff(\''+s.id+'\')"><i class="dot"></i>'+s.name+'<small>'+n+(n==1?' appt':' appts')+'</small></button>'}).join("")+'</div>';
h+='<div class="cal" style="grid-template-columns:52px repeat('+vis.length+',minmax(170px,1fr))"><div class="chd"></div>'+vis.map(function(s){return '<button class="chd stf" style="--sc:var(--st-'+s.id+')" onclick="pickStaff(\''+s.id+'\')" aria-label="'+(view.staff?'Show all staff':'Show only '+s.name)+'"><i class="dot"></i>'+s.name+'<small>'+s.role+'</small></button>'}).join("");
h+='<div class="tcol">';for(var t=START;t<END;t+=60)h+='<span style="top:'+((t-START)*PX)+'px">'+hm(t).replace(":00","")+'</span>';h+='</div>';
vis.forEach(function(s){h+='<div class="col">';
layout(day.filter(function(a){return a.staff==s.id})).forEach(function(x){var a=x.a,p=P(a.pet);
h+='<button class="ap s-'+a.status.replace(" ","-")+(flagged(p,a.date)?" flag":"")+'" style="--sc:var(--st-'+s.id+');top:'+((a.start-START)*PX)+'px;height:'+(a.dur*PX-3)+'px;left:calc(4px + (100% - 8px) * '+(x.l/x.n)+');width:calc((100% - 8px) / '+x.n+' - 3px)" onclick="detail(\''+a.id+'\')"><b>'+p.name+' · '+SIZE[sizeOf(p.w)]+'</b>'+a.svc+'<br>'+hm(a.start)+(a.rec?' · every '+a.rec+' wks':'')+' · '+a.status+'<br>'+(p.t[0]?'<span class="chip '+(flagged(p,a.date)?"w":"")+'">'+p.t[0]+'</span>':'')+'</button>'});
h+='</div>'});
h+='</div>';
if(!day.length)h+='<p class="empty">No appointments this day. Book one to get started.</p>';
return h}
function go(n){view.day=addDays(view.day,n);render()}

function petsV(){
var p=P(view.pet);
var h='<div class="top"><h1>'+CFG.Animals+'</h1><button class="btn p" onclick="addPet()">Add '+CFG.animal+'</button></div><div class="split"><div><input id="ps" type="search" placeholder="Search by owner name or phone" aria-label="Search pets by owner name or phone" value="'+clean(view.q)+'" oninput="srch(this.value)" style="margin-bottom:10px"><div class="plist" id="pl">'+plist()+'</div></div>';
if(!p)return h+'<div class="card"><p class="empty">No '+CFG.Animals.toLowerCase()+' yet. Use Add '+CFG.animal+' to create the first one.</p></div></div>';var ups=appts.filter(function(a){return a.pet==p.id&&a.date>=off(0)}).sort(function(a,b){return a.date<b.date?-1:1});
h+='<div class="card"><div class="row" style="align-items:center"><h2 style="font-size:24px">'+p.name+(p.deceased?' <span class="chip">Deceased</span>':'')+'</h2><div style="text-align:right">'+(p.deceased?'':'<button class="btn p" onclick="book(\''+p.id+'\')">Book</button> ')+'<button class="btn" onclick="addPet(\''+p.id+'\')">Edit profile</button></div></div>';
h+='<p>'+(CFG.species&&p.species?p.species+' · ':'')+p.breed+' · '+p.w+' lbs'+(CFG.kind=="cal"?' ('+SIZE[sizeOf(p.w)]+')':'')+(CFG.coat?' · '+p.coat+' coat':'')+' · '+age(p)+' · '+sexTxt(p)+extraLine(p)+'<br>'+CFG.ownerL+': '+p.owner+' · '+p.phone+(p.phone2?' · '+p.phone2:'')+(p.ecName?'<br>Emergency contact: '+p.ecName+(p.ecRel?' ('+p.ecRel+')':'')+(p.ecPhone?' · '+p.ecPhone:''):'<br><span class="chip a">No emergency contact</span>')+'</p>'+B('editCt',p.id,'Edit contacts')+'<div>'+(tchips(p)||'<span class="chip o">No behavior flags</span>')+'</div>';
h+=''+care(p)+'<h3 style="margin-top:16px">'+CFG.notesL+'</h3><p>'+p.notes+'</p>'+(p.last?'<p><b>Last visit ('+hm2(p.last)+'):</b> '+p.lastNote+'</p>':'<p><b>Last visit:</b> None yet. This is a new pet.</p>')+(CFG.kind=="cal"?'<p>Usually runs '+p.over+' min over the standard time. '+(p.every?'Rebook every '+p.every+' weeks.':'One-time visit, no rebook reminders.')+'</p>':'');
h+=vaxSec(p);
h+='<h3 style="margin-top:16px">Upcoming</h3>'+(ups.length?ups.map(function(a){return '<p style="margin:4px 0">'+hm2(a.date)+' at '+hm(a.start)+' · '+a.svc+'</p>'}).join(""):'<p class="empty" style="padding:0">Nothing booked.</p>')+refSec(p)+decSec(p)+'</div></div>';
return h}

function clean(s){return String(s).replace(/[<>&"]/g,"").trim()}
var SENS=["Face","Ears","Eyes","Paws","Legs","Tail","Underside","Back and hips"],AREAS=SENS.concat(["Neck","Skin all over"]),ITYPES=["Irritation","Rash","Sensitivity","Hot spot","Lump or bump","Other"];
function opts(a){return a.map(function(k){return '<option>'+k+'</option>'}).join("")}
function alRow(){return '<div class="row" style="margin-bottom:6px"><input placeholder="Cause, e.g. chicken treats" aria-label="Allergy cause"><input placeholder="Effect, e.g. itchy skin" aria-label="Allergy effect"></div>'}
function issRow(){return '<div class="row" style="margin-bottom:6px"><select aria-label="Area of concern"><option value="">Area of concern</option>'+opts(AREAS)+'</select><select aria-label="Issue type">'+opts(ITYPES)+'</select><input placeholder="Details (optional)" aria-label="Issue details"></div>'}
function addRowA(){$("#np_al").insertAdjacentHTML("beforeend",alRow())}
function addRowI(){$("#np_is").insertAdjacentHTML("beforeend",issRow())}
function readAl(sel){return [].slice.call(document.querySelectorAll(sel+" .row")).filter(function(r){var i=r.querySelectorAll("input");return i[0].value.trim()||i[1].value.trim()}).map(function(r){var i=r.querySelectorAll("input");return{cause:clean(i[0].value)||"Unknown cause",effect:clean(i[1].value)||"Not specified",_i:r.dataset.i}})}
function readIs(sel){return [].slice.call(document.querySelectorAll(sel+" .row")).filter(function(r){return r.querySelector("select").value}).map(function(r){var s=r.querySelectorAll("select");return{area:s[0].value,type:s[1].value,note:clean(r.querySelector("input").value),date:off(0),done:false,_i:r.dataset.i}})}
var QS=[],CONC=[],OBS=[];
function alertsFor(p,date){var l=[];
vaxIssues(p,date).forEach(function(v){l.push(["Vaccine",v+". Confirm a current record or a signed waiver."])});
p.allergies.forEach(function(a){l.push(["Allergy",a.cause+": "+a.effect])});
p.medical.forEach(function(m){if(!m.done)l.push(["Medical",m.cond+(m.note?" ("+m.note+")":"")])});
p.issues.forEach(function(x){if(!x.done)l.push(["Issue",x.area+", "+x.type.toLowerCase()+(x.note?" ("+x.note+")":"")+", noted "+hm2(x.date)])});
p.t.forEach(function(t){l.push(["Behavior",t])});
if(p.sens.length)l.push(["Sensitive",p.sens.join(", ")+". Go gently."]);
if(p.nails&&p.nails!="Easy")l.push(["Nails",p.nails])
if(p.dogs&&p.dogs!="Comfortable")l.push(["Other dogs",p.dogs+". Use a separate crate or area."]);
return l}
function checkIn(id){var a=appts.find(function(x){return x.id==id}),p=P(a.pet),al=alertsFor(p,a.date);
var h='<h2>Check in '+p.name+'</h2><p style="color:var(--mute)">'+p.breed+' · '+p.w+' lbs · '+a.svc+' · owner '+p.owner+'</p>';
h+='<h3>1. Review alerts</h3>'+(al.length?'<p style="color:var(--mute);margin:2px 0">Tick each one once you have read it.</p>'+al.map(function(x){return '<label style="display:flex;gap:10px;align-items:flex-start;font-weight:400;margin:6px 0"><input type="checkbox" class="ci_al" style="width:22px;min-height:22px;margin-top:2px"><span><span class="chip '+(x[0]=="Vaccine"||x[0]=="Allergy"||x[0]=="Issue"||x[0]=="Medical"?"w":"a")+'">'+x[0]+'</span> '+x[1]+'</span></label>'}).join(""):'<div class="note o">No alerts on file for '+p.name+'.</div>')+(p.lastNote?'<p><b>Last time:</b> '+p.lastNote+'</p>':'');
h+='<h3 style="margin-top:16px">2. Ask the owner</h3>'+QS.map(function(q,i){return '<label for="ci_q'+i+'">'+q+'</label><div class="row"><select id="ci_q'+i+'" style="max-width:130px"><option value="">Choose</option><option>No</option><option>Yes</option></select><input id="ci_d'+i+'" placeholder="If yes, details" aria-label="Details"></div>'}).join("");
if(CFG.shave)h+='<label for="ci_sh">If the coat is badly matted, may we shave it short?</label><select id="ci_sh"><option value="">Choose</option><option>Yes</option><option>No, call me first</option></select>';
h+='<h3 style="margin-top:16px">3. Look the '+CFG.animal+' over</h3><div>'+OBS.map(function(o,i){return '<label style="display:inline-flex;align-items:center;gap:6px;margin:4px 12px 4px 0;font-weight:600"><input type="checkbox" class="ci_ob" value="'+i+'" style="width:auto;min-height:0">'+o[0]+'</label>'}).join("")+'</div>'+condH()+'<label for="ci_nt">Notes for the '+CFG.provider+'</label><textarea id="ci_nt" rows="2"></textarea>';
h+='<h3 style="margin-top:16px">4. Pickup</h3><label for="ci_pk">Who will pick up?</label><input id="ci_pk" value="'+p.owner+'"><label for="ci_ph">Best number today</label><input id="ci_ph" type="tel" value="'+p.phone+'"><div class="row"><div><label for="ci_en">Emergency contact</label><input id="ci_en" value="'+p.ecName+'"></div><div><label for="ci_ep">Emergency phone</label><input id="ci_ep" type="tel" value="'+p.ecPhone+'"></div></div><div id="ci_err"></div><button class="btn p" style="width:100%;margin-top:10px" onclick="doCheckIn(\''+id+'\')">Complete check-in</button>';
openSheet(h)}
function doCheckIn(id){var a=appts.find(function(x){return x.id==id}),p=P(a.pet),err=[];
var un=[].slice.call(document.querySelectorAll(".ci_al")).filter(function(c){return !c.checked}).length;
if(un)err.push(un+" alert"+(un>1?"s":"")+" not yet reviewed");
var ans=QS.map(function(q,i){return{q:q,a:$("#ci_q"+i).value,d:clean($("#ci_d"+i).value)}});
if(ans.some(function(x){return !x.a})||(CFG.shave&&!$("#ci_sh").value))err.push("answer every owner question");
CFG.qs.forEach(function(q,i){if(q.must&&ans[i].a==q.bad)err.push(q.short+". This must be resolved before surgery")});
if(CFG.wt&&!(+$("#ci_wt").value>0))err.push("enter today’s weight");
if(!clean($("#ci_pk").value))err.push("name the pickup person");if(!clean($("#ci_en").value)||!clean($("#ci_ep").value))err.push("add an emergency contact");
if(err.length){$("#ci_err").innerHTML='<div class="note w">Before you finish: '+err.join("; ")+'.</div>';return}
var obs=[].slice.call(document.querySelectorAll(".ci_ob:checked")).map(function(c){return OBS[+c.value]});
obs.forEach(function(o){if(o[1])p.issues.push({area:o[1],type:o[2],note:o[3],date:off(0),done:false})});
ans.forEach(function(x,i){var q=CFG.qs[i];if(x.a!=q.bad)return;if(q.save=="issue")p.issues.push({area:"Skin all over",type:"Sensitivity",note:x.d||"Reported by owner at check-in",date:off(0),done:false});if(q.save=="medical")p.medical.push({cond:x.d||q.short,note:"Reported by owner at check-in, confirm details",date:off(0),done:false});if(q.save=="allergy")p.allergies.push({cause:x.d||"Unspecified",effect:"Reported at check-in, confirm details"})});
if(CFG.wt)p.w=+$("#ci_wt").value;
pets.forEach(function(q){if(q.phone==p.phone){q.ecName=clean($("#ci_en").value);q.ecPhone=fmtPh($("#ci_ep").value)}});
a.ci={at:new Date().toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}),ans:ans,obs:obs.map(function(o){return o[0]}),mat:$("#ci_mt").value,sh:$("#ci_sh")?$("#ci_sh").value:"",note:clean($("#ci_nt").value),pk:clean($("#ci_pk").value),ph:clean($("#ci_ph").value)};
a.status="Checked in";save();render();detail(id)}
function ciBanner(a,p){var c=a.ci;
if(!c)return (a.status=="Booked"||a.status=="Confirmed"||a.status=="Checked in")?'<button class="btn p" style="width:100%;margin:10px 0" onclick="checkIn(\''+a.id+'\')">Start check-in</button>':'';
var h='<div class="note o">Checked in at '+c.at+'. Pickup: '+c.pk+' ('+c.ph+').</div>',f=[];
c.ans.forEach(function(x){var o=CFG.qs.find(function(z){return z.q==x.q});if(x.a==(o?o.bad:"Yes"))f.push((o&&o.short?o.short:x.q.replace(/^Any /,"").replace(/\?$/,""))+(x.d?": "+x.d:""))});
c.obs.forEach(function(o){f.push(o)});
if(c.mat&&c.mat!=CFG.cond.opts[0])f.push(CFG.cond.label+": "+c.mat.toLowerCase());
if(f.length)h+='<div class="note w"><b>Flagged at check-in:</b> '+f.join("; ")+'</div>';
if(CFG.shave&&c.mat=="Severe"&&c.sh!="Yes")h+='<div class="note w">Owner has not approved a shave-down. Call before cutting.</div>';
if(c.note)h+='<p><b>Check-in note:</b> '+c.note+'</p>';
return h}
function sexTxt(p){return p.sex?p.sex+(p.fixed?(p.sex=="Female"?", spayed":", neutered"):", intact"):"Sex not recorded"}
function fxLabel(){var v=$("#np_sx").value;$("#np_fxt").textContent=v=="Female"?"Spayed":v=="Male"?"Neutered":"Spayed or neutered"}
function medRow(){return '<div class="row" style="margin-bottom:6px"><input placeholder="Condition, e.g. diabetes, arthritis" aria-label="Medical condition"><input placeholder="Medication or handling notes" aria-label="Medication or handling notes"></div>'}
function addRowM(){$("#np_md").insertAdjacentHTML("beforeend",medRow())}
function readMed(sel){return [].slice.call(document.querySelectorAll(sel+" .row")).filter(function(r){return r.querySelector("input").value.trim()}).map(function(r){var i=r.querySelectorAll("input");return{cond:clean(i[0].value),note:clean(i[1].value),date:off(0),done:false,_i:r.dataset.i}})}
function medList(p){var a=p.medical.map(function(m,i){return [m,i]}).filter(function(r){return !r[0].done});
return a.length?a.map(function(r){var m=r[0];return '<div class="msg" style="grid-template-columns:1fr auto"><div><span class="chip w">Medical</span><b>'+m.cond+'</b> · noted '+hm2(m.date)+(m.note?'<p>'+m.note+'</p>':'')+'</div>'+B('endMed',p.id+'|'+r[1],'Remove')+'</div>'}).join(""):'<p class="empty" style="padding:0">None recorded.</p>'}
function addMed(id){openSheet('<h2>Add medical condition for '+P(id).name+'</h2><p style="color:var(--mute)">Add the condition and any medication or handling notes.</p><div id="ex_md">'+medRow()+'</div><button class="btn p" style="width:100%;margin-top:10px" onclick="saveMed(\''+id+'\')">Save condition</button>')}
function saveMed(id){var l=readMed("#ex_md");if(!l.length)return;P(id).medical=P(id).medical.concat(l);save();closeSheet();render()}
function endMed(k){var a=k.split("|");P(a[0]).medical[+a[1]].done=true;save();render()}
function fmtPh(s){var d=String(s).replace(/\D/g,"");return d.length==10?"("+d.slice(0,3)+") "+d.slice(3,6)+"-"+d.slice(6):clean(s)}
function notesSec(p){var n=p.extra.slice().reverse();
return '<h3 style="margin-top:16px">Additional notes</h3>'+(n.length?n.map(function(x){return '<div class="msg" style="grid-template-columns:1fr"><div><small style="color:var(--mute)">'+hm2(x.date)+'</small><p style="color:var(--ink);margin:2px 0 0">'+x.text+'</p></div></div>'}).join(""):'<p class="empty" style="padding:0">No extra notes.</p>')+B('addNote',p.id,'Add note')}
function addNote(id){openSheet('<h2>Add note for '+P(id).name+'</h2><label for="ex_nt">Note</label><textarea id="ex_nt" rows="4" placeholder="Anything else the next groomer should know"></textarea><button class="btn p" style="width:100%;margin-top:10px" onclick="saveXNote(\''+id+'\')">Save note</button>')}
function saveXNote(id){var t=clean($("#ex_nt").value);if(!t)return;P(id).extra.push({text:t,date:off(0)});save();closeSheet();render()}
function editCt(id){var p=P(id);openSheet('<h2>Contacts for '+p.name+'</h2><p style="color:var(--mute)">Owner: '+p.owner+' · '+p.phone+'. Changes apply to all of this owner’s pets.</p><label for="ec_p2">Secondary phone</label><input id="ec_p2" type="tel" value="'+p.phone2+'"><label for="ec_n">Emergency contact name</label><input id="ec_n" value="'+p.ecName+'"><label for="ec_p">Emergency contact phone</label><input id="ec_p" type="tel" value="'+p.ecPhone+'"><label for="ec_r">Relationship</label><input id="ec_r" value="'+p.ecRel+'" placeholder="e.g. spouse, neighbor"><button class="btn p" style="width:100%;margin-top:10px" onclick="saveCt(\''+id+'\')">Save contacts</button>')}
function saveCt(id){var p=P(id);pets.forEach(function(q){if(q.phone==p.phone){q.phone2=fmtPh($("#ec_p2").value);q.ecName=clean($("#ec_n").value);q.ecPhone=fmtPh($("#ec_p").value);q.ecRel=clean($("#ec_r").value)}});save();closeSheet();render()}
function optsSel(a,v){return a.map(function(k){return '<option'+(k==v?' selected':'')+'>'+k+'</option>'}).join("")}
var CO=null;
function checkOut(id){var a=appts.find(function(x){return x.id==id}),p=P(a.pet);CO={id:id,list:[],edited:false};
if(CFG.cond.toConc!=null&&a.ci&&a.ci.mat&&a.ci.mat!=CFG.cond.opts[0])CO.list.push({c:CFG.cond.toConc,area:"",sev:a.ci.mat,note:"Found at check-in",tell:true,prof:false,vet:false});
var h='<h2>'+CFG.coTitle+' '+p.name+'</h2><p style="color:var(--mute)">'+a.svc+'. '+CFG.coSub+'</p>';
h+='<label for="co_did">'+CFG.didL+'</label><textarea id="co_did" rows="2">'+clean(a.note||"")+'</textarea>';
h+='<label for="co_beh">'+CFG.behL+'</label><select id="co_beh">'+CFG.beh.map(function(b,i){return '<option'+(i==CFG.behDef?' selected':'')+'>'+b[0]+'</option>'}).join("")+'</select>';
h+='<label>Anything noticed? Tap to add</label><div>'+CONC.map(function(c,i){return '<button class="btn sm" style="margin:3px 6px 3px 0" onclick="coAdd('+i+')">+ '+c[0]+'</button>'}).join("")+'</div><div id="co_list"></div>';
h+='<label for="co_next">'+CFG.nextL+'</label><select id="co_next"><option value="">No recommendation</option>'+CFG.next.map(function(n){return '<option value="'+n+'"'+(n==p.every?' selected':'')+'>'+n+' weeks</option>'}).join("")+'</select>';
h+='<label for="co_msg">Message to owner (you can edit it)</label><textarea id="co_msg" rows="8"></textarea><div class="row" style="margin-top:6px"><button class="btn sm" onclick="coMsg(1)">Rewrite from notes</button><button class="btn sm" id="co_cp" onclick="coCopy()">Copy message</button></div><button class="btn p" style="width:100%;margin-top:12px" onclick="coSave()">Save and queue report</button>';
openSheet(h);coCards();coMsg(1)}
function coAdd(i){CO.list.push({c:i,area:CONC[i][1],sev:"Mild",note:"",tell:true,prof:true,vet:!!CONC[i][4]});coCards();coMsg()}
function coDel(k){CO.list.splice(k,1);coCards();coMsg()}
function coCards(){$("#co_list").innerHTML=CO.list.map(function(x,k){var c=CONC[x.c],d=' data-k="'+k+'" data-f=';
return '<div class="card" style="padding:10px;margin:8px 0"><div class="row" style="align-items:center"><b>'+c[0]+'</b><button class="btn sm" style="flex:0" onclick="coDel('+k+')">Remove</button></div><div class="row" style="margin-top:6px"><select'+d+'"area" aria-label="Area"><option value="">Area</option>'+optsSel(AREAS,x.area)+'</select><select'+d+'"sev" aria-label="Severity">'+optsSel(["Mild","Moderate","Severe"],x.sev)+'</select></div><input'+d+'"note" value="'+clean(x.note)+'" placeholder="Quick note, e.g. behind both ears" aria-label="Note" style="margin-top:6px">'+["tell|Tell owner","prof|Add to profile","vet|"+(TYPE=="grooming"?"Suggest vet":"Suggest follow-up")].map(function(s){var t=s.split("|");return '<label style="display:inline-flex;align-items:center;gap:6px;margin:8px 12px 0 0;font-weight:600"><input type="checkbox"'+d+'"'+t[0]+'"'+(x[t[0]]?' checked':'')+' style="width:auto;min-height:0">'+t[1]+'</label>'}).join("")+'</div>'}).join("")}
function coText(){var a=appts.find(function(x){return x.id==CO.id}),p=P(a.pet),b=$("#co_beh").value,nx=$("#co_next").value;
var bb=CFG.beh.find(function(z){return z[0]==b}),L=[CFG.intro(p),(bb?bb[1]:"").replace("{n}",p.name)];
var tell=CO.list.filter(function(x){return x.tell});
if(tell.length){L.push("");L.push("Things we noticed:");tell.forEach(function(x){var c=CONC[x.c];L.push("- "+c[0]+(x.area?" ("+x.area.toLowerCase()+")":"")+", "+x.sev.toLowerCase()+(clean(x.note)?": "+clean(x.note):"")+"."+(c[3]?" "+c[3]:"")+(x.vet?(TYPE=="grooming"?" We suggest a vet visit.":" We suggest a follow-up visit."):""))})}
if(nx){L.push("");L.push(CFG.nextTxt.replace("{n}",nx))}
CFG.extra().forEach(function(t){L.push("");L.push(t)});
return L.join("\n")}
function coMsg(f){if(!CO||!$("#co_msg"))return;if(f)CO.edited=false;if(!CO.edited)$("#co_msg").value=coText()}
function coInput(e){var t=e.target;if(!CO||!$("#co_msg"))return;var f=t.dataset&&t.dataset.f;if(f){CO.list[+t.dataset.k][f]=t.type=="checkbox"?t.checked:t.value;coMsg();return}if(t.id=="co_msg")CO.edited=true;else if(t.id=="co_beh"||t.id=="co_next")coMsg()}
function coCopy(){var t=$("#co_msg"),fb=function(){t.select();try{document.execCommand("copy")}catch(e){}};try{navigator.clipboard.writeText(t.value).catch(fb)}catch(e){fb()}$("#co_cp").textContent="Copied"}
function coSave(){var a=appts.find(function(x){return x.id==CO.id}),p=P(a.pet),did=clean($("#co_did").value),nx=$("#co_next").value,beh=$("#co_beh").value;
CO.list.forEach(function(x){if(x.prof){var c=CONC[x.c];p.issues.push({area:x.area||"Skin all over",type:c[2],note:c[0]+" ("+x.sev.toLowerCase()+")"+(clean(x.note)?": "+clean(x.note):""),date:a.date,done:false})}});
a.co={at:new Date().toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}),beh:beh,next:nx,did:did,concerns:CO.list.map(function(x){return{label:CONC[x.c][0],area:x.area,sev:x.sev,note:clean(x.note),tell:x.tell,prof:x.prof,vet:x.vet}}),msg:clean($("#co_msg").value)};
if(did){a.note=did;p.lastNote=did}p.last=a.date;if(nx&&CFG.nudge)p.every=+nx;a.status="Ready";CO=null;save();render();detail(a.id)}
function coBtn(a){if(a.co)return '<div class="note o">Checked out at '+a.co.at+'. The report is in Messages.</div>'+(a.co.concerns.length?'<div class="note w"><b>Noted during visit:</b> '+a.co.concerns.map(function(x){return x.label+(x.area?' ('+x.area.toLowerCase()+')':'')+', '+x.sev.toLowerCase()}).join('; ')+'</div>':'');
return (a.status=="Checked in"||a.status=="In progress"||a.status=="Ready")?'<button class="btn p" style="width:100%;margin:10px 0" onclick="checkOut(\''+a.id+'\')">'+CFG.coBtn+'</button>':''}
function visitHist(p){var v=appts.filter(function(a){return a.pet==p.id&&a.co}).sort(function(a,b){return a.date<b.date?1:-1});
return '<h3 style="margin-top:16px">Visit history</h3>'+(v.length?v.map(function(a){var c=a.co;return '<div class="msg" style="grid-template-columns:1fr"><div><b>'+hm2(a.date)+'</b> · '+a.svc+' <span class="chip '+(c.beh=="Challenging"?"a":"o")+'">'+c.beh+'</span>'+c.concerns.map(function(x){return '<span class="chip '+(x.sev=="Severe"?"w":"a")+'">'+x.label+(x.area?': '+x.area.toLowerCase():'')+', '+x.sev.toLowerCase()+'</span>'}).join("")+(c.did?'<p>'+c.did+'</p>':'')+'</div></div>'}).join(""):'<p class="empty" style="padding:0">No visit reports yet.</p>')}
var BOV=false;
function pmatch(p,q){q=clean(q).toLowerCase();if(!q)return true;var d=q.replace(/\D/g,"");return p.owner.toLowerCase().indexOf(q)>-1||p.name.toLowerCase().indexOf(q)>-1||[p.phone,p.phone2].some(function(n){return d.length>=3&&n.replace(/\D/g,"").indexOf(d)>-1})}
function decSec(p){if(p.deceased)return '<h3 style="margin-top:16px">Record</h3><div class="note w">Marked deceased on '+hm2(p.deceased.date)+', '+p.deceased.date.slice(0,4)+'.'+(p.deceased.note?' '+esc(p.deceased.note):'')+' Reminders and rebooking are turned off.</div><button class="btn sm" onclick="decUndo(\''+p.id+'\')">Undo, marked by mistake</button>';
return '<h3 style="margin-top:16px">Record</h3><button class="btn" onclick="decForm(\''+p.id+'\')">Mark deceased</button>'}
function decForm(id){var p=P(id),n=appts.filter(function(a){return a.pet==id&&a.date>=off(0)&&!a.ci&&!a.co&&a.status!="Completed"}).length;
openSheet('<h2>Mark '+esc(p.name)+' deceased</h2><p style="color:var(--mute)">This turns off reminders and rebooking'+(n?' and removes '+n+' upcoming appointment'+(n>1?'s':''):'')+'. Past visits and records stay on file. You can undo it.</p><label for="dc_d">Date</label><input id="dc_d" type="date" value="'+off(0)+'" max="'+off(0)+'"><label for="dc_n">Note (optional)</label><input id="dc_n" placeholder="e.g. passed at home"><div id="dc_err"></div><button class="btn p" style="width:100%;margin-top:10px" onclick="decSave(\''+id+'\')">Mark deceased</button>')}
function decSave(id){var p=P(id),d=$("#dc_d").value;if(!d)return fail("dc_err","Choose a date.");p.deceased={date:d,note:clean($("#dc_n").value)};
appts=appts.filter(function(a){return !(a.pet==id&&a.date>=off(0)&&!a.ci&&!a.co&&a.status!="Completed")});save();closeSheet();render()}
function decUndo(id){delete P(id).deceased;save();render()}
function petOpts(q,sel){return pets.filter(function(p){return !p.deceased&&pmatch(p,q)}).map(function(p){return '<option value="'+p.id+'"'+(p.id==sel?' selected':'')+'>'+p.name+' · '+p.owner+' · '+p.phone+'</option>'}).join("")}
function bPet(){BOV=false;var p=P($("#bp").value);if(p)$("#br").value=String(p.every==5?4:p.every);chk()}
function bFilter(){var s=$("#bp"),cur=s.value;s.innerHTML=petOpts($("#bq").value,cur);var n=s.options.length;$("#bm").textContent=n?(n==1?"1 match":n+" matches"):"No matches";if(n&&s.value!=cur)bPet();else chk()}
function layout(list){var L=list.slice().sort(function(a,b){return a.start-b.start||b.dur-a.dur}),out=[],cl=[],ends=[],mx=0;
function flush(){cl.forEach(function(x){x.n=ends.length;out.push(x)});cl=[];ends=[];mx=0}
L.forEach(function(a){if(cl.length&&a.start>=mx)flush();var l=0;while(l<ends.length&&ends[l]>a.start)l++;ends[l]=a.start+a.dur;mx=Math.max(mx,a.start+a.dur);cl.push({a:a,l:l})});
flush();return out}
function pickStaff(id){view.staff=(id&&view.staff!=id)?id:null;render()}
/* ---------- Supabase connection (these two values are safe to publish) ---------- */
var SB_URL="https://evtaxxfnxllgztqteyfz.supabase.co",SB_KEY="sb_publishable_a6tXlWxSZYvaNpvm8hayqg_iKag922n";
var sb=null,U=null,ORG=null,ORGROW=null,TEAM=[],INVITES=[],ORGS=[],ALLP=[],INV=[],LOG=[],CHAN=null,POLL=null;
var DB={ver:0,base:{pets:[],appts:[],sent:{}},timer:null,busy:false,again:false,txt:""};

/* ---------- Small helpers ---------- */
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function cap(s){return s.charAt(0).toUpperCase()+s.slice(1)}
function mkCode(n){var l=n.replace(/[^A-Za-z]/g,"").toUpperCase().slice(0,4);while(l.length<4)l+="X";var c="ABCDEFGHJKMNPQRSTUVWXYZ23456789",r="";for(var i=0;i<4;i++)r+=c.charAt(Math.floor(Math.random()*c.length));return l+"-"+r}
function validEmail(e){return /.+@.+\..+/.test(e)}
function fail(id,m){var e=$("#"+id);if(e)e.innerHTML='<div class="note w">'+m+'</div>'}
function okmsg(id,m){var e=$("#"+id);if(e)e.innerHTML='<div class="note o">'+m+'</div>'}

/* ---------- Shared data: load, save (with merge), live updates ---------- */
function ind(t){DB.txt=t;var e=$("#sync");if(e)e.textContent=t}
function clone(o){return JSON.parse(JSON.stringify(o))}
function applyData(d){pets=d.pets||[];appts=d.appts||[];sent=d.sent||{};settings=d.settings||{};surgs=d.surgs||[]}
function snap(){return clone({pets:pets,appts:appts,sent:sent,settings:settings,surgs:surgs})}
function norms(d){return{pets:d.pets||[],appts:d.appts||[],sent:d.sent||{},settings:d.settings||{},surgs:d.surgs||[]}}
function idx(l){var o={};(l||[]).forEach(function(x){o[x.id]=x});return o}
function mergeList(b,m,t){var bm=idx(b),mm=idx(m),out=idx(t);
Object.keys(mm).forEach(function(id){if(!bm[id]||JSON.stringify(bm[id])!=JSON.stringify(mm[id]))out[id]=mm[id]});
Object.keys(bm).forEach(function(id){if(!mm[id])delete out[id]});
return Object.keys(out).map(function(k){return out[k]})}
function mergeData(b,m,t){return{pets:mergeList(b.pets,m.pets,t.pets),appts:mergeList(b.appts,m.appts,t.appts),surgs:mergeList(b.surgs,m.surgs,t.surgs),sent:Object.assign({},t.sent||{},m.sent||{}),settings:Object.assign({},t.settings||{},m.settings||{},{caps:Object.assign({},(t.settings||{}).caps||{},(m.settings||{}).caps||{})})}}
function softRender(){if(!U||!ORG)return;var a=document.activeElement;if(a&&a.id=="ps")return;render()}
async function loadData(){var r=await sb.from("org_data").select("data,version").eq("org_id",ORG).single();if(r.error)throw r.error;
DB.ver=r.data.version;DB.base=clone(norms(r.data.data||{}));applyData(clone(DB.base))}
function save(){if(!ORG)return;clearTimeout(DB.timer);DB.timer=setTimeout(push,500);ind("Saving…")}
async function push(){DB.timer=null;if(DB.busy){DB.again=true;return}
DB.busy=true;var ok=false;
try{for(var i=0;i<5&&!ok;i++){var mine=snap(),r=await sb.from("org_data").update({data:mine,version:DB.ver+1,updated_by:U.id}).eq("org_id",ORG).eq("version",DB.ver).select("version");
if(r.error)throw r.error;
if(r.data&&r.data.length){DB.ver=r.data[0].version;DB.base=mine;ok=true;ind("Saved");break}
var g=await sb.from("org_data").select("data,version").eq("org_id",ORG).single();if(g.error)throw g.error;
var th=norms(g.data.data||{});DB.ver=g.data.version;applyData(mergeData(DB.base,mine,th));DB.base=clone(th);norm();softRender()}}
catch(e){ok=false}
DB.busy=false;if(!ok){ind("Not saved yet, retrying…");setTimeout(save,4000)}else{if(DB.again){DB.again=false;save()}syncRefs()}}
function remote(row){if(!row||row.version<=DB.ver)return;var th=norms(row.data||{});
if(DB.timer||DB.busy)applyData(mergeData(DB.base,snap(),th));else applyData(clone(th));
DB.ver=row.version;DB.base=clone(th);norm();softRender()}
async function pull(){if(!ORG)return;try{var r=await sb.from("org_data").select("data,version").eq("org_id",ORG).single();if(r.error){refreshMeta();return}remote(r.data)}catch(e){}}
function subscribe(){if(CHAN){sb.removeChannel(CHAN);CHAN=null}
CHAN=sb.channel("org-"+ORG).on("postgres_changes",{event:"*",schema:"public",table:"org_data",filter:"org_id=eq."+ORG},pull)
.on("postgres_changes",{event:"*",schema:"public",table:"profiles",filter:"org_id=eq."+ORG},refreshMeta)
.on("postgres_changes",{event:"*",schema:"public",table:"organizations",filter:"id=eq."+ORG},refreshMeta).on("postgres_changes",{event:"*",schema:"public",table:"referrals"},loadRefsRender).subscribe();
clearInterval(POLL);POLL=setInterval(function(){pull();loadRefs().then(softRender)},60000)}
async function refreshMeta(){if(!U||U.role=="owner"||!ORG)return;
var o=await sb.from("organizations").select("*").eq("id",ORG).maybeSingle(),p=await sb.from("profiles").select("*").eq("id",U.id).maybeSingle();
if(o.error||p.error)return;
if(p.data)U=p.data;if(o.data)ORGROW=o.data;
if(!o.data||!p.data||ORGROW.status!="active"||U.status!="active"){deny("You were signed out because your account or organization is no longer active.");return}
await loadTeam();buildStaff();softRender()}

/* ---------- Sign in, create account, sign out ---------- */
function show(w){["auth","app","own"].forEach(function(k){$("#"+k).style.display=k==w?(k=="app"?"grid":"block"):"none"})}
function authMsg(m,ok){var e=$("#au_err");if(e)e.innerHTML='<div class="note '+(ok?'o':'w')+'">'+m+'</div>'}
function showAuth(msg){closeSheet();setType("grooming");show("auth");renderAuth("in");if(msg)authMsg(msg)}
function renderAuth(mode){var h='<div class="authbox"><h1>Alunify</h1><p class="sub">Grooming scheduler</p><div class="row tabs"><button class="btn'+(mode=="in"?' p':'')+'" onclick="renderAuth(\'in\')">Sign in</button><button class="btn'+(mode=="up"?' p':'')+'" onclick="renderAuth(\'up\')">Create account</button></div>';
if(mode=="in")h+='<label for="lg_e">Email</label><input id="lg_e" type="email" autocomplete="username"><label for="lg_p">Password</label><input id="lg_p" type="password" autocomplete="current-password">'+pwT('lg_p')+'<div id="au_err"></div><button class="btn p" style="width:100%;margin-top:12px" onclick="doLogin()">Sign in</button><button class="btn sm" style="margin-top:10px" onclick="forgot()">Forgot password?</button>';
else h+='<p style="color:var(--mute)">Use the email your admin invited. If you weren’t invited by email, enter the organization’s member code. An admin approves code sign-ups before you can sign in.</p><label for="su_n">Your name</label><input id="su_n" autocomplete="name"><label for="su_e">Email</label><input id="su_e" type="email" autocomplete="username"><label for="su_p">Choose a password</label><input id="su_p" type="password" autocomplete="new-password" placeholder="At least 8 characters">'+pwT('su_p')+'<label for="su_c">Member code (only if you weren’t invited)</label><input id="su_c" placeholder="e.g. PAWS-7K2M" autocomplete="off"><div id="au_err"></div><button class="btn p" style="width:100%;margin-top:12px" onclick="doSignUp()">Create account</button>';
$("#auth").innerHTML=h+'</div>'}
async function doLogin(){var e=$("#lg_e").value.trim().toLowerCase(),p=$("#lg_p").value;if(!e||!p)return authMsg("Enter your email and password.");
var r=await sb.auth.signInWithPassword({email:e,password:p});
if(r.error)return authMsg(/confirm/i.test(r.error.message)?"Please confirm your email first. Check your inbox.":"Email or password is incorrect.");
await boot()}
async function doSignUp(){var n=clean($("#su_n").value),e=$("#su_e").value.trim().toLowerCase(),p=$("#su_p").value,c=$("#su_c").value.trim().toUpperCase();
if(!n||!validEmail(e)||p.length<8)return authMsg("Enter your name, a valid email, and a password of at least 8 characters.");
var r=await sb.auth.signUp({email:e,password:p,options:{data:{name:n,join_code:c}}});
if(r.error){var m=r.error.message||"";return authMsg(/database error|invitation|member code/i.test(m)?"That email wasn’t invited, and the member code is missing or not valid. Ask your admin for an invitation or the current code.":/already/i.test(m)?"That email already has an account. Try signing in.":"Couldn’t create the account: "+esc(m))}
if(r.data&&r.data.session){await boot();return}
authMsg("Account created. Check your email to confirm it, then sign in.",1)}
async function forgot(){var e=$("#lg_e").value.trim();if(!e)return authMsg("Type your email above first.");
var r=await sb.auth.resetPasswordForEmail(e,{redirectTo:location.origin+location.pathname});
authMsg(r.error?"Couldn’t send the email. Try again in a minute.":"If that email has an account, a reset link is on its way.",!r.error)}
function showReset(){show("auth");$("#auth").innerHTML='<div class="authbox"><h1>Alunify</h1><p class="sub">Choose a new password</p><label for="rp_p">New password</label><input id="rp_p" type="password" autocomplete="new-password">'+pwT('rp_p')+'<div id="au_err"></div><button class="btn p" style="width:100%;margin-top:12px" onclick="doReset()">Save password</button></div>'}
async function doReset(){var p=$("#rp_p").value;if(p.length<8)return authMsg("Use at least 8 characters.");
var r=await sb.auth.updateUser({password:p});if(r.error)return authMsg("Couldn’t save it: "+esc(r.error.message));
history.replaceState(null,"",location.pathname);await boot()}
async function deny(msg){try{await sb.auth.signOut()}catch(e){}U=null;ORG=null;ORGROW=null;clearInterval(POLL);if(CHAN){sb.removeChannel(CHAN);CHAN=null}showAuth(msg)}
async function logout(){await deny("")}
function gate(){if(U&&U.status=="active"&&U.role!="owner"&&ORGROW&&ORGROW.status=="active")return true;
if(U)deny("You were signed out because your account or organization is no longer active.");else showAuth();return false}
async function boot(){try{
var s=(await sb.auth.getSession()).data.session;if(!s){U=null;showAuth();return}
var pr=await sb.from("profiles").select("*").eq("id",s.user.id).maybeSingle();if(pr.error)throw pr.error;var P0=pr.data;
if(!P0)return deny("This account isn’t set up yet. Ask your admin for an invitation.");
if(P0.status=="pending")return deny("Your request is waiting for an admin to approve it.");
if(P0.status!="active")return deny("This account is not active. Ask your admin.");
if(P0.role=="owner"){U=P0;ORG=null;ORGROW=null;show("own");await ownerLoad();ownerV();return}
var og=await sb.from("organizations").select("*").eq("id",P0.org_id).maybeSingle();if(og.error)throw og.error;og=og.data;
if(!og)return deny("Your organization could not be found.");
if(og.status=="paused")return deny("This organization’s account is paused. Please contact Alunify support.");
if(og.status!="active")return deny("This organization’s account has been closed.");
U=P0;ORG=P0.org_id;ORGROW=og;setType(og.org_type);await loadTeam();await loadData();buildStaff();norm();await loadPartners();await loadRefs();
view.tab="sched";view.day=off(0);view.staff=null;view.q="";view.pet=pets.length?pets[0].id:null;subscribe();show("app");render()}
catch(e){showAuth("Couldn’t reach the server. Check your connection and try again.")}}
function init(){if(!window.supabase){document.body.innerHTML='<p style="padding:24px">The sign-in service could not load. Check your connection and refresh.</p>';return}
sb=window.supabase.createClient(SB_URL,SB_KEY);
$("#auth").addEventListener("keydown",function(e){if(e.key=="Enter"){if($("#lg_p"))doLogin();else if($("#su_p"))doSignUp()}});
document.addEventListener("visibilitychange",function(){if(!document.hidden&&ORG)pull()});
$("#auth").innerHTML='<div class="authbox"><p>Loading…</p></div>';show("auth");
sb.auth.onAuthStateChange(function(ev){if(ev=="PASSWORD_RECOVERY")showReset()});
if(/type=recovery/.test(location.hash)){showReset();return}
boot()}

/* ---------- Team data ---------- */
function who(){return '<div style="color:var(--mute);font-size:13px;margin-bottom:8px;display:flex;justify-content:space-between;gap:10px"><span>'+esc(ORGROW.name)+' · '+esc(U.name)+' ('+(U.role=="admin"?"Admin":"Staff")+')</span><span id="sync">'+esc(DB.txt)+'</span></div>'}
function buildStaff(){STAFF=TEAM.filter(function(u){return u.groomer&&(u.status=="active"||u.status=="inactive")}).map(function(u){return{id:u.id,name:esc((u.name||u.email).split(" ")[0]),role:esc(u.skills||(CFG.roles?"":"Groomer")),small:u.small,on:u.status=="active"}});
var st=$("#stc");if(!st){st=document.createElement("style");st.id="stc";document.head.appendChild(st)}
st.textContent=":root{"+STAFF.map(function(s,i){return "--st-"+s.id+":var(--stc"+(i%6)+");"}).join("")+"}"}
async function loadTeam(){var r=await sb.from("profiles").select("*").eq("org_id",ORG).order("created_at");if(r.error)throw r.error;TEAM=r.data||[];
if(U.role=="admin"){var i=await sb.from("invites").select("*").eq("org_id",ORG);INVITES=i.data||[]}else INVITES=[]}

/* ---------- Team tab (admins only) ---------- */
function teamV(){var pend=TEAM.filter(function(x){return x.status=="pending"}),act=TEAM.filter(function(x){return x.status=="active"||x.status=="inactive"});
var h='<div class="top"><h1>Team</h1><button class="btn p" onclick="empForm()">Invite employee</button></div>';
h+='<div class="card" style="margin-bottom:14px"><h3>'+esc(ORGROW.name)+'</h3><p style="margin:8px 0">Member code <b style="font-size:20px;letter-spacing:2px">'+esc(ORGROW.code)+'</b> <button class="btn sm" onclick="newCode()">New code</button></p><p style="color:var(--mute);margin:0">People you haven’t invited can choose “Create account” and enter this code. You approve them here before they can sign in. Only the platform owner can make someone an admin.</p></div>';
if(pend.length)h+='<div class="card" style="margin-bottom:14px"><h3>Waiting for approval</h3>'+pend.map(function(x){return '<div class="msg" style="grid-template-columns:1fr auto auto"><div><b>'+esc(x.name)+'</b><p>'+esc(x.email)+'</p></div>'+B('approve',x.id,'Approve')+B('decline',x.id,'Decline')+'</div>'}).join("")+'</div>';
if(INVITES.length)h+='<div class="card" style="margin-bottom:14px"><h3>Invited, not signed up yet</h3>'+INVITES.map(function(x){return '<div class="msg" style="grid-template-columns:1fr auto"><div><b>'+esc(x.name||x.email)+'</b><p>'+esc(x.email)+' · '+(x.role=="admin"?"Admin":"Staff")+'</p></div>'+B('cancelInv',x.id,'Cancel invite')+'</div>'}).join("")+'</div>';
h+='<div class="card"><h3>Employees</h3><table><tr><th>Name</th><th>Access</th><th>Calendar</th><th>Status</th><th></th></tr>'+act.map(function(x){return '<tr><td><b>'+esc(x.name)+'</b><br><small style="color:var(--mute)">'+esc(x.email)+'</small></td><td>'+(x.role=="admin"?"Admin":"Staff")+'</td><td>'+(x.groomer?'<span class="dot" style="--sc:var(--st-'+x.id+')"></span>Yes':"No")+'</td><td>'+(x.status=="active"?'<span class="chip o">Active</span>':'<span class="chip w">Deactivated</span>')+'</td><td>'+B('empForm',x.id,'Edit')+'</td></tr>'}).join("")+'</table></div>';
return h}
function skillsH(x){if(!CFG.roles)return '<label for="em_s">Skills shown under their name</label><input id="em_s" value="'+esc(x.skills)+'" placeholder="e.g. All breeds, hand-stripping">';
var l=CFG.roles.slice();if(x.skills&&l.indexOf(x.skills)<0)l.push(x.skills);
return '<label for="em_s">Role</label><select id="em_s"><option value="">Choose a role</option>'+l.map(function(r){return '<option'+(r==x.skills?' selected':'')+'>'+esc(r)+'</option>'}).join("")+'</select>'}
function empForm(id){if(!U||U.role!="admin")return;var x=id?TEAM.find(function(u){return u.id==id}):{name:"",email:"",role:"staff",groomer:true,skills:"",small:false,status:"active"};if(!x)return;
var isAdm=x.role=="admin",h='<h2>'+(id?'Edit employee':'Invite employee')+'</h2><label for="em_n">Full name</label><input id="em_n" value="'+esc(x.name)+'"><label for="em_e">Email (used to sign in)</label><input id="em_e" type="email" value="'+esc(x.email)+'"'+(id?' disabled':'')+'><label for="em_r">Access</label><select id="em_r" disabled><option>'+(isAdm?'Admin: also manages the team':'Staff: calendar, pets, messages')+'</option></select><p style="color:var(--mute);margin:4px 0 0;font-size:13px">Only the platform owner can make someone an admin.</p>';
h+=(CFG.kind=="cal"?'<label style="display:flex;gap:8px;align-items:center;font-weight:600"><input type="checkbox" id="em_g" style="width:22px;min-height:22px"'+(x.groomer?' checked':'')+'>Appears on the calendar as a '+CFG.provider+'</label>':'')+skillsH(x)+''+(TYPE=="grooming"?'<label style="display:flex;gap:8px;align-items:center;font-weight:600"><input type="checkbox" id="em_sm" style="width:22px;min-height:22px"'+(x.small?' checked':'')+'>Small and medium dogs only</label>':'')+'<div id="em_err"></div><button class="btn p" style="width:100%;margin-top:12px" onclick="saveEmp(\''+(id||"")+'\')">'+(id?'Save':'Save invitation')+'</button>';
if(id){h+='<button class="btn" style="width:100%;margin-top:8px" onclick="resetEmail(\''+id+'\')">Send password reset email</button>';if(id!=U.id&&!isAdm)h+='<button class="btn" style="width:100%;margin-top:8px" onclick="toggleEmp(\''+id+'\')">'+(x.status=="active"?'Deactivate (can no longer sign in)':'Reactivate')+'</button>'}
openSheet(h)}
async function saveEmp(id){if(!U||U.role!="admin")return;
var n=clean($("#em_n").value),e=clean($("#em_e").value).toLowerCase(),g=$("#em_g")?$("#em_g").checked:false,s=clean($("#em_s").value),sm=$("#em_sm")?$("#em_sm").checked:false,x=id?TEAM.find(function(u){return u.id==id}):null;
if(!n)return fail("em_err","Enter a name.");if(CFG.roles&&!s)return fail("em_err","Choose a role.");
if(!x){if(!validEmail(e))return fail("em_err","Enter a valid email.");
if(TEAM.some(function(u){return u.email.toLowerCase()==e}))return fail("em_err","That person already has an account in your team.")}
var r=x?await sb.rpc("admin_set_member",{uid:id,new_name:n,new_role:x.role,new_groomer:g,new_skills:s,new_small:sm,new_status:x.status}):await sb.from("invites").insert({org_id:ORG,email:e,name:n,role:"staff",groomer:g,skills:s,small:sm});
if(r.error)return fail("em_err",/duplicate|unique/i.test(r.error.message)?"That email already has an invitation.":"Couldn’t save: "+esc(r.error.message));
await loadTeam();buildStaff();closeSheet();render();
if(!x)openSheet('<h2>Invitation saved</h2><p>Tell '+esc(n)+' to open Alunify, choose <b>Create account</b>, and sign up with <b>'+esc(e)+'</b>. They don’t need a member code.</p>')}
async function toggleEmp(id){if(!U||U.role!="admin"||id==U.id)return;var x=TEAM.find(function(u){return u.id==id});if(!x)return;
var r=await sb.rpc("admin_set_member",{uid:id,new_name:x.name,new_role:x.role,new_groomer:x.groomer,new_skills:x.skills,new_small:x.small,new_status:x.status=="active"?"inactive":"active"});
if(r.error)return fail("em_err","Couldn’t save: "+esc(r.error.message));await loadTeam();buildStaff();closeSheet();render()}
async function approve(id){if(!U||U.role!="admin")return;var x=TEAM.find(function(u){return u.id==id});if(!x)return;
var r=await sb.rpc("admin_set_member",{uid:id,new_name:x.name,new_role:"staff",new_groomer:false,new_skills:"",new_small:false,new_status:"active"});
if(r.error)return;await loadTeam();buildStaff();render();empForm(id)}
async function decline(id){if(!U||U.role!="admin")return;var x=TEAM.find(function(u){return u.id==id});if(!x)return;
await sb.rpc("admin_set_member",{uid:id,new_name:x.name,new_role:"staff",new_groomer:false,new_skills:"",new_small:false,new_status:"declined"});await loadTeam();render()}
async function cancelInv(id){if(!U||U.role!="admin")return;await sb.from("invites").delete().eq("id",id);await loadTeam();render()}
async function newCode(){if(!U||U.role!="admin")return;var r=await sb.rpc("admin_new_code");if(!r.error&&r.data)ORGROW.code=r.data;render()}
async function resetEmail(id){var x=TEAM.find(function(u){return u.id==id});if(!x)return;
var r=await sb.auth.resetPasswordForEmail(x.email,{redirectTo:location.origin+location.pathname});
if(r.error)fail("em_err","Couldn’t send it. Try again in a minute.");else okmsg("em_err","Reset email sent to "+esc(x.email)+".")}

/* ---------- Platform console (platform owner only) ---------- */
async function ownerLoad(){var a=await sb.from("organizations").select("*").order("created_at"),b=await sb.from("profiles").select("id,org_id,status,role,name,email"),c=await sb.from("invites").select("*"),d=await sb.from("audit_log").select("*").order("at",{ascending:false}).limit(8);
ORGS=a.data||[];ALLP=b.data||[];INV=c.data||[];LOG=d.data||[]}
function ownerV(){var h='<div class="ownwrap"><div class="top"><h1>Platform console</h1><button class="btn p" onclick="orgForm()">Add organization</button><button class="btn" onclick="refreshOwner()">Refresh</button><button class="btn" onclick="logout()">Sign out</button></div><p style="color:var(--mute)">You see organizations and employee counts only, not client or pet details.</p>';
h+=ORGS.map(function(o){var us=ALLP.filter(function(x){return x.org_id==o.id}),n=us.filter(function(x){return x.status=="active"}).length,pd2=us.filter(function(x){return x.status=="pending"}).length,iv=INV.filter(function(x){return x.org_id==o.id}).length,ad=us.filter(function(x){return x.role=="admin"&&x.status=="active"}).map(function(x){return esc(x.name)}).join(", ");
var bt=o.status=="active"?B('orgAct',o.id+'|pause','Pause')+B('orgAct',o.id+'|terminate','Terminate'):o.status=="paused"?B('orgAct',o.id+'|resume','Resume')+B('orgAct',o.id+'|terminate','Terminate'):B('orgAct',o.id+'|restore','Reactivate')+B('orgAct',o.id+'|delete','Delete data');
return '<div class="card" style="margin-bottom:12px"><div class="row" style="align-items:center"><div style="flex:3"><h3>'+esc(o.name)+' <span class="chip">'+esc((TYPES[o.org_type]||TYPES.grooming).label)+'</span> <span class="chip '+(o.status=="active"?"o":o.status=="paused"?"a":"w")+'">'+cap(o.status)+'</span></h3><p style="margin:6px 0 0;color:var(--mute)">Member code '+esc(o.code)+' · '+n+' active employees'+(pd2?' · '+pd2+' waiting for approval':'')+(iv?' · '+iv+' invited':'')+(ad?' · Admin: '+ad:'')+' · created '+hm2(o.created_at.slice(0,10))+'</p></div><div style="flex:2;display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">'+bt+B('adminForm',o.id,'Invite admin')+'</div></div></div>'}).join("");
if(!ORGS.length)h+='<div class="card"><p class="empty">No organizations yet. Add the first one.</p></div>';
h+='<h3 style="margin-top:20px">Activity</h3>'+(LOG.length?LOG.map(function(x){return '<p style="margin:3px 0;color:var(--mute);font-size:14px">'+new Date(x.at).toLocaleString([],{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})+' · '+esc(x.msg)+'</p>'}).join(""):'<p class="empty" style="padding:0">Nothing yet.</p>');
$("#own").innerHTML=h+'</div>'}
async function refreshOwner(){await ownerLoad();ownerV()}
async function log(msg){await sb.from("audit_log").insert({actor:U.id,msg:msg})}
function orgAct(k){var a=k.split("|"),o=ORGS.find(function(x){return x.id==a[0]});
if(a[1]=="terminate"||a[1]=="delete"){openSheet('<h2>'+(a[1]=="terminate"?"Terminate ":"Delete data for ")+esc(o.name)+'?</h2><p>'+(a[1]=="terminate"?"Everyone in this organization is locked out right away. Their data is kept until you delete it.":"This permanently removes their pets, appointments, and notes. It cannot be undone.")+'</p><div id="oa_err"></div><button class="btn p" style="width:100%" onclick="doOrg(\''+k+'\')">Yes, '+a[1]+'</button>');return}
doOrg(k)}
async function doOrg(k){var a=k.split("|"),o=ORGS.find(function(x){return x.id==a[0]}),m={pause:["paused","Paused"],resume:["active","Resumed"],terminate:["terminated","Terminated"],restore:["active","Reactivated"]},r;
if(a[1]=="delete"){r=await sb.rpc("owner_wipe_org",{target:o.id});if(!r.error)await log("Deleted data for "+o.name)}
else{r=await sb.from("organizations").update({status:m[a[1]][0]}).eq("id",o.id);if(!r.error)await log(m[a[1]][1]+" "+o.name)}
if(r.error){if($("#oa_err"))fail("oa_err","Couldn’t do that: "+esc(r.error.message));return}
closeSheet();await ownerLoad();ownerV()}
function orgForm(){openSheet('<h2>Add organization</h2><label for="of_o">Business name</label><input id="of_o"><label for="of_t">Organization type</label><select id="of_t"><option value="grooming">Grooming</option><option value="vet">Vet clinic</option><option value="rescue">Rescue or surgery clinic (spay and neuter)</option></select><label for="of_n">Admin name</label><input id="of_n"><label for="of_e">Admin email</label><input id="of_e" type="email"><div id="of_err"></div><button class="btn p" style="width:100%;margin-top:12px" onclick="saveOrg()">Create organization</button>')}
async function saveOrg(){var on=clean($("#of_o").value),n=clean($("#of_n").value),e=clean($("#of_e").value).toLowerCase();
if(!on||!n)return fail("of_err","Enter the business and admin names.");if(!validEmail(e))return fail("of_err","Enter a valid admin email.");
var r=await sb.from("organizations").insert({name:on,code:mkCode(on),org_type:$("#of_t").value}).select().single();
if(r.error)return fail("of_err","Couldn’t create it: "+esc(r.error.message));
var i=await sb.from("invites").insert({org_id:r.data.id,email:e,name:n,role:"admin",groomer:false});
if(i.error)return fail("of_err","The organization was created, but the invitation failed: "+esc(i.error.message));
await log("Created "+on);await ownerLoad();ownerV();
openSheet('<h2>'+esc(on)+' is ready</h2><p>Tell the admin to open Alunify, choose <b>Create account</b>, and sign up with <b>'+esc(e)+'</b>. They don’t need a code. Their account becomes the organization’s admin.</p><div class="card"><p style="margin:2px 0">Member code for other employees: <b>'+esc(r.data.code)+'</b></p></div>')}
function adminForm(id){var o=ORGS.find(function(x){return x.id==id});openSheet('<h2>Invite admin to '+esc(o.name)+'</h2><label for="af_n">Name</label><input id="af_n"><label for="af_e">Email</label><input id="af_e" type="email"><div id="af_err"></div><button class="btn p" style="width:100%;margin-top:12px" onclick="saveAdmin(\''+id+'\')">Invite admin</button>')}
async function saveAdmin(id){var n=clean($("#af_n").value),e=clean($("#af_e").value).toLowerCase();
if(!n)return fail("af_err","Enter a name.");if(!validEmail(e))return fail("af_err","Enter a valid email.");
var r=await sb.from("invites").insert({org_id:id,email:e,name:n,role:"admin",groomer:false});
if(r.error)return fail("af_err",/duplicate|unique/i.test(r.error.message)?"That email already has an invitation.":"Couldn’t save: "+esc(r.error.message));
var o=ORGS.find(function(x){return x.id==id});await log("Invited admin "+n+" to "+o.name);await ownerLoad();ownerV();
openSheet('<h2>Invitation saved</h2><p>Tell '+esc(n)+' to choose <b>Create account</b> in Alunify and sign up with <b>'+esc(e)+'</b>.</p>')}
function B(fn,id,label){return '<button class="btn sm" style="margin-top:6px" onclick="'+fn+'(\''+id+'\')">'+label+'</button>'}
function ccls(v){return /strong|will not|reactive/i.test(v)?"w":/mild|nervous/i.test(v)?"a":"o"}
function hchips(p){var h=p.sens.map(function(s){return '<span class="chip a">Sensitive: '+s+'</span>'}).join("");if(p.nails)h+='<span class="chip '+ccls(p.nails)+'">Nails: '+p.nails+'</span>';if(p.dogs)h+='<span class="chip '+ccls(p.dogs)+'">Other dogs: '+p.dogs+'</span>';return h}
function care(p){
var h='<h3 style="margin-top:16px">Handling</h3><div>'+(hchips(p)||'<span class="chip">Not assessed yet</span>')+'</div>';
h+='<h3 style="margin-top:16px">Allergies</h3>'+(p.allergies.length?'<table><tr><th>Cause</th><th>Effect</th></tr>'+p.allergies.map(function(a){return '<tr><td>'+a.cause+'</td><td>'+a.effect+'</td></tr>'}).join("")+'</table>':'<p class="empty" style="padding:0">None recorded.</p>')+B('addAl',p.id,'Add allergy');
var act=[],done=0;p.issues.forEach(function(x,i){if(x.done)done++;else act.push([x,i])});
h+='<h3 style="margin-top:16px">Current issues</h3><p style="margin:6px 0 2px"><b>Medical conditions</b></p>'+medList(p)+B('addMed',p.id,'Add medical condition')+'<p style="margin:12px 0 2px"><b>Skin and body concerns</b></p>'+(act.length?act.map(function(r){var x=r[0];return '<div class="msg" style="grid-template-columns:1fr auto"><div><span class="chip w">'+x.type+'</span><b>'+x.area+'</b> · noted '+hm2(x.date)+(x.note?'<p>'+x.note+'</p>':'')+'</div>'+B('resolveIs',p.id+'|'+r[1],'Mark resolved')+'</div>'}).join(""):'<p class="empty" style="padding:0">No current issues.</p>')+B('addIs',p.id,'Add issue')+(done?'<p style="color:var(--mute);font-size:13px">'+done+' resolved issue'+(done>1?'s':'')+' in history.</p>':'');h+=notesSec(p);h+=visitHist(p);
return h}
function careNote(p){var h="";var md=p.medical.filter(function(m){return !m.done}).map(function(m){return m.cond+(m.note?' ('+m.note+')':'')}).join('; ');if(md)h+='<div class="note w">Medical: '+md+'</div>';
var al=p.allergies.map(function(a){return a.cause+': '+a.effect}).join('; ');if(al)h+='<div class="note w">Allergies: '+al+'</div>';
var ac=p.issues.filter(function(x){return !x.done}).map(function(x){return x.area+' ('+x.type.toLowerCase()+(x.note?', '+x.note:'')+')'}).join('; ');if(ac)h+='<div class="note w">Current issues: '+ac+'. Be gentle and note any changes.</div>';
var hc=hchips(p);if(hc)h+='<div>'+hc+'</div>';
var xn=p.extra.slice(-2).map(function(x){return x.text}).join(' / ');if(xn)h+='<div class="note" style="background:var(--chip)">Notes: '+xn+'</div>';
if(p.ecName)h+='<p style="margin:6px 0"><b>Emergency contact:</b> '+p.ecName+(p.ecRel?' ('+p.ecRel+')':'')+(p.ecPhone?', '+p.ecPhone:'')+(p.phone2?'<br><b>Second phone:</b> '+p.phone2:'')+'</p>';else h+='<p style="margin:6px 0"><span class="chip a">No emergency contact on file</span></p>';
return h}
function addAl(id){openSheet('<h2>Add allergy for '+P(id).name+'</h2><p style="color:var(--mute)">Write the cause and what happens when the pet is exposed.</p><div id="ex_al">'+alRow()+'</div><button class="btn p" style="width:100%;margin-top:10px" onclick="saveAl(\''+id+'\')">Save allergy</button>')}
function saveAl(id){var l=readAl("#ex_al");if(!l.length)return;P(id).allergies=P(id).allergies.concat(l);save();closeSheet();render()}
function addIs(id){openSheet('<h2>Add issue for '+P(id).name+'</h2><p style="color:var(--mute)">Pick the area of concern and the kind of issue.</p><div id="ex_is">'+issRow()+'</div><button class="btn p" style="width:100%;margin-top:10px" onclick="saveIs(\''+id+'\')">Save issue</button>')}
function saveIs(id){var l=readIs("#ex_is");if(!l.length)return;P(id).issues=P(id).issues.concat(l);save();closeSheet();render()}
function resolveIs(k){var a=k.split("|");P(a[0]).issues[+a[1]].done=true;save();render()}
function norm(){var S={p1:{sens:["Ears","Face"],nails:"Mild resistance",dogs:"Comfortable",allergies:[{cause:"Chicken-based treats",effect:"Itchy skin and red paws"}],issues:[{area:"Ears",type:"Irritation",note:"Scratching the left ear, slight redness",date:off(-5),done:false}]},p3:{medical:[{cond:"Arthritis (hips)",note:"Use the ramp, offer short breaks, no long stands on the table",date:off(-60),done:false}],sens:["Back and hips"],nails:"Easy",dogs:"Comfortable",issues:[{area:"Underside",type:"Hot spot",note:"Small spot near the belly, use gentle shampoo",date:off(-9),done:false}]},p4:{sens:["Face","Paws"],nails:"Strong resistance",dogs:"Nervous"},p6:{medical:[{cond:"Diabetes",note:"Insulin twice a day. Ask when he last ate",date:off(-120),done:false}],nails:"Easy",dogs:"Reactive, keep separated",allergies:[{cause:"Oatmeal shampoo",effect:"Dry, flaky skin"}]}};
var EC={p1:["(559) 555-0143","Arun Nair","(559) 555-0150","Spouse"],p5:["(559) 555-0143","Arun Nair","(559) 555-0150","Spouse"],p3:["","Marisol Ortega","(559) 555-0171","Spouse"],p4:["","Linh Tran","(559) 555-0191","Sister"]},XN={p4:[{text:"Owner asks for a call before any muzzle is used.",date:off(-30)}],p2:[{text:"Owner likes a photo sent after each groom.",date:off(-41)}]};
var SX={p1:["Male",1],p2:["Female",1],p3:["Male",1],p4:["Male",0],p5:["Female",0],p6:["Male",1],p7:["Female",1]};
pets.forEach(function(p){var s=S[p.id]||{},x=SX[p.id]||["",0];if(p.sex===undefined){p.sex=x[0];p.fixed=!!x[1]}var e=EC[p.id]||["","","",""];if(p.phone2===undefined){p.phone2=e[0];p.ecName=e[1];p.ecPhone=e[2];p.ecRel=e[3]}p.extra=p.extra||(XN[p.id]||[]);if(p.id=="p1"&&!appts.some(function(a){return a.id=="h1"})){appts.push({id:"h1",pet:"p1",staff:"m",date:off(-40),start:630,dur:165,svc:"Full groom",status:"Completed",rec:0,note:"#5 blade body, scissor face.",co:{at:"1:40 pm",beh:"Good",next:"6",did:"#5 blade body, scissor face.",concerns:[{label:"Matting",area:"Ears",sev:"Mild",note:"behind both ears",tell:true,prof:false,vet:false}],msg:"Hi Priya! Biscuit is all done and ready for pickup.\nBiscuit did well today.\n\nThings we noticed:\n- Matting (ears), mild: behind both ears. Brushing at home most days, especially behind the ears and under the legs, helps prevent mats.\n\nWe recommend booking again in 6 weeks."}});sent.h1co=1}["sens","allergies","issues","medical"].forEach(function(k){p[k]=p[k]||s[k]||[]});["nails","dogs"].forEach(function(k){if(p[k]===undefined)p[k]=s[k]||""})})}
function plist(){var q=clean(view.q).toLowerCase(),d=q.replace(/\D/g,"");
var l=pets.filter(function(p){if(!q)return true;return p.owner.toLowerCase().indexOf(q)>-1||p.name.toLowerCase().indexOf(q)>-1||([p.phone,p.phone2].some(function(n){return d.length>=3&&n.replace(/\D/g,"").indexOf(d)>-1}))});
if(!l.length)return '<p class="empty">No pets match that search. Try part of the owner’s name or the last 4 digits of the phone, or add a new pet.</p>';
return l.map(function(x){return '<button class="'+(x.id==view.pet?"on":"")+'" onclick="view.pet=\''+x.id+'\';render()"><b>'+x.name+'</b> '+(x.deceased?'<span class="chip">Deceased</span>':vaxIssues(x,off(14)).length?'<span class="chip w">Vaccine</span>':'')+'<br><small>'+x.breed+' · '+x.owner+'<br>'+x.phone+'</small></button>'}).join("")}
function srch(v){view.q=v;$("#pl").innerHTML=plist()}
var FLAGS=[];
var EDITID=null,EDITKEEP=[];
function addPet(eid){EDITID=eid||null;EDITKEEP=[];
var h='<h2>'+(EDITID?'Edit ':'Add ')+CFG.animal+'</h2><label for="np_o">'+CFG.ownerL+' name</label><input id="np_o" autocomplete="off"><label for="np_ph">Owner phone</label><input id="np_ph" type="tel" placeholder="(559) 555-0100" oninput="fillOwner()"><div id="np_n"></div>'
+'<label for="np_p2">Secondary phone (optional)</label><input id="np_p2" type="tel"><div class="row"><div><label for="np_en">Emergency contact name</label><input id="np_en"></div><div><label for="np_ep">Emergency phone</label><input id="np_ep" type="tel"></div></div><label for="np_er">Relationship to owner</label><input id="np_er" placeholder="e.g. spouse, neighbor">'
+'<label for="np_n1">'+CFG.Animal+' name</label><input id="np_n1" autocomplete="off"><label for="np_b">Breed'+(CFG.kind=="cal"?'':' or description (optional)')+'</label><input id="np_b" autocomplete="off">'+typeFields()
+'<div class="row"><div><label for="np_sx">Sex</label><select id="np_sx" onchange="fxLabel()"><option value="">Choose</option><option>Female</option><option>Male</option></select></div><div><label>Fixed</label><label style="display:flex;align-items:center;gap:8px;font-weight:600;min-height:44px;margin:0"><input type="checkbox" id="np_fx" style="width:22px;min-height:22px"><span id="np_fxt">Spayed or neutered</span></label></div></div>'
+'<div class="row"><div><label for="np_w">Weight (lbs)</label><input id="np_w" type="number" min="1" inputmode="decimal"></div>'+ageField()+'</div>'
+(CFG.coat?'<label for="np_c">Coat</label><select id="np_c">'+Object.keys(COAT).map(function(k){return '<option>'+k+'</option>'}).join("")+'</select>':'')
+'<label>Temperament and behavior</label><div>'+FLAGS.map(function(f){return '<label style="display:inline-flex;align-items:center;gap:6px;margin:4px 12px 4px 0;font-weight:600"><input type="checkbox" class="np_f" value="'+f+'" style="width:auto;min-height:0">'+f+'</label>'}).join("")+'</div>'
+'<label for="np_t">Other flag (optional)</label><input id="np_t">'
+handlingH()+'<label>Allergies (cause and effect)</label><div id="np_al">'+alRow()+'</div><button class="btn sm" onclick="addRowA()">Add another allergy</button>'
+'<label>Current issues: medical conditions and medications</label><div id="np_md">'+medRow()+'</div><button class="btn sm" onclick="addRowM()">Add another condition</button><label>Current issues: skin and body concerns (rash, irritation, sensitivity)</label><div id="np_is">'+issRow()+'</div><button class="btn sm" onclick="addRowI()">Add another issue</button>'
+'<label for="np_no">'+CFG.notesL+'</label><textarea id="np_no" rows="2"></textarea>'
+'<label for="np_x">Additional notes (optional)</label><textarea id="np_x" rows="2" placeholder="Anything else worth knowing"></textarea>'
+rebookH()+(EDITID?'':'<h3 style="margin-top:16px">Vaccine records</h3><div id="np_vx">'+vxBlock()+'</div>')+'<div id="np_err"></div><button class="btn p" style="width:100%;margin-top:10px" onclick="savePet()">'+(EDITID?'Save changes':'Save '+CFG.animal)+'</button>';
openSheet(h);if(EDITID)fillEdit(P(EDITID))}
function fillOwner(){var d=$("#np_ph").value.replace(/\D/g,""),m=d.length>=10&&pets.find(function(p){return p.phone.replace(/\D/g,"")==d});
$("#np_n").innerHTML=m?'<div class="note o">Existing client: '+m.owner+'. This pet will be added to their account.</div>':"";if(m){$("#np_o").value=m.owner;$("#np_p2").value=m.phone2||"";$("#np_en").value=m.ecName||"";$("#np_ep").value=m.ecPhone||"";$("#np_er").value=m.ecRel||""}}
function setSel(e,v){if(!e)return;if(v&&![].some.call(e.options,function(o){return o.value==v||o.text==v}))e.insertAdjacentHTML("beforeend","<option>"+esc(v)+"</option>");e.value=v||""}
function fillRows(id,list,mk,fn){var c=$("#"+id);c.innerHTML="";(list||[]).forEach(function(x,k){c.insertAdjacentHTML("beforeend",mk());var r=c.lastElementChild;r.dataset.i=k;fn(r,x)});if(!(list||[]).length)c.insertAdjacentHTML("beforeend",mk())}
function fillEdit(p){var s=function(i,v){var e=$("#"+i);if(e&&v!=null)setSel(e.tagName=="SELECT"?e:null,v)||(e.tagName!="SELECT"&&(e.value=v))};
s("np_o",p.owner);s("np_ph",p.phone);s("np_p2",p.phone2);s("np_en",p.ecName);s("np_ep",p.ecPhone);s("np_er",p.ecRel);s("np_n1",p.name);s("np_b",p.breed=="Mixed or unknown"?"":p.breed);s("np_sp",p.species);s("np_src",p.src);s("np_tr",p.trap);s("np_co",p.colony);s("np_mc",p.chip);s("np_sx",p.sex);fxLabel();$("#np_fx").checked=!!p.fixed;s("np_w",p.w);
if(CFG.ageMode=="approx"){var ai=AGES.findIndex(function(a){return a[0]==p.ageTxt});if(ai>=0)$("#np_y").value=String(ai)}else s("np_y",p.born);
if(CFG.coat)s("np_c",p.coat);var known=[];document.querySelectorAll(".np_f").forEach(function(c){c.checked=p.t.indexOf(c.value)>-1;known.push(c.value)});
var others=p.t.filter(function(t){return known.indexOf(t)<0});s("np_t",others[0]||"");EDITKEEP=others.slice(1);
document.querySelectorAll(".np_s").forEach(function(c){c.checked=(p.sens||[]).indexOf(c.value)>-1});s("np_nl",p.nails);s("np_dg",p.dogs);s("np_no",p.notes=="No notes yet."?"":p.notes);
if($("#np_e")&&[].some.call($("#np_e").options,function(o){return o.value==String(p.every)}))$("#np_e").value=String(p.every);
fillRows("np_al",p.allergies,alRow,function(r,a){var i=r.querySelectorAll("input");i[0].value=a.cause;i[1].value=a.effect});
fillRows("np_md",p.medical,medRow,function(r,m){var i=r.querySelectorAll("input");i[0].value=m.cond;i[1].value=m.note||""});
fillRows("np_is",p.issues,issRow,function(r,m){var q=r.querySelectorAll("select");setSel(q[0],m.area);setSel(q[1],m.type);r.querySelector("input").value=m.note||""})}
function mergeEdit(p){var O=EDITID?P(EDITID):null;["allergies","medical","issues"].forEach(function(k){p[k]=p[k].map(function(x){var i=x._i;delete x._i;var o=O&&i!=null&&i!==""?O[k][+i]:null;if(!o)return x;var y=Object.assign({},o,x);if(k!="allergies"){y.date=o.date;y.done=o.done}return y})});
if(!O)return;p.id=O.id;p.over=O.over;p.last=O.last;p.lastNote=O.lastNote;p.vax=O.vax;p.extra=(O.extra||[]).concat(p.extra||[]);if(O.deceased)p.deceased=O.deceased;Object.assign(O,p)}
async function savePet(){
var g=function(i){return clean($("#"+i).value)},err=[];
var o=g("np_o"),ph=g("np_ph"),n=g("np_n1"),b=g("np_b"),w=+$("#np_w").value,y=ageYear(),dg=ph.replace(/\D/g,"");
if(!o)err.push("owner name");if(dg.length!=10)err.push("a 10-digit phone number");if(!n)err.push(CFG.animal+" name");if(!b&&CFG.kind=="cal")err.push("breed");if(!$("#np_sx").value)err.push("sex");if(!(w>0))err.push("weight");if(!(y>=1995&&y<=new Date().getFullYear()))err.push(CFG.ageMode=="approx"?"approximate age":"birth year");
if(err.length){$("#np_err").innerHTML='<div class="note w">Add '+err.join(", ")+' to save.</div>';return}
var t=[].slice.call(document.querySelectorAll(".np_f:checked")).map(function(x){return x.value}),ot=g("np_t");if(ot)t.push(ot);if(EDITID)t=t.concat(EDITKEEP);
var vrows=vxRead($("#np_vx"));
var p={id:"p"+Date.now(),name:n,breed:b||"Mixed or unknown",w:w,coat:CFG.coat?$("#np_c").value:"",born:y,owner:o,phone:"("+dg.slice(0,3)+") "+dg.slice(3,6)+"-"+dg.slice(6),t:t,notes:g("np_no")||"No notes yet.",over:0,every:$("#np_e")?+$("#np_e").value:0,vax:[],last:null,lastNote:"",phone2:fmtPh($("#np_p2").value),ecName:g("np_en"),ecPhone:fmtPh($("#np_ep").value),ecRel:g("np_er"),extra:g("np_x")?[{text:g("np_x"),date:off(0)}]:[],sex:$("#np_sx").value,fixed:$("#np_fx").checked,sens:[].slice.call(document.querySelectorAll(".np_s:checked")).map(function(x){return x.value}),nails:$("#np_nl")?$("#np_nl").value:"",dogs:$("#np_dg").value,allergies:readAl("#np_al"),medical:readMed("#np_md"),issues:readIs("#np_is")};
Object.assign(p,typeVals());mergeEdit(p);if(!EDITID)try{$("#np_err").innerHTML='<div class="note o">Saving…</div>';p.vax=await vxBuild(p.id,vrows)}catch(e){$("#np_err").innerHTML='<div class="note w">'+esc(e.message||"Upload failed.")+'</div>';return}if(!EDITID)pets.push(p);view.pet=p.id;view.q="";view.tab="pets";save();closeSheet();render()}
function queue(){
var q=[],now=new Date(),today=off(0);
appts.filter(function(a){return a.date>=today&&a.status!="Completed"&&a.status!="No-show"&&a.status!="Ready"&&!(P(a.pet)||{}).deceased}).forEach(function(a){
var p=P(a.pet);
CFG.rem.map(function(r){return [r[0],r[1],r[2](p,a)]}).forEach(function(r){
var at=new Date(pd(a.date));at.setHours(0,a.start-r[0]*60,0,0);
var quiet=at.getHours()<8||at.getHours()>=20;if(quiet){at.setHours(8,0,0,0);if(at<new Date(pd(a.date).setHours(0,a.start-r[0]*60,0,0)))at.setDate(at.getDate()+0)}
q.push({id:a.id+r[0],at:at,type:r[1],pet:p,txt:r[2],quiet:quiet})});
var vi=vaxIssues(p,a.date);if(vi.length)q.push({id:a.id+"v",at:new Date(now.getTime()),type:"Vaccine warning",pet:p,txt:"Heads up: "+vi.join(", ")+" before "+p.name+"’s visit on "+hm2(a.date)+". Please send an updated record.",quiet:false,warn:true})});
appts.filter(function(a){return a.co}).forEach(function(a){q.push({id:a.id+"co",at:new Date(),type:"Visit report",pet:P(a.pet),txt:a.co.msg,quiet:false})});
pets.forEach(function(p){if(CFG.nudge&&!p.deceased&&p.last&&p.every&&!futureAppt(p.id)){var due=addDays(p.last,p.every*7);if(due<=addDays(today,7))q.push({id:p.id+"r",at:new Date(now.getTime()),type:"Rebook nudge",pet:p,txt:CFG.nudge(p),quiet:false})}});
return q.sort(function(a,b){return a.at-b.at})}
function msgs(){
var q=queue(),now=new Date();
var h='<div class="top"><h1>Messages</h1></div><p style="color:var(--mute);margin-top:-6px">Automatic texts and emails. Messages never go out before 8 am or after 8 pm. This demo does not send real messages.</p><div class="card">';
if(!q.length)h+='<p class="empty">Nothing queued.</p>';
q.forEach(function(m){var s=sent[m.id];
h+='<div class="msg"><span class="chip '+(m.warn?"w":m.type=="Rebook nudge"?"a":"")+'">'+m.type+'</span><div><b>'+m.pet.name+'</b> to '+m.pet.owner+'<p>'+m.txt+'</p><p>'+(s?'Sent (demo)':m.at<=now?'Due now':'Scheduled '+m.at.toLocaleDateString("en-US",{month:"short",day:"numeric"})+', '+hm(m.at.getHours()*60+m.at.getMinutes())+(m.quiet?' (moved out of quiet hours)':''))+'</p></div><button class="btn sm" '+(s?"disabled":"")+' onclick="sent[\''+m.id+'\']=1;save();render()">'+(s?"Sent":"Send now")+'</button></div>'});
return h+'</div>'}

function openSheet(h){var s=$("#sheet");s.innerHTML='<button class="btn sm" onclick="closeSheet()" style="float:right">Close</button>'+h;s.classList.add("open")}
function closeSheet(){$("#sheet").classList.remove("open")}
function detail(id){
var a=appts.find(function(x){return x.id==id}),p=P(a.pet),s=STAFF.find(function(x){return x.id==a.staff});
var vi=vaxIssues(p,a.date);
var h='<h2>'+p.name+'</h2><p>'+(CFG.species&&p.species?p.species+' · ':'')+p.breed+' · '+p.w+' lbs'+(CFG.coat?' · '+p.coat+' coat':'')+' · '+age(p)+' · '+sexTxt(p)+extraLine(p)+'<br>'+a.svc+(s?' with '+s.name+', '+hm(a.start)+' to '+hm(a.start+a.dur):' · drop-off '+hm(a.start))+'</p><div>'+tchips(p)+'</div>';
if(vi.length)h+='<div class="note w">Vaccine issue: '+vi.join(", ")+'. Get a current record before '+CFG.verb+'.</div>';
h+=(a.snote?'<p><b>Surgery:</b> '+esc(a.snote)+'</p>':'')+(a.add&&a.add.length?'<p><b>Add-ons:</b> '+a.add.map(esc).join(', ')+'</p>':'');h+=ciBanner(a,p);h+=coBtn(a);h+=careNote(p);h+='<p><b>Notes:</b> '+p.notes+'</p><p><b>Last time:</b> '+(p.lastNote||"First visit.")+'</p><label>Status</label><div class="row">'+STATUS.map(function(t){return '<button class="btn sm" style="'+(a.status==t?"background:var(--acc);color:var(--acc-ink)":"")+'" onclick="setS(\''+a.id+'\',\''+t+'\')">'+stLabel(t)+'</button>'}).join("")+'</div>';
h+='<label for="vn">'+CFG.visitNoteL+'</label><textarea id="vn" rows="3">'+a.note+'</textarea><div class="row" style="margin-top:10px"><button class="btn p" onclick="saveNote(\''+a.id+'\')">Save note</button><button class="btn" onclick="del(\''+a.id+'\')">Cancel appointment</button></div>';
openSheet(h)}
function setS(id,t){var a=appts.find(function(x){return x.id==id});if(t=="Checked in"&&!a.ci){checkIn(id);return}if(t=="Ready"&&!a.co){checkOut(id);return}a.status=t;save();render();detail(id)}
function saveNote(id){var a=appts.find(function(x){return x.id==id});a.note=$("#vn").value;if(a.note){P(a.pet).lastNote=a.note;P(a.pet).last=a.date}save();closeSheet();render()}
function del(id){var a0=appts.find(function(x){return x.id==id});if(a0&&a0.ref&&sb)sb.rpc("referral_progress",{p_id:a0.ref,p_work:"Cancelled",p_note:null});appts=appts.filter(function(x){return x.id!=id});save();closeSheet();render()}

function book(pid){if(CFG.kind=="day")return bookD(pid);
var h='<h2>Book appointment</h2><label for="bq">Find client</label><input id="bq" type="search" placeholder="Search owner name, pet name, or phone" oninput="bFilter()" autocomplete="off"><div id="bm" style="color:var(--mute);font-size:13px;margin-top:4px"></div><label for="bp">'+CFG.Animal+'</label><select id="bp" size="4" onchange="bPet()">'+petOpts("",pid||view.pet)+'</select>'+refSel();
h+='<label for="bs">Appointment type</label><select id="bs" onchange="chk()">'+Object.keys(SVC).map(function(k){return '<option>'+k+'</option>'}).join("")+'</select>';
h+='<label for="bg">'+CFG.provider.charAt(0).toUpperCase()+CFG.provider.slice(1)+'</label><select id="bg" onchange="chk()">'+STAFF.filter(function(s){return s.on}).map(function(s){return '<option value="'+s.id+'">'+s.name+' ('+s.role+')</option>'}).join("")+'</select>';
h+='<label for="bu">Time allotted (minutes)</label><div class="row"><input id="bu" type="number" min="15" step="5" inputmode="numeric" oninput="BOV=true;chk()"><button class="btn sm" style="flex:0;white-space:nowrap" onclick="BOV=false;chk()">Use suggestion</button></div>';
h+='<div class="row"><div><label for="bd">Date</label><input id="bd" type="date" value="'+view.day+'" onchange="chk()"></div><div><label for="bt">Start</label><select id="bt" onchange="chk()">';
for(var t=START;t<=960;t+=15)h+='<option value="'+t+'">'+hm(t)+'</option>';
h+='</select></div></div><label for="br">Repeat</label><select id="br">'+repH()+'</select><div id="bn"></div><button class="btn p" style="width:100%;margin-top:10px" onclick="confirmBook()">Book it</button>';
BOV=false;openSheet(h);var p=P(pid||view.pet);if(p)$("#br").value=String(p.every==5?4:p.every);chk()}
function bookVals(){var p=P($("#bp").value),svc=$("#bs").value;return{p:p,svc:svc,staff:$("#bg").value,date:$("#bd").value,start:+$("#bt").value,dur:Math.max(15,+$("#bu").value||est(p,svc))}}
function conflict(v){return appts.some(function(a){return a.staff==v.staff&&a.date==v.date&&a.status!="No-show"&&v.start<a.start+a.dur&&a.start<v.start+v.dur})}
function chk(){if(!$("#bp").value){$("#bn").innerHTML='<div class="note w">No pet matches. Try another name or phone, or add the pet in the Pets tab.</div>';return}var p0=P($("#bp").value),sg=est(p0,$("#bs").value);if(!BOV||!$("#bu").value)$("#bu").value=sg;var v=bookVals(),n=[];
n.push('<div class="note o">'+(v.dur!=sg?'Time set manually to '+v.dur+' min. ':'')+'Suggested time: '+sg+' min ('+CFG.why(v.p,sg)+'). Ends '+hm(v.start+v.dur)+'.</div>');
var vi=vaxIssues(v.p,v.date);if(vi.length)n.push('<div class="note w">Vaccine issue by this date: '+vi.join(", ")+'.</div>');
var sf=STAFF.find(function(s){return s.id==v.staff});if(sf&&sf.small&&sizeOf(v.p.w)=="L")n.push('<div class="note w">'+sf.name+' handles small and medium dogs only. Pick another '+CFG.provider+' for '+v.p.name+'.</div>');
if(conflict(v))n.push('<div class="note w">That '+CFG.provider+' already has an appointment in this time.</div>');
if(v.start+v.dur>END)n.push('<div class="note w">This runs past closing time (5 pm).</div>');
$("#bn").innerHTML=n.join("")}
function confirmBook(){if(!$("#bp").value)return;var v=bookVals(),r=+$("#br").value;
if(!v.date)return;
var n=r?(r>12?2:4):1;for(var i=0;i<n;i++)appts.push({id:"a"+Date.now()+i,pet:v.p.id,staff:v.staff,date:addDays(v.date,i*r*7),start:v.start,dur:v.dur,svc:v.svc,status:"Booked",rec:r,note:""});
v.p.every=r||v.p.every;view.day=v.date;view.tab="sched";save();closeSheet();render()}

document.querySelectorAll("nav button").forEach(function(b){b.onclick=function(){if(b.dataset.t=="out"){logout();return}view.tab=b.dataset.t;closeSheet();render()}});
$("#sheet").addEventListener("input",coInput);$("#sheet").addEventListener("change",coInput);
/* Startup moved to the end of alunify-plus.js */
