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
 window.applyPilotUserEmail=user.email;
 // Do not seed defaults on every login: that previously overwrote saved user preferences.

 const [{data:p},{data:pref},{data:r},{data:ap}] = await Promise.all([
  db.schema("applypilot").from("profiles").select("*").eq("user_id",user.id).maybeSingle(),
  db.schema("applypilot").from("job_preferences").select("*").eq("user_id",user.id).maybeSingle(),
  db.schema("applypilot").from("resumes").select("*").eq("user_id",user.id).eq("is_primary",true).order("created_at",{ascending:false}).limit(1).maybeSingle(),
  db.schema("applypilot").from("applications").select("*").eq("user_id",user.id).order("created_at",{ascending:false})
 ]);
 if(p?.full_name)note("Signed in as "+p.full_name+" · Cloud sync active.");
 if(p){$("profileName").value=p.full_name||"";$("profilePhone").value=p.phone||"";}
 if(pref){$("roles").value=(pref.job_titles||[]).join(", ");$("location").value=(pref.locations||[]).join(", ");$("level").value=pref.experience_level||"Entry level / Internship";threshold=pref.min_match_score??65;$("threshold").value=threshold;$("thresholdVal").textContent=threshold;}
 if(typeof renderJobs==="function")renderJobs();
 if(r){
  primaryResume=r.id;$("resumeStat").textContent="Ready";$("resumeSub").textContent=r.original_filename;$("resumeNote").textContent="Stored privately in your ApplyPilot cloud account.";
  const pd=r.parsed_data||{};
  window.applyPilotResumeData={filename:r.original_filename,parsed_data:pd,extracted_text:r.extracted_text||""};
  $("profileName").value=$("profileName").value||pd.name||"";
  $("profilePhone").value=$("profilePhone").value||pd.phone||"";
  $("profileSkills").value=(pd.skills||[]).join(", ");
  $("profileEducation").value=(pd.education||[]).join("; ");
  $("profileExperience").value=(pd.experience||[]).join("; ");
 }
 if(ap?.length){
  const ids=ap.map(x=>x.job_id);
  const [{data:materials},{data:jobsForApps}] = await Promise.all([
   db.schema("applypilot").from("application_materials").select("*").in("application_id",ap.map(x=>x.id)),
   db.schema("applypilot").from("jobs").select("*").in("id",ids)
  ]);
  const jm=new Map((jobsForApps||[]).map(j=>[j.id,j]));
  const mm=new Map((materials||[]).map(m=>[m.application_id,m]));
  apps=ap.map(x=>{const j=jm.get(x.job_id)||{};return {id:j.external_job_id||x.job_id,dbJobId:x.job_id,dbAppId:x.id,title:j.title||"Saved job",company:j.company_name||"Company",location:j.location||"Not specified",url:j.job_url||"#",description:j.description||"",source:j.source||"Saved",materials:mm.get(x.id)||null,submissionProof:mm.get(x.id)?.submission_proof||null,status:({discovered:"For review",matched:"For review",needs_review:"For review",approved:"Ready to apply",submitted:"Applied",acknowledged:"Acknowledged",rejected:"Rejected",interview:"Interview",offer:"Offer",failed:"Failed",withdrawn:"Withdrawn"})[x.status]||"For review"};});
 }else{apps=[];}
 save();renderApps();
 if(!r){primaryResume=null;window.applyPilotResumeData=null;$("resumeStat").textContent="Missing";$("resumeSub").textContent="Upload to begin";$("resumeNote").textContent="No resume uploaded to this cloud account.";$("profileSkills").value="";$("profileEducation").value="";$("profileExperience").value="";}
 if(typeof renderJobs==="function")renderJobs();
 if(window.applyPilotPersistJob&&Array.isArray(window.applyPilotJobs)){
  const minScore=Number($("threshold")?.value||65);
  for(const job of window.applyPilotJobs.filter(j=>String(j.id).startsWith("feed-")&&jobEligibility(j).value!==false&&score(j)>=minScore).slice(0,40)){
   await window.applyPilotPersistJob(job);
  }
 }
}
async function connect(){
 if(user){await db.auth.signOut();user=null;window.applyPilotUserEmail=null;window.applyPilotResumeData=null;setCloud("Signed out",false);note("Signed out. Cloud data remains in your account.");return;}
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
 const skills=$("profileSkills").value.split(",").map(x=>x.trim()).filter(Boolean);
 const prefRow={user_id:user.id,job_titles:roles,locations,work_modes:["onsite","hybrid","remote"],employment_types:["full_time","internship"],experience_level:$("level").value,keywords_include:skills,keywords_exclude:["senior","staff","principal"],min_match_score:threshold,auto_submit_enabled:false};
 const {data:existingPref,error:prefReadError}=await db.schema("applypilot").from("job_preferences").select("id").eq("user_id",user.id).maybeSingle();
 if(prefReadError){alert("Could not read preferences: "+prefReadError.message);return;}
 const prefWrite=existingPref?await db.schema("applypilot").from("job_preferences").update(prefRow).eq("user_id",user.id):await db.schema("applypilot").from("job_preferences").insert(prefRow);
 if(prefWrite.error){alert("Could not save preferences: "+prefWrite.error.message);return;}
 const profileRow={user_id:user.id,full_name:$("profileName").value.trim(),email:user.email,phone:$("profilePhone").value.trim(),location:$("location").value};
 const {data:existingProfile,error:profileReadError}=await db.schema("applypilot").from("profiles").select("user_id").eq("user_id",user.id).maybeSingle();
 if(profileReadError){note("Preferences saved; profile lookup failed: "+profileReadError.message);return;}
 const profileWrite=existingProfile?await db.schema("applypilot").from("profiles").update(profileRow).eq("user_id",user.id):await db.schema("applypilot").from("profiles").insert(profileRow);
 if(profileWrite.error){note("Preferences saved; profile update failed: "+profileWrite.error.message);return;}
 if(primaryResume){
  const parsedData={name:$("profileName").value.trim(),email:user.email,phone:$("profilePhone").value.trim(),location:$("location").value.trim(),skills,education:$("profileEducation").value.split(";").map(x=>x.trim()).filter(Boolean),experience:$("profileExperience").value.split(";").map(x=>x.trim()).filter(Boolean),roles};
  const {error:resumeUpdateError}=await db.schema("applypilot").from("resumes").update({parsed_data:parsedData}).eq("id",primaryResume).eq("user_id",user.id);
  if(resumeUpdateError){note("Profile saved, but resume-derived profile update failed: "+resumeUpdateError.message);return;}
 }
 note("Preferences and reviewed candidate profile saved to your cloud account.");
 if(typeof renderJobs==="function")renderJobs();
 if(window.applyPilotPersistJob&&Array.isArray(window.applyPilotJobs)){
  const minScore=Number($("threshold")?.value||65);
  for(const job of window.applyPilotJobs.filter(j=>jobEligibility(j).value!==false&&score(j)>=minScore).slice(0,40))await window.applyPilotPersistJob(job);
 }
});
async function extractResumeText(file){
 const name=file.name.toLowerCase();
 if(name.endsWith(".pdf")||file.type==="application/pdf"){
  const pdfjs=await import("https://esm.sh/pdfjs-dist@4.10.38/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs";
  const pdf=await pdfjs.getDocument({data:await file.arrayBuffer()}).promise;
  const pages=[];
  for(let i=1;i<=pdf.numPages;i++){
   const page=await pdf.getPage(i),content=await page.getTextContent();
   pages.push(content.items.map(x=>x.str||"").join(" "));
  }
  return pages.join("\n").replace(/[ \\t]+/g," ").trim();
 }
 if(name.endsWith(".docx")||file.type==="application/vnd.openxmlformats-officedocument.wordprocessingml.document"){
  const mod=await import("https://esm.sh/mammoth@1.9.0?bundle");
  const mammoth=mod.default||mod;
  const result=await mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()});
  return (result.value||"").trim();
 }
 throw new Error("Only PDF and DOCX resumes are supported.");
}
function parseResumeProfile(text){
 const clean=text.replace(/\r/g,"").replace(/[ \t]+/g," ").trim();
 const lines=clean.split("\n").map(x=>x.trim()).filter(Boolean);
 const email=(clean.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)||[])[0]||"";
 const phone=(clean.match(/(?:\+?\d[\d ()-]{8,}\d)/)||[])[0]||"";
 const skillBank=["Java","Java 21","Spring Boot","Spring MVC","Spring Security","REST APIs","JWT","Microservices","WebSockets","SQL","MySQL","PostgreSQL","MongoDB","JavaScript","TypeScript","Python","Docker","Kubernetes","Maven","Gradle","Git","GitHub","Postman","DSA","System Design","DBMS","Operating Systems","Computer Networks","React","Node.js","Gemini API","LLM integration","Prompt engineering","AWS","Azure"];
 const lower=clean.toLowerCase();
 const skills=skillBank.filter(x=>lower.includes(x.toLowerCase()));
 const education=lines.filter(x=>/b\.?tech|bachelor|master|university|college|graduat|diploma|computer science|expected (20\d{2})/i.test(x)).slice(0,12);
 const experience=lines.filter(x=>/intern|engineer|developer|analyst|employment|experience|\b20\d{2}\s*[-–—]/i.test(x)).slice(0,18);
 const projects=lines.filter(x=>/project|built |developed |implemented |designed /i.test(x)).slice(0,16);
 const cityList=["Bengaluru","Bangalore","Hyderabad","Chennai","Pune","Mumbai","Delhi","Noida","Gurugram","Kolkata"];
 const location=cityList.find(x=>lower.includes(x.toLowerCase()))||"";
 const name=lines.slice(0,5).find(x=>/^[A-Za-z][A-Za-z .'-]{2,55}$/.test(x)&&!/@/.test(x)&&!/resume|curriculum|linkedin|github/i.test(x))||"";
 const roles=[];
 if(/java|spring boot/.test(lower))roles.push("Java Backend Developer","Spring Boot Developer");
 if(/backend|rest api|microservice/.test(lower))roles.push("Backend Engineer");
 if(/software engineer|computer science|developer/.test(lower))roles.push("Software Engineer");
 if(/react|javascript|frontend/.test(lower))roles.push("Full Stack Developer");
 return {name,email,phone,location,education,experience,projects,skills,roles:[...new Set(roles)],extraction_method:"browser_pdf_docx_text",extracted_characters:clean.length};
}
$("resume")?.addEventListener("change",async e=>{
 const file=e.target.files?.[0];if(!file)return;
 if(!user){alert("Connect your cloud account before uploading a resume. The file has not been uploaded.");e.target.value="";return;}
 if(file.size>10*1024*1024){alert("Resume must be 10 MB or smaller.");return;}
 const lowerName=file.name.toLowerCase();
 const mimeType=lowerName.endsWith(".pdf")?"application/pdf":lowerName.endsWith(".docx")?"application/vnd.openxmlformats-officedocument.wordprocessingml.document":"";
 if(!mimeType){alert("Upload a PDF or DOCX file. Legacy .doc files are not supported.");return;}
 $("resumeNote").textContent="Extracting actual resume text…";
 try{
  const extractedText=await extractResumeText(file);
  if(extractedText.length<80)throw new Error("Very little text was extracted. This may be a scanned PDF; OCR is not supported yet.");
  const parsed=parseResumeProfile(extractedText);
  const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,"_"),path=user.id+"/"+crypto.randomUUID()+"-"+safe;
  const {error}=await db.storage.from("applypilot-resumes").upload(path,file,{contentType:file.type||mimeType,upsert:false});
  if(error)throw new Error("Resume upload failed: "+error.message);
  const {error:primaryError}=await db.schema("applypilot").from("resumes").update({is_primary:false}).eq("user_id",user.id);
  if(primaryError)throw new Error("Could not update the previous primary resume: "+primaryError.message);
  const {data,error:insertError}=await db.schema("applypilot").from("resumes").insert({user_id:user.id,file_path:path,original_filename:file.name,mime_type:file.type||mimeType,file_size_bytes:file.size,parsed_data:parsed,is_primary:true,extracted_text:extractedText.slice(0,100000)}).select("id").single();
  if(insertError)throw new Error("File uploaded but resume record failed: "+insertError.message);
  primaryResume=data.id;
  window.applyPilotResumeData={filename:file.name,parsed_data:parsed,extracted_text:extractedText};
  if(parsed.name)$("profileName").value=parsed.name;
  if(parsed.email&&parsed.email!==user.email)note("Resume email differs from your sign-in email; verify the correct contact email before applying.");
  if(parsed.phone)$("profilePhone").value=parsed.phone;
  if(parsed.location)$("location").value=parsed.location;
  $("profileSkills").value=parsed.skills.join(", ");
  $("profileEducation").value=parsed.education.join("; ");
  $("profileExperience").value=parsed.experience.join("; ");
  $("resumeStat").textContent="Ready";$("resumeSub").textContent=file.name;
  $("resumeNote").textContent="Extracted "+extractedText.length.toLocaleString()+" characters. Detected "+parsed.skills.length+" skills, "+parsed.education.length+" education lines and "+parsed.experience.length+" experience-related lines. Review profile fields before applying.";
  note("Resume uploaded. Actual PDF/DOCX text extracted and structured locally in the browser; no LLM inference is claimed.");
  if(typeof renderJobs==="function")renderJobs();
  if(window.applyPilotPersistJob&&Array.isArray(window.applyPilotJobs)){
   const minScore=Number($("threshold")?.value||65);
   for(const job of window.applyPilotJobs.filter(j=>jobEligibility(j).value!==false&&score(j)>=minScore).slice(0,40))await window.applyPilotPersistJob(job);
  }
 }catch(err){$("resumeNote").textContent="Resume processing failed: "+err.message;alert(err.message);}
});
window.applyPilotPersistJob=async function(job){
 if(!user)return false;
 const row={user_id:user.id,source:String(job.source||"unknown").toLowerCase(),external_job_id:String(job.id),company_name:job.company||"Unknown company",title:job.title||"Untitled role",location:job.location||"Not specified",description:(job.description||"").slice(0,12000),job_url:job.url||"",match_score:score(job),match_explanation:matchReason(job)+" Rule-based scoring only; not an LLM assessment.",is_eligible:jobEligibility(job).value};
 const {data:existing,error:readError}=await db.schema("applypilot").from("jobs").select("id").eq("user_id",user.id).eq("source",row.source).eq("external_job_id",row.external_job_id).maybeSingle();
 if(readError){note("Could not check duplicate job: "+readError.message);return false;}
 const result=existing
  ?await db.schema("applypilot").from("jobs").update(row).eq("id",existing.id).select("id").single()
  :await db.schema("applypilot").from("jobs").insert(row).select("id").single();
 if(result.error){note("Could not save discovered job: "+result.error.message);return false;}
 return true;
};
window.applyPilotPersistApplication=async function(job){
 if(!user)return;
 const row={user_id:user.id,source:job.source.toLowerCase(),external_job_id:String(job.id),company_name:job.company,title:job.title,location:job.location,description:(job.description||"").slice(0,12000),job_url:job.url,match_score:score(job),match_explanation:matchReason(job)+" Rule-based scoring only; not an LLM assessment.",is_eligible:jobEligibility(job).value};
 const {data:existingJob,error:jobReadError}=await db.schema("applypilot").from("jobs").select("id").eq("user_id",user.id).eq("source",row.source).eq("external_job_id",row.external_job_id).maybeSingle();
 if(jobReadError){note("Cloud job lookup failed: "+jobReadError.message);return;}
 const jobWrite=existingJob?await db.schema("applypilot").from("jobs").update(row).eq("id",existingJob.id).select("id").single():await db.schema("applypilot").from("jobs").insert(row).select("id").single();
 const j=jobWrite.data;
 if(jobWrite.error||!j){note("Cloud job save failed: "+(jobWrite.error?.message||"No job ID returned"));return;}
 const {data:existingApp,error:appReadError}=await db.schema("applypilot").from("applications").select("id").eq("user_id",user.id).eq("job_id",j.id).maybeSingle();
 if(appReadError){note("Cloud application lookup failed: "+appReadError.message);return;}
 let applicationId=existingApp?.id;
 if(!existingApp){const {data:newApp,error:ae}=await db.schema("applypilot").from("applications").insert({user_id:user.id,job_id:j.id,resume_id:primaryResume,status:"needs_review"}).select("id").single();if(ae||!newApp){note("Cloud application save failed: "+(ae?.message||"No application ID returned"));return;}applicationId=newApp.id;}
 job.dbJobId=j.id;job.dbAppId=applicationId;
 note("Application saved to cloud pipeline.");
};
window.applyPilotSaveProof=async function(app,proof){
 if(!user||!app.dbAppId)return false;
 const {data:existing,error:readError}=await db.schema("applypilot").from("application_materials").select("id").eq("application_id",app.dbAppId).maybeSingle();
 if(readError){note("Submission marked locally; cloud proof lookup failed: "+readError.message);return false;}
 const row={user_id:user.id,application_id:app.dbAppId,submission_proof:proof,updated_at:new Date().toISOString()};
 const result=existing
  ?await db.schema("applypilot").from("application_materials").update(row).eq("application_id",app.dbAppId)
  :await db.schema("applypilot").from("application_materials").insert(row);
 if(result.error){note("Submission marked locally; cloud proof save failed: "+result.error.message);return false;}
 note("Verified runner proof saved to your private cloud account.");return true;
};
window.applyPilotSaveMaterials=async function(app,pack){
 if(!user||!app.dbAppId)return false;
 const row={user_id:user.id,application_id:app.dbAppId,cover_letter:pack.cover_letter||"",answer_drafts:pack.answer_drafts||{},matched_evidence:pack.matched_evidence||[],action_required:pack.action_required||[],generated_at:pack.generated_at||new Date().toISOString(),updated_at:new Date().toISOString()};
 const {data:existing,error:readError}=await db.schema("applypilot").from("application_materials").select("id").eq("application_id",app.dbAppId).maybeSingle();
 if(readError){note("Application pack created locally, but cloud lookup failed: "+readError.message);return false;}
 const result=existing
  ?await db.schema("applypilot").from("application_materials").update(row).eq("application_id",app.dbAppId)
  :await db.schema("applypilot").from("application_materials").insert(row);
 if(result.error){note("Application pack created locally, but cloud save failed: "+result.error.message);return false;}
 note("Application pack saved to your private cloud account.");return true;
};
window.applyPilotUpdateStatus=async function(app,status,submissionMethod=null){
 if(!user||!app.dbAppId)return;
 const map={"For review":"needs_review","Ready to apply":"approved","Applied":"submitted","Acknowledged":"acknowledged","Interview":"interview","Rejected":"rejected","Offer":"offer","Failed":"failed","Withdrawn":"withdrawn"};
 const update={status:map[status]||"needs_review",submitted_at:status==="Applied"?new Date().toISOString():undefined,acknowledged_at:status==="Acknowledged"?new Date().toISOString():undefined,last_status_at:new Date().toISOString()};
 if(status==="Applied"&&submissionMethod)update.submission_method=submissionMethod;
 const {error}=await db.schema("applypilot").from("applications").update(update).eq("id",app.dbAppId);
 if(error)note("Could not sync status: "+error.message);
};
