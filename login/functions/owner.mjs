import { randomBytes } from "node:crypto";
import { getStore } from "@netlify/blobs";
export const config = { path: "/auth/:action" };

 const SERVICE="https://haleyjen-rixu-login.netlify.app",SITE="b19175e4-6389-4a02-9851-169c9fa969e5";
 const CLIENT="https://haleyjen.github.io",HOME=CLIENT+"/rixu/",ENDPOINT=SERVICE+"/auth/",CALLBACK=ENDPOINT+"callback";
 const USER=365438169,REPO=1520358181,API="https://api.github.com",GITHUB="https://github.com";
 const safe={"Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","X-Frame-Options":"DENY","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://github.com; frame-ancestors 'none'; base-uri 'none'","X-Robots-Tag":"noindex"};
 const cors={...safe,"Access-Control-Allow-Origin":CLIENT,"Access-Control-Allow-Methods":"POST, OPTIONS, GET","Access-Control-Allow-Headers":"Content-Type","Access-Control-Max-Age":"600","Vary":"Origin"};
 const random=()=>randomBytes(32).toString("base64url");
 const valid=v=>typeof v==="string"&&/^[a-zA-Z0-9_-]{43}$/.test(v);
 const credential=v=>typeof v==="string"&&/^[a-zA-Z0-9_.-]{20,1024}$/.test(v);
 const html=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
 const blob=()=>getStore({name:"rixu-oauth-prod-v1",consistency:"strong"});
 const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...cors,"Content-Type":"application/json; charset=utf-8"}});
 const cookie=(s="")=>"__Host-rixu_auth="+s+"; Path=/; Max-Age="+(s?1800:0)+"; Secure; HttpOnly; SameSite=Lax";
 const jump=(url,s="")=>new Response(null,{status:303,headers:{...safe,Location:url,"Set-Cookie":cookie(s)}});
 const fail=code=>jump(HOME+"#auth_error="+code);
 function page(title,content,flow="",status=200){
   const body=`<!doctype html><html lang="zh-CN"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>日序 · ${html(title)}</title><style>*{box-sizing:border-box}body{display:grid;place-items:center;margin:0;padding:22px;background:#f3f6fc;min-height:100dvh;color:#202b44;font:16px/1.65 -apple-system,system-ui,sans-serif}article{width:min(450px,100%);background:white;padding:32px;border-radius:20px;box-shadow:0 12px 36px #253e6811}header{color:#365fc2;font-weight:650;letter-spacing:2px}h1{margin:16px 0;font-size:23px}p{color:#586680}button,a{cursor:pointer;font:inherit;font-weight:550;display:block;text-align:center;text-decoration:none;border:0;border-radius:12px;background:#355fc2;color:white;width:100%;padding:11px 15px}form{margin:16px 0 0}footer a{margin-top:12px;color:#526581;background:white;font-size:14px}</style><article><header>日序</header><h1>${html(title)}</h1>${content}<footer><a href="${HOME}">返回日序</a></footer></article></html>`;
   return new Response(body,{status,headers:{...safe,"Content-Type":"text/html; charset=utf-8","Set-Cookie":cookie(flow)}})
 }
 function flowOf(req){
   const raw=(req.headers.get("cookie")||"").match(/(?:^|;\s*)__Host-rixu_auth=([\w.-]+)(?:;|$)/)?.[1]||"";
   const [step,state,challenge]=raw.split(".");
   return valid(state)&&valid(challenge)?{step,state,challenge}:null
 }
 function minimal(p){
   return p?.contents==="write"&&Object.entries(p).every(([k,level])=>k==="contents"||k==="metadata"||level==="none")
 }
 function correctApp(a){
   return a?.owner?.id===USER&&a.external_url?.replace(/\/$/,"")===HOME.slice(0,-1)&&minimal(a.permissions)&&Number.isSafeInteger(a.id)&&/^[\w-]+$/.test(a.slug||"")&&!!a.client_id&&!!a.client_secret
 }
 function correctRepo(v){
   return v?.id===REPO&&v.owner?.id===USER&&v.private===true&&v.visibility==="private"&&!v.archived&&v.full_name?.toLowerCase()==="haleyjen/rixu-data"&&v.default_branch==="main"
 }
 
 const opaque=v=>typeof v==="string"&&v.length>=20&&v.length<=8192&&/^[\x21-\x7e]+$/.test(v);
 const authProblem=(error,status=401)=>{
   console.info("rixu-auth-result:"+error);
   return json({error},status)
 };
 async function github(path,{token,body,oauth=false}={}){
   const headers={Accept:"application/json","User-Agent":"Rixu-account-login"};
   if(token)headers.Authorization="Bearer "+token;
   if(body)headers["Content-Type"]=oauth?"application/x-www-form-urlencoded":"application/json";
   const data=body?(oauth?new URLSearchParams(body).toString():JSON.stringify(body)):undefined;
   const res=await fetch((oauth?GITHUB:API)+path,{method:body?"POST":"GET",headers,body:data,redirect:"error",signal:AbortSignal.timeout(12000)});
   if(!res.ok){
     const phase=oauth?"grant":path==="/user"?"identity":path.startsWith("/user/installations?")?"installations":path.startsWith("/user/installations/")?"selection":path.startsWith("/repos/")?"dataRepo":"registration";
     console.info("rixu-auth-http:"+phase+":"+res.status);
     throw Object.assign(Error("GitHub request failed"),{code:res.status,phase})
   }
   return res.json()
 }

function setup(challenge){
   const state=random();
   const manifest={name:"Rixu-haleyjen-"+state.slice(0,6).replace(/[^a-z0-9]/gi,"x"),url:HOME,public:false,default_permissions:{contents:"write"},default_events:[],hook_attributes:{active:false,url:ENDPOINT+"disabled"},callback_urls:[CALLBACK],redirect_url:ENDPOINT+"register",setup_url:ENDPOINT+"installed",request_oauth_on_install:false,description:"为 haleyjen 登录日序及同步私人任务。安装时只选择 rixu-data。"};
   return page("首次连接 GitHub",`<p>只需设置一次。请使用 <b>haleyjen</b>，在下一页点 <b>Create GitHub App</b>。安装时选择 <b>Only select repositories</b>，只勾选 <b>rixu-data</b>。</p><p>以后直接用 GitHub 账号登录。</p><form action="${GITHUB}/settings/apps/new?state=${state}" method="post"><input type="hidden" name="manifest" value="${html(JSON.stringify(manifest))}"><button>前往 GitHub 确认</button></form>`,`register.${state}.${challenge}`)
 }
 function install(app,challenge){
   const state=random();
   return jump(GITHUB+"/apps/"+app.slug+"/installations/new?state="+state,`install.${state}.${challenge}`)
 }
 function authorize(app,challenge){
   const state=random();
   const qs=new URLSearchParams({client_id:app.client_id,login:"haleyjen",redirect_uri:CALLBACK,state,allow_signup:"false",scope:"offline_access",code_challenge_method:"S256",code_challenge:challenge});
   return jump(GITHUB+"/login/oauth/authorize?"+qs,`oauth.${state}.${challenge}`)
 }
 async function exchange(app,params,mode){
   
   const fresh=mode==="exchange";
   if(fresh&&(!valid(params.verifier)||!credential(params.code))||!fresh&&!opaque(params.refresh))return json({error:"invalid"},400);
   // Verify the GitHub App installation, including the full repository selection,
   // before delivering a session to the owner's browser.
   const body={client_id:app.client_id,client_secret:app.client_secret,...(fresh?{code:params.code,code_verifier:params.verifier,redirect_uri:CALLBACK}:{grant_type:"refresh_token",refresh_token:params.refresh})};
   const result=await github("/login/oauth/access_token",{body,oauth:true});
   if(result.error){
     const known={incorrect_client_credentials:"client",bad_verification_code:"badCode",redirect_uri_mismatch:"redirect",bad_refresh_token:"expired",invalid_grant:"badGrant",incorrect_code_verifier:"proof",code_verifier_mismatch:"proof",unverified_user_email:"email",invalid_scope:"scopeRequest",slow_down:"slow",rate_limit_exceeded:"slow"};
     return authProblem(Object.hasOwn(known,result.error)?known[result.error]:"provider")
   }
   if(!opaque(result.access_token))return authProblem("missingAccess",502);
   const rotating=result.expires_in!=null||result.refresh_token!=null;
   if(rotating&&(!opaque(result.refresh_token)||!Number.isFinite(Number(result.expires_in))||Number(result.expires_in)<=0))return authProblem("incomplete",502);
   const token=result.access_token;

const user=await github("/user",{token});
   if(user.id!==USER)return json({error:"owner"},403);
   const installs=await github("/user/installations?per_page=100",{token});
   const found=installs.installations?.find(i=>i.account?.id===USER&&i.app_id===app.id&&!i.suspended_at);
   if(!found)return json({error:"install"},403);
   
   const problem=detail=>{
     console.info("rixu-auth-scope:"+detail);
     return json({error:"scope",detail,installation:Number.isSafeInteger(found.id)?found.id:undefined},403)
   };
   if(!Number.isSafeInteger(found.id))return problem("id");
   if(found.repository_selection==="all")return problem("all");
   if(found.repository_selection!=="selected")return problem("selection");
   const selected=await github("/user/installations/"+found.id+"/repositories?per_page=2",{token});
   if(!Array.isArray(selected?.repositories)||!Number.isSafeInteger(selected.total_count)||selected.total_count<0)return problem("response");
   if(selected.total_count===0)return problem("empty");
   if(selected.total_count>1||selected.repositories.length>1)return problem("multiple");
   const only=selected.repositories[0];
   if(!only||!Number.isSafeInteger(only.id))return problem("response");
   if(only.id!==REPO)return problem(only.id===1520358126?"web":"other");
   if(!found.permissions||typeof found.permissions!=="object")return problem("unknown");
   if(found.permissions.contents!=="write")return problem("write");
   if(!minimal(found.permissions))return problem("additional");

const repo=await github("/repos/haleyjen/rixu-data",{token});
   if(!correctRepo(repo))return json({error:"private"},403);
   return json({access:token,refresh:rotating?result.refresh_token:null,expiresIn:rotating?Number(result.expires_in):null})
 }
 async function handle(req,context){
   const url=new URL(req.url),p=url.searchParams,route=url.pathname.replace(/\/$/,"").split("/").pop();
   if(url.origin!==SERVICE||context.site?.id!==SITE||context.deploy?.context!=="production")return new Response("Not found",{status:404,headers:safe});
   const external=["exchange","refresh"].includes(route);
   try{
     if(route==="status"&&req.method==="GET")return json({name:"rixu-owner",version:1});
     if(external){
       if(req.headers.get("origin")!==CLIENT)return new Response(null,{status:403,headers:safe});
       if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
       if(req.method!=="POST"||!req.headers.get("content-type")?.startsWith("application/json"))return json({error:"invalid"},400);
       if(Number(req.headers.get("content-length"))>10240)return json({error:"invalid"},413)
     }else if(req.method!=="GET"||!["start","register","installed","callback"].includes(route))return new Response("Not found",{status:404,headers:safe});
     const state=p.get("state"),code=p.get("code"),flow=flowOf(req);
     if(route==="callback"){
       if(!flow||flow.step!=="oauth"||flow.state!==state)return fail("state");
       if(!credential(code))return fail("cancel");
       return jump(HOME+"#login_code="+encodeURIComponent(code)+"&challenge="+flow.challenge)
     }
     if(route==="start"&&!valid(p.get("challenge")))return jump(HOME);
     const store=blob(),app=await store.get("application",{type:"json"});
     if(external){
       if(!app)return json({error:"setup"},409);
       const raw=await req.text();
       if(raw.length>10240)return json({error:"invalid"},413);
       let data;try{data=JSON.parse(raw)}catch{return json({error:"invalid"},400)}
       if(!data)return json({error:"invalid"},400);
       return await exchange(app,data,route)
     }
     if(route==="start"){
       const challenge=p.get("challenge");
       if(!app)return setup(challenge);
       if(p.get("install")==="1")return install(app,challenge);
       return authorize(app,challenge)
     }
     if(route==="register"){
       if(!flow||flow.step!=="register"||flow.state!==state||!credential(code))return fail("state");
       if(app)return authorize(app,flow.challenge);
       const created=await github("/app-manifests/"+encodeURIComponent(code)+"/conversions",{body:{}});
       if(!correctApp(created))return fail("owner");
       const record={id:created.id,client_id:created.client_id,client_secret:created.client_secret,slug:created.slug};
       const result=await store.setJSON("application",record,{onlyIfNew:true});
       if(!result.modified)return fail("restart");
       return install(record,flow.challenge)
     }
     if(route==="installed"){
       if(!flow||flow.step!=="install"||state&&state!==flow.state||!app)return fail("restart");
       return authorize(app,flow.challenge)
     }
     return fail("restart")
   }catch(e){
     if(external){
       if(e.code===401)return authProblem(e.phase==="grant"?"client":"tokenRejected");
       if(e.code===429)return authProblem("slow",429);
       if(e.code===403||e.code===404)return authProblem(e.phase==="dataRepo"?"private":"metadata",403);
       return authProblem("network",502)
     }
     return fail("network")
   }
 }

export default handle;
