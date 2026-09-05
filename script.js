'use strict';
/* =====================================================================
   نظّم يومك — script.js
   كل المنطق شغال محليًا بالكامل: لا Backend، لا API، لا إرسال بيانات.
   ===================================================================== */

/* ---------------------------- ثوابت عامة ---------------------------- */
const STORAGE_KEY = 'nazzim_yawmak_state_v1';
const DAY_NAMES = ['الأحد','الإثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
const MONTH_NAMES = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const PRIORITY_LABELS = {low:'منخفضة', medium:'متوسطة', high:'عالية'};
const PRIORITY_SCORE = {low:30, medium:60, high:90};
const IMPORTANCE_LABELS = {low:'منخفضة', medium:'متوسطة', high:'عالية'};
const IMPORTANCE_SCORE = {low:20, medium:45, high:75};
const LEVEL_LABELS = {weak:'ضعيف', medium:'متوسط', good:'جيد', excellent:'ممتاز'};
const LESSON_TYPES = ['حضوري','أونلاين','منصة'];
const STUDY_INTENSITY_PRESETS = {
  light:      {label:'محافظ 🌿', desc:'مذاكرة أقل وراحة أكتر، مناسب لو مرهق أو بداية السنة',   maxDailyStudyHours:3, sessionDuration:40, breakDuration:15, longBreakDuration:30, sessionsBeforeLongBreak:2},
  balanced:   {label:'متوسط ⚖️', desc:'توازن معقول بين المذاكرة والراحة',                      maxDailyStudyHours:5, sessionDuration:50, breakDuration:10, longBreakDuration:25, sessionsBeforeLongBreak:3},
  intensive:  {label:'مضغوط 🔥', desc:'مذاكرة مكثفة، مناسب قرب الامتحانات',                      maxDailyStudyHours:7, sessionDuration:60, breakDuration:10, longBreakDuration:20, sessionsBeforeLongBreak:4},
};
function applyStudyIntensity(level){
  const preset = STUDY_INTENSITY_PRESETS[level];
  if(!preset) return;
  state.settings.studyIntensity = level;
  state.settings.maxDailyStudyHours = preset.maxDailyStudyHours;
  state.settings.sessionDuration = preset.sessionDuration;
  state.settings.breakDuration = preset.breakDuration;
  state.settings.longBreakDuration = preset.longBreakDuration;
  state.settings.sessionsBeforeLongBreak = preset.sessionsBeforeLongBreak;
}
const PRAYER_KEYS = ['fajr','dhuhr','asr','maghrib','isha'];
const PRAYER_LABELS = {fajr:'الفجر', dhuhr:'الظهر', asr:'العصر', maghrib:'المغرب', isha:'العشاء'};
const ICONS = {
  wake:'🌅', sleep:'😴', nap:'🛌', prayer:'🕌', school:'🏫', lesson:'📖',
  lecture:'🎥', 'lecture-homework':'📝', task:'📝', 'subject-study':'📚',
  exercise:'🏋️', breakfast:'🍳', lunch:'🍛', dinner:'🍽️', break:'☕',
  entertainment:'📱', commitment:'📌', family:'👨‍👩‍👧', personal:'🧘', buffer:'🕓'
};

/* ---------------------------- الحالة الافتراضية ---------------------------- */
function defaultState(){
  return {
    onboardingDone:false,
    wizardStep:0,
    settings:{ name:'', weekStart:0, studyIntensity:'balanced', sessionDuration:50, breakDuration:10, longBreakDuration:25,
      sessionsBeforeLongBreak:3, maxDailyStudyHours:5, darkMode:false,
      notificationsEnabled:false, notifyMinutesBefore:10,
      waterReminderEnabled:true, waterFallbackIntervalMin:75,
      eyeRestReminderEnabled:true, eyeRestIntervalMin:20,
      religiousReminderEnabled:false, religiousReminderIntervalMin:90 },
    sleep:{ wakeTime:'07:00', bedTime:'23:00', minHours:7, hasNap:false, napTime:'15:30', napDuration:30 },
    school:{ hasSchool:false, days:[], startTime:'08:00', endTime:'14:00', transition:20 },
    prayers:{ fajr:{enabled:false,time:''}, dhuhr:{enabled:false,time:''}, asr:{enabled:false,time:''},
      maghrib:{enabled:false,time:''}, isha:{enabled:false,time:''} },
    lessons:[], lectures:[], tasks:[], subjects:[], commitments:[],
    exercise:{ doesExercise:false, type:'', days:[], time:'18:00', duration:60, transition:15, needsRest:true },
    meals:{ breakfast:{time:'07:30',duration:20}, lunch:{time:'14:30',duration:30}, dinner:{time:'21:00',duration:30},
      familyTime:{time:'', duration:0}, personalTime:{time:'', duration:0} },
    phone:{ dailyHours:2, entertainmentTime:'20:30', socialMediaMinutes:30, gamingMinutes:30 },
    schedule:{}, // dateKey -> {items:[...], generatedAt}
    postponeLog:[], // سجل تأجيلات المستخدم عشان الجدول يتعلّم ويبقى أذكى
    longestStreak:0,
    lastBackupAt:null,
    studentId:'stu_'+Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4), // معرّف عشوائي ثابت لترتيب الدفعة (من غير بيانات شخصية)
    currentDateKey:null,
    rescueApplied:false,
  };
}
let state = loadState();

function loadState(){
  try{
    const raw = localStorage.getItem(STORAGE_KEY);
    if(!raw) return defaultState();
    const parsed = JSON.parse(raw);
    const merged = Object.assign(defaultState(), parsed);
    migrateState(merged);
    return merged;
  }catch(e){ console.error('تعذر قراءة البيانات المحفوظة', e); return defaultState(); }
}
/* توافق مع بيانات قديمة: تحويل درس بيوم واحد (day) لصيغة أيام متعددة (days) */
function migrateState(s){
  (s.lessons||[]).forEach(l=>{
    if(l.days == null){
      l.days = (l.day!=null) ? [l.day] : [];
      delete l.day;
    }
  });
  if(!s.studentId){ s.studentId = 'stu_'+Math.random().toString(36).slice(2,10)+Date.now().toString(36).slice(-4); }
}
function saveState(){
  try{ localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  catch(e){ console.error('تعذر حفظ البيانات', e); toast('تعذر حفظ البيانات محليًا'); }
}

/* ---------------------------- أدوات مساعدة ---------------------------- */
function uid(){ return 'id_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8); }
function timeToMin(t){ if(!t) return null; const [h,m] = t.split(':').map(Number); return h*60+m; }
function minToTime(m){
  m = ((m%1440)+1440)%1440;
  const h = Math.floor(m/60), mm = m%60;
  return String(h).padStart(2,'0')+':'+String(mm).padStart(2,'0');
}
function minToLabel12(m){
  m = ((m%1440)+1440)%1440;
  let h = Math.floor(m/60), mm = m%60;
  const suffix = h<12?'ص':'م';
  let h12 = h%12; if(h12===0) h12=12;
  return h12+':'+String(mm).padStart(2,'0')+' '+suffix;
}
function dateKey(d){ return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); }
function addDays(d,n){ const nd=new Date(d); nd.setDate(nd.getDate()+n); return nd; }
function formatDateLabel(d){ return DAY_NAMES[d.getDay()]+' '+d.getDate()+' '+MONTH_NAMES[d.getMonth()]; }
function todayObj(){ const d = new Date(); d.setHours(0,0,0,0); return d; }
function toast(msg){
  const root = document.getElementById('toast-root');
  const el = document.createElement('div'); el.className='toast'; el.textContent = msg;
  root.appendChild(el);
  setTimeout(()=>{ el.style.transition='opacity .3s'; el.style.opacity='0'; setTimeout(()=>el.remove(),300); }, 2200);
}
function escapeHtml(s){ return (s||'').toString().replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
/* ترتيب عناصر اليوم بالساعة: لو حصل تعادل تام في الوقت (مثلاً مذاكرة بتبدأ بالظبط في نفس دقيقة الاستيقاظ)،
   الاستيقاظ لازم يتصدّر دايمًا، والنوم لازم يتأخر دايمًا، بغض النظر عن ترتيب الإدخال */
function sortDayItems(items){
  items.sort((a,b)=>{
    if(a.start !== b.start) return a.start - b.start;
    const rank = it => it.type==='wake' ? -1 : (it.type==='sleep' ? 1 : 0);
    return rank(a) - rank(b);
  });
  return items;
}
function setFlash(msg){ try{ sessionStorage.setItem('flashMsg', msg); }catch(e){} }
function consumeFlash(){ try{ const m = sessionStorage.getItem('flashMsg'); if(m){ sessionStorage.removeItem('flashMsg'); toast(m); } }catch(e){} }

/* ---------------------------- التنقل: نظام صفحات حقيقي (كل صفحة ملف HTML منفصل) ---------------------------- */
function goTo(page){ location.href = page; }
function guardOnboarded(){
  if(!state.onboardingDone || !Object.keys(state.schedule).length){ location.replace('index.html'); return false; }
  return true;
}

/* ---------------------------- المودال العام ---------------------------- */
function openModal(html){
  document.getElementById('modal-card').innerHTML = html;
  document.getElementById('modal-root').hidden = false;
}
function closeModal(){ document.getElementById('modal-root').hidden = true; document.getElementById('modal-card').innerHTML=''; }
function wireGlobalChrome(){
  const backdrop = document.getElementById('modal-backdrop');
  if(backdrop) backdrop.addEventListener('click', closeModal);
}

/* ===================================================================
   2) معالج الخطوات (Wizard)
   =================================================================== */
const WIZARD_STEPS = [
  {key:'about', title:'معلومات عنك', hint:'عشان أقدر أكلمك بإسمك وأظبط بداية أسبوعك.'},
  {key:'sleep', title:'النوم 😴', hint:'النوم أهم حاجة، هنحافظ عليه في الجدول.'},
  {key:'school', title:'المدرسة / المعهد 🏫', hint:'لو عندك مدرسة أو معهد، هنحجزله وقته الثابت.', skippable:true},
  {key:'prayer', title:'الصلاة 🕌', hint:'اختار الصلوات اللي عايز أراعيها، ومش هحط أي مهمة فوقها.', skippable:true},
  {key:'lessons', title:'الدروس 📖', hint:'أضف دروسك الخصوصية أو الأونلاين.', skippable:true},
  {key:'lectures', title:'المحاضرات المتراكمة 🎥', hint:'قولّي إيه اللي متراكم عليك عشان نلحق بيه بهدوء.', skippable:true},
  {key:'subjects', title:'المواد الدراسية 📚', hint:'أضف موادك ورتّبهم حسب الأهمية. (لو مضفتش، هنجيبها تلقائيًا من دروسك ومحاضراتك)', skippable:true},
  {key:'tasks', title:'المهام الدراسية ✅', hint:'أي حاجة محتاج تخلّصها؟', skippable:true},
  {key:'exercise_meals', title:'الرياضة والأكل 🏋️🍽️', hint:'هنراعي وقت راحتك وأكلك وتمرينك.', skippable:true},
  {key:'phone_other', title:'الهاتف والالتزامات 📱', hint:'آخر خطوة! وقت الترفيه وأي التزامات تانية.', skippable:true},
];

function renderWizardStep(){
  const i = state.wizardStep;
  const step = WIZARD_STEPS[i];
  document.getElementById('step-current').textContent = i+1;
  document.getElementById('step-total').textContent = WIZARD_STEPS.length;
  document.getElementById('wizard-progress-fill').style.width = Math.round(((i+1)/WIZARD_STEPS.length)*100)+'%';
  document.getElementById('btn-prev').disabled = (i===0);
  document.getElementById('btn-next').textContent = (i===WIZARD_STEPS.length-1) ? 'إنشاء جدولي 🧠' : 'التالي';

  const body = document.getElementById('wizard-body');
  const skipHtml = (step.skippable && i !== WIZARD_STEPS.length-1) ? `<button type="button" class="btn btn-ghost" id="btn-skip-step" style="padding:6px 0; margin-bottom:14px;">تخطّي الخطوة دي، أضيفها بعدين ⏭️</button>` : '';
  body.innerHTML = `<h3 class="step-title">${step.title}</h3><p class="step-hint">${step.hint}</p>${skipHtml}` + renderStepBody(step.key);
  wireStepBody(step.key);
  const skipBtn = document.getElementById('btn-skip-step');
  if(skipBtn) skipBtn.addEventListener('click', goNextWizardStep);
}

function renderStepBody(key){
  switch(key){
    case 'about': return stepAbout();
    case 'sleep': return stepSleep();
    case 'school': return stepSchool();
    case 'prayer': return stepPrayer();
    case 'lessons': return stepEntityList('lessons');
    case 'lectures': return stepEntityList('lectures');
    case 'subjects': return stepEntityList('subjects');
    case 'tasks': return stepEntityList('tasks');
    case 'exercise_meals': return stepExerciseMeals();
    case 'phone_other': return stepPhoneOther();
    default: return '';
  }
}

function stepAbout(){
  return `
  <div class="field"><label>اسمك</label>
    <input type="text" id="f-name" placeholder="مثلاً: أحمد" value="${escapeHtml(state.settings.name)}">
  </div>
  <div class="field"><label>أول يوم في أسبوعك</label>
    <select id="f-weekstart">
      ${DAY_NAMES.map((d,idx)=>`<option value="${idx}" ${state.settings.weekStart===idx?'selected':''}>${d}</option>`).join('')}
    </select>
  </div>`;
}
function stepSleep(){
  const s = state.sleep;
  return `
  <div class="field-row">
    <div class="field"><label>معاد الاستيقاظ</label><input type="time" id="f-wake" value="${s.wakeTime}"></div>
    <div class="field"><label>معاد النوم</label><input type="time" id="f-bed" value="${s.bedTime}"></div>
  </div>
  <div class="field"><label>أقل عدد ساعات نوم عايزها</label>
    <input type="number" id="f-minhours" min="4" max="12" value="${s.minHours}"></div>
  <div class="switch-row"><span>عندك وقت قيلولة؟</span><div class="switch ${s.hasNap?'on':''}" id="f-hasnap"></div></div>
  <div id="nap-fields" ${s.hasNap?'':'hidden'}>
    <div class="field-row">
      <div class="field"><label>معاد القيلولة</label><input type="time" id="f-naptime" value="${s.napTime}"></div>
      <div class="field"><label>مدتها (دقيقة)</label><input type="number" id="f-napdur" value="${s.napDuration}"></div>
    </div>
  </div>`;
}
function stepSchool(){
  const s = state.school;
  return `
  <div class="switch-row"><span>عندك مدرسة أو معهد؟</span><div class="switch ${s.hasSchool?'on':''}" id="f-hasschool"></div></div>
  <div id="school-fields" ${s.hasSchool?'':'hidden'}>
    <div class="field"><label>أيام المدرسة</label>
      <div class="chip-group" id="f-schooldays">
        ${DAY_NAMES.map((d,idx)=>`<div class="chip ${s.days.includes(idx)?'selected':''}" data-day="${idx}">${d}</div>`).join('')}
      </div>
    </div>
    <div class="field-row">
      <div class="field"><label>وقت البداية</label><input type="time" id="f-schoolstart" value="${s.startTime}"></div>
      <div class="field"><label>وقت النهاية</label><input type="time" id="f-schoolend" value="${s.endTime}"></div>
    </div>
    <div class="field"><label>مدة الانتقال (دقيقة)</label><input type="number" id="f-schooltrans" value="${s.transition}"></div>
  </div>`;
}
function stepPrayer(){
  return `<div class="info-box">اختار الصلوات اللي عايز أراعيها في الجدول، وحدّد وقتها. الصلاة موعد ثابت مفيش مهمة هتتحط فوقه.</div>` +
    PRAYER_KEYS.map(k=>{
      const p = state.prayers[k];
      return `<div class="field">
        <div class="switch-row"><span>${PRAYER_LABELS[k]}</span><div class="switch ${p.enabled?'on':''}" data-prayer="${k}" data-role="toggle"></div></div>
        <input type="time" data-prayer="${k}" data-role="time" value="${p.time}" ${p.enabled?'':'hidden'}>
      </div>`;
    }).join('');
}
function stepExerciseMeals(){
  const e = state.exercise, m = state.meals;
  return `
  <h4 class="section-title" style="margin-top:0">التمرين</h4>
  <div class="switch-row"><span>بتتمرن؟</span><div class="switch ${e.doesExercise?'on':''}" id="f-doesex"></div></div>
  <div id="ex-fields" ${e.doesExercise?'':'hidden'}>
    <div class="field"><label>نوع التمرين</label><input type="text" id="f-extype" placeholder="جيم / مشي / سباحة..." value="${escapeHtml(e.type)}"></div>
    <div class="field"><label>الأيام المفضلة</label>
      <div class="chip-group" id="f-exdays">${DAY_NAMES.map((d,idx)=>`<div class="chip ${e.days.includes(idx)?'selected':''}" data-day="${idx}">${d}</div>`).join('')}</div>
    </div>
    <div class="field-row">
      <div class="field"><label>وقت التمرين</label><input type="time" id="f-extime" value="${e.time}"></div>
      <div class="field"><label>المدة (دقيقة)</label><input type="number" id="f-exdur" value="${e.duration}"></div>
    </div>
    <div class="switch-row"><span>محتاج وقت راحة بعد التمرين قبل المذاكرة؟</span><div class="switch ${e.needsRest?'on':''}" id="f-exrest"></div></div>
  </div>
  <div class="divider"></div>
  <h4 class="section-title" style="margin-top:0">الأكل والراحة</h4>
  ${mealFieldRow('breakfast','🍳 الإفطار', m.breakfast)}
  ${mealFieldRow('lunch','🍛 الغداء', m.lunch)}
  ${mealFieldRow('dinner','🍽️ العشاء', m.dinner)}
  ${mealFieldRow('familyTime','👨‍👩‍👧 وقت العائلة', m.familyTime)}
  ${mealFieldRow('personalTime','🧘 وقت شخصي', m.personalTime)}
  `;
}
function mealFieldRow(key,label,val){
  return `<div class="field-row">
    <div class="field"><label>${label} - الوقت</label><input type="time" id="f-meal-${key}-time" value="${val.time||''}"></div>
    <div class="field"><label>المدة (دقيقة)</label><input type="number" id="f-meal-${key}-dur" value="${val.duration||0}"></div>
  </div>`;
}
function stepPhoneOther(){
  const p = state.phone;
  return `
  <h4 class="section-title" style="margin-top:0">الهاتف</h4>
  <div class="field"><label>كام ساعة عايز تستخدم الهاتف يوميًا؟</label><input type="number" id="f-phonehours" value="${p.dailyHours}"></div>
  <div class="field"><label>وقت الترفيه المفضل</label><input type="time" id="f-enttime" value="${p.entertainmentTime}"></div>
  <div class="field-row">
    <div class="field"><label>سوشيال ميديا (دقيقة)</label><input type="number" id="f-social" value="${p.socialMediaMinutes}"></div>
    <div class="field"><label>ألعاب (دقيقة)</label><input type="number" id="f-gaming" value="${p.gamingMinutes}"></div>
  </div>
  <div class="divider"></div>
  <h4 class="section-title" style="margin-top:0">الالتزامات الأخرى</h4>
  ${entityListHtml('commitments')}
  `;
}

/* ---- قوائم الكيانات القابلة للإضافة (دروس/محاضرات/مواد/مهام/التزامات) ---- */
function stepEntityList(kind){ return entityListHtml(kind); }

function entityListHtml(kind){
  const items = state[kind];
  const labels = {
    lessons:{empty:'لسه معملتش أي درس. أضف أول درس ليك!', add:'+ إضافة درس'},
    lectures:{empty:'مفيش محاضرات متراكمة؟ يا رب دايمًا كده 🎉', add:'+ إضافة محاضرة'},
    subjects:{empty:'أضف موادك الدراسية عشان أقدر أوزّع وقت المذاكرة صح. (هنضيفها تلقائيًا برضو أول ما تضيف درس أو محاضرة أو مهمة بنفس اسمها)', add:'+ إضافة مادة'},
    tasks:{empty:'مفيش مهام دلوقتي.', add:'+ إضافة مهمة'},
    commitments:{empty:'مفيش التزامات تانية.', add:'+ إضافة التزام'},
  };
  const l = labels[kind];
  let html = '';
  if(kind==='subjects'){
    html += `<button class="btn btn-outline btn-block" data-sync-subjects style="margin-bottom:14px;">🔄 استورد أي مادة جديدة من دروسي ومحاضراتي ومهامي</button>`;
  }
  html += `<div id="list-${kind}">`;
  if(!items.length){
    html += `<div class="empty-state"><span class="emoji">🗒️</span>${l.empty}</div>`;
  } else {
    items.forEach(it=>{ html += entityCard(kind, it); });
  }
  html += `</div><button class="add-entity-btn" data-add="${kind}">${l.add}</button>`;
  return html;
}
function entityCard(kind, it){
  let title='', meta='';
  if(kind==='lessons'){
    const daysLabel = (it.days||[]).map(d=>DAY_NAMES[d]).join('، ') || '—';
    title = `${it.subject} — ${daysLabel}`;
    meta = `${it.startTime}–${it.endTime} · ${it.type} ${it.teacher?('· م/ '+it.teacher):''}`;
  } else if(kind==='lectures'){
    const remaining = Math.max(0, (it.totalDuration||0) - (it.watchedDuration||0));
    title = `${it.subject} — ${it.name}`;
    meta = `المتبقي: ${minToDurationLabel(remaining)} من ${minToDurationLabel(it.totalDuration)}${it.hasHomework?' · معاها واجب':''}`;
  } else if(kind==='subjects'){
    title = it.name;
    meta = `أهمية: ${IMPORTANCE_LABELS[it.importance]} · مستواك: ${LEVEL_LABELS[it.level]} · ${it.weeklyHours} س/أسبوع${it.autoAdded?' · 🔗 مضافة تلقائيًا من دروسك':''}`;
  } else if(kind==='tasks'){
    title = `${it.name}${it.completed?' ✓':''}`;
    meta = `${it.subject||''} · أولوية ${PRIORITY_LABELS[it.priority]}${it.deadline?(' · حتى '+it.deadline):''}`;
  } else if(kind==='commitments'){
    title = it.name;
    meta = `${DAY_NAMES[it.day]} · ${it.start}–${it.end}`;
  }
  return `<div class="entity-card">
    <div class="entity-card-top">
      <div><div class="entity-card-title">${escapeHtml(title)}</div><div class="entity-card-meta">${escapeHtml(meta)}</div></div>
      <div class="entity-card-actions">
        <button data-edit="${kind}" data-id="${it.id}">✏️</button>
        <button data-del="${kind}" data-id="${it.id}">🗑️</button>
      </div>
    </div>
  </div>`;
}
function minToDurationLabel(min){
  min = Math.round(min||0);
  const h = Math.floor(min/60), m = min%60;
  if(h<=0) return m+' د';
  return h+' س'+(m?(' '+m+' د'):'');
}

/* ---- ربط أحداث كل خطوة ---- */
/* يربط زرار "استورد المواد" أينما ظهر (في المعالج أو صفحة بياناتي) */
function wireSyncSubjectsButton(container, onDone){
  const btn = container.querySelector('[data-sync-subjects]');
  if(!btn) return;
  btn.addEventListener('click', ()=>{
    const added = syncSubjectsFromEverywhere();
    if(added>0) toast(`تمام، ضفنا ${added} مادة جديدة من دروسك ومحاضراتك ومهامك`);
    else toast('كل موادك متزامنة أصلًا 👍');
    if(onDone) onDone();
  });
}

function wireStepBody(key){
  const body = document.getElementById('wizard-body');
  wireSyncSubjectsButton(body, ()=> renderWizardStep());
  // switches عامة (باستثناء مفاتيح الصلاة اللي ليها معالج خاص تحت)
  body.querySelectorAll('.switch:not([data-role])').forEach(sw=>{
    sw.addEventListener('click', ()=> handleSwitchToggle(sw));
  });
  body.querySelectorAll('.chip').forEach(chip=>{
    chip.addEventListener('click', ()=>{
      chip.classList.toggle('selected');
      persistStepPartial(key);
    });
  });
  body.querySelectorAll('[data-add]').forEach(b=> b.addEventListener('click', ()=> openEntityModal(b.dataset.add, null)));
  body.querySelectorAll('[data-edit]').forEach(b=> b.addEventListener('click', ()=> openEntityModal(b.dataset.edit, b.dataset.id)));
  body.querySelectorAll('[data-del]').forEach(b=> b.addEventListener('click', ()=> deleteEntity(b.dataset.del, b.dataset.id)));
  body.querySelectorAll('input,select,textarea').forEach(inp=>{
    inp.addEventListener('change', ()=> persistStepPartial(key));
    inp.addEventListener('input', ()=> persistStepPartial(key));
  });
  if(key==='prayer'){
    body.querySelectorAll('[data-role="toggle"]').forEach(sw=>{
      sw.addEventListener('click', ()=>{
        sw.classList.toggle('on');
        const k = sw.dataset.prayer;
        state.prayers[k].enabled = sw.classList.contains('on');
        const timeInput = body.querySelector(`input[data-prayer="${k}"][data-role="time"]`);
        timeInput.hidden = !state.prayers[k].enabled;
        saveState();
      });
    });
    body.querySelectorAll('[data-role="time"]').forEach(inp=>{
      inp.addEventListener('change', ()=>{ state.prayers[inp.dataset.prayer].time = inp.value; saveState(); });
    });
  }
}
function handleSwitchToggle(sw){
  sw.classList.toggle('on');
  const id = sw.id;
  if(id==='f-hasnap'){
    state.sleep.hasNap = sw.classList.contains('on');
    document.getElementById('nap-fields').hidden = !state.sleep.hasNap;
  } else if(id==='f-hasschool'){
    state.school.hasSchool = sw.classList.contains('on');
    document.getElementById('school-fields').hidden = !state.school.hasSchool;
  } else if(id==='f-doesex'){
    state.exercise.doesExercise = sw.classList.contains('on');
    document.getElementById('ex-fields').hidden = !state.exercise.doesExercise;
  } else if(id==='f-exrest'){
    state.exercise.needsRest = sw.classList.contains('on');
  }
  saveState();
}
function persistStepPartial(key){
  const g = id=>document.getElementById(id);
  if(key==='about'){
    state.settings.name = g('f-name').value.trim();
    state.settings.weekStart = Number(g('f-weekstart').value);
  } else if(key==='sleep'){
    state.sleep.wakeTime = g('f-wake').value || state.sleep.wakeTime;
    state.sleep.bedTime = g('f-bed').value || state.sleep.bedTime;
    state.sleep.minHours = Number(g('f-minhours').value)||7;
    if(g('f-naptime')) state.sleep.napTime = g('f-naptime').value;
    if(g('f-napdur')) state.sleep.napDuration = Number(g('f-napdur').value)||0;
  } else if(key==='school'){
    if(g('f-schooldays')) state.school.days = [...document.querySelectorAll('#f-schooldays .chip.selected')].map(c=>Number(c.dataset.day));
    if(g('f-schoolstart')) state.school.startTime = g('f-schoolstart').value;
    if(g('f-schoolend')) state.school.endTime = g('f-schoolend').value;
    if(g('f-schooltrans')) state.school.transition = Number(g('f-schooltrans').value)||0;
  } else if(key==='exercise_meals'){
    if(g('f-extype')) state.exercise.type = g('f-extype').value;
    if(g('f-exdays')) state.exercise.days = [...document.querySelectorAll('#f-exdays .chip.selected')].map(c=>Number(c.dataset.day));
    if(g('f-extime')) state.exercise.time = g('f-extime').value;
    if(g('f-exdur')) state.exercise.duration = Number(g('f-exdur').value)||0;
    ['breakfast','lunch','dinner','familyTime','personalTime'].forEach(k=>{
      const t = g(`f-meal-${k}-time`), d = g(`f-meal-${k}-dur`);
      if(t) state.meals[k].time = t.value;
      if(d) state.meals[k].duration = Number(d.value)||0;
    });
  } else if(key==='phone_other'){
    if(g('f-phonehours')) state.phone.dailyHours = Number(g('f-phonehours').value)||0;
    if(g('f-enttime')) state.phone.entertainmentTime = g('f-enttime').value;
    if(g('f-social')) state.phone.socialMediaMinutes = Number(g('f-social').value)||0;
    if(g('f-gaming')) state.phone.gamingMinutes = Number(g('f-gaming').value)||0;
  }
  saveState();
}

/* ---- أزرار السابق/التالي ---- */
function goNextWizardStep(){
  if(state.wizardStep < WIZARD_STEPS.length-1){
    state.wizardStep++; saveState(); renderWizardStep();
  } else {
    finishWizardAndGenerate();
  }
}
function wireWizardNav(){
  document.getElementById('btn-prev').addEventListener('click', ()=>{
    if(state.wizardStep>0){ state.wizardStep--; saveState(); renderWizardStep(); }
  });
  document.getElementById('btn-wizard-back-top').addEventListener('click', ()=>{
    if(state.wizardStep>0){ state.wizardStep--; saveState(); renderWizardStep(); }
    else {
      const ret = localStorage.getItem('wizardReturnPage') || 'index.html';
      goTo(ret);
    }
  });
  document.getElementById('btn-next').addEventListener('click', goNextWizardStep);
}

function finishWizardAndGenerate(){
  try{
    syncSubjectsFromEverywhere(); // تأكيد إن كل مواد الدروس/المحاضرات/المهام موجودة في القائمة قبل التوليد
    const check = validateFeasibility();
    if(!check.ok){
      showFeasibilityWarning(check);
      return;
    }
    state.onboardingDone = true;
    saveState();
    const startDate = todayObj();
    generateSchedule(startDate, 14);
    state.currentDateKey = dateKey(startDate);
    saveState();
    setFlash('تم إنشاء جدولك 🎉');
    goTo('dashboard.html');
  }catch(err){
    console.error('خطأ أثناء إنشاء الجدول:', err);
    showErrorModal('حصلت مشكلة أثناء إنشاء الجدول', err);
  }
}
function showErrorModal(title, err){
  openModal(`
    <div class="modal-title">⚠️ ${title}</div>
    <div class="warning-box">حصل خطأ تقني ومقدرش أكمل. الرسالة دي ممكن تساعد في تصليحه:</div>
    <textarea readonly style="width:100%; min-height:110px; font-size:12px; direction:ltr; text-align:left; border:1.5px solid var(--border); border-radius:10px; padding:10px; background:var(--surface-2); color:var(--text);">${escapeHtml((err && (err.stack||err.message)) || String(err))}</textarea>
    <p class="step-hint">لو ممكن انسخ الرسالة دي وابعتهالي عشان أصلحها بسرعة.</p>
    <div class="modal-actions"><button class="btn btn-primary btn-block" id="err-ok">تمام</button></div>`);
  document.getElementById('err-ok').addEventListener('click', closeModal);
}
window.addEventListener('error', (e)=>{
  console.error('خطأ عام غير متوقع:', e.error||e.message);
});

/* ===================================================================
   3) إدارة الكيانات (مودالات الإضافة/التعديل)
   =================================================================== */
function findEntity(kind,id){ return state[kind].find(x=>x.id===id); }
function deleteEntity(kind,id){
  state[kind] = state[kind].filter(x=>x.id!==id);
  saveState();
  refreshEntityListsEverywhere();
  toast('اتحذفت');
}
function refreshEntityListsEverywhere(){
  if(document.getElementById('wizard-body')) renderWizardStep();
  if(document.getElementById('manage-body')) renderManage();
}

function openEntityModal(kind, id){
  const existing = id ? findEntity(kind,id) : null;
  const formHtml = buildEntityForm(kind, existing);
  openModal(`
    <div class="modal-title">${existing?'تعديل':'إضافة'} ${entityKindLabel(kind)}</div>
    <form id="entity-form">${formHtml}
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" id="modal-cancel">إلغاء</button>
        <button type="submit" class="btn btn-primary">حفظ</button>
      </div>
    </form>`);
  wireEntityForm(kind, existing);
  document.getElementById('modal-cancel').addEventListener('click', closeModal);
}
function entityKindLabel(kind){
  return {lessons:'درس', lectures:'محاضرة', tasks:'مهمة', subjects:'مادة', commitments:'التزام'}[kind];
}

function buildEntityForm(kind, ex){
  ex = ex || {};
  if(kind==='lessons'){
    const hasAdvancedData = !!(ex.teacher || ex.notes || ex.weekly===false || (ex.transitionBefore!=null && ex.transitionBefore!==10) || (ex.transitionAfter!=null && ex.transitionAfter!==10));
    return `
    <div class="field"><label>قوالب سريعة <span class="sub-label">(اختياري، بيملالك النوع والمدة تلقائي)</span></label>
      <div class="chip-group">
        <div class="chip" data-tpl-type="أونلاين" data-tpl-duration="60">🖥️ أونلاين (ساعة)</div>
        <div class="chip" data-tpl-type="حضوري" data-tpl-duration="120">🏫 حضوري (ساعتين)</div>
        <div class="chip" data-tpl-type="منصة" data-tpl-duration="45">📲 منصة (45 د)</div>
      </div>
    </div>
    <div class="field"><label>اسم المادة</label><input required type="text" id="ef-subject" value="${escapeHtml(ex.subject||'')}"></div>
    <div class="field"><label>أيام الدرس <span class="sub-label">(اختار أكتر من يوم لو بيتكرر بنفس المعاد)</span></label>
      <div class="chip-group" id="ef-days">
        ${DAY_NAMES.map((d,i)=>`<div class="chip ${(ex.days||[]).includes(i)?'selected':''}" data-day="${i}">${d}</div>`).join('')}
      </div>
    </div>
    <div class="field-row">
      <div class="field"><label>وقت البداية</label><input required type="time" id="ef-start" value="${ex.startTime||''}"></div>
      <div class="field"><label>وقت النهاية</label><input required type="time" id="ef-end" value="${ex.endTime||''}"></div>
    </div>
    <button type="button" class="btn btn-ghost" id="ef-toggle-advanced" style="padding:6px 0;">${hasAdvancedData?'⬆️ اخفاء التفاصيل الزيادة':'⚙️ تفاصيل زيادة (اختياري)'}</button>
    <div id="ef-advanced-fields" ${hasAdvancedData?'':'hidden'}>
      <div class="field"><label>اسم المدرس</label><input type="text" id="ef-teacher" value="${escapeHtml(ex.teacher||'')}"></div>
      <div class="field"><label>نوع الدرس</label><select id="ef-type">${LESSON_TYPES.map(t=>`<option ${ex.type===t?'selected':''}>${t}</option>`).join('')}</select></div>
      <div class="field-row">
        <div class="field"><label>انتقال قبل (دقيقة)</label><input type="number" id="ef-transbefore" value="${ex.transitionBefore??10}"></div>
        <div class="field"><label>انتقال بعد (دقيقة)</label><input type="number" id="ef-transafter" value="${ex.transitionAfter??10}"></div>
      </div>
      <div class="switch-row"><span>الدرس أسبوعي (يتكرر)؟</span><div class="switch ${ex.weekly!==false?'on':''}" id="ef-weekly"></div></div>
      <div class="field"><label>ملاحظات</label><textarea id="ef-notes">${escapeHtml(ex.notes||'')}</textarea></div>
    </div>
    <p class="small-note">لو الدرس بيتغيّر معاده من يوم للتاني، ضيفه كدرسين منفصلين بدل ما تحاول تحطهم في نفس الإدخال.</p>`;
  }
  if(kind==='lectures'){
    const hasAdvancedData = !!(ex.prerequisite || ex.hasHomework);
    return `
    <div class="field"><label>المادة</label><input required type="text" id="ef-subject" value="${escapeHtml(ex.subject||'')}"></div>
    <div class="field"><label>اسم المحاضرة</label><input required type="text" id="ef-name" value="${escapeHtml(ex.name||'')}"></div>
    <div class="field-row">
      <div class="field"><label>المدة الكاملة (دقيقة)</label><input required type="number" id="ef-total" value="${ex.totalDuration||''}"></div>
      <div class="field"><label>اللي اتشاف (دقيقة)</label><input type="number" id="ef-watched" value="${ex.watchedDuration||0}"></div>
    </div>
    <button type="button" class="btn btn-ghost" id="ef-toggle-advanced" style="padding:6px 0;">${hasAdvancedData?'⬆️ اخفاء التفاصيل الزيادة':'⚙️ تفاصيل زيادة (اختياري)'}</button>
    <div id="ef-advanced-fields" ${hasAdvancedData?'':'hidden'}>
      <div class="switch-row"><span>ضرورية قبل محاضرات تانية؟</span><div class="switch ${ex.prerequisite?'on':''}" id="ef-prereq"></div></div>
      <div class="switch-row"><span>معاها واجب؟</span><div class="switch ${ex.hasHomework?'on':''}" id="ef-homework"></div></div>
      <div class="field" id="ef-solve-wrap" ${ex.hasHomework?'':'hidden'}><label>وقت الحل المتوقع (دقيقة)</label><input type="number" id="ef-solvetime" value="${ex.expectedSolveTime||30}"></div>
    </div>`;
  }
  if(kind==='subjects'){
    return `
    <div class="field"><label>اسم المادة</label><input required type="text" id="ef-name" value="${escapeHtml(ex.name||'')}"></div>
    <div class="field"><label>مستوى الأهمية</label><select id="ef-importance">${Object.keys(IMPORTANCE_LABELS).map(k=>`<option value="${k}" ${ex.importance===k?'selected':''}>${IMPORTANCE_LABELS[k]}</option>`).join('')}</select></div>
    <div class="field"><label>مستواك فيها</label><select id="ef-level">${Object.keys(LEVEL_LABELS).map(k=>`<option value="${k}" ${ex.level===k?'selected':''}>${LEVEL_LABELS[k]}</option>`).join('')}</select></div>
    <div class="field"><label>ساعات المذاكرة المطلوبة أسبوعيًا</label><input required type="number" step="0.5" id="ef-weeklyhours" value="${ex.weeklyHours||2}"></div>`;
  }
  if(kind==='tasks'){
    return `
    <div class="field"><label>قوالب سريعة <span class="sub-label">(اختياري)</span></label>
      <div class="chip-group">
        <div class="chip" data-tpl-name="مراجعة" data-tpl-time="20">📖 مراجعة (20 د)</div>
        <div class="chip" data-tpl-name="حل واجب" data-tpl-time="45">✏️ حل واجب (45 د)</div>
        <div class="chip" data-tpl-name="حفظ" data-tpl-time="30">🧠 حفظ (30 د)</div>
        <div class="chip" data-tpl-name="قراءة" data-tpl-time="25">📚 قراءة (25 د)</div>
      </div>
    </div>
    <div class="field"><label>المادة</label><input type="text" id="ef-subject" value="${escapeHtml(ex.subject||'')}"></div>
    <div class="field"><label>اسم المهمة</label><input required type="text" id="ef-name" placeholder="حل واجب / مراجعة / حفظ..." value="${escapeHtml(ex.name||'')}"></div>
    <div class="field-row">
      <div class="field"><label>الوقت المتوقع (دقيقة)</label><input required type="number" id="ef-time" value="${ex.expectedTime||30}"></div>
      <div class="field"><label>الأولوية</label><select id="ef-priority">${Object.keys(PRIORITY_LABELS).map(k=>`<option value="${k}" ${ex.priority===k?'selected':''}>${PRIORITY_LABELS[k]}</option>`).join('')}</select></div>
    </div>
    <button type="button" class="btn btn-ghost" id="ef-toggle-advanced" style="padding:6px 0;">${ex.deadline?'⬆️ اخفاء التفاصيل الزيادة':'⚙️ تفاصيل زيادة (اختياري)'}</button>
    <div id="ef-advanced-fields" ${ex.deadline?'':'hidden'}>
      <div class="field"><label>الموعد النهائي</label><input type="date" id="ef-deadline" value="${ex.deadline||''}"></div>
    </div>`;
  }
  if(kind==='commitments'){
    return `
    <div class="field"><label>اسم الالتزام</label><input required type="text" id="ef-name" value="${escapeHtml(ex.name||'')}"></div>
    <div class="field"><label>اليوم</label><select id="ef-day">${DAY_NAMES.map((d,i)=>`<option value="${i}" ${ex.day===i?'selected':''}>${d}</option>`).join('')}</select></div>
    <div class="field-row">
      <div class="field"><label>البداية</label><input required type="time" id="ef-start" value="${ex.start||''}"></div>
      <div class="field"><label>النهاية</label><input required type="time" id="ef-end" value="${ex.end||''}"></div>
    </div>`;
  }
  return '';
}

function wireEntityForm(kind, ex){
  const form = document.getElementById('entity-form');
  form.querySelectorAll('.switch').forEach(sw=> sw.addEventListener('click', ()=>{
    sw.classList.toggle('on');
    if(sw.id==='ef-homework'){ document.getElementById('ef-solve-wrap').hidden = !sw.classList.contains('on'); }
  }));
  form.querySelectorAll('.chip[data-day]').forEach(chip=> chip.addEventListener('click', ()=> chip.classList.toggle('selected')));

  const advToggle = form.querySelector('#ef-toggle-advanced');
  if(advToggle){
    advToggle.addEventListener('click', ()=>{
      const box = document.getElementById('ef-advanced-fields');
      box.hidden = !box.hidden;
      advToggle.textContent = box.hidden ? '⚙️ تفاصيل زيادة (اختياري)' : '⬆️ اخفاء التفاصيل الزيادة';
    });
  }

  // قوالب الدروس السريعة: بتظبط النوع والمدة تلقائي
  form.querySelectorAll('[data-tpl-type]').forEach(chip=>{
    chip.addEventListener('click', ()=>{
      form.querySelectorAll('[data-tpl-type]').forEach(c=>c.classList.remove('selected'));
      chip.classList.add('selected');
      const typeSel = document.getElementById('ef-type');
      if(typeSel) typeSel.value = chip.dataset.tplType;
      const duration = Number(chip.dataset.tplDuration);
      const startInput = document.getElementById('ef-start');
      const endInput = document.getElementById('ef-end');
      if(startInput.value){ endInput.value = minToTime(timeToMin(startInput.value)+duration); }
      else { form.dataset.pendingDuration = duration; }
      toast(`✓ اتظبط: ${chip.dataset.tplType} - ${duration} دقيقة`);
    });
  });
  const startInputEl = document.getElementById('ef-start');
  if(startInputEl){
    startInputEl.addEventListener('change', ()=>{
      const pending = form.dataset.pendingDuration;
      const endInput = document.getElementById('ef-end');
      if(pending && !endInput.value){ endInput.value = minToTime(timeToMin(startInputEl.value)+Number(pending)); }
    });
  }
  // قوالب المهام السريعة
  form.querySelectorAll('[data-tpl-name]').forEach(chip=>{
    chip.addEventListener('click', ()=>{
      form.querySelectorAll('[data-tpl-name]').forEach(c=>c.classList.remove('selected'));
      chip.classList.add('selected');
      document.getElementById('ef-name').value = chip.dataset.tplName;
      document.getElementById('ef-time').value = chip.dataset.tplTime;
      toast(`✓ اتظبط: ${chip.dataset.tplName}`);
    });
  });

  form.addEventListener('submit', (e)=>{
    e.preventDefault();
    saveEntityForm(kind, ex);
  });
}

/* لو المستخدم دخّل اسم مادة في درس/محاضرة/مهمة ومكانتش موجودة في قائمة "المواد الدراسية"،
   نضيفها تلقائيًا بإعدادات افتراضية معقولة، بدل ما نطلب منه يدخّلها مرتين */
function ensureSubjectExists(name){
  if(!name) return false;
  const trimmed = name.trim();
  if(!trimmed) return false;
  const exists = state.subjects.some(s => s.name.trim().toLowerCase() === trimmed.toLowerCase());
  if(!exists){
    state.subjects.push({id:uid(), name:trimmed, importance:'medium', level:'medium', weeklyHours:2, autoAdded:true});
    return true;
  }
  return false;
}
/* يمرّ على كل الدروس والمحاضرات والمهام ويتأكد إن كل مادة فيهم موجودة في قائمة المواد */
function syncSubjectsFromEverywhere(){
  let addedCount = 0;
  const allSubjectNames = [
    ...state.lessons.map(l=>l.subject),
    ...state.lectures.map(l=>l.subject),
    ...state.tasks.map(t=>t.subject),
  ];
  allSubjectNames.forEach(name=>{ if(ensureSubjectExists(name)) addedCount++; });
  if(addedCount>0) saveState();
  return addedCount;
}

function saveEntityForm(kind, ex){
  const g = id=>document.getElementById(id);
  const isOn = id=> g(id) && g(id).classList.contains('on');
  let obj = ex ? {...ex} : {id:uid()};
  if(kind==='lessons'){
    const selDays = [...document.querySelectorAll('#ef-days .chip.selected')].map(c=>Number(c.dataset.day));
    if(!selDays.length){ toast('اختار يوم واحد على الأقل للدرس'); return; }
    obj = {...obj, subject:g('ef-subject').value.trim(), teacher:g('ef-teacher').value.trim(),
      type:g('ef-type').value, days:selDays, startTime:g('ef-start').value, endTime:g('ef-end').value,
      transitionBefore:Number(g('ef-transbefore').value)||0, transitionAfter:Number(g('ef-transafter').value)||0,
      weekly: isOn('ef-weekly'), notes:g('ef-notes').value.trim()};
    if(timeToMin(obj.endTime) <= timeToMin(obj.startTime)){ toast('وقت النهاية لازم يكون بعد البداية'); return; }
  } else if(kind==='lectures'){
    obj = {...obj, subject:g('ef-subject').value.trim(), name:g('ef-name').value.trim(),
      totalDuration:Number(g('ef-total').value)||0, watchedDuration:Number(g('ef-watched').value)||0,
      prerequisite:isOn('ef-prereq'), hasHomework:isOn('ef-homework'),
      expectedSolveTime: isOn('ef-homework') ? (Number(g('ef-solvetime').value)||0) : 0};
    if(obj.watchedDuration > obj.totalDuration){ toast('المدة اللي اتشافت أكبر من المدة الكاملة!'); return; }
  } else if(kind==='subjects'){
    obj = {...obj, name:g('ef-name').value.trim(), importance:g('ef-importance').value, level:g('ef-level').value,
      weeklyHours:Number(g('ef-weeklyhours').value)||0};
    delete obj.autoAdded; // بمجرد ما يراجعها المستخدم ويحفظها، تبقى مادة عادية مش "تلقائية"
  } else if(kind==='tasks'){
    obj = {...obj, subject:g('ef-subject').value.trim(), name:g('ef-name').value.trim(),
      expectedTime:Number(g('ef-time').value)||0, priority:g('ef-priority').value, deadline:g('ef-deadline').value,
      completed: ex? ex.completed : false};
  } else if(kind==='commitments'){
    obj = {...obj, name:g('ef-name').value.trim(), day:Number(g('ef-day').value), start:g('ef-start').value, end:g('ef-end').value, fixed:true};
    if(timeToMin(obj.end) <= timeToMin(obj.start)){ toast('وقت النهاية لازم يكون بعد البداية'); return; }
  }
  const idx = state[kind].findIndex(x=>x.id===obj.id);
  if(idx>=0) state[kind][idx]=obj; else state[kind].push(obj);
  let autoAddedSubject = false;
  if(['lessons','lectures','tasks'].includes(kind) && obj.subject){
    autoAddedSubject = ensureSubjectExists(obj.subject);
  }
  saveState();
  closeModal();
  refreshEntityListsEverywhere();
  if(autoAddedSubject){
    toast(`تم الحفظ ✓ وضفنا "${obj.subject}" تلقائيًا لقائمة موادك الدراسية`);
    return;
  }
  const startCheck = obj.startTime || obj.start;
  const wakeMinRef = timeToMin(state.sleep.wakeTime);
  if(startCheck && wakeMinRef!=null && timeToMin(startCheck) < wakeMinRef){
    toast('تنبيه: المعاد ده قبل وقت صحيانك المحدد في الإعدادات، اتأكد إنه صح');
  } else {
    toast('تم الحفظ ✓');
  }
}

/* ===================================================================
   4) التحقق من واقعية الجدول
   =================================================================== */
function validateFeasibility(){
  const s = state.settings, sl = state.sleep;
  const dayLen = ((timeToMin(sl.bedTime) - timeToMin(sl.wakeTime) + 1440) % 1440) || 1440;
  const neededWeekly = state.subjects.reduce((a,x)=>a + (x.weeklyHours||0)*60, 0);
  const availableWeekly = 7 * Math.min(s.maxDailyStudyHours*60, dayLen*0.6);
  if(neededWeekly > availableWeekly * 1.15){
    return {ok:false, neededWeekly, availableWeekly};
  }
  return {ok:true};
}
function showFeasibilityWarning(check){
  const neededH = (check.neededWeekly/60).toFixed(1), availH=(check.availableWeekly/60).toFixed(1);
  openModal(`
    <div class="modal-title">⚠️ الوقت المتاح لا يكفي لكل المهام</div>
    <div class="warning-box">محتاج تقريبًا <b>${neededH} ساعة</b> مذاكرة أسبوعيًا، لكن المتاح فعليًا حوالي <b>${availH} ساعة</b> بس.</div>
    <p class="step-hint">تقدر:</p>
    <ul style="padding-inline-start:20px; line-height:2; font-size:14px; color:var(--text-muted);">
      <li>تقلل مدة المذاكرة المطلوبة لبعض المواد</li>
      <li>تزود الحد الأقصى لساعات المذاكرة اليومية من الإعدادات</li>
      <li>تقلل وقت الترفيه شوية</li>
      <li>تأجل المهام منخفضة الأولوية</li>
    </ul>
    <div class="modal-actions">
      <button class="btn btn-outline" id="fb-edit">تعديل البيانات</button>
      <button class="btn btn-primary" id="fb-anyway">إنشاء الجدول برضو</button>
    </div>`);
  document.getElementById('fb-edit').addEventListener('click', closeModal);
  document.getElementById('fb-anyway').addEventListener('click', ()=>{
    closeModal();
    state.onboardingDone = true; saveState();
    const startDate = todayObj();
    generateSchedule(startDate, 14);
    state.currentDateKey = dateKey(startDate);
    saveState();
    setFlash('تم إنشاء جدولك 🎉');
    goTo('dashboard.html');
  });
}

/* ===================================================================
   5) محرّك إنشاء الجدول
   =================================================================== */
/* ---------------------------- سجل التأجيل (لتعلّم سلوك المستخدم) ---------------------------- */
function logPostpone(subject){
  if(!subject) return;
  if(!Array.isArray(state.postponeLog)) state.postponeLog = [];
  state.postponeLog.push({subject, at: Date.now()});
  if(state.postponeLog.length > 300) state.postponeLog = state.postponeLog.slice(-300);
  saveState();
}
function recentPostponeCount(subject){
  if(!subject || !Array.isArray(state.postponeLog)) return 0;
  const cutoff = Date.now() - 21*24*60*60*1000; // آخر 21 يوم
  return state.postponeLog.filter(p=> p.subject===subject && p.at>=cutoff).length;
}

function buildWorkQueue(){
  const q = [];
  const baseSession = state.settings.sessionDuration || 50;
  // المحاضرات (مشاهدة) — حمل معرفي عالي، محتاجة تركيز في وقت النشاط
  state.lectures.forEach(lec=>{
    const remaining = Math.max(0,(lec.totalDuration||0)-(lec.watchedDuration||0));
    if(remaining>0){
      q.push({type:'lecture', ref:lec.id, subject:lec.subject, title:`${lec.subject} — ${lec.name}`,
        remaining, priority:(lec.prerequisite?95:65), load:'heavy', preferredChunk:baseSession});
    }
    const homeworkRemaining = Math.max(0, (lec.expectedSolveTime||0) - (lec.homeworkMinutesDone||0));
    if(lec.hasHomework && homeworkRemaining>0){
      q.push({type:'lecture-homework', ref:lec.id, subject:lec.subject, title:`حل واجب — ${lec.name}`,
        remaining:homeworkRemaining, priority:55, dependsOn:lec.id, dependsRemainingAtStart:remaining,
        load:'heavy', preferredChunk:baseSession});
    }
  });
  // المهام — الأولوية العالية بتحتاج تركيز، الباقي أخف
  state.tasks.filter(t=>!t.completed).forEach(t=>{
    q.push({type:'task', ref:t.id, subject:t.subject, title:t.name, remaining:Math.max(0,t.expectedTime||0),
      priority: PRIORITY_SCORE[t.priority]||50, deadline:t.deadline||null,
      load: t.priority==='high' ? 'heavy' : 'light', preferredChunk:baseSession});
  });
  // مذاكرة عامة للمواد — مادة ضعيفة/مهمة = تأسيس (حمل عالي)، مادة كويسة = مراجعة خفيفة
  state.subjects.forEach(sub=>{
    const minutes = (sub.weeklyHours||0)*60;
    if(minutes>0){
      const heavy = sub.level==='weak' || sub.importance==='high';
      q.push({type:'subject-study', ref:sub.id, subject:sub.name, title:`مذاكرة ${sub.name}`, remaining:minutes,
        priority:(IMPORTANCE_SCORE[sub.importance]||40) + (sub.level==='weak'?25:sub.level==='medium'?10:0),
        load: heavy?'heavy':'light', preferredChunk:baseSession});
    }
  });
  // تعديل حسب سلوكك: أي مادة بتتأجل كتير، بنحاول نبكّرها في وقت نشاطك ونقلل حجم الجرعة بتاعتها
  q.forEach(item=>{
    const postponed = recentPostponeCount(item.subject);
    if(postponed>=2){
      item.priority += 18;
      item.load = 'heavy'; // نحاول نحطها في وقت النشاط بدل ما تتهمل في آخر اليوم
      item.preferredChunk = Math.max(15, Math.round((item.preferredChunk||baseSession)*0.65));
      item.wasBoosted = true;
    }
  });
  q.sort((a,b)=>{
    if(a.priority!==b.priority) return b.priority-a.priority;
    if(a.deadline && b.deadline) return a.deadline.localeCompare(b.deadline);
    if(a.deadline) return -1; if(b.deadline) return 1;
    return 0;
  });
  return q;
}
/* يختار أفضل عنصر مناسب للحظة دي: يوازن بين الأولوية، تنويع المواد، مناسبة وقت النشاط،
   وعدم سيطرة مادة واحدة على اليوم كله حتى لو أولويتها عالية */
function pickBestQueueItem(candidates, lastSubject, isFreshSlot, subjectMinutesToday, dailyMax){
  if(!candidates.length) return null;
  // استبعاد المواد اللي خدت نصيبها الأكبر من وقت النهاردة (لو فيه بدائل)، عشان مادة واحدة متستحوذش على اليوم كله
  const notOverused = candidates.filter(it=>{
    const usedShare = dailyMax>0 ? (subjectMinutesToday[it.subject]||0) / dailyMax : 0;
    return usedShare <= 0.45;
  });
  const pool = notOverused.length ? notOverused : candidates;
  let best = null, bestScore = -Infinity;
  pool.forEach(it=>{
    let score = it.priority;
    const matchesEnergy = isFreshSlot ? it.load==='heavy' : it.load==='light';
    if(matchesEnergy) score += 12;
    if(it.subject === lastSubject) score -= 25; // نوّع المواد، متكررش نفس المادة على طول
    if(score > bestScore){ bestScore = score; best = it; }
  });
  return best;
}

function buildFixedBlocks(date){
  const dow = date.getDay();
  const blocks = []; // {start,end,type,title,meta,icon}
  // مدرسة
  if(state.school.hasSchool && state.school.days.includes(dow)){
    const st = timeToMin(state.school.startTime), en = timeToMin(state.school.endTime);
    if(st!=null && en!=null && en>st){
      blocks.push({start:st-state.school.transition, end:st, type:'buffer', title:'الاستعداد والانتقال', icon:ICONS.buffer});
      blocks.push({start:st, end:en, type:'school', title:'المدرسة / المعهد', icon:ICONS.school});
      blocks.push({start:en, end:en+state.school.transition, type:'buffer', title:'رجوع من المدرسة', icon:ICONS.buffer});
    }
  }
  // دروس
  state.lessons.forEach(l=>{
    if((l.days||[]).includes(dow)){
      const st=timeToMin(l.startTime), en=timeToMin(l.endTime);
      if(st!=null&&en!=null&&en>st){
        if(l.transitionBefore) blocks.push({start:st-l.transitionBefore, end:st, type:'buffer', title:'استعداد لدرس '+l.subject, icon:ICONS.buffer});
        blocks.push({start:st, end:en, type:'lesson', title:`${l.subject} — درس`, meta:`${l.type}${l.teacher?(' · م/ '+l.teacher):''}`, icon:ICONS.lesson});
        if(l.transitionAfter) blocks.push({start:en, end:en+l.transitionAfter, type:'buffer', title:'راحة بعد الدرس', icon:ICONS.buffer});
      }
    }
  });
  // صلاة
  PRAYER_KEYS.forEach(k=>{
    const p = state.prayers[k];
    if(p.enabled && p.time){
      const st = timeToMin(p.time);
      blocks.push({start:st, end:st+20, type:'prayer', title:'صلاة '+PRAYER_LABELS[k], icon:ICONS.prayer});
    }
  });
  // قيلولة
  if(state.sleep.hasNap && state.sleep.napTime){
    const st = timeToMin(state.sleep.napTime);
    blocks.push({start:st, end:st+(state.sleep.napDuration||30), type:'nap', title:'قيلولة', icon:ICONS.nap});
  }
  // تمرين
  if(state.exercise.doesExercise && state.exercise.days.includes(dow) && state.exercise.time){
    const st = timeToMin(state.exercise.time), dur = state.exercise.duration||30;
    blocks.push({start:st, end:st+dur, type:'exercise', title:'تمرين'+(state.exercise.type?(' — '+state.exercise.type):''), icon:ICONS.exercise});
    if(state.exercise.transition) blocks.push({start:st+dur, end:st+dur+state.exercise.transition, type:'buffer', title:'استحمام / تغيير', icon:ICONS.buffer});
    if(state.exercise.needsRest) blocks.push({start:st+dur+(state.exercise.transition||0), end:st+dur+(state.exercise.transition||0)+15, type:'break', title:'راحة بعد التمرين', icon:ICONS.break});
  }
  // وجبات (لو معاد الوجبة قبل معاد الصحيان بالغلط، بنأخّرها لبعد الصحيان)
  const wakeMinRef = timeToMin(state.sleep.wakeTime);
  [['breakfast','breakfast'],['lunch','lunch'],['dinner','dinner']].forEach(([k,ic])=>{
    const m = state.meals[k];
    if(m.time){
      let st=timeToMin(m.time);
      if(wakeMinRef!=null && st < wakeMinRef) st = wakeMinRef+15;
      blocks.push({start:st, end:st+(m.duration||20), type:k, title:mealLabel(k), icon:ICONS[ic]});
    }
  });
  ['familyTime','personalTime'].forEach(k=>{
    const m = state.meals[k];
    if(m.time && m.duration>0){
      let st=timeToMin(m.time);
      if(wakeMinRef!=null && st < wakeMinRef) st = wakeMinRef+15;
      blocks.push({start:st, end:st+m.duration, type:k==='familyTime'?'family':'personal', title:k==='familyTime'?'وقت العائلة':'وقت شخصي', icon:ICONS[k==='familyTime'?'family':'personal']});
    }
  });
  // ترفيه/هاتف
  if(state.phone.entertainmentTime){
    let st = timeToMin(state.phone.entertainmentTime);
    if(wakeMinRef!=null && st < wakeMinRef) st = wakeMinRef+15;
    const dur = Math.min(60, Math.max(15,(state.phone.socialMediaMinutes||0)+(state.phone.gamingMinutes||0)) || 30);
    blocks.push({start:st, end:st+dur, type:'entertainment', title:'وقت ترفيه 📱', icon:ICONS.entertainment});
  }
  // التزامات
  state.commitments.forEach(c=>{
    if(c.day===dow){
      const st=timeToMin(c.start), en=timeToMin(c.end);
      if(st!=null&&en!=null&&en>st) blocks.push({start:st, end:en, type:'commitment', title:c.name, icon:ICONS.commitment});
    }
  });
  blocks.sort((a,b)=>a.start-b.start);
  return mergeOverlaps(blocks);
}
function mealLabel(k){ return {breakfast:'الإفطار', lunch:'الغداء', dinner:'العشاء'}[k]; }
function mergeOverlaps(blocks){
  if(!blocks.length) return blocks;
  const out=[blocks[0]];
  for(let i=1;i<blocks.length;i++){
    const b = blocks[i], last = out[out.length-1];
    if(b.start < last.end){ last.end = Math.max(last.end,b.end); }
    else out.push(b);
  }
  return out;
}

function generateSchedule(startDate, numDays){
  const s = state.settings;
  const wake = timeToMin(state.sleep.wakeTime);
  let bed = timeToMin(state.sleep.bedTime); if(bed<=wake) bed += 1440;
  const bufferBeforeBed = 20;
  const freshCutoff = wake + (bed - wake) * 0.55; // أول شوية من اليوم = وقت نشاط، والباقي أقرب للتعب

  // أولًا: حدد مقدّمًا أي أيام فيها تقدّم محفوظ (هيتم تجاهلها والحفاظ عليها زي ما هي)،
  // واحسب اللي لسه "مجدول ومش متعمل" جواها، عشان منجدّلوش تاني في الأيام التانية (يبقى تكرار).
  const preservedDayKeys = new Set();
  const alreadyPendingByRef = {};
  for(let d=0; d<numDays; d++){
    const dk = dateKey(addDays(startDate, d));
    const existingDay = state.schedule[dk];
    if(existingDay && existingDay.items && existingDay.items.some(it=>it.completed)){
      preservedDayKeys.add(dk);
      existingDay.items.forEach(it=>{
        if(!it.completed && it.ref && ['lecture','lecture-homework','task','subject-study'].includes(it.type)){
          alreadyPendingByRef[it.ref] = (alreadyPendingByRef[it.ref]||0) + (it.end-it.start);
        }
      });
    }
  }

  const queue = buildWorkQueue();
  queue.forEach(item=>{
    if(item.ref && alreadyPendingByRef[item.ref]){
      item.remaining = Math.max(0, item.remaining - alreadyPendingByRef[item.ref]);
    }
  });

  for(let d=0; d<numDays; d++){
    const date = addDays(startDate, d);
    const dk = dateKey(date);

    // لو اليوم ده فيه بالفعل حاجات اتعلّمت "مكتملة"، منعيدش توليده عشان منمسحش تقدّم المستخدم.
    // (بيحصل ده لو ضغط "إعادة إنشاء الجدول" بعد ما يكون خلّص حاجات النهاردة أو أيام سابقة فعلًا)
    if(preservedDayKeys.has(dk)){
      continue;
    }

    const fixed = buildFixedBlocks(date);
    const events = fixed.map(b=>({...b, id:uid(), completed:false, fixed:true}));

    // فتحات فارغة بين الاستيقاظ والنوم (بعد استبعاد فترة الاحتياط قبل النوم)
    const dayEnd = bed - bufferBeforeBed;
    let cursor = wake;
    const slots = [];
    const sortedFixed = [...fixed].sort((a,b)=>a.start-b.start);
    sortedFixed.forEach(b=>{
      if(b.start > cursor) slots.push({start:cursor, end:Math.min(b.start,dayEnd)});
      cursor = Math.max(cursor,b.end);
    });
    if(cursor < dayEnd) slots.push({start:cursor, end:dayEnd});

    let dailyUsed = 0;
    const dailyMax = s.maxDailyStudyHours*60;
    let sessionsCount = 0;
    let lastSubject = null;
    const subjectMinutesToday = {};

    slots.forEach(slot=>{
      let c = slot.start;
      while(c < slot.end && dailyUsed < dailyMax){
        const candidates = queue.filter(it=>{
          if(it.remaining<=0) return false;
          if(it.dependsOn){ const dep = queue.find(x=>x.ref===it.dependsOn && x.type==='lecture'); if(dep && dep.remaining>0) return false; }
          return true;
        });
        const isFreshSlot = c < freshCutoff;
        const item = pickBestQueueItem(candidates, lastSubject, isFreshSlot, subjectMinutesToday, dailyMax);
        if(!item) break;
        const chunkSize = item.preferredChunk || s.sessionDuration;
        const chunk = Math.min(chunkSize, item.remaining, slot.end-c, dailyMax-dailyUsed);
        if(chunk < 15) break;
        events.push({id:uid(), start:c, end:c+chunk, type:item.type, title:item.title,
          meta: subtitleFor(item), icon:ICONS[item.type]||'📚', completed:false, fixed:false, ref:item.ref, subject:item.subject});
        item.remaining -= chunk; c += chunk; dailyUsed += chunk; sessionsCount++;
        subjectMinutesToday[item.subject] = (subjectMinutesToday[item.subject]||0) + chunk;
        lastSubject = item.subject;
        const brk = (sessionsCount % s.sessionsBeforeLongBreak===0) ? s.longBreakDuration : s.breakDuration;
        if(c+brk <= slot.end){
          events.push({id:uid(), start:c, end:c+brk, type:'break', title:(brk>=s.longBreakDuration?'راحة طويلة ☕':'راحة قصيرة ☕'), icon:ICONS.break, completed:false, fixed:false});
          c += brk;
        } else break;
      }
    });

    // أحداث ثابتة: الاستيقاظ والنوم
    events.push({id:uid(), start:wake, end:wake, type:'wake', title:'استيقاظ', icon:ICONS.wake, completed:false, fixed:true, point:true});
    events.push({id:uid(), start:bed, end:bed, type:'sleep', title:'وقت النوم', icon:ICONS.sleep, completed:false, fixed:true, point:true});

    sortDayItems(events);
    state.schedule[dk] = {items:events, generatedAt:Date.now()};
  }
  saveState();
}
function subtitleFor(item){
  if(item.type==='lecture') return `متبقي: ${minToDurationLabel(item.remaining)}`;
  if(item.type==='lecture-homework') return 'حل واجب المحاضرة';
  if(item.type==='task') return 'مهمة دراسية';
  if(item.type==='subject-study') return 'مذاكرة ومراجعة';
  return '';
}

/* دمج/توسعة الجدول لو المستخدم راح لتاريخ مش موجود */
function ensureScheduleFor(date){
  const dk = dateKey(date);
  if(!state.schedule[dk]){
    generateSchedule(date, 7);
  }
}

/* ===================================================================
   6) وضع إنقاذ التراكم
   =================================================================== */
function computeRescueStats(){
  const q = buildWorkQueue().filter(it=> it.type==='lecture' || it.type==='lecture-homework');
  const totalRemaining = q.reduce((a,x)=>a+x.remaining,0);
  const dailyMax = state.settings.maxDailyStudyHours*60;
  const daysNeeded = dailyMax>0 ? Math.ceil(totalRemaining/dailyMax) : 0;
  return {totalRemaining, dailyMax, daysNeeded};
}
function shouldShowRescue(){
  const r = computeRescueStats();
  return r.daysNeeded > 5;
}
function renderRescueBanner(){
  const banner = document.getElementById('rescue-banner');
  if(shouldShowRescue()){
    const r = computeRescueStats();
    banner.hidden = false;
    document.getElementById('rescue-banner-text').textContent =
      ` عندك ${minToDurationLabel(r.totalRemaining)} متراكمة، هتحتاج تقريبًا ${r.daysNeeded} يوم للحاق بيها.`;
  } else banner.hidden = true;
}
function renderRescueBanner(){
  const banner = document.getElementById('rescue-banner');
  if(!banner) return;
  if(shouldShowRescue()){
    const r = computeRescueStats();
    banner.hidden = false;
    document.getElementById('rescue-banner-text').textContent =
      ` عندك ${minToDurationLabel(r.totalRemaining)} متراكمة، هتحتاج تقريبًا ${r.daysNeeded} يوم للحاق بيها.`;
  } else banner.hidden = true;
}

function renderRescueScreen(){
  const r = computeRescueStats();
  const availableDays = Math.max(3, Math.min(21, r.daysNeeded));
  const neededHoursPerDay = availableDays>0 ? (r.totalRemaining/60/availableDays).toFixed(1) : 0;
  const expectedDate = addDays(todayObj(), r.daysNeeded);
  document.getElementById('rescue-body').innerHTML = `
    <div class="stat-grid">
      <div class="stat-card"><div class="val">${minToDurationLabel(r.totalRemaining)}</div><div class="lbl">إجمالي الوقت المتراكم</div></div>
      <div class="stat-card"><div class="val">${availableDays} يوم</div><div class="lbl">الأيام المتاحة للّحاق</div></div>
      <div class="stat-card"><div class="val">${neededHoursPerDay} س</div><div class="lbl">مذاكرة مقترحة يوميًا</div></div>
      <div class="stat-card"><div class="val">${formatDateLabel(expectedDate)}</div><div class="lbl">الموعد المتوقع للّحاق</div></div>
    </div>
    <div class="info-box">هننشئ لك خطة توزّع المحاضرات المتراكمة على الأيام الجاية بأولوية، من غير ما نهملك في المذاكرة العادية، وبدون إرهاق.</div>
    <button class="btn btn-primary btn-big" id="btn-apply-rescue">ابدأ خطة الإنقاذ 🚀</button>
  `;
  document.getElementById('btn-apply-rescue').addEventListener('click', ()=>{
    state.rescueApplied = true; saveState();
    generateSchedule(todayObj(), 14);
    setFlash('اتظبطت خطة الإنقاذ ✅');
    goTo('dashboard.html');
  });
}

/* ===================================================================
   7) لوحة التحكم (Dashboard)
   =================================================================== */
function renderDashboard(){
  try{
    document.getElementById('dash-username').textContent = state.settings.name ? `يا ${state.settings.name} 🌟` : '';
    if(!state.currentDateKey) state.currentDateKey = dateKey(todayObj());
    const date = new Date(state.currentDateKey);
    ensureScheduleFor(date);
    renderRescueBanner();
    document.getElementById('day-switcher-label').textContent = formatDateLabel(date);
    renderSummaryCards(date);
    renderDailyTip();
    renderTimeline(date);
    scheduleTodayNotifications(date);
  }catch(err){
    console.error('خطأ أثناء عرض الصفحة الرئيسية:', err);
    showErrorModal('حصلت مشكلة في عرض جدولك', err);
  }
}
const DAILY_TIPS = [
  '💡 قاعدة الـ 25/5: ذاكر 25 دقيقة بتركيز كامل، وبعدين خد 5 دقايق راحة. بسيطة وفعّالة جدًا.',
  '💡 راجع اللي ذاكرته بعد يوم واحد، وبعدين بعد أسبوع — تثبيت المعلومة بيبقى أقوى بكتير من المراجعة المرة الواحدة.',
  '💡 قبل ما تبدأ تذاكر، اكتب في ورقة إيه اللي عايز تخلّصه بالظبط في الجلسة دي. هدف واضح = تركيز أعلى.',
  '💡 النوم مش رفاهية، هو جزء من المذاكرة. مخّك بيثبّت المعلومة وانت نايم.',
  '💡 جرّب تشرح اللي ذاكرته لحد تاني (حتى لو مفيش حد قدامك، اتكلم بصوت عالي). لو قدرت تشرحه، يبقى فهمته فعلًا.',
  '💡 بلاش تفتح الموبايل "لحظة واحدة بس" وانت مذاكر — الرجوع للتركيز بعدها بياخد وقت أطول مما تتخيل.',
  '💡 ابدأ بأصعب حاجة في اليوم وانت لسه مرتاح، وسيب المراجعة الخفيفة للمساء.',
  '💡 لو حسيت إنك اتشتت، مش لازم تلوم نفسك — قوم اتمشى دقيقتين وارجع تاني، أحسن من إنك تفضل قاعد تحارب نفسك.',
  '💡 اكتب اللي فهمته بإيدك (مش بس تقرا)، الكتابة بتثبّت المعلومة في الذاكرة أكتر من القراءة السلبية.',
  '💡 قسّم أي مذاكرة كبيرة لخطوات صغيرة. "ذاكر الفصل كله" مرهقة، "ذاكر أول 10 صفحات" ممكنة.',
];
function renderDailyTip(){
  const box = document.getElementById('daily-tip-box');
  if(!box) return;
  const dayIndex = Math.floor(todayObj().getTime() / 86400000); // رقم ثابت لكل يوم، بيتغيّر التلميح يوميًا
  box.textContent = DAILY_TIPS[dayIndex % DAILY_TIPS.length];
}
function wireDashboardPage(){
  document.getElementById('btn-day-next').addEventListener('click', ()=>{
    const d = addDays(new Date(state.currentDateKey), 1);
    state.currentDateKey = dateKey(d); saveState(); renderDashboard();
  });
  document.getElementById('btn-day-prev').addEventListener('click', ()=>{
    const d = addDays(new Date(state.currentDateKey), -1);
    state.currentDateKey = dateKey(d); saveState(); renderDashboard();
  });
  document.getElementById('btn-im-late').addEventListener('click', ()=>{
    openModal(`
      <div class="modal-title">⏰ أنا اتأخرت</div>
      <div class="field"><label>كام دقيقة اتأخرت؟</label><input type="number" id="late-min" value="15" min="1"></div>
      <div class="modal-actions">
        <button class="btn btn-ghost" id="late-cancel">إلغاء</button>
        <button class="btn btn-primary" id="late-apply">تأكيد</button>
      </div>`);
    document.getElementById('late-cancel').addEventListener('click', closeModal);
    document.getElementById('late-apply').addEventListener('click', ()=>{
      const minutes = Number(document.getElementById('late-min').value)||0;
      applyLateShift(new Date(state.currentDateKey), minutes);
      closeModal();
    });
  });
  document.getElementById('btn-save-day-img').addEventListener('click', async ()=>{
    toast('جاري تجهيز الصورة...');
    const date = new Date(state.currentDateKey);
    const canvas = await exportDayImage(date);
    downloadCanvas(canvas, `nazzim-yawmak_${dateKey(date)}.png`);
  });
  document.getElementById('btn-save-week-imgs').addEventListener('click', async ()=>{
    toast('جاري تجهيز صور الأسبوع...');
    const start = addDays(new Date(state.currentDateKey), -new Date(state.currentDateKey).getDay());
    const canvases = [];
    for(let i=0;i<7;i++){
      const d = addDays(start,i);
      ensureScheduleFor(d);
      const c = await exportDayImage(d);
      canvases.push({name:`nazzim-yawmak_${dateKey(d)}.png`, canvas:c});
    }
    if(window.JSZip){
      const zip = new JSZip();
      for(const item of canvases){
        const blob = await new Promise(res=> item.canvas.toBlob(res,'image/png'));
        zip.file(item.name, blob);
      }
      const content = await zip.generateAsync({type:'blob'});
      const url = URL.createObjectURL(content);
      const a = document.createElement('a'); a.href=url; a.download=`nazzim-yawmak-week_${dateKey(start)}.zip`; a.click();
      URL.revokeObjectURL(url);
    } else {
      canvases.forEach(item=> downloadCanvas(item.canvas, item.name));
    }
    toast('تم تجهيز صور الأسبوع 🎉');
  });
}
function currentDayData(date){
  const dk = dateKey(date);
  return state.schedule[dk] || {items:[]};
}

/* ---------------------------- تنبيهات المتصفح (اختيارية) ---------------------------- */
let scheduledNotificationTimers = [];
function clearScheduledNotifications(){
  scheduledNotificationTimers.forEach(id=>clearTimeout(id));
  scheduledNotificationTimers = [];
}
const NO_NOTIFY_TYPES = ['break','buffer','wake','sleep'];
function scheduleTodayNotifications(date){
  clearScheduledNotifications();
  if(!('Notification' in window) || Notification.permission !== 'granted') return;
  if(dateKey(date) !== dateKey(todayObj())) return; // بس لو الشاشة المعروضة هي اليوم الحقيقي
  const now = new Date();
  const nowMin = now.getHours()*60 + now.getMinutes();
  const secsIntoMinute = now.getSeconds();
  const items = currentDayData(date).items;

  const scheduleAt = (targetMin, title, body, tag)=>{
    if(targetMin <= nowMin) return;
    const delayMs = (targetMin - nowMin) * 60000 - secsIntoMinute*1000;
    if(delayMs <= 0) return;
    const timerId = setTimeout(()=>{
      try{
        const n = new Notification(title, {body, tag});
        n.onclick = ()=>{ window.focus(); n.close(); };
      }catch(e){ console.error('تعذر إظهار التنبيه', e); }
    }, delayMs);
    scheduledNotificationTimers.push(timerId);
  };

  // 1) تنبيهات مواعيد الجدول (قبل كل حاجة بكذا دقيقة)
  if(state.settings.notificationsEnabled){
    const before = state.settings.notifyMinutesBefore || 10;
    items.forEach(it=>{
      if(NO_NOTIFY_TYPES.includes(it.type) || it.point || it.completed) return;
      scheduleAt(it.start - before, 'نظّم يومك 📚', `بعد ${before} دقايق: ${it.icon||''} ${it.title}`, it.id);
    });
  }

  // 2) تذكير المية: علميًا أنسب وقت هو أثناء فترات الراحة (مش وسط تركيزك)،
  //    فبنحطه بالظبط في بداية كل راحة مجدولة. لو يومك مفيهوش فترات راحة كتير (يوم خفيف)،
  //    بنضيف تذكير احتياطي كل ساعة وربع تقريبًا (المعدل العلمي المقترح لشرب المية وقت النشاط الذهني).
  if(state.settings.waterReminderEnabled){
    const breaks = items.filter(it=> it.type==='break' && it.start > nowMin);
    breaks.forEach(b=> scheduleAt(b.start, 'نظّم يومك 📚', pickRandom(WATER_MESSAGES), 'water-'+b.id));
    if(breaks.length < 2){ // يوم خفيف مفيهوش فترات راحة كفاية، هنستخدم توقيت احتياطي دوري
      startFallbackInterval('water', state.settings.waterFallbackIntervalMin || 75, WATER_MESSAGES);
    }
  }

  // 3) راحة العين (قاعدة 20-20-20 العلمية: كل 20 دقيقة، بص على حاجة بعيدة 20 ثانية)
  if(state.settings.eyeRestReminderEnabled){
    startFallbackInterval('eye', state.settings.eyeRestIntervalMin || 20, EYE_REST_MESSAGES);
  }

  // 4) تذكير ديني دوري
  if(state.settings.religiousReminderEnabled){
    startFallbackInterval('religious', state.settings.religiousReminderIntervalMin || 90, RELIGIOUS_MESSAGES);
  }
}
async function enableNotifications(){
  if(!('Notification' in window)){
    toast('متصفحك مش بيدعم التنبيهات للأسف');
    return false;
  }
  if(Notification.permission === 'granted') return true;
  if(Notification.permission === 'denied'){
    toast('لازم تسمح بالتنبيهات من إعدادات المتصفح نفسه الأول');
    return false;
  }
  const perm = await Notification.requestPermission();
  return perm === 'granted';
}

/* ---------------------------- تذكيرات دورية إضافية: مية / راحة العين / أذكار ---------------------------- */
const WATER_MESSAGES = [
  '💧 وقت مية! اشرب كباية دلوقتي، دماغك محتاجها عشان تركّز.',
  '🥤 خد استراحة صغيرة واشرب مية، هتحس بفرق في التركيز.',
  '💧 فكّرة بسيطة: كباية مية دلوقتي هتفرق معاك في المذاكرة.',
];
const EYE_REST_MESSAGES = [
  '👀 قاعدة 20-20-20: بص على حاجة بعيدة 20 قدم لمدة 20 ثانية عشان تريّح عينيك.',
  '👀 وقفة صغيرة لعينيك: ابعد نظرك عن الشاشة شوية وريّحهم.',
  '👀 عينيك محتاجة راحة دلوقتي، اقفلهم كذا ثانية أو بص بعيد عن الشاشة.',
];
const RELIGIOUS_MESSAGES = [
  '🤲 سبحان الله وبحمده، سبحان الله العظيم.',
  '🤲 لا إله إلا الله وحده لا شريك له.',
  '🤲 استغفر الله العظيم وأتوب إليه.',
  '🤲 اللهم صلِّ وسلم على سيدنا محمد.',
  '🤲 الحمد لله رب العالمين.',
  '🤲 اللهم اجعل هذا اليوم مباركًا، ووفّقنا فيه لكل خير.',
  '🤲 حسبنا الله ونعم الوكيل.',
  '🤲 ربنا آتنا في الدنيا حسنة وفي الآخرة حسنة وقنا عذاب النار.',
];
let ambientReminderTimers = {}; // { key: intervalId }
function clearAmbientReminders(){
  Object.values(ambientReminderTimers).forEach(id=>clearInterval(id));
  ambientReminderTimers = {};
}
function pickRandom(arr){ return arr[Math.floor(Math.random()*arr.length)]; }
function showAmbientNotification(body){
  if(!('Notification' in window) || Notification.permission!=='granted'){ toast(body); return; }
  try{ new Notification('نظّم يومك 📚', {body}); }
  catch(e){ toast(body); }
}
/* موقّت احتياطي دوري (مستقل عن مواعيد الجدول)، بيشتغل طول ما الصفحة مفتوحة */
function startFallbackInterval(key, minutes, messagePool){
  if(ambientReminderTimers[key]) return; // شغال بالفعل
  const ms = Math.max(10, minutes) * 60000;
  ambientReminderTimers[key] = setInterval(()=> showAmbientNotification(pickRandom(messagePool)), ms);
}
/* بيشغّل التذكيرات الدورية العامة (غير المرتبطة بمواعيد محددة) طول ما الصفحة مفتوحة */
function restartAmbientReminders(){
  clearAmbientReminders();
  if(!('Notification' in window) || Notification.permission!=='granted') return;
  const s = state.settings;
  if(s.eyeRestReminderEnabled) startFallbackInterval('eye', s.eyeRestIntervalMin||20, EYE_REST_MESSAGES);
  if(s.religiousReminderEnabled) startFallbackInterval('religious', s.religiousReminderIntervalMin||90, RELIGIOUS_MESSAGES);
  // تذكير المية بيتظبط بدقة أكتر جوه scheduleTodayNotifications (مرتبط بأوقات راحتك الفعلية)،
  // فبيتشغّل من هناك لما تكون في صفحة الرئيسية، مش من هنا.
}
function renderSummaryCards(date){
  const items = currentDayData(date).items;
  const studyTypes = ['lecture','lecture-homework','task','subject-study'];
  const studyMin = items.filter(i=>studyTypes.includes(i.type)).reduce((a,i)=>a+(i.end-i.start),0);
  const lectureCount = items.filter(i=>i.type==='lecture').length;
  const taskCount = items.filter(i=>i.type==='task').length;
  const exerciseCount = items.filter(i=>i.type==='exercise').length;
  document.getElementById('dash-summary-cards').innerHTML = `
    <div class="summary-card"><div class="val">${minToDurationLabel(studyMin)}</div><div class="lbl">ساعات المذاكرة</div></div>
    <div class="summary-card"><div class="val">${lectureCount}</div><div class="lbl">المحاضرات</div></div>
    <div class="summary-card"><div class="val">${taskCount}</div><div class="lbl">المهام</div></div>
    <div class="summary-card"><div class="val">${exerciseCount}</div><div class="lbl">التمرين</div></div>`;
}
function renderTimeline(date){
  const box = document.getElementById('timeline');
  const items = sortDayItems([...currentDayData(date).items]);
  if(!items.length){ box.innerHTML = `<div class="t-empty">لسه معندكش جدول لليوم ده.</div>`; return; }
  box.innerHTML = items.map(it=>{
    const timeLabel = it.point ? minToLabel12(it.start) : `${minToLabel12(it.start)} – ${minToLabel12(it.end)}`;
    const canToggle = !it.fixed && !it.point;
    const dur = it.point? '' : `<div class="entity-card-meta t-card-meta">مدة: ${minToDurationLabel(it.end-it.start)}</div>`;
    return `<div class="t-item ${it.completed?'done':''} ${it.fixed?'fixed':''}">
      <div class="t-node">${it.icon||'•'}</div>
      <div class="t-card">
        <div class="t-card-top">
          <div>
            <div class="t-card-time">${timeLabel}</div>
            <div class="t-card-title ${it.completed?'completed':''}">${it.icon||''} ${escapeHtml(it.title)}</div>
            ${it.meta?`<div class="t-card-meta">${escapeHtml(it.meta)}</div>`:''}
            ${dur}
          </div>
          ${canToggle?`<div class="t-check ${it.completed?'checked':''}" data-toggle="${it.id}">${it.completed?'✓':''}</div>`:''}
        </div>
        ${canToggle?`<div class="t-card-actions">
            <button data-editTask="${it.id}">✏️ تعديل</button>
            <button data-notdone="${it.id}">❌ لم أنجزها</button>
          </div>`:''}
      </div>
    </div>`;
  }).join('');

  box.querySelectorAll('[data-toggle]').forEach(el=> el.addEventListener('click', ()=> toggleItemDone(date, el.dataset.toggle)));
  box.querySelectorAll('[data-editTask]').forEach(el=> el.addEventListener('click', ()=> openEditTimelineItem(date, el.dataset.edittask)));
  box.querySelectorAll('[data-notdone]').forEach(el=> el.addEventListener('click', ()=> openNotDoneModal(date, el.dataset.notdone)));
}

function toggleItemDone(date, id){
  const day = currentDayData(date);
  const it = day.items.find(x=>x.id===id);
  if(!it) return;
  it.completed = !it.completed;
  const sign = it.completed ? 1 : -1; // بنحدده مكتمل = نزوّد التقدّم، بنرجّعه (تصحيح غلطة) = ننقص
  const duration = it.end - it.start;

  // بمجرد ما تحدد حاجة "مكتملة"، بنخصمها فعليًا من "المتراكم" عشان معادش تتجدول تاني في المرة الجاية
  if(it.type==='lecture' && it.ref){
    const lec = state.lectures.find(l=>l.id===it.ref);
    if(lec) lec.watchedDuration = Math.max(0, Math.min(lec.totalDuration||0, (lec.watchedDuration||0) + sign*duration));
  } else if(it.type==='lecture-homework' && it.ref){
    const lec = state.lectures.find(l=>l.id===it.ref);
    if(lec) lec.homeworkMinutesDone = Math.max(0, Math.min(lec.expectedSolveTime||0, (lec.homeworkMinutesDone||0) + sign*duration));
  } else if(it.type==='task' && it.ref){
    const task = state.tasks.find(t=>t.id===it.ref);
    if(task) task.completed = it.completed;
  }

  saveState();
  renderTimeline(date); renderSummaryCards(date);
}

function openEditTimelineItem(date, id){
  const day = currentDayData(date);
  const it = day.items.find(x=>x.id===id);
  if(!it) return;
  openModal(`
    <div class="modal-title">تعديل المهمة</div>
    <div class="field"><label>الاسم</label><input type="text" id="ti-title" value="${escapeHtml(it.title)}"></div>
    <div class="field-row">
      <div class="field"><label>من</label><input type="time" id="ti-start" value="${minToTime(it.start)}"></div>
      <div class="field"><label>إلى</label><input type="time" id="ti-end" value="${minToTime(it.end)}"></div>
    </div>
    <div class="modal-actions">
      <button class="btn btn-ghost" id="ti-cancel">إلغاء</button>
      <button class="btn btn-primary" id="ti-save">حفظ</button>
    </div>`);
  document.getElementById('ti-cancel').addEventListener('click', closeModal);
  document.getElementById('ti-save').addEventListener('click', ()=>{
    const newStart = timeToMin(document.getElementById('ti-start').value);
    const newEnd = timeToMin(document.getElementById('ti-end').value);
    if(newEnd<=newStart){ toast('وقت النهاية لازم يكون بعد البداية'); return; }
    it.title = document.getElementById('ti-title').value.trim() || it.title;
    it.start = newStart; it.end = newEnd;
    sortDayItems(day.items);
    saveState(); closeModal();
    renderTimeline(date); renderSummaryCards(date);
    toast('اتعدلت المهمة، وممكن تتراكب مع مواعيد تانية فراجعها 👀');
  });
}

function openNotDoneModal(date, id){
  const day = currentDayData(date);
  const it = day.items.find(x=>x.id===id);
  if(!it) return;
  openModal(`
    <div class="modal-title">❌ لم أنجز: ${escapeHtml(it.title)}</div>
    <p class="step-hint">تحب تعمل إيه؟</p>
    <div class="modal-actions" style="flex-direction:column;">
      <button class="btn btn-outline btn-block" id="nd-tomorrow">نقلها لليوم التالي</button>
      <button class="btn btn-outline btn-block" id="nd-nearest">نقلها لأقرب وقت متاح النهاردة</button>
      <button class="btn btn-danger-outline btn-block" id="nd-cancel">إلغاء المهمة</button>
    </div>`);
  document.getElementById('nd-tomorrow').addEventListener('click', ()=>{
    logPostpone(it.subject);
    moveItemToDay(date, id, addDays(date,1));
    closeModal(); toast('اتنقلت لبكرة');
  });
  document.getElementById('nd-nearest').addEventListener('click', ()=>{
    logPostpone(it.subject);
    moveItemToNearestSlot(date, id);
    closeModal();
  });
  document.getElementById('nd-cancel').addEventListener('click', ()=>{
    logPostpone(it.subject);
    day.items = day.items.filter(x=>x.id!==id);
    saveState(); closeModal(); renderTimeline(date); renderSummaryCards(date);
    toast('اتلغت المهمة');
  });
}
function moveItemToDay(fromDate, id, toDate){
  const fromDay = currentDayData(fromDate);
  const idx = fromDay.items.findIndex(x=>x.id===id);
  if(idx<0) return;
  const [it] = fromDay.items.splice(idx,1);
  ensureScheduleFor(toDate);
  const toDay = currentDayData(toDate);
  const dur = it.end-it.start;
  // إضافتها في نهاية اليوم التالي مبدئيًا (قبل وقت النوم بساعة)
  const bed = timeToMin(state.sleep.bedTime);
  it.start = Math.max(timeToMin(state.sleep.wakeTime)+60, bed-90);
  it.end = it.start+dur;
  toDay.items.push(it);
  sortDayItems(toDay.items);
  saveState();
  renderTimeline(fromDate); renderSummaryCards(fromDate);
}
function moveItemToNearestSlot(date, id){
  const day = currentDayData(date);
  const idx = day.items.findIndex(x=>x.id===id);
  if(idx<0) return;
  const it = day.items[idx];
  const dur = it.end-it.start;
  const others = day.items.filter(x=>x.id!==id && !x.point).sort((a,b)=>a.start-b.start);
  const bed = timeToMin(state.sleep.bedTime)-20;
  let cursor = timeToMin(state.sleep.wakeTime);
  let placed=false;
  for(const o of others){
    if(o.start-cursor >= dur){ it.start=cursor; it.end=cursor+dur; placed=true; break; }
    cursor = Math.max(cursor,o.end);
  }
  if(!placed && bed-cursor>=dur){ it.start=cursor; it.end=cursor+dur; placed=true; }
  if(!placed){ toast('معلش، مفيش وقت فاضي كفاية النهاردة، جرب "نقلها لبكرة"'); return; }
  sortDayItems(day.items);
  saveState();
  renderTimeline(date); renderSummaryCards(date);
  toast('اتنقلت لأقرب وقت فاضي');
}

/* ---- التبديل بين الأيام و"أنا اتأخرت": الربط الفعلي في wireDashboardPage أعلاه ---- */
function applyLateShift(date, minutes){
  const day = currentDayData(date);
  const nowMin = (dateKey(date)===dateKey(todayObj())) ? (new Date().getHours()*60+new Date().getMinutes()) : timeToMin(state.sleep.wakeTime);
  const bed = timeToMin(state.sleep.bedTime);
  day.items.forEach(it=>{
    if(it.fixed || it.point || it.start < nowMin) return;
    it.start += minutes; it.end += minutes;
  });
  // إزالة أي حاجة اتزقت بعد النوم
  day.items = day.items.filter(it => it.point || it.start < bed);
  sortDayItems(day.items);
  saveState();
  renderTimeline(date); renderSummaryCards(date);
  toast(`تم تأجيل باقي اليوم ${minutes} دقيقة`);
}

/* ===================================================================
   8) تصدير الصور (يوم / أسبوع)
   =================================================================== */
function buildExportCardHTML(date){
  const items = sortDayItems([...currentDayData(date).items]);
  const studyTypes = ['lecture','lecture-homework','task','subject-study'];
  const studyMin = items.filter(i=>studyTypes.includes(i.type)).reduce((a,i)=>a+(i.end-i.start),0);
  const lectureCount = items.filter(i=>i.type==='lecture').length;
  const taskCount = items.filter(i=>i.type==='task').length;
  const rows = items.map(it=>`
    <div class="ex-item">
      <div class="ex-time">${minToTime(it.start)}</div>
      <div><div class="ex-title2">${it.icon||''} ${escapeHtml(it.title)}</div>
        ${it.meta?`<div class="ex-meta2">${escapeHtml(it.meta)}</div>`:''}
      </div>
    </div>`).join('');
  return `<div class="export-card">
    <div class="ex-brand">نظّم يومك 📚${state.settings.name?(' · '+escapeHtml(state.settings.name)):''}</div>
    <div class="ex-title">خطة يوم ${DAY_NAMES[date.getDay()]}</div>
    <div class="ex-date">${date.getDate()} ${MONTH_NAMES[date.getMonth()]} ${date.getFullYear()}</div>
    <div class="ex-stats">
      <div class="ex-stat">📚 مذاكرة: ${minToDurationLabel(studyMin)}</div>
      <div class="ex-stat">🎥 محاضرات: ${lectureCount}</div>
      <div class="ex-stat">✅ مهام: ${taskCount}</div>
    </div>
    ${rows || '<div class="ex-meta2">مفيش عناصر في الجدول ليومك</div>'}
    <div class="ex-footer">تم الإنشاء بواسطة نظّم يومك</div>
  </div>`;
}
async function exportDayImage(date){
  const root = document.getElementById('export-root');
  root.innerHTML = buildExportCardHTML(date);
  await new Promise(r=>setTimeout(r,60));
  const canvas = await html2canvas(root.firstElementChild, {scale:2, useCORS:true, backgroundColor:'#FBF9F4'});
  root.innerHTML='';
  return canvas;
}
function downloadCanvas(canvas, filename){
  canvas.toBlob(blob=>{
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href=url; a.download=filename; a.click();
    URL.revokeObjectURL(url);
  }, 'image/png');
}
/* الربط الفعلي لأزرار تصدير الصور في wireDashboardPage أعلاه */

/* ===================================================================
   9) صفحة "بياناتي" (إدارة)
   =================================================================== */
let manageActiveTab = 'lessons';
function renderManage(){
  document.querySelectorAll('#manage-tabs .tab').forEach(t=> t.classList.toggle('active', t.dataset.tab===manageActiveTab));
  document.getElementById('manage-body').innerHTML = entityListHtml(manageActiveTab);
  const body = document.getElementById('manage-body');
  wireSyncSubjectsButton(body, renderManage);
  body.querySelectorAll('[data-add]').forEach(b=> b.addEventListener('click', ()=> openEntityModal(b.dataset.add, null)));
  body.querySelectorAll('[data-edit]').forEach(b=> b.addEventListener('click', ()=> openEntityModal(b.dataset.edit, b.dataset.id)));
  body.querySelectorAll('[data-del]').forEach(b=> b.addEventListener('click', ()=> deleteEntity(b.dataset.del, b.dataset.id)));
}
function wireManagePage(){
  document.querySelectorAll('#manage-tabs .tab').forEach(t=>{
    t.addEventListener('click', ()=>{ manageActiveTab = t.dataset.tab; renderManage(); });
  });
  document.getElementById('btn-regenerate').addEventListener('click', ()=>{
    syncSubjectsFromEverywhere();
    generateSchedule(todayObj(), 14);
    state.currentDateKey = dateKey(todayObj());
    saveState();
    setFlash('تم تحديث الجدول بالكامل 🔄');
    goTo('dashboard.html');
  });
}

/* ===================================================================
   10) صفحة الإحصائيات
   =================================================================== */
function renderStats(){
  const start = addDays(todayObj(), -todayObj().getDay());
  let totalStudyMin=0, totalItems=0, doneItems=0, doneTasks=0;
  const bySubject = {};
  for(let i=0;i<7;i++){
    const d = addDays(start,i); ensureScheduleFor(d);
    const items = currentDayData(d).items;
    items.forEach(it=>{
      if(['lecture','lecture-homework','task','subject-study'].includes(it.type)){
        totalItems++;
        if(it.completed){ doneItems++; totalStudyMin += (it.end-it.start); if(it.subject){ bySubject[it.subject]=(bySubject[it.subject]||0)+(it.end-it.start);} }
        if(it.type==='task' && it.completed) doneTasks++;
      }
    });
  }
  const completionRate = totalItems? Math.round((doneItems/totalItems)*100) : 0;
  const topSubject = Object.entries(bySubject).sort((a,b)=>b[1]-a[1])[0];
  const rescue = computeRescueStats();
  const streak = computeStreak();
  if(!state.longestStreak) state.longestStreak = 0;
  if(streak > state.longestStreak){ state.longestStreak = streak; saveState(); }
  const boostedSubjects = [...new Set(state.subjects.map(s=>s.name).concat(state.lectures.map(l=>l.subject)).concat(state.tasks.map(t=>t.subject)))]
    .filter(name => name && recentPostponeCount(name) >= 2);

  document.getElementById('stats-body').innerHTML = `
    <div class="stat-grid">
      <div class="stat-card"><div class="val">${minToDurationLabel(totalStudyMin)}</div><div class="lbl">ساعات المذاكرة هذا الأسبوع</div></div>
      <div class="stat-card"><div class="val">${completionRate}%</div><div class="lbl">نسبة الالتزام</div></div>
      <div class="stat-card"><div class="val">${topSubject?escapeHtml(topSubject[0]):'—'}</div><div class="lbl">أكثر مادة تمت مذاكرتها</div></div>
      <div class="stat-card"><div class="val">${doneTasks}</div><div class="lbl">مهام مكتملة</div></div>
      <div class="stat-card"><div class="val">${minToDurationLabel(rescue.totalRemaining)}</div><div class="lbl">الوقت المتراكم المتبقي</div></div>
      <div class="stat-card"><div class="val">🔥 ${streak}</div><div class="lbl">أيام الالتزام المتتالية</div></div>
    </div>
    <div class="stat-grid" style="grid-template-columns:1fr;">
      <div class="stat-card"><div class="val">🏆 ${state.longestStreak} يوم</div><div class="lbl">أطول سلسلة التزام حققتها</div></div>
    </div>
    <div class="progress-bar-row">
      <div class="lbl-row"><span>نسبة إنجاز الأسبوع</span><span>${completionRate}%</span></div>
      <div class="bar-track"><div class="bar-fill" style="width:${completionRate}%"></div></div>
    </div>
    ${boostedSubjects.length ? `<div class="info-box">🧠 لاحظنا إنك بتأجل <b>${boostedSubjects.map(escapeHtml).join('، ')}</b> كتير، فبقينا نحطهالك بدري في يومك وبأجزاء أصغر عشان تسهل عليك.</div>` : ''}`;
}
function computeStreak(){
  let streak=0;
  for(let i=1;i<=60;i++){
    const d = addDays(todayObj(), -i);
    const day = state.schedule[dateKey(d)];
    if(!day) break;
    const studyItems = day.items.filter(it=>['lecture','lecture-homework','task','subject-study'].includes(it.type));
    if(!studyItems.length) continue;
    const anyDone = studyItems.some(it=>it.completed);
    if(anyDone) streak++; else break;
  }
  return streak;
}

/* ---------------------------- تقدّم المنهج (لترتيب الدفعة الاختياري) ---------------------------- */
function computeCurriculumProgress(){
  const totalLectureMinutes = state.lectures.reduce((a,l)=>a+(l.totalDuration||0),0);
  if(totalLectureMinutes>0){
    const watched = state.lectures.reduce((a,l)=>a+Math.min(l.watchedDuration||0, l.totalDuration||0),0);
    return Math.round((watched/totalLectureMinutes)*100);
  }
  // مفيش محاضرات متراكمة متسجلة أصلًا، نستخدم نسبة إنجاز المذاكرة والمهام العامة بدل كده
  let total=0, done=0;
  Object.values(state.schedule).forEach(day=>{
    (day.items||[]).forEach(it=>{
      if(['lecture','lecture-homework','task','subject-study'].includes(it.type)){ total++; if(it.completed) done++; }
    });
  });
  return total>0 ? Math.round((done/total)*100) : 0;
}
function exportProgressForRanking(){
  const payload = {
    id: state.studentId,
    name: state.settings.name || 'طالب',
    progress: computeCurriculumProgress(),
    exportedAt: new Date().toISOString(),
  };
  const blob = new Blob([JSON.stringify(payload,null,2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = `nazzim-yawmak-progress_${state.studentId}.json`;
  a.click();
  URL.revokeObjectURL(url);
  toast('اتصدّر ملف تقدّمك، ابعته لمسؤول الترتيب 📤');
}

/* ===================================================================
   11) الإعدادات
   =================================================================== */
function renderSettings(){
  const s = state.settings;
  document.getElementById('settings-body').innerHTML = `
    <div class="field"><label>الاسم</label><input type="text" id="st-name" value="${escapeHtml(s.name)}"></div>
    <div class="field"><label>بداية الأسبوع</label><select id="st-weekstart">${DAY_NAMES.map((d,i)=>`<option value="${i}" ${s.weekStart===i?'selected':''}>${d}</option>`).join('')}</select></div>

    <div class="field"><label>مستوى المذاكرة</label>
      <div class="choice-grid" id="st-intensity">
        ${Object.entries(STUDY_INTENSITY_PRESETS).map(([key,p])=>`
          <div class="choice-card ${s.studyIntensity===key?'selected':''}" data-level="${key}">
            <span class="emoji">${p.label.split(' ')[1]}</span>
            <span>${p.label.split(' ')[0]}</span>
          </div>`).join('')}
      </div>
      <p class="small-note" id="st-intensity-desc">${STUDY_INTENSITY_PRESETS[s.studyIntensity]?.desc||''}</p>
    </div>

    <button type="button" class="btn btn-ghost" id="st-toggle-advanced-timing" style="padding:6px 0;">⚙️ ضبط دقيق لأوقات المذاكرة (اختياري)</button>
    <div id="st-advanced-timing" hidden>
      <div class="field-row">
        <div class="field"><label>مدة جلسة المذاكرة (دقيقة)</label><input type="number" id="st-session" value="${s.sessionDuration}"></div>
        <div class="field"><label>مدة الراحة (دقيقة)</label><input type="number" id="st-break" value="${s.breakDuration}"></div>
      </div>
      <div class="field"><label>أقصى ساعات مذاكرة يوميًا</label><input type="number" step="0.5" id="st-maxhours" value="${s.maxDailyStudyHours}"></div>
    </div>

    <div class="divider"></div>
    <div class="switch-row"><span>الوضع الليلي 🌙</span><div class="switch ${s.darkMode?'on':''}" id="st-dark"></div></div>

    <div class="divider"></div>
    <h4 class="section-title" style="margin-top:0">🔔 التنبيهات والتذكيرات</h4>
    <p class="small-note" style="margin-bottom:14px;">كل التنبيهات هنا بتشتغل بس والموقع مفتوح عندك في المتصفح (مفيش سيرفر يبعتلك حاجة وانت قافل كل حاجة).</p>

    <div class="switch-row">
      <span>تنبيهات مواعيد الجدول 📅<br><span class="sub-label">تفكّرك بكل حاجة في جدولك قبل معادها بـ${s.notifyMinutesBefore||10} دقايق</span></span>
      <div class="switch ${s.notificationsEnabled?'on':''}" id="st-notif"></div>
    </div>
    <div class="field" id="notif-minutes-wrap" ${s.notificationsEnabled?'':'hidden'}>
      <label>قبل المعاد بكام دقيقة؟</label>
      <input type="number" id="st-notif-minutes" min="1" max="60" value="${s.notifyMinutesBefore||10}">
    </div>

    <div class="switch-row">
      <span>تذكير شرب مية 💧 <span class="sub-label">(تلقائي علميًا)</span><br><span class="sub-label">بيفكّرك تشرب مية بالظبط وقت راحاتك المجدولة (أنسب وقت علميًا)، ولو يومك خفيف بيفكّرك كل ${s.waterFallbackIntervalMin||75} دقيقة تقريبًا</span></span>
      <div class="switch ${s.waterReminderEnabled?'on':''}" id="st-water"></div>
    </div>

    <div class="switch-row">
      <span>راحة العين 👀 <span class="sub-label">(قاعدة 20-20-20 العلمية)</span><br><span class="sub-label">كل 20 دقيقة تقريبًا يفكّرك تبعد نظرك عن الشاشة شوية</span></span>
      <div class="switch ${s.eyeRestReminderEnabled?'on':''}" id="st-eyerest"></div>
    </div>

    <div class="switch-row">
      <span>تذكير ديني 🤲<br><span class="sub-label">أذكار وأدعية بسيطة بين وقت والتاني</span></span>
      <div class="switch ${s.religiousReminderEnabled?'on':''}" id="st-religious"></div>
    </div>
    <div class="field" id="religious-minutes-wrap" ${s.religiousReminderEnabled?'':'hidden'}>
      <label>كل قد إيه (دقيقة)؟</label>
      <input type="number" id="st-religious-minutes" min="15" max="240" value="${s.religiousReminderIntervalMin||90}">
    </div>

    <div class="divider"></div>
    <button class="btn btn-outline btn-block" id="st-edit-answers" style="margin-bottom:10px;">✏️ تعديل بيانات الخطة (النوم، المدرسة، الصلاة، الرياضة، الأكل...)</button>
    <div class="small-note" style="margin-bottom:14px;">هيوديك لنفس أسئلة البداية معبّاة بإجاباتك الحالية، عدّل اللي عايزه وهنعيد بناء جدولك تلقائيًا في الآخر.</div>
    <div class="divider"></div>
    <h4 class="section-title" style="margin-top:0">🏆 ترتيب الدفعة (اختياري)</h4>
    <p class="small-note" style="margin-bottom:12px;">لو حابب تدخل ترتيب الدفعة، صدّر نسبة تقدّمك (اسمك + نسبة مئوية بس، من غير أي تفاصيل تانية) وابعتها لمسؤول الترتيب.</p>
    <a class="btn btn-outline btn-block" style="margin-bottom:10px;" href="ranking.html">📊 شوف ترتيب الدفعة</a>
    <button class="btn btn-outline btn-block" id="st-export-ranking" style="margin-bottom:14px;">📤 صدّر تقدمي للترتيب</button>
    <div class="divider"></div>
    <h4 class="section-title" style="margin-top:0">روابط مفيدة</h4>
    <a class="btn btn-outline btn-block" style="margin-bottom:10px;" href="https://chat.whatsapp.com/HeqwJdcP4WB83F87rKQmf0?s=cl&p=a&mlu=4" target="_blank" rel="noopener">📱 جروب الدفعة 2027 (ملخصات عامة)</a>
    <button class="btn btn-outline btn-block" id="st-share" style="margin-bottom:14px;">📤 شارك الموقع مع صحابك</button>
    <div class="divider"></div>
    <h4 class="section-title" style="margin-top:0">البيانات والنسخ الاحتياطي</h4>
    ${(()=>{
      const label = timeSinceLabel(state.lastBackupAt);
      const isStale = !label || (state.lastBackupAt && (Date.now()-new Date(state.lastBackupAt).getTime()) > 7*86400000);
      return isStale
        ? `<div class="warning-box">⚠️ ${label ? `آخر نسخة احتياطية ${label}.` : 'لسه ماخدتش أي نسخة احتياطية.'} بياناتك كلها على جهازك بس — لو حصل أي حاجة للمتصفح (كراش، مسح بيانات بالغلط) من غير نسخة احتياطية ممكن تضيع. خد نسخة دلوقتي 👇</div>`
        : `<div class="info-box">✅ آخر نسخة احتياطية ${label}.</div>`;
    })()}
    <button class="btn btn-outline btn-block" id="st-export" style="margin-bottom:10px;">⬇️ خد نسخة احتياطية كاملة</button>
    <label class="btn btn-outline btn-block" style="margin-bottom:10px; display:flex;">⬆️ استرجاع من نسخة احتياطية
      <input type="file" accept="application/json" id="st-import" hidden>
    </label>
    <p class="small-note" style="margin-bottom:14px;">كل نسخة بتتحفظ بملف باسم مختلف وعشوائي، عشان تقدر تحتفظ بأكتر من نسخة قديمة من غير ما تتمسح فوق بعض. لو المتصفح عمل مشكلة، رجّع آخر نسخة عندك من "استرجاع من نسخة احتياطية" وهيرجعلك كل حاجة زي ما كانت.</p>
    <button class="btn btn-danger-outline btn-block" id="st-reset">⚠️ حذف جميع البيانات</button>
    <div class="small-note" style="text-align:center; margin-top:18px;">نظّم يومك — كل بياناتك محفوظة على جهازك بس، مفيش سيرفر ولا تسجيل دخول.</div>
  `;
  document.getElementById('st-name').addEventListener('change', e=>{ s.name=e.target.value.trim(); saveState(); });
  document.getElementById('st-weekstart').addEventListener('change', e=>{ s.weekStart=Number(e.target.value); saveState(); });

  document.querySelectorAll('#st-intensity .choice-card').forEach(card=>{
    card.addEventListener('click', ()=>{
      document.querySelectorAll('#st-intensity .choice-card').forEach(c=>c.classList.remove('selected'));
      card.classList.add('selected');
      applyStudyIntensity(card.dataset.level);
      saveState();
      document.getElementById('st-intensity-desc').textContent = STUDY_INTENSITY_PRESETS[card.dataset.level].desc;
      document.getElementById('st-session').value = s.sessionDuration;
      document.getElementById('st-break').value = s.breakDuration;
      document.getElementById('st-maxhours').value = s.maxDailyStudyHours;
      toast('اتظبط ✓ روح "بياناتي" ودوس "إعادة إنشاء الجدول" عشان يتطبّق');
    });
  });
  document.getElementById('st-toggle-advanced-timing').addEventListener('click', (e)=>{
    const box = document.getElementById('st-advanced-timing');
    box.hidden = !box.hidden;
    e.currentTarget.textContent = box.hidden ? '⚙️ ضبط دقيق لأوقات المذاكرة (اختياري)' : '⬆️ اخفاء الضبط الدقيق';
  });
  document.getElementById('st-session').addEventListener('change', e=>{ s.sessionDuration=Number(e.target.value)||50; saveState(); });
  document.getElementById('st-break').addEventListener('change', e=>{ s.breakDuration=Number(e.target.value)||10; saveState(); });
  document.getElementById('st-maxhours').addEventListener('change', e=>{ s.maxDailyStudyHours=Number(e.target.value)||4; saveState(); });
  document.getElementById('st-dark').addEventListener('click', (e)=>{
    e.currentTarget.classList.toggle('on');
    s.darkMode = e.currentTarget.classList.contains('on');
    applyDarkMode(); saveState();
  });
  document.getElementById('st-notif').addEventListener('click', async (e)=>{
    const sw = e.currentTarget;
    const turningOn = !sw.classList.contains('on');
    if(turningOn){
      const granted = await enableNotifications();
      if(!granted){ return; }
      sw.classList.add('on');
      s.notificationsEnabled = true;
      document.getElementById('notif-minutes-wrap').hidden = false;
      toast('تمام، هتوصلك تنبيهات وانت فاتح الموقع 🔔');
    } else {
      sw.classList.remove('on');
      s.notificationsEnabled = false;
      document.getElementById('notif-minutes-wrap').hidden = true;
      clearScheduledNotifications();
    }
    saveState();
  });
  const notifMinutesInput = document.getElementById('st-notif-minutes');
  if(notifMinutesInput) notifMinutesInput.addEventListener('change', e=>{
    s.notifyMinutesBefore = Number(e.target.value)||10; saveState();
  });

  document.getElementById('st-water').addEventListener('click', async (e)=>{
    const sw = e.currentTarget;
    const turningOn = !sw.classList.contains('on');
    if(turningOn){
      const granted = await enableNotifications();
      if(!granted){ return; }
      sw.classList.add('on');
      s.waterReminderEnabled = true;
      toast('تمام، هفكّرك تشرب مية وقت راحاتك 💧');
    } else {
      sw.classList.remove('on');
      s.waterReminderEnabled = false;
    }
    saveState();
    restartAmbientReminders();
  });

  document.getElementById('st-eyerest').addEventListener('click', async (e)=>{
    const sw = e.currentTarget;
    const turningOn = !sw.classList.contains('on');
    if(turningOn){
      const granted = await enableNotifications();
      if(!granted){ return; }
      sw.classList.add('on');
      s.eyeRestReminderEnabled = true;
      toast('تمام، هفكّرك تريّح عينيك بين كل شوية 👀');
    } else {
      sw.classList.remove('on');
      s.eyeRestReminderEnabled = false;
    }
    saveState();
    restartAmbientReminders();
  });

  document.getElementById('st-religious').addEventListener('click', async (e)=>{
    const sw = e.currentTarget;
    const turningOn = !sw.classList.contains('on');
    if(turningOn){
      const granted = await enableNotifications();
      if(!granted){ return; }
      sw.classList.add('on');
      s.religiousReminderEnabled = true;
      document.getElementById('religious-minutes-wrap').hidden = false;
      toast('تمام، هبعتلك تذكير من وقت للتاني 🤲');
    } else {
      sw.classList.remove('on');
      s.religiousReminderEnabled = false;
      document.getElementById('religious-minutes-wrap').hidden = true;
    }
    saveState();
    restartAmbientReminders();
  });
  const religiousMinutesInput = document.getElementById('st-religious-minutes');
  if(religiousMinutesInput) religiousMinutesInput.addEventListener('change', e=>{
    s.religiousReminderIntervalMin = Number(e.target.value)||90; saveState(); restartAmbientReminders();
  });

  document.getElementById('st-export').addEventListener('click', exportDataJSON);
  document.getElementById('st-import').addEventListener('change', importDataJSON);
  document.getElementById('st-reset').addEventListener('click', confirmResetData);
  document.getElementById('st-edit-answers').addEventListener('click', ()=>{
    state.wizardStep = 0; saveState();
    localStorage.setItem('wizardReturnPage', 'settings.html');
    goTo('setup.html');
  });
  document.getElementById('st-share').addEventListener('click', async ()=>{
    const shareData = {
      title: 'نظّم يومك 📚',
      text: 'موقع بيساعدك تنظّم دراستك ودروسك ونومك في جدول يومي واقعي — من غير تسجيل دخول ولا سيرفر.',
      url: location.origin + location.pathname.replace(/settings\.html$/, 'index.html'),
    };
    if(navigator.share){
      try{ await navigator.share(shareData); }catch(e){ /* المستخدم لغى المشاركة، من غير مشاكل */ }
    } else {
      try{
        await navigator.clipboard.writeText(shareData.url);
        toast('اتنسخ اللينك، شاركه مع صحابك 📋');
      }catch(e){ toast(shareData.url); }
    }
  });
  document.getElementById('st-export-ranking').addEventListener('click', exportProgressForRanking);
}
function applyDarkMode(){ document.documentElement.classList.toggle('dark', !!state.settings.darkMode); }

function generateBackupFilename(){
  // بالإنجليزي عن قصد: بعض المتصفحات بتفشل تحفظ اسم الملف صح لو فيه حروف عربية (بيرجع "download" من غير امتداد)
  const now = new Date();
  const pad = n=>String(n).padStart(2,'0');
  const stamp = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const randomSuffix = Math.random().toString(36).slice(2,6);
  return `nazzim-yawmak-backup_${stamp}_${randomSuffix}.json`;
}
function exportDataJSON(){
  state.lastBackupAt = new Date().toISOString();
  saveState();
  const blob = new Blob([JSON.stringify(state,null,2)], {type:'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href=url; a.download=generateBackupFilename(); a.click();
  URL.revokeObjectURL(url);
  toast('تم حفظ نسخة احتياطية كاملة ✅');
  if(document.getElementById('settings-body')) renderSettings();
}
function importDataJSON(e){
  const file = e.target.files[0]; if(!file) return;
  const reader = new FileReader();
  reader.onload = ()=>{
    try{
      const parsed = JSON.parse(reader.result);
      state = Object.assign(defaultState(), parsed);
      migrateState(state);
      saveState(); applyDarkMode();
      setFlash('تم استرجاع كل بياناتك بنجاح ✅ (الجدول، الدروس، المحاضرات، كل حاجة)');
      goTo('dashboard.html');
    }catch(err){ toast('الملف مش صالح، جرب ملف تاني'); }
  };
  reader.readAsText(file);
}
function timeSinceLabel(isoString){
  if(!isoString) return null;
  const diffMs = Date.now() - new Date(isoString).getTime();
  const days = Math.floor(diffMs / 86400000);
  if(days<=0) return 'النهاردة';
  if(days===1) return 'من يوم واحد';
  if(days<7) return `من ${days} أيام`;
  const weeks = Math.floor(days/7);
  if(weeks===1) return 'من أسبوع';
  return `من ${weeks} أسابيع`;
}
function confirmResetData(){
  openModal(`
    <div class="modal-title">⚠️ متأكد إنك عايز تمسح كل البيانات؟</div>
    <p class="step-hint">الخطوة دي مش هينفع نتراجع فيها. كل جدولك وبياناتك هتتمسح خالص.</p>
    <div class="modal-actions">
      <button class="btn btn-ghost" id="rs-cancel">إلغاء</button>
      <button class="btn btn-danger-outline" id="rs-confirm">امسح كل حاجة</button>
    </div>`);
  document.getElementById('rs-cancel').addEventListener('click', closeModal);
  document.getElementById('rs-confirm').addEventListener('click', ()=>{
    localStorage.removeItem(STORAGE_KEY);
    state = defaultState();
    goTo('index.html');
  });
}

/* ===================================================================
   12) الإقلاع (Init) — راوتر بسيط حسب الصفحة الحالية
   =================================================================== */
function registerServiceWorker(){
  if('serviceWorker' in navigator){
    navigator.serviceWorker.register('service-worker.js').catch(()=>{});
  }
}

function initIndexPage(){
  applyDarkMode(); registerServiceWorker();
  if(state.onboardingDone && Object.keys(state.schedule).length){
    location.replace('dashboard.html'); return;
  }
  const btn = document.getElementById('btn-start-plan');
  if(btn) btn.addEventListener('click', ()=>{
    state.wizardStep = 0; saveState();
    localStorage.setItem('wizardReturnPage', 'index.html');
    goTo('setup.html');
  });
}

function initSetupPage(){
  applyDarkMode(); registerServiceWorker();
  wireWizardNav();
  renderWizardStep();
}

function initDashboardPage(){
  applyDarkMode(); registerServiceWorker();
  if(!guardOnboarded()) return;
  state.currentDateKey = dateKey(todayObj());
  saveState();
  wireDashboardPage();
  renderDashboard();
  consumeFlash();
  maybeNudgeBackup();
}
function maybeNudgeBackup(){
  try{
    if(sessionStorage.getItem('backupNudgeShown')) return;
    const daysSince = state.lastBackupAt ? (Date.now()-new Date(state.lastBackupAt).getTime())/86400000 : Infinity;
    const hasRealData = state.lessons.length || state.lectures.length || state.tasks.length || state.subjects.length;
    if(daysSince > 14 && hasRealData){
      sessionStorage.setItem('backupNudgeShown', '1');
      setTimeout(()=> toast('💾 فكرة: خد نسخة احتياطية من بياناتك من الإعدادات، أحسن من إنها تضيع فجأة'), 1500);
    }
  }catch(e){}
}

function initStatsPage(){
  applyDarkMode(); registerServiceWorker();
  if(!guardOnboarded()) return;
  renderStats();
  consumeFlash();
}

function initManagePage(){
  applyDarkMode(); registerServiceWorker();
  if(!guardOnboarded()) return;
  wireManagePage();
  renderManage();
  consumeFlash();
}

function initSettingsPage(){
  applyDarkMode(); registerServiceWorker();
  if(!guardOnboarded()) return;
  renderSettings();
  consumeFlash();
}

function initRescuePage(){
  applyDarkMode(); registerServiceWorker();
  if(!guardOnboarded()) return;
  renderRescueScreen();
}

function initRankingPage(){
  applyDarkMode(); registerServiceWorker();
  renderRanking();
}
function rankRow(rank, entry, isMe){
  const medal = rank===1?'🥇':rank===2?'🥈':rank===3?'🥉':`#${rank}`;
  return `<div class="entity-card" style="${isMe?'border-color:var(--primary); background:var(--primary-light);':''}">
    <div class="entity-card-top">
      <div>
        <div class="entity-card-title">${medal} ${escapeHtml(entry.name||'طالب')}${isMe?' (أنت)':''}</div>
        <div class="entity-card-meta">تقدّم المنهج: ${entry.progress||0}%</div>
      </div>
    </div>
    <div class="bar-track" style="margin-top:8px;"><div class="bar-fill" style="width:${Math.max(0,Math.min(100,entry.progress||0))}%"></div></div>
  </div>`;
}
async function renderRanking(){
  const body = document.getElementById('ranking-body');
  if(!body) return;
  body.innerHTML = `<div class="empty-state"><span class="emoji">⏳</span>بنجيب الترتيب...</div>`;
  try{
    const res = await fetch('leaderboard.json', {cache:'no-store'});
    if(!res.ok) throw new Error('missing');
    const data = await res.json();
    if(!Array.isArray(data) || !data.length){
      body.innerHTML = `<div class="empty-state"><span class="emoji">🏆</span>لسه مفيش ترتيب متاح. لو حابب تدخل، صدّر تقدّمك من الإعدادات وابعته لمسؤول الترتيب.</div>`;
      return;
    }
    const sorted = [...data].sort((a,b)=> (b.progress||0)-(a.progress||0));
    const top10 = sorted.slice(0,10);
    const myIndex = sorted.findIndex(e=> e.id === state.studentId);
    let html = top10.map((e,i)=> rankRow(i+1, e, e.id===state.studentId)).join('');
    if(myIndex >= 10){
      html += `<div class="small-note" style="text-align:center; margin:12px 0;">• • •</div>` + rankRow(myIndex+1, sorted[myIndex], true);
    } else if(myIndex === -1){
      html += `<div class="info-box" style="margin-top:16px;">مش لاقيك في الترتيب — من الإعدادات دوس "صدّر تقدمي للترتيب" وابعت الملف لمسؤول الترتيب عشان تنضم.</div>`;
    }
    body.innerHTML = html;
  }catch(e){
    body.innerHTML = `<div class="empty-state"><span class="emoji">🏆</span>لسه مفيش ترتيب متاح دلوقتي.</div>`;
  }
}

const PAGE_INIT = {
  index: initIndexPage,
  setup: initSetupPage,
  dashboard: initDashboardPage,
  stats: initStatsPage,
  manage: initManagePage,
  settings: initSettingsPage,
  rescue: initRescuePage,
  ranking: initRankingPage,
};

function bootApp(){
  wireGlobalChrome();
  if(state.onboardingDone) restartAmbientReminders(); // تذكيرات المية والأذكار (لو المستخدم فعّلها قبل كده)
  const page = document.body.dataset.page;
  const fn = PAGE_INIT[page];
  if(fn) fn();
  else { applyDarkMode(); registerServiceWorker(); }
}
if(document.readyState==='loading'){
  document.addEventListener('DOMContentLoaded', bootApp);
} else {
  bootApp();
}
