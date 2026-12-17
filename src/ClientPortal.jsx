import { useState, useEffect, useCallback } from "react";

const API = "https://eastlakemail.com/wp-json/eastlake/v1";

// Rewrite private R2 S3 URLs → public R2.dev URLs so scans load
const R2_PRIVATE = 'https://a8b5821d57c377017a1915d8dc8d2092.r2.cloudflarestorage.com/eastlake-mailbox/';
const R2_PUBLIC  = 'https://pub-21228963971f4ec18abebc2520b9032b.r2.dev/';
const r2Url = (url) => url ? url.replace(R2_PRIVATE, R2_PUBLIC) : url;

function useAuth() {
  const [token, setToken] = useState(() => localStorage.getItem("em_token"));
  const [user, setUser]   = useState(null);
  const [loading, setLoading] = useState(true);

  const login = async (username, password) => {
    const res = await fetch("https://eastlakemail.com/wp-json/jwt-auth/v1/token", {
      method:"POST", headers:{"Content-Type":"application/json"},
      body: JSON.stringify({username, password}),
    });
    const data = await res.json();
    if (data.token) { localStorage.setItem("em_token", data.token); setToken(data.token); return true; }
    return false;
  };

  const logout = () => { localStorage.removeItem("em_token"); setToken(null); setUser(null); };

  const apiFetch = useCallback(async (path, options={}) => {
    const res = await fetch(API+path, {
      ...options,
      headers: {"Content-Type":"application/json", Authorization:`Bearer ${token}`, ...(options.headers||{})},
    });
    if (!res.ok) throw new Error(await res.text());
    return res.json();
  }, [token]);

  useEffect(() => {
    if (!token) { setLoading(false); return; }
    apiFetch("/auth/me").then(d => setUser(d)).catch(logout).finally(()=>setLoading(false));
  }, [token]);

  return { token, user, login, logout, apiFetch, loading };
}

function LoginScreen({ onLogin }) {
  const [u,setU]=useState(""); const [p,setP]=useState("");
  const [err,setErr]=useState(""); const [busy,setBusy]=useState(false);
  const submit = async () => {
    setBusy(true); setErr("");
    const ok = await onLogin(u,p);
    if (!ok) { setErr("Invalid username or password"); setBusy(false); }
  };
  return (
    <div style={{minHeight:"100vh",display:"flex",alignItems:"center",justifyContent:"center",background:"linear-gradient(135deg,#e8f4fd 0%,#f0f4f8 100%)"}}>
      <div style={{background:"#fff",borderRadius:16,padding:40,width:380,boxShadow:"0 8px 32px rgba(0,0,0,0.12)"}}>
        <img src="https://eastlakemail.com/wp-content/uploads/Eastlake-MailboxCoworking-LO-FF-1.jpg" alt="logo" style={{width:"100%",marginBottom:24,borderRadius:8}}/>
        <h2 style={{margin:"0 0 6px",fontSize:22,color:"#1a202c",fontWeight:700}}>Client Portal</h2>
        <p style={{margin:"0 0 24px",color:"#718096",fontSize:14}}>Sign in to manage your mailbox</p>
        <label style={labelStyle}>Username or Email</label>
        <input value={u} onChange={e=>setU(e.target.value)} style={inputStyle} onKeyDown={e=>e.key==="Enter"&&submit()}/>
        <label style={{...labelStyle,marginTop:12}}>Password</label>
        <input value={p} onChange={e=>setP(e.target.value)} type="password" style={inputStyle} onKeyDown={e=>e.key==="Enter"&&submit()}/>
        {err && <p style={{color:"#e53e3e",fontSize:13,marginTop:8}}>{err}</p>}
        <button onClick={submit} disabled={busy} style={{...btnStyle,width:"100%",marginTop:20,padding:12}}>{busy?"Signing in...":"Sign In"}</button>
        <p style={{textAlign:"center",marginTop:16,fontSize:13,color:"#718096"}}>
          Need a mailbox? <a href="https://eastlakemail.com/mailbox-signup/" style={{color:"#4299e1"}}>Sign up here</a>
        </p>
      </div>
    </div>
  );
}

const NAV = [
  {id:"dashboard",label:"Dashboard",icon:"🏠"},
  {id:"mail",     label:"My Mail",  icon:"📬"},
  {id:"requests", label:"Task History", icon:"📋"},
  {id:"usage",    label:"Usage",    icon:"📊"},
  {id:"messages", label:"Messages", icon:"💬"},
  {id:"payments",label:"Billing",icon:"💳"},
  {id:"documents", label:"Documents", icon:"📎"},
  {id:"profile",  label:"Profile",  icon:"👤"},
];

function useIsMobile() {
  const [m, setM] = useState(typeof window !== "undefined" && window.innerWidth <= 640);
  useEffect(() => {
    const h = () => setM(window.innerWidth <= 640);
    window.addEventListener("resize", h);
    return () => window.removeEventListener("resize", h);
  }, []);
  return m;
}
function ClientPortal() {
  const { user, login, logout, apiFetch, loading } = useAuth();
  const isMobile = useIsMobile();
  const [tab, setTab]   = useState("dashboard");
  const [stats, setStats] = useState(null);

  useEffect(()=>{
    if (!user) return;
    apiFetch("/client/stats").then(setStats).catch(()=>{});
  },[user]);

  if (loading) return <div style={{display:"flex",alignItems:"center",justifyContent:"center",height:"100vh",color:"#718096"}}>Loading...</div>;
  if (!user)   return <LoginScreen onLogin={login}/>;

  const client = user.client;

  return (
    <div style={{display:"flex",fontFamily:"'Inter',system-ui,sans-serif",minHeight:"100vh",background:"#f0f4f8",flexDirection:isMobile?"column":"row"}}>
      {/* Sidebar */}
      <div style={{width:isMobile?"100%":220,background:"#1a202c",minHeight:isMobile?"auto":"100vh",display:"flex",flexDirection:"column",flexShrink:0}}>
        <div style={{padding:"20px 16px",borderBottom:"1px solid #2d3748"}}>
          <div style={{color:"#fff",fontWeight:700,fontSize:15}}>Eastlake Mailbox</div>
          <div style={{color:"#68d391",fontSize:12,marginTop:2}}>
            {client?.mailbox_number ? `Mailbox #${client.mailbox_number}` : "Mailbox pending assignment"}
          </div>
        </div>
        <nav style={{flex:1,padding:"12px 0"}}>
          {NAV.map(n=>(
            <button key={n.id} onClick={()=>setTab(n.id)} style={{
              display:"block",width:"100%",textAlign:"left",padding:"10px 20px",
              background:tab===n.id?"#2d3748":"transparent",
              color:tab===n.id?"#fff":"#a0aec0",border:"none",cursor:"pointer",fontSize:14,
            }}>
              {n.icon} {n.label}
              {n.id==="messages" && user.unread_messages>0 && <span style={{marginLeft:6,background:"#e53e3e",color:"#fff",borderRadius:10,fontSize:11,padding:"1px 6px"}}>{user.unread_messages}</span>}
              {n.id==="mail" && stats?.new_mail>0 && <span style={{marginLeft:6,background:"#4299e1",color:"#fff",borderRadius:10,fontSize:11,padding:"1px 6px"}}>{stats.new_mail}</span>}
            </button>
          ))}
        </nav>
        <div style={{padding:16}}>
          <div style={{color:"#718096",fontSize:12,marginBottom:8}}>{user.name}</div>
          <button onClick={logout} style={{width:"100%",padding:"8px",background:"#e53e3e",color:"#fff",border:"none",borderRadius:6,cursor:"pointer",fontSize:13}}>Sign Out</button>
        </div>
      </div>
      {/* Main */}
      <main style={{flex:1,padding:isMobile?16:28,overflowY:isMobile?"visible":"auto"}}>
        {tab==="dashboard" && <ClientDashboard stats={stats} client={client} user={user} onTab={setTab}/>}
        {tab==="mail"      && <MailInbox apiFetch={apiFetch}/>}
        {tab==="requests"  && <RequestsView apiFetch={apiFetch}/>}
        {tab==="usage"     && <UsageView apiFetch={apiFetch}/>}
        {tab==="messages"  && <MessagesView apiFetch={apiFetch} clientId={client?.id}/>}
        {tab==="payments" && <PaymentsView apiFetch={apiFetch}/>}
          {tab==="documents" && <DocumentsView apiFetch={apiFetch}/>}
        {tab==="profile"   && <ProfileView apiFetch={apiFetch} user={user}/>}
      </main>
    </div>
  );
}

function ClientDashboard({ stats, client, user, onTab }) {
  const cards = [
    {label:"New Mail",        value:stats?.new_mail||0,    color:"#4299e1", tab:"mail"},
    {label:"Total Mail",      value:stats?.total_mail||0,  color:"#48bb78", tab:"mail"},
    {label:"Pending Requests",value:stats?.pending_req||0, color:"#ed8936", tab:"requests"},
    {label:"Unread Messages", value:stats?.unread_msg||0,  color:"#9f7aea", tab:"messages"},
  ];
  return (
    <div>
      <h2 style={h2Style}>Welcome back, {user.name.split(" ")[0]}!</h2>
      {!client?.mailbox_number && (
        <div style={{background:"#fffbeb",border:"1px solid #f6e05e",borderRadius:10,padding:16,marginBottom:20,fontSize:14,color:"#744210"}}>
          ⏳ Your mailbox number is being assigned. You'll receive an email notification within 24 hours.
        </div>
      )}
      <div style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:16,marginBottom:24}}>
        {cards.map(c=>(
          <button key={c.label} onClick={()=>onTab(c.tab)} style={{background:"#fff",borderRadius:10,padding:24,boxShadow:"0 1px 4px rgba(0,0,0,0.08)",textAlign:"left",cursor:"pointer",border:"none",borderLeft:`4px solid ${c.color}`}}>
            <div style={{fontSize:32,fontWeight:700,color:c.color}}>{c.value}</div>
            <div style={{fontSize:13,color:"#718096",marginTop:4}}>{c.label}</div>
          </button>
        ))}
      </div>
      {client?.mailbox_number && (
        <div style={{background:"#fff",borderRadius:10,padding:20,boxShadow:"0 1px 4px rgba(0,0,0,0.08)"}}>
          <h3 style={{margin:"0 0 12px",fontSize:15,color:"#1a202c"}}>Your Mailing Address</h3>
          <div style={{fontFamily:"monospace",fontSize:14,color:"#2d3748",lineHeight:1.8}}>
            {user.name}<br/>
            2226 Eastlake Ave E, #{client.mailbox_number}<br/>
            Seattle, WA 98102
          </div>
        </div>
      )}
    </div>
  );
}

function MailInbox({ apiFetch }) {
  const [items, setItems] = useState([]);
  const [selected, setSelected] = useState(null);
  const [showRequest, setShowRequest] = useState(false);
  const [reqType, setReqType] = useState("Scan");
  const [reqData, setReqData] = useState({shipping_address:"",shipping_method:"Priority Mail",notes:""});
  const [msg, setMsg] = useState("");

  useEffect(()=>{ apiFetch("/mail-items").then(setItems).catch(()=>{}); },[]);

  const openItem = async (item) => {
    setSelected(item); setShowRequest(false); setMsg("");
    if (item.status==="New") {
      await apiFetch(`/mail-items/${item.id}`).catch(()=>{});
      setItems(prev=>prev.map(i=>i.id===item.id?{...i,status:"Opened"}:i));
    }
  };

  const submitRequest = async () => {
    try {
      await apiFetch("/requests", { method:"POST", body:JSON.stringify({
        mail_item_id: selected.id,
        request_type: reqType,
        ...reqData,
      })});
      setMsg("✅ Request submitted!");
      setShowRequest(false);
      // Scan is not a terminal action — keep the item viewable/actionable
      const terminal = ["Forward","Shred","Pickup","Discard","Check Deposit"].includes(reqType);
      setItems(prev=>prev.map(i=>i.id===selected.id?{...i,status:terminal?reqType:i.status}:i));
    } catch(e) { setMsg("Error: "+e.message); }
  };

  const [scanBlob, setScanBlob] = useState(null);
  useEffect(() => {
    setScanBlob(null);
    if (!selected || !selected.scan_url) return;
    let objUrl = null, cancelled = false;
    const tk = localStorage.getItem("em_token");
    fetch(API + "/me/scan/" + selected.id, { headers: { Authorization: "Bearer " + tk } })
      .then(r => r.ok ? r.blob() : Promise.reject())
      .then(b => { if (!cancelled) { objUrl = URL.createObjectURL(b); setScanBlob(objUrl); } })
      .catch(() => {});
    return () => { cancelled = true; if (objUrl) URL.revokeObjectURL(objUrl); };
  }, [selected && selected.id]);
  const scanUrl = selected && selected.scan_url ? r2Url(selected.scan_url) : null;
  const isPdf = scanUrl && /\.pdf($|\?)/i.test(scanUrl);
  const viewUrl = scanBlob || scanUrl;

  return (
    <div style={{display:"flex",gap:16,height:"calc(100vh - 120px)"}}>
      <div style={{width:300,background:"#fff",borderRadius:10,boxShadow:"0 1px 4px rgba(0,0,0,0.08)",overflow:"auto",flexShrink:0}}>
        <div style={{padding:"14px 16px",borderBottom:"1px solid #edf2f7",fontWeight:600,fontSize:14}}>📬 Mail Inbox</div>
        {items.length===0 && <div style={{padding:32,textAlign:"center",color:"#718096",fontSize:13}}>No mail items yet</div>}
        {items.map(item=>(
          <button key={item.id} onClick={()=>openItem(item)} style={{
            display:"block",width:"100%",textAlign:"left",padding:"12px 16px",
            background:selected?.id===item.id?"#ebf8ff":"transparent",
            border:"none",borderTop:"1px solid #edf2f7",cursor:"pointer",
          }}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
              <div style={{fontFamily:"monospace",fontSize:11,color:"#4299e1",fontWeight:600}}>{item.item_id}</div>
              {item.status==="New" && <span style={{background:"#4299e1",color:"#fff",borderRadius:8,fontSize:10,padding:"2px 6px"}}>NEW</span>}
            </div>
            <div style={{fontWeight:item.status==="New"?600:400,fontSize:13,color:"#1a202c",marginTop:3}}>{item.mail_type}</div>
            <div style={{fontSize:12,color:"#718096",marginTop:2}}>{item.sender||"Unknown sender"}</div>
            <div style={{fontSize:11,color:"#a0aec0",marginTop:2}}>{item.created_at?.slice(0,10)}</div>
          </button>
        ))}
      </div>
      <div style={{flex:1,background:"#fff",borderRadius:10,boxShadow:"0 1px 4px rgba(0,0,0,0.08)",display:"flex",flexDirection:"column"}}>
        {!selected ? (
          <div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",color:"#718096",fontSize:14}}>Select a mail item to view details</div>
        ) : (
          <div style={{padding:24,overflowY:"auto"}}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:20}}>
              <div>
                <div style={{fontFamily:"monospace",fontSize:13,color:"#4299e1",fontWeight:700}}>{selected.item_id}</div>
                <h2 style={{margin:"4px 0",fontSize:20,color:"#1a202c"}}>{selected.mail_type}</h2>
                <StatusBadge s={selected.status}/>
              </div>
              <div style={{fontSize:12,color:"#718096"}}>{selected.created_at?.slice(0,10)}</div>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:16,marginBottom:20}}>
              <InfoRow label="Sender"   value={selected.sender||"—"}/>
              <InfoRow label="Type"     value={selected.mail_type}/>
              <InfoRow label="Tag"      value={selected.tag}/>
              <InfoRow label="Folder"   value={selected.folder}/>
            </div>
            {selected.notes && <div style={{background:"#f7fafc",borderRadius:8,padding:12,fontSize:13,color:"#4a5568",marginBottom:16}}><strong>Notes:</strong> {selected.notes}</div>}
            {selected.scan_url && (
              <div style={{marginBottom:20}}>
                <div style={{fontSize:12,fontWeight:600,color:"#718096",marginBottom:8}}>SCAN</div>
                {isPdf
                  ? <object data={viewUrl} type="application/pdf" style={{width:"100%",height:460,border:"1px solid #e2e8f0",borderRadius:8}}><div style={{padding:24,textAlign:"center",color:"#718096",fontSize:13}}>Your scan is ready — use the View / Download button below to open it.</div></object>
                  : <img src={scanUrl} alt="scan" style={{maxWidth:"100%",borderRadius:8,border:"1px solid #e2e8f0"}} onError={e=>{e.target.style.display="none";}}/>}
                <a href={scanUrl} target="_blank" rel="noreferrer" style={{display:"inline-block",marginTop:10,padding:"10px 18px",background:"#4299e1",color:"#fff",borderRadius:6,fontSize:14,fontWeight:600,textDecoration:"none"}}>📄 View / Download Scan</a>
              </div>
            )}
            {!showRequest && !["Forward","Shred","Pickup","Discard","Check Deposit"].includes(selected.status) && (
              <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
                {["Scan","Forward","Pickup","Shred","Discard","Check Deposit"].map(t=>(
                  <button key={t} onClick={()=>{setReqType(t);setShowRequest(true);setMsg("");}} style={{...btnStyle,background:t==="Shred"?"#e53e3e":t==="Pickup"?"#ed8936":t==="Scan"?"#38b2ac":t==="Discard"?"#718096":t==="Check Deposit"?"#48bb78":"#4299e1"}}>{t}</button>
                ))}
              </div>
            )}
            {showRequest && (
              <div style={{background:"#f7fafc",borderRadius:10,padding:20,marginTop:16}}>
                <h3 style={{margin:"0 0 16px",fontSize:15}}>Request: {reqType}</h3>
                {reqType==="Scan" && (
                  <p style={{fontSize:12,color:"#718096",margin:"0 0 12px"}}>We'll scan this item and post it here. First 5 pages each month are free; additional pages are $0.75 each.</p>
                )}
                {reqType==="Check Deposit" && (
                  <p style={{fontSize:12,color:"#718096",margin:"0 0 12px"}}>We'll deposit this check to the account on file. Add any account details or instructions in the notes below.</p>
                )}
                {reqType==="Discard" && (
                  <p style={{fontSize:12,color:"#718096",margin:"0 0 12px"}}>We'll recycle/discard this item (no secure shredding). Choose Shred instead for confidential documents.</p>
                )}
                {reqType==="Forward" && (
                  <>
                    <label style={labelStyle}>Shipping Address</label>
                    <textarea value={reqData.shipping_address} onChange={e=>setReqData({...reqData,shipping_address:e.target.value})} style={{...inputStyle,height:80,resize:"vertical"}} placeholder="Full shipping address"/>
                    <label style={{...labelStyle,marginTop:12}}>Shipping Method</label>
                    <select value={reqData.shipping_method} onChange={e=>setReqData({...reqData,shipping_method:e.target.value})} style={selectStyle}>
                      {["Priority Mail","First Class","Priority Mail Express","Media Mail"].map(m=><option key={m}>{m}</option>)}
                    </select>
                  </>
                )}
                <label style={{...labelStyle,marginTop:12}}>Notes (optional)</label>
                <input value={reqData.notes} onChange={e=>setReqData({...reqData,notes:e.target.value})} style={inputStyle} placeholder="Any special instructions"/>
                {msg && <p style={{color:msg.startsWith("✅")?"#48bb78":"#e53e3e",fontSize:13,marginTop:8}}>{msg}</p>}
                <div style={{display:"flex",gap:10,marginTop:16}}>
                  <button onClick={submitRequest} style={btnStyle}>Submit Request</button>
                  <button onClick={()=>setShowRequest(false)} style={btnOutline}>Cancel</button>
                </div>
              </div>
            )}
            {msg && !showRequest && <p style={{color:"#48bb78",fontSize:13,marginTop:12}}>{msg}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

function RequestsView({ apiFetch }) {
  const [items, setItems] = useState([]);
  useEffect(()=>{ apiFetch("/requests").then(setItems).catch(()=>{}); },[]);
  return (
    <div>
      <h2 style={h2Style}>Task History</h2>
      {items.length===0 && <div style={{textAlign:"center",padding:48,color:"#718096",background:"#fff",borderRadius:10}}>No activity yet</div>}
      <div style={{display:"flex",flexDirection:"column",gap:12}}>
        {items.map(r=>(
          <div key={r.id} style={{background:"#fff",borderRadius:10,padding:18,boxShadow:"0 1px 4px rgba(0,0,0,0.08)",display:"flex",gap:14,alignItems:"flex-start"}}>
            {(()=>{const c={Scan:"#38b2ac",Forward:"#4299e1",Pickup:"#ed8936",Shred:"#e53e3e",Discard:"#718096","Check Deposit":"#48bb78"}[r.request_type]||"#a0aec0";return <div style={{width:11,height:11,borderRadius:"50%",marginTop:6,flexShrink:0,background:c}}/>;})()}
            <div style={{flex:1}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
                <span style={{fontWeight:600,color:"#1a202c"}}>{r.request_type}</span>
                <StatusBadge s={r.status}/>
              </div>
              <div style={{fontSize:13,color:"#718096",marginTop:4}}>Mail item <span style={{fontFamily:"monospace",color:"#4299e1"}}>{r.item_id||r.mail_item_id}</span></div>
              {r.shipping_address && <div style={{fontSize:12,color:"#718096",marginTop:2}}>To: {r.shipping_address}</div>}
              {r.staff_notes && <div style={{fontSize:12,color:"#718096",marginTop:2}}>Note: {r.staff_notes}</div>}
              <div style={{fontSize:12,color:"#a0aec0",marginTop:6}}>Requested {r.created_at?.slice(0,10)}{(r.status==="Completed"||r.status==="Approved")&&r.updated_at&&r.updated_at.slice(0,10)!==(r.created_at||"").slice(0,10)?" · Completed "+r.updated_at.slice(0,10):""}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function UsageView({ apiFetch }) {
  const now = new Date();
  const [month, setMonth] = useState(`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`);
  const [u, setU] = useState(null);
  const [err, setErr] = useState("");
  useEffect(()=>{ setU(null); setErr(""); apiFetch(`/me/usage?month=${month}`).then(setU).catch(e=>setErr(e.message||String(e))); },[month]);
  const money = n => `$${Number(n||0).toFixed(2)}`;
  return (
    <div>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20}}>
        <h2 style={{...h2Style,margin:0}}>Usage & Billing</h2>
        <input type="month" value={month} onChange={e=>setMonth(e.target.value)} style={{...inputStyle,width:170}}/>
      </div>
      {err && <div style={{background:"#fff5f5",color:"#c53030",padding:12,borderRadius:8,fontSize:13}}>Couldn't load usage right now. Please try again shortly.</div>}
      {!u && !err && <div style={{color:"#718096"}}>Loading...</div>}
      {u && (
        <>
          {u.trial && <div style={{background:"#f0fff4",border:"1px solid #9ae6b4",color:"#276749",borderRadius:10,padding:"12px 16px",marginBottom:16,fontSize:14}}>🎉 Free trial — no charges through September 30, 2026.</div>}
          <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:16,marginBottom:20}}>
            {[
              {label:"Scan pages",value:u.scan_pages,sub:`${u.scan_free} free per month`},
              {label:"Forwarding",value:u.forward_count,sub:"$2 each + postage"},
              {label:"Shred",value:u.shred_count,sub:"$1 each"},
            ].map(c=>(
              <div key={c.label} style={{background:"#fff",borderRadius:10,padding:20,boxShadow:"0 1px 4px rgba(0,0,0,0.08)"}}>
                <div style={{fontSize:30,fontWeight:700,color:"#1a202c"}}>{c.value}</div>
                <div style={{fontSize:13,color:"#718096",marginTop:2}}>{c.label}</div>
                <div style={{fontSize:11,color:"#a0aec0",marginTop:4}}>{c.sub}</div>
              </div>
            ))}
          </div>
          <div style={{background:"#fff",borderRadius:10,padding:20,boxShadow:"0 1px 4px rgba(0,0,0,0.08)",maxWidth:440}}>
            <h3 style={{margin:"0 0 12px",fontSize:15}}>This month's charges</h3>
            {[
              {label:`Scans (${u.scan_billable} billable pages × $0.75)`, val:u.charges.scan},
              {label:`Forwarding (${u.forward_count} × $2)`,             val:u.charges.forward},
              {label:`Shred (${u.shred_count} × $1)`,                    val:u.charges.shred},
            ].map(r=>(
              <div key={r.label} style={{display:"flex",justifyContent:"space-between",fontSize:13,padding:"6px 0",color:"#4a5568"}}>
                <span>{r.label}</span><span>{money(r.val)}</span>
              </div>
            ))}
            <div style={{display:"flex",justifyContent:"space-between",borderTop:"1px solid #edf2f7",marginTop:8,paddingTop:10,fontWeight:700,fontSize:15}}>
              <span>Total</span><span>{u.trial?"$0.00 (trial)":money(u.charges.total)}</span>
            </div>
            <p style={{fontSize:11,color:"#a0aec0",marginTop:10}}>{u.note}</p>
          </div>
        </>
      )}
    </div>
  );
}

function MessagesView({ apiFetch, clientId }) {
  const [messages, setMessages] = useState([]);
  const [newMsg, setNewMsg]     = useState("");
  const [sending, setSending]   = useState(false);

  const load = () => apiFetch("/messages").then(setMessages).catch(()=>{});
  useEffect(()=>{ load(); apiFetch("/messages/read",{method:"POST"}).catch(()=>{}); },[]);

  const send = async () => {
    if (!newMsg.trim()) return;
    setSending(true);
    const text = newMsg;
    await apiFetch("/messages",{method:"POST",body:JSON.stringify({message:text})});
    apiFetch("/me/notify-message",{method:"POST",body:JSON.stringify({message:text})}).catch(()=>{});
    setNewMsg(""); load(); setSending(false);
  };

  return (
    <div style={{display:"flex",flexDirection:"column",height:"calc(100vh - 120px)",background:"#fff",borderRadius:10,boxShadow:"0 1px 4px rgba(0,0,0,0.08)"}}>
      <div style={{padding:"14px 20px",borderBottom:"1px solid #edf2f7",fontWeight:600,fontSize:14}}>💬 Messages with Eastlake Mailbox</div>
      <div style={{flex:1,overflowY:"auto",padding:16,display:"flex",flexDirection:"column",gap:10}}>
        {messages.length===0 && <div style={{textAlign:"center",color:"#718096",marginTop:40,fontSize:14}}>No messages yet. Say hello!</div>}
        {messages.map(m=>(
          <div key={m.id} style={{display:"flex",justifyContent:m.sender_type==="client"?"flex-end":"flex-start"}}>
            <div style={{maxWidth:"70%",padding:"10px 14px",borderRadius:12,
              background:m.sender_type==="client"?"#4299e1":"#f7fafc",
              color:m.sender_type==="client"?"#fff":"#1a202c",fontSize:13}}>
              {m.sender_type==="admin" && <div style={{fontSize:11,fontWeight:600,marginBottom:4,opacity:0.7}}>Eastlake Mailbox</div>}
              {m.message}
              <div style={{fontSize:10,opacity:0.6,marginTop:4}}>{m.created_at?.slice(0,16)}</div>
            </div>
          </div>
        ))}
      </div>
      <div style={{padding:16,borderTop:"1px solid #edf2f7",display:"flex",gap:10}}>
        <input value={newMsg} onChange={e=>setNewMsg(e.target.value)} onKeyDown={e=>e.key==="Enter"&&send()} placeholder="Type a message..." style={{...inputStyle,flex:1}}/>
        <button onClick={send} disabled={sending} style={btnStyle}>Send</button>
      </div>
    </div>
  );
}

function DocumentsView({ apiFetch }) {
  const [docs, setDocs] = useState([]);
  const [file, setFile] = useState(null);
  const [desc, setDesc] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const load = async () => { try { const d = await apiFetch("/me/documents"); setDocs(Array.isArray(d)?d:[]); } catch(e){} };
  useEffect(()=>{ load(); }, []);
  const upload = async () => {
    if(!file){ setMsg("Please choose a file first."); return; }
    setBusy(true); setMsg("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      if(desc) fd.append("description", desc);
      const res = await fetch(API + "/me/documents", { method:"POST", headers:{ Authorization: "Bearer " + localStorage.getItem("em_token") }, body: fd });
      if(!res.ok){ const t = await res.json().catch(()=>({})); throw new Error(t.message || "Upload failed"); }
      setMsg("Uploaded! We've received your document.");
      setFile(null); setDesc("");
      const fi = document.getElementById("elm-doc-file"); if(fi) fi.value="";
      load();
    } catch(e){ setMsg("Error: " + e.message); }
    setBusy(false);
  };
  return (
    <div style={{maxWidth:640}}>
      <h2 style={{fontSize:22,fontWeight:700,marginBottom:6}}>Documents</h2>
      <p style={{color:"#718096",fontSize:14,marginBottom:18}}>Securely upload your USPS Form 1583, ID, or other documents. Only you and Eastlake staff can see them.</p>
      <div style={{background:"#fff",border:"1px solid #e2e8f0",borderRadius:12,padding:20,marginBottom:22}}>
        <div style={{fontWeight:700,marginBottom:12}}>Upload a Document</div>
        <input id="elm-doc-file" type="file" accept=".pdf,image/jpeg,image/png,image/gif,image/webp" onChange={e=>setFile(e.target.files[0])} style={{display:"block",marginBottom:12,fontSize:14}}/>
        <input value={desc} onChange={e=>setDesc(e.target.value)} placeholder="Description (e.g. Notarized Form 1583)" style={{width:"100%",padding:"9px 11px",border:"1px solid #cbd5e0",borderRadius:8,fontSize:14,boxSizing:"border-box",marginBottom:12}}/>
        <button onClick={upload} disabled={busy||!file} style={{background:(busy||!file)?"#a0aec0":"#2563eb",color:"#fff",border:"none",borderRadius:8,padding:"10px 18px",fontWeight:700,cursor:(busy||!file)?"default":"pointer"}}>{busy?"Uploading...":"Upload"}</button>
        {msg && <div style={{marginTop:12,fontSize:14,color:"#2d3748"}}>{msg}</div>}
        <div style={{marginTop:10,fontSize:12,color:"#a0aec0"}}>PDF or image, up to 15 MB. Sent over a secure (HTTPS) connection.</div>
      </div>
      <div style={{background:"#fff",border:"1px solid #e2e8f0",borderRadius:12,overflow:"hidden"}}>
        <div style={{padding:"12px 16px",borderBottom:"1px solid #edf2f7",fontWeight:700}}>Your Uploads</div>
        {docs.length===0 && <div style={{padding:16,color:"#718096",fontSize:14}}>No documents uploaded yet.</div>}
        {docs.map(d=>(
          <div key={d.id} style={{display:"flex",alignItems:"center",padding:"10px 16px",borderBottom:"1px solid #f1f5f9"}}>
            <span style={{fontSize:24,marginRight:12}}>{d.file_type==="pdf"?"📄":"🖼️"}</span>
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontWeight:600,fontSize:14,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{d.description||d.original_filename}</div>
              <div style={{fontSize:12,color:"#718096"}}>{(d.created_at||"").slice(0,10)}{d.file_size?(" · "+(d.file_size/1024).toFixed(0)+" KB"):""}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PaymentsView({ apiFetch }) {
  const [rows, setRows] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [links, setLinks] = useState(null);
  useEffect(()=>{ apiFetch("/me/payments").then(d=>{setRows(Array.isArray(d)?d:[]);setLoaded(true);}).catch(()=>setLoaded(true)); },[]);
  useEffect(()=>{ apiFetch("/me/billing-links").then(setLinks).catch(()=>{}); },[]);
  const total = rows.reduce((a,r)=>a+parseFloat(r.amount||0),0);
  return (
    <div>
      <h2 style={h2Style}>Billing & Payments</h2>
      {links && ((links.options && links.options.length) || links.portal_url)
        ? <div style={{display:"flex",gap:12,marginBottom:20,flexWrap:"wrap"}}>{(links.options||[]).map(o=><a key={o.label} href={o.url} target="_blank" rel="noreferrer" style={{background:"#635bff",color:"#fff",padding:"12px 20px",borderRadius:8,fontWeight:600,fontSize:14,textDecoration:"none"}}>Subscribe — {o.label}</a>)}{links.portal_url && <a href={links.portal_url} target="_blank" rel="noreferrer" style={{background:"#fff",color:"#4a5568",border:"1px solid #e2e8f0",padding:"12px 20px",borderRadius:8,fontWeight:600,fontSize:14,textDecoration:"none"}}>Manage Billing</a>}</div>
        : <div style={{background:"#ebf8ff",border:"1px solid #bee3f8",borderRadius:10,padding:16,marginBottom:20,fontSize:13,color:"#2c5282"}}>Your payments appear here automatically. To pay, use the invoice or link we send you — online payment is being set up.</div>}
      <div style={{background:"#fff",borderRadius:10,boxShadow:"0 1px 4px rgba(0,0,0,0.08)",overflow:"hidden"}}>
        <div style={{padding:"14px 18px",borderBottom:"1px solid #edf2f7",fontWeight:600,fontSize:14,display:"flex",justifyContent:"space-between"}}>
          <span>Payment History</span>
          <span style={{color:"#48bb78"}}>Total paid: ${total.toFixed(2)}</span>
        </div>
        {!loaded && <div style={{padding:24,color:"#718096",fontSize:13}}>Loading...</div>}
        {loaded && rows.length===0 && <div style={{padding:32,textAlign:"center",color:"#718096",fontSize:13}}>No payments yet</div>}
        {rows.map(r=>(
          <div key={r.id} style={{padding:"12px 18px",borderTop:"1px solid #edf2f7",display:"flex",justifyContent:"space-between",alignItems:"center"}}>
            <div>
              <div style={{fontWeight:600,color:"#1a202c",fontSize:14}}>${parseFloat(r.amount||0).toFixed(2)} <span style={{fontWeight:400,color:"#718096",fontSize:12}}>· {r.method}</span></div>
              {r.note && <div style={{fontSize:12,color:"#718096",marginTop:2}}>{r.note}</div>}
            </div>
            <div style={{textAlign:"right"}}>
              <div style={{fontSize:12,color:"#718096"}}>{(r.paid_at||r.created_at||"").slice(0,10)}</div>
              <span style={{padding:"2px 8px",borderRadius:10,fontSize:11,fontWeight:600,background:"#48bb7822",color:"#48bb78"}}>{r.status||"Paid"}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
function ChangePassword({ apiFetch }) {
  const [cur, setCur] = useState("");
  const [nw, setNw] = useState("");
  const [cf, setCf] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setMsg("");
    if (nw.length < 8) return setMsg("New password must be at least 8 characters.");
    if (nw !== cf) return setMsg("New passwords do not match.");
    setBusy(true);
    try {
      await apiFetch("/me/password", { method:"POST", body:JSON.stringify({current_password:cur, new_password:nw}) });
      setMsg("✅ Password changed! Use your new password next time you log in.");
      setCur(""); setNw(""); setCf("");
    } catch(e) {
      let m = "Could not change password.";
      try { const j = JSON.parse(e.message); if (j.message) m = j.message; } catch(_) {}
      setMsg(m);
    }
    setBusy(false);
  };
  return (
    <div>
      <h3 style={{margin:"0 0 12px",fontSize:15,color:"#1a202c"}}>Change Password</h3>
      <div style={{marginBottom:12}}><label style={labelStyle}>Current password</label><input type="password" value={cur} onChange={e=>setCur(e.target.value)} style={inputStyle}/></div>
      <div style={{marginBottom:12}}><label style={labelStyle}>New password</label><input type="password" value={nw} onChange={e=>setNw(e.target.value)} style={inputStyle} placeholder="At least 8 characters"/></div>
      <div style={{marginBottom:12}}><label style={labelStyle}>Confirm new password</label><input type="password" value={cf} onChange={e=>setCf(e.target.value)} style={inputStyle}/></div>
      {msg && <p style={{color:msg.startsWith("✅")?"#48bb78":"#e53e3e",fontSize:13,marginBottom:10}}>{msg}</p>}
      <button onClick={submit} disabled={busy} style={btnStyle}>{busy?"Saving...":"Change Password"}</button>
    </div>
  );
}
function ProfileView({ apiFetch, user }) {
  const [form, setForm] = useState({display_name:user.name,phone:"",forwarding_address:""});
  const [loaded, setLoaded] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(()=>{
    apiFetch("/client/profile").then(d=>{
      setForm({display_name:d.display_name||user.name,phone:d.phone||"",forwarding_address:d.forwarding_address||""});
      setLoaded(true);
    }).catch(()=>setLoaded(true));
  },[]);

  const save = async () => {
    try { await apiFetch("/client/profile",{method:"PUT",body:JSON.stringify(form)}); setMsg("✅ Profile updated!"); }
    catch(e) { setMsg("Error: "+e.message); }
  };

  if (!loaded) return <div style={{color:"#718096"}}>Loading...</div>;
  return (
    <div>
      <h2 style={h2Style}>My Profile</h2>
      <div style={{background:"#fff",borderRadius:10,padding:24,boxShadow:"0 1px 4px rgba(0,0,0,0.08)",maxWidth:520}}>
        <div style={{marginBottom:16}}>
          <label style={labelStyle}>Full Name</label>
          <input value={form.display_name} onChange={e=>setForm({...form,display_name:e.target.value})} style={inputStyle}/>
        </div>
        <div style={{marginBottom:16}}>
          <label style={labelStyle}>Email</label>
          <input value={user.email} disabled style={{...inputStyle,background:"#f7fafc",color:"#718096"}}/>
        </div>
        <div style={{marginBottom:16}}>
          <label style={labelStyle}>Phone</label>
          <input value={form.phone} onChange={e=>setForm({...form,phone:e.target.value})} style={inputStyle} placeholder="e.g. 206-555-1234"/>
        </div>
        <div style={{marginBottom:20}}>
          <label style={labelStyle}>Default Forwarding Address</label>
          <textarea value={form.forwarding_address} onChange={e=>setForm({...form,forwarding_address:e.target.value})} style={{...inputStyle,height:80,resize:"vertical"}} placeholder="Your home or business address for mail forwarding"/>
        </div>
        {msg && <p style={{color:msg.startsWith("✅")?"#48bb78":"#e53e3e",fontSize:13,marginBottom:12}}>{msg}</p>}
        <button onClick={save} style={btnStyle}>Save Profile</button>
        <div style={{marginTop:20,paddingTop:20,borderTop:"1px solid #edf2f7"}}><ChangePassword apiFetch={apiFetch}/></div>
      </div>
    </div>
  );
}

const InfoRow = ({label,value}) => (
  <div><div style={{fontSize:11,fontWeight:600,color:"#718096",textTransform:"uppercase",marginBottom:2}}>{label}</div><div style={{fontSize:14,color:"#1a202c"}}>{value}</div></div>
);

const inputStyle  = {width:"100%",padding:"8px 12px",border:"1px solid #e2e8f0",borderRadius:6,fontSize:13,boxSizing:"border-box",outline:"none",fontFamily:"inherit"};
const selectStyle = {width:"100%",padding:"8px 12px",border:"1px solid #e2e8f0",borderRadius:6,fontSize:13,background:"#fff",outline:"none",fontFamily:"inherit"};
const btnStyle    = {padding:"9px 18px",background:"#4299e1",color:"#fff",border:"none",borderRadius:6,cursor:"pointer",fontSize:13,fontWeight:500,fontFamily:"inherit"};
const btnOutline  = {padding:"9px 18px",background:"#fff",color:"#4a5568",border:"1px solid #e2e8f0",borderRadius:6,cursor:"pointer",fontSize:13,fontFamily:"inherit"};
const labelStyle  = {fontSize:12,fontWeight:500,color:"#4a5568",display:"block",marginBottom:4};
const h2Style     = {fontSize:20,fontWeight:700,color:"#1a202c",marginBottom:20};
const STATUS_COLORS = {New:"#4299e1",Opened:"#48bb78",Active:"#48bb78",Pending:"#ed8936",Approved:"#48bb78",Rejected:"#e53e3e",Completed:"#718096",Forward:"#9f7aea",Shred:"#e53e3e",Pickup:"#ed8936",Scan:"#38b2ac",Discard:"#718096","Check Deposit":"#48bb78"};
const StatusBadge = ({s}) => <span style={{padding:"2px 8px",borderRadius:10,fontSize:11,fontWeight:600,background:(STATUS_COLORS[s]||"#718096")+"22",color:STATUS_COLORS[s]||"#718096"}}>{s}</span>;

export default ClientPortal;
