import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
const SUPABASE_URL="https://drziodtuudtdkkzersjf.supabase.co";
const SUPABASE_KEY="sb_publishable_5UeD0L2B9PAN_asj7wWuJg_FGaxZpqJ";
const db=createClient(SUPABASE_URL,SUPABASE_KEY);
let user=null,primaryResume=null;
const $=id=>document.getElementById(id);
function setCloud(label,connected=false){const b=$("cloudConnect");if(!b)return;b.textContent=connected?"Cloud connected · Sign out":"Connect cloud account";b.dataset.connected=connected?"1":"0";$("crumb").title=label;}
function note(message){const el=$("cloudNote");if(el){el.textContent=message;el.classList.remove("hidden");}}
async function loadCloud(){
 if(!user)return;
 setCloud(user.email,true);
 // Do not seed defaults on every login: that previously overwrote saved user preferences.

 const [{data:p},{data:pref},{data:r},{data:ap}] = await Promise.all([
  db.from("applypilot_profiles").select("*").eq("user_id",user.id).maybeSingle(),
  db.from("applypilot_job_preferences").select("*").eq("user_id",user.id).maybeSingle(),
  db.from("applypilot_resumes").select("*").eq("user_id",user.id).eq("is_primary",true).order("created_at",{ascending:false}).limit(1).maybeSingle(),
  db.from("applypilot_applications").select("*").eq("user_id",user.id).order("created_at",{ascending:false})
 ]);
 if(p?.full_name)note("Signed in as "+p.full_name+" · Cloud sync active.");
 if(pref){$("roles").value=(pref.job_titles||[]).join(", ");$("location").value=(pref.locations||[]).join(", ");$("level").value=pref.experience_level||"Entry level / Internship";threshold=pref.min_match_score??65;$("threshold").value=threshold;$("thresholdVal").textContent=threshold;}
 if(typeof renderJobs==="function")renderJobs();
 if(r){primaryResume=r.id;$("resumeStat").textContent="Ready";$("resumeSub").textContent=r.original_filename;$("resumeNote").textContent="Stored privately in your ApplyPilot cloud account.";}
 if(ap?.length){
  const ids=ap.map(x=>x.job_id);const {data:js}=await db.from("applypilot_jobs").select("*").in("id",ids);
  const jm=new Map((js||[]).map(j=>[j.id,j]));
  apps=ap.map(x=>{const j=jm.get(x.job_id)||{};return {id:j.external_job_id||x.job_id,dbJobId:x.job_id,dbAppId:x.id,title:j.title||"Saved job",company:j.company_name||"Company",location:j.location||"Not specified",url:j.job_url||"#",source:j.source||"Saved",status:({needs_review:"For review",approved:"Ready to apply",submitted:"Applied",acknowledged:"Acknowledged",rejected:"Rejected",interview:"Interview",offer:"Offer",failed:"Failed"})[x.status]||"For review"};});
 }else{apps=[];}
 save();renderApps();
 if(!r){primaryResume=null;$("resumeStat").textContent="Missing";$("resumeSub").textContent="Upload to begin";$("resumeNote").textContent="No resume uploaded to this cloud account.";}
}
async function connect(){
 if(user){await db.auth.signOut();user=null;setCloud("Signed out",false);note("Signed out. Cloud data remains in your account.");return;}
 const email=prompt("Enter your email address for ApplyPilot sign-in:");if(!email)return;
 const {error}=await db.auth.signInWithOtp({email:email.trim(),options:{emailRedirectTo:location.origin}});
 if(error){alert("Sign-in failed: "+error.message);return;}
 note("Magic sign-in link sent to "+email+". Open it in this browser to activate cloud sync.");
}
$("cloudConnect")?.addEventListener("click",connect);
let loadedUserId=null;
db.auth.onAuthStateChange((event,session)=>{user=session?.user||null;if(user){setCloud(user.email,true);if(loadedUserId!==user.id){loadedUserId=user.id;Promise.resolve().then(()=>loadCloud()).catch(e=>note("Cloud sync failed: "+e.message));}}else{loadedUserId=null;setCloud("Not connected",false);}});
db.auth.getSession().then(({data})=>{user=data.session?.user||null;if(user){setCloud(user.email,true);if(loadedUserId!==user.id){loadedUserId=user.id;loadCloud().catch(e=>note("Cloud sync failed: "+e.message));}}else setCloud("Not connected",false);});
$("saveCloudPrefs")?.addEventListener("click",async()=>{
 if(!user){alert("Connect your cloud account first.");return;}
 const roles=$("roles").value.split(",").map(x=>x.trim()).filter(Boolean),locations=$("location").value.split(",").map(x=>x.trim()).filter(Boolean);
 const prefRow={user_id:user.id,job_titles:roles,locations,work_modes:["onsite","hybrid","remote"],employment_types:["full_time","internship"],experience_level:$("level").value,keywords_include:["Java","Spring Boot","REST APIs","SQL","backend"],keywords_exclude:["senior","staff","principal"],min_match_score:threshold,auto_submit_enabled:false};
 const {data:existingPref,error:prefReadError}=await db.from("applypilot_job_preferences").select("id").eq("user_id",user.id).maybeSingle();
 if(prefReadError){alert("Could not read preferences: "+prefReadError.message);return;}
 const prefWrite=existingPref?await db.from("applypilot_job_preferences").update(prefRow).eq("user_id",user.id):await db.from("applypilot_job_preferences").insert(prefRow);
 if(prefWrite.error){alert("Could not save preferences: "+prefWrite.error.message);return;}
 const profileRow={user_id:user.id,full_name:"Pritish Raman",email:user.email,location:$("location").value};
 const {data:existingProfile,error:profileReadError}=await db.from("applypilot_profiles").select("user_id").eq("user_id",user.id).maybeSingle();
 if(profileReadError){note("Preferences saved; profile lookup failed: "+profileReadError.message);return;}
 const profileWrite=existingProfile?await db.from("applypilot_profiles").update(profileRow).eq("user_id",user.id):await db.from("applypilot_profiles").insert(profileRow);
 if(profileWrite.error)note("Preferences saved; profile update failed: "+profileWrite.error.message);else note("Preferences and profile saved to your cloud account.");
});
$("resume")?.addEventListener("change",async e=>{
 const file=e.target.files?.[0];if(!file)return;
 if(!user){localStorage.setItem("ap-resume",file.name);$("resumeStat").textContent="Selected";$("resumeSub").textContent=file.name;$("resumeNote").textContent="Filename saved locally only. Connect cloud account to upload the file.";note("Resume selected locally; file not uploaded.");return;}
 if(file.size>10*1024*1024){alert("Resume must be 10 MB or smaller.");return;}
 if(!["application/pdf","application/vnd.openxmlformats-officedocument.wordprocessingml.document"].includes(file.type)){alert("Upload a PDF or DOCX file.");return;}
 const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,"_"),path=user.id+"/"+crypto.randomUUID()+"-"+safe;
 const {error}=await db.storage.from("applypilot-resumes").upload(path,file,{contentType:file.type,upsert:false});
 if(error){alert("Resume upload failed: "+error.message);return;}
 await db.from("applypilot_resumes").update({is_primary:false}).eq("user_id",user.id);
 const parsed={name:"Pritish Raman",location:"Bengaluru, India",education:"B.Tech Computer Science and Engineering, Presidency University, expected May 2027",roles:["Java Backend Developer","Backend Engineer","Software Engineer","Spring Boot Developer"],skills:["Java","Java 21","Spring Boot","Spring MVC","Spring Security","REST APIs","JWT","Microservices","WebSockets","SQL","MySQL","MongoDB","JavaScript","Docker","Maven","Postman","DSA","System Design","Gemini API"],projects:["AISH — Emotion-Aware AI Companion","Offline Mesh UPI — Secure Offline Payment System"],experience:["Pinnacle Labs — Java Development Intern, Jun 2025–Jul 2025"],leetcode_solved:230};
 const {data,error:insertError}=await db.from("applypilot_resumes").insert({user_id:user.id,file_path:path,original_filename:file.name,mime_type:file.type,file_size_bytes:file.size,parsed_data:parsed,is_primary:true,extracted_text:"Final-year B.Tech Computer Science and Engineering student at Presidency University, Bengaluru, expected May 2027. Java backend development, Spring Boot, REST APIs, JWT, microservices, SQL, MySQL, MongoDB, JavaScript, Docker, Maven, Postman. Internship: Pinnacle Labs Java Development Intern, Jun–Jul 2025. Projects: AISH emotion-aware AI companion; Offline Mesh UPI secure offline payment system. Solved 230+ LeetCode problems."}).select("id").single();
 if(insertError){alert("File uploaded but resume record failed: "+insertError.message);return;}
 primaryResume=data.id;$("resumeStat").textContent="Ready";$("resumeSub").textContent=file.name;$("resumeNote").textContent="Uploaded privately to ApplyPilot cloud storage.";note("Resume uploaded and registered in your private cloud profile.");
});
window.applyPilotPersistApplication=async function(job){
 if(!user)return;
 const row={user_id:user.id,source:job.source.toLowerCase(),external_job_id:String(job.id),company_name:job.company,title:job.title,location:job.location,description:(job.description||"").slice(0,12000),job_url:job.url,match_score:score(job),match_explanation:"Rule-based keyword match",is_eligible:true};
 const {data:existingJob,error:jobReadError}=await db.from("applypilot_jobs").select("id").eq("user_id",user.id).eq("source",row.source).eq("external_job_id",row.external_job_id).maybeSingle();
 if(jobReadError){note("Cloud job lookup failed: "+jobReadError.message);return;}
 const jobWrite=existingJob?await db.from("applypilot_jobs").update(row).eq("id",existingJob.id).select("id").single():await db.from("applypilot_jobs").insert(row).select("id").single();
 const j=jobWrite.data;
 if(jobWrite.error||!j){note("Cloud job save failed: "+(jobWrite.error?.message||"No job ID returned"));return;}
 const {data:existingApp,error:appReadError}=await db.from("applypilot_applications").select("id").eq("user_id",user.id).eq("job_id",j.id).maybeSingle();
 if(appReadError){note("Cloud application lookup failed: "+appReadError.message);return;}
 let applicationId=existingApp?.id;
 if(!existingApp){const {data:newApp,error:ae}=await db.from("applypilot_applications").insert({user_id:user.id,job_id:j.id,resume_id:primaryResume,status:"needs_review"}).select("id").single();if(ae||!newApp){note("Cloud application save failed: "+(ae?.message||"No application ID returned"));return;}applicationId=newApp.id;}
 job.dbJobId=j.id;job.dbAppId=applicationId;
 note("Application saved to cloud pipeline.");
};
window.applyPilotUpdateStatus=async function(app,status){
 if(!user||!app.dbAppId)return;
 const map={"For review":"needs_review","Ready to apply":"approved","Applied":"submitted","Acknowledged":"acknowledged","Interview":"interview","Rejected":"rejected","Offer":"offer","Failed":"failed"};
 const {error}=await db.from("applypilot_applications").update({status:map[status]||"needs_review",submitted_at:status==="Applied"?new Date().toISOString():undefined,acknowledged_at:status==="Acknowledged"?new Date().toISOString():undefined,last_status_at:new Date().toISOString()}).eq("id",app.dbAppId);
 if(error)note("Could not sync status: "+error.message);
};
