import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const cfg = window.APP_CONFIG || {};
const $ = (id) => document.getElementById(id);
const authView = $("auth-view"), appView = $("app-view");
let supabase, user, habits = [], logs = [], transactions = [], signupMode = false;
const today = localDate(new Date());
const monthStart = today.slice(0,7) + "-01";

function localDate(d){ const y=d.getFullYear(),m=String(d.getMonth()+1).padStart(2,"0"),day=String(d.getDate()).padStart(2,"0"); return `${y}-${m}-${day}`; }
function monthsAgo(n){ const d=new Date(); d.setHours(12,0,0,0); d.setMonth(d.getMonth()-Number(n)); return localDate(d); }
function money(n){ return `${Number(n||0).toLocaleString("en-US",{maximumFractionDigits:2})} ر.س`; }
function toast(msg){ const el=$("toast"); el.textContent=msg; el.classList.remove("hidden"); setTimeout(()=>el.classList.add("hidden"),3200); }
function setAuthMode(){ $("auth-title").textContent=signupMode?"إنشاء حساب":"أهلاً بك"; $("auth-subtitle").textContent=signupMode?"أنشئ حسابك بالبريد الإلكتروني وكلمة مرور.":"سجّل الدخول للمتابعة."; $("auth-submit").textContent=signupMode?"إنشاء الحساب":"تسجيل الدخول"; $("auth-toggle").textContent=signupMode?"لديك حساب؟ تسجيل الدخول":"إنشاء حساب جديد"; }
function showAuth(){authView.classList.remove("hidden");appView.classList.add("hidden");$("logout-btn").classList.add("hidden");$("user-email").textContent="";}
function showApp(){authView.classList.add("hidden");appView.classList.remove("hidden");$("logout-btn").classList.remove("hidden");$("user-email").textContent=user.email||"";}
function currentMonth(){return transactions.filter(t=>t.tx_date>=monthStart && t.tx_date<=today);}
function sums(list=currentMonth()){return {income:list.filter(t=>t.tx_type==="income").reduce((a,t)=>a+Number(t.amount),0),expenses:list.filter(t=>t.tx_type==="expense").reduce((a,t)=>a+Number(t.amount),0)};}
function switchTab(name){document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===name));document.querySelectorAll(".tab-panel").forEach(p=>p.classList.toggle("hidden",p.id!==`tab-${name}`));}
function habitDone(habitId){return logs.some(l=>l.habit_id===habitId && l.log_date===today && l.completed);}
function selectedHabitLogs(){const start=monthsAgo($("habit-period").value);return logs.filter(l=>l.log_date>=start&&l.log_date<=today&&l.completed);}
function renderHabits(){
  const done=habits.filter(h=>habitDone(h.id)).length,total=habits.length,pct=total?Math.round(done/total*100):0;
  $("overview-habits").textContent=`${done}/${total}`;$("overview-habits-note").textContent=total?`أنجزت ${pct}% من عاداتك`:"أضف عاداتك للبدء";
  $("progress-percent").textContent=`${pct}%`;$("progress-count").textContent=`${done} من ${total}`;$("progress-ring").style.background=`conic-gradient(var(--green) ${pct*3.6}deg,#2a3444 0deg)`;
  const render=(target,limit)=>{const el=$(target);el.innerHTML="";const list=habits.slice(0,limit);if(!list.length){el.innerHTML='<div class="empty">لا توجد عادات بعد. أضف أول عادة لك.</div>';return;}
    list.forEach(h=>{const isDone=habitDone(h.id),row=document.createElement("div");row.className=`habit-item ${isDone?"done":""}`;const cb=document.createElement("input");cb.type="checkbox";cb.checked=isDone;cb.setAttribute("aria-label",`إنجاز ${h.name}`);cb.addEventListener("change",()=>toggleHabit(h.id,cb.checked));const span=document.createElement("span");span.textContent=h.name;row.append(cb,span);
      if(target==="habit-list"){const del=document.createElement("button");del.type="button";del.className="delete-habit";del.textContent="حذف";del.title=`حذف عادة ${h.name}`;del.addEventListener("click",()=>deleteHabit(h.id,h.name));row.append(del);}el.append(row);});};
  render("habit-list",999);render("overview-habit-list",5);
  const periodLogs=selectedHabitLogs(),days=Number($("habit-period").value)*30,possible=habits.length*days,rate=possible?Math.min(100,Math.round(periodLogs.length/possible*100)):0;
  $("habit-period-summary").innerHTML=`<div><span>إنجازات الفترة</span><b>${periodLogs.length}</b></div><div><span>معدل الالتزام التقريبي</span><b>${rate}%</b></div><div><span>عدد العادات النشطة</span><b>${habits.length}</b></div>`;
}
async function toggleHabit(id,checked){const payload={user_id:user.id,habit_id:id,log_date:today,completed:checked};const {error}=await supabase.from("habit_logs").upsert(payload,{onConflict:"user_id,habit_id,log_date"});if(error){toast("تعذر حفظ العادة: "+error.message);return;}const found=logs.find(l=>l.habit_id===id&&l.log_date===today);if(found)found.completed=checked;else logs.push({id:crypto.randomUUID(),...payload});renderHabits();}
async function deleteHabit(id,name){if(!confirm(`هل تريد حذف عادة «${name}» وسجل إنجازاتها؟`))return;const {error}=await supabase.from("habits").delete().eq("id",id).eq("user_id",user.id);if(error){toast("تعذر حذف العادة: "+error.message);return;}habits=habits.filter(h=>h.id!==id);logs=logs.filter(l=>l.habit_id!==id);renderHabits();toast("تم حذف العادة");}
function renderMoney(){const s=sums(),net=s.income-s.expenses;["overview-income","snapshot-income","money-income"].forEach(id=>$(id).textContent=money(s.income));["overview-expenses","snapshot-expenses","money-expenses"].forEach(id=>$(id).textContent=money(s.expenses));["overview-net","snapshot-net","money-net"].forEach(id=>$(id).textContent=money(net));
  const months=Number($("money-period").value),start=monthsAgo(months),periodTransactions=transactions.filter(t=>t.tx_date>=start&&t.tx_date<=today),ps=sums(periodTransactions),pnet=ps.income-ps.expenses;
  $("money-period-label").textContent=`ملخص آخر ${months} ${months===12?"شهرًا":"أشهر"}`;
  $("money-period-summary").innerHTML=`<div><span>إجمالي الدخل</span><b>${money(ps.income)}</b></div><div><span>إجمالي المصروفات</span><b>${money(ps.expenses)}</b></div><div><span>الصافي</span><b>${money(pnet)}</b></div><div><span>عدد العمليات</span><b>${periodTransactions.length}</b></div>`;
  const el=$("transaction-list");el.innerHTML="";const list=periodTransactions.sort((a,b)=>b.tx_date.localeCompare(a.tx_date)||String(b.created_at||"").localeCompare(String(a.created_at||"")));if(!list.length){el.innerHTML='<div class="empty">لا توجد عمليات خلال هذه الفترة.</div>';return;}
  list.forEach(t=>{const row=document.createElement("div");row.className="transaction";const icon=document.createElement("span");icon.className="tx-icon";icon.textContent=t.tx_type==="income"?"↙":"↗";const info=document.createElement("div");info.className="tx-info";const title=document.createElement("b");title.textContent=t.category;const sub=document.createElement("small");sub.textContent=`${t.tx_date}${t.note?" · "+t.note:""}`;info.append(title,sub);const amount=document.createElement("span");amount.className=`amount ${t.tx_type}`;amount.textContent=`${t.tx_type==="income"?"+":"−"}${money(t.amount)}`;const del=document.createElement("button");del.className="delete-tx";del.textContent="×";del.title="حذف العملية";del.addEventListener("click",()=>deleteTransaction(t.id));row.append(icon,info,amount,del);el.append(row);});
}
async function loadData(){const [h,l,t]=await Promise.all([supabase.from("habits").select("*").eq("active",true).order("created_at"),supabase.from("habit_logs").select("*").gte("log_date",monthsAgo(12)).lte("log_date",today),supabase.from("transactions").select("*").gte("tx_date",monthsAgo(12)).lte("tx_date",today).order("tx_date",{ascending:false})]);for(const r of [h,l,t])if(r.error)throw r.error;habits=h.data||[];logs=l.data||[];transactions=t.data||[];renderHabits();renderMoney();}
async function addHabit(name){const {data,error}=await supabase.from("habits").insert({user_id:user.id,name}).select().single();if(error){toast("تعذر إضافة العادة: "+error.message);return;}habits.push(data);$("new-habit").value="";renderHabits();toast("تمت إضافة العادة");}
async function addTransaction(e){e.preventDefault();const type=document.querySelector('input[name="tx-type"]:checked').value;const payload={user_id:user.id,tx_type:type,amount:Number($("tx-amount").value),category:$("tx-category").value,tx_date:$("tx-date").value,note:$("tx-note").value.trim()||null};const {data,error}=await supabase.from("transactions").insert(payload).select().single();if(error){toast("تعذر حفظ العملية: "+error.message);return;}transactions.unshift(data);$("transaction-form").reset();$("tx-date").value=today;renderMoney();toast("تم حفظ العملية");}
async function deleteTransaction(id){if(!confirm("هل تريد حذف هذه العملية؟"))return;const {error}=await supabase.from("transactions").delete().eq("id",id).eq("user_id",user.id);if(error){toast("تعذر الحذف: "+error.message);return;}transactions=transactions.filter(t=>t.id!==id);renderMoney();toast("تم حذف العملية");}
function backupReminder(){const key=`lastBackup:${user.id}`,last=localStorage.getItem(key),month=new Date().toISOString().slice(0,7);if(last!==month)$("backup-notice").classList.remove("hidden");else $("backup-notice").classList.add("hidden");}
async function exportBackup(){const [h,l,t]=await Promise.all([supabase.from("habits").select("*"),supabase.from("habit_logs").select("*"),supabase.from("transactions").select("*")]);if(h.error||l.error||t.error){toast("تعذر تجهيز النسخة الاحتياطية");return;}const data={app:"Masahati",exported_at:new Date().toISOString(),user_email:user.email,habits:h.data,habit_logs:l.data,transactions:t.data};download(`masahati-backup-${today}.json`,JSON.stringify(data,null,2),"application/json");localStorage.setItem(`lastBackup:${user.id}`,new Date().toISOString().slice(0,7));$("backup-notice").classList.add("hidden");toast("تم تنزيل النسخة الاحتياطية");}
function download(name,content,type){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);}
function exportCsv(){const months=Number($("money-period").value),start=monthsAgo(months),list=transactions.filter(t=>t.tx_date>=start&&t.tx_date<=today);const rows=[["type","amount_SAR","category","date","note"],...list.map(t=>[t.tx_type,t.amount,t.category,t.tx_date,t.note||""])];const csv="\uFEFF"+rows.map(r=>r.map(v=>`"${String(v).replaceAll('"','""')}"`).join(",")).join("\n");download(`masahati-transactions-${months}-months-${today}.csv`,csv,"text/csv;charset=utf-8");}
async function startApp(session){user=session.user;showApp();const d=new Date();$("today-date").textContent=d.toLocaleDateString("ar-SA",{weekday:"long",day:"numeric",month:"long"});$("habit-date").textContent=$("today-date").textContent;$("year").textContent=d.getFullYear();$("tx-date").value=today;try{await loadData();backupReminder();}catch(e){toast("خطأ في تحميل البيانات: "+e.message);}}
function init(){if(!cfg.SUPABASE_URL||!cfg.SUPABASE_ANON_KEY||cfg.SUPABASE_URL.includes("YOUR-")){showAuth();$("auth-subtitle").textContent="قبل الاستخدام، أكمل إعداد Supabase في ملف config.js ثم أعد تحميل الصفحة.";$("auth-form").classList.add("hidden");$("auth-toggle").classList.add("hidden");return;}
  supabase=createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY);
  $("auth-toggle").addEventListener("click",()=>{signupMode=!signupMode;setAuthMode();});
  $("auth-form").addEventListener("submit",async e=>{e.preventDefault();const email=$("email").value.trim(),password=$("password").value;$("auth-submit").disabled=true;try{const result=signupMode?await supabase.auth.signUp({email,password}):await supabase.auth.signInWithPassword({email,password});if(result.error)throw result.error;if(signupMode&&!result.data.session){toast("تحقق من بريدك الإلكتروني لتأكيد الحساب، ثم سجّل الدخول.");}else if(result.data.session)await startApp(result.data.session);}catch(err){toast(err.message||"حدث خطأ");}finally{$("auth-submit").disabled=false;}});
  $("logout-btn").addEventListener("click",async()=>{await supabase.auth.signOut();user=null;showAuth();});
  document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>switchTab(b.dataset.tab)));
  document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>switchTab(b.dataset.go)));
  $("add-habit-form").addEventListener("submit",e=>{e.preventDefault();addHabit($("new-habit").value.trim());});
  $("habit-period").addEventListener("change",renderHabits);$("money-period").addEventListener("change",renderMoney);
  $("transaction-form").addEventListener("submit",addTransaction);$("backup-now").addEventListener("click",exportBackup);$("export-csv").addEventListener("click",exportCsv);
  supabase.auth.getSession().then(({data})=>{if(data.session)startApp(data.session);else showAuth();});
  supabase.auth.onAuthStateChange((_event,session)=>{if(session&&!user)startApp(session);});
}
init();
