import React, { useState, useEffect, useCallback } from "react";

const API = "https://eastlakemail.com/wp-json/eastlake/v1";

// Rewrite private R2 S3 URLs → public R2.dev URLs (in case plugin filter doesn't catch it)
const R2_PRIVATE = 'https://a8b5821d57c377017a1915d8dc8d2092.r2.cloudflarestorage.com/eastlake-mailbox/';
const R2_PUBLIC  = 'https://pub-21228963971f4ec18abebc2520b9032b.r2.dev/';
const r2Url = (k) => (k && k.indexOf('http')===0) ? k : (url ? url.replace(R2_PRIVATE, R2_PUBLIC) : url);

// Returns real name; falls back to email if display_name was set to email by WP default
const clientName = (c) => {
  if (!c) return '';
  if (c.display_name && !c.display_name.includes('@')) return c.display_name;
  if (c.first_name || c.last_name) return `${c.first_name||''} ${c.last_name||''}`.trim();
  return c.user_email || c.display_name || '';
};

// ─── Auth ─────────────────────────────────────────────────────────────────────
function useAuth() {
const [token, setToken] = useState(() => localStorage.getItem("em_token"));
const [user, setUser] = useState(null);
const [loading, setLoading] = useState(true);

const login = async (username, password) => {
const res = await fetch("https://eastlakemail.com/wp-json/jwt-auth/v1/token", {
method: "POST",
headers: { "Content-Type": "application/json" },
body: JSON.stringify({ username, password }),
});
const data = await res.json();
if (data.token) {
localStorage.setItem("em_token", data.token);
setToken(data.token);
return true;
}
return false;
};

const logout = () => {
localStorage.removeItem("em_token");
setToken(null);
setUser(null);
};

const apiFetch = useCallback(async (path, options = {}) => {
const res = await fetch(API + path, {
...options,
headers: {
"Content-Type": "application/json",
Authorization: `Bearer ${token}`,
...(options.headers || {}),
},
});
if (!res.ok) throw new Error(await res.text());
return res.json();
}, [token]);

useEffect(() => {
if (!token) { setLoading(false); return; }
apiFetch("/auth/me").then(d => {
if (d.is_admin) setUser(d);
else { logout(); }
}).catch(logout).finally(() => setLoading(false));
}, [token]);

return { token, user, login, logout, apiFetch, loading };
}

// ─── Login Screen ───────────────────────────────────────────────────────────
function LoginScreen({ onLogin }) {
const [u, setU] = useState(""); const [p, setP] = useState("");
const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
const submit = async () => {
setBusy(true); setErr("");
const ok = await onLogin(u, p);
if (!ok) { setErr("Invalid credentials or not an admin"); setBusy(false); }
};
return (
<div style={{minHeight:"100vh",display:"flex",alignItems:"center",justifyContent:"center",background:"#f0f4f8"}}>
<div style={{background:"#fff",borderRadius:12,padding:40,width:380,boxShadow:"0 4px 24px rgba(0,0,0,0.1)"}}>
<img src="https://eastlakemail.com/wp-content/uploads/Eastlake-MailboxCoworking-LO-FF-1.jpg" alt="logo" style={{width:"100%",marginBottom:24,borderRadius:8}}/>
<h2 style={{margin:"0 0 24px",fontSize:20,color:"#1a202c"}}>Admin Dashboard</h2>
<input value={u} onChange={e=>setU(e.target.value)} placeholder="Username" style={inputStyle} onKeyDown={e=>e.key==="Enter"&&submit()}/>
<input value={p} onChange={e=>setP(e.target.value)} placeholder="Password" type="password" style={{...inputStyle,marginTop:12}} onKeyDown={e=>e.key==="Enter"&&submit()}/>
{err && <p style={{color:"#e53e3e",fontSize:13,marginTop:8}}>{err}</p>}
<button onClick={submit} disabled={busy} style={btnStyle}>{busy?"Logging in...":"Login"}</button>
</div>
</div>
);
}

// ─── Sidebar ─────────────────────────────────────────────────────────────────
const TABS = [
{id:"dashboard", label:"📊 Dashboard"},
{id:"mail", label:"📬 Mail Items"},
{id:"requests", label:"📋 Requests"},
{id:"clients", label:"👥 Clients"},
{id:"payments",label:"💳 Payments"},{id:"messages", label:"💬 Messages"},
{id:"forwarding", label:"Forwarding"},
            {id:"documents", label:"📁 Documents"},
];

function Sidebar({ active, onChange, stats, onLogout }) {
return (
<div style={{width:220,background:"#1a202c",minHeight:"100vh",display:"flex",flexDirection:"column",flexShrink:0}}>
<div style={{padding:"20px 16px",borderBottom:"1px solid #2d3748"}}>
<div style={{color:"#fff",fontWeight:700,fontSize:15}}>Eastlake Mailbox</div>
<div style={{color:"#718096",fontSize:12,marginTop:2}}>Admin Dashboard</div>
</div>
<nav style={{flex:1,padding:"12px 0"}}>
{TABS.map(t => (
<button key={t.id} onClick={()=>onChange(t.id)} style={{
display:"block",width:"100%",textAlign:"left",padding:"10px 20px",
background:active===t.id?"#2d3748":"transparent",color:active===t.id?"#fff":"#a0aec0",
border:"none",cursor:"pointer",fontSize:14,position:"relative"
}}>
{t.label}
{t.id==="requests" && stats?.pending_requests>0 && <Badge n={stats.pending_requests}/>}
{t.id==="messages" && stats?.unread_messages>0 && <Badge n={stats.unread_messages}/>}
{t.id==="clients" && stats?.pending_mailbox>0 && <Badge n={stats.pending_mailbox}/>}
</button>
))}
</nav>
<div style={{padding:16}}>
<button onClick={onLogout} style={{width:"100%",padding:"8px",background:"#e53e3e",color:"#fff",border:"none",borderRadius:6,cursor:"pointer",fontSize:13}}>Logout</button>
</div>
</div>
);
}
const Badge = ({n}) => <span style={{position:"absolute",right:16,top:"50%",transform:"translateY(-50%)",background:"#e53e3e",color:"#fff",borderRadius:10,fontSize:11,padding:"1px 6px"}}>{n}</span>;

// ─── Dashboard Stats ──────────────────────────────────────────────────────────
function DashboardTab({ apiFetch }) {
const [stats, setStats] = useState(null);
useEffect(() => { apiFetch("/admin/stats").then(setStats).catch(()=>{}); }, []);
if (!stats) return <Loading/>;
const cards = [
{label:"Total Clients", value:stats.total_clients, color:"#4299e1"},
{label:"Active Clients", value:stats.active_clients, color:"#48bb78"},
{label:"Pending Mailbox", value:stats.pending_mailbox, color:"#ed8936"},
{label:"Mail Today", value:stats.new_mail_today, color:"#9f7aea"},
{label:"Pending Requests",value:stats.pending_requests, color:"#e53e3e"},
{label:"Unread Messages", value:stats.unread_messages, color:"#38b2ac"},
];
return (
<div>
<h2 style={h2Style}>Dashboard</h2>
<div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:16}}>
{cards.map(c=>(
<div key={c.label} style={{background:"#fff",borderRadius:10,padding:24,boxShadow:"0 1px 4px rgba(0,0,0,0.08)",borderLeft:`4px solid ${c.color}`}}>
<div style={{fontSize:32,fontWeight:700,color:c.color}}>{c.value}</div>
<div style={{fontSize:13,color:"#718096",marginTop:4}}>{c.label}</div>
</div>
))}
</div>
</div>
);
}

// ─── Mail Items Tab ───────────────────────────────────────────────────────────
function MailTab({ apiFetch }) {
const [items, setItems] = useState([]);
const [total, setTotal] = useState(0);
const [clients, setClients] = useState([]);
const [selClient, setSelClient] = useState("");
const [showUpload, setShowUpload] = useState(false);
const [uploading, setUploading] = useState(false);
const [form, setForm] = useState({client_id:"",sender:"",mail_type:"Letter",tag:"General",notes:""});
const [scanFile, setScanFile] = useState(null);
const [msg, setMsg] = useState("");
const [editId, setEditId] = useState(null);
const [editForm, setEditForm] = useState({});
const [editFile, setEditFile] = useState(null);
const [editMsg, setEditMsg] = useState("");
const [editSaving, setEditSaving] = useState(false);

const load = useCallback(() => {
const q = selClient ? `?client_id=${selClient}&limit=50` : "?limit=50";
apiFetch("/admin/mail-items"+q).then(d=>{ setItems(d.items); setTotal(d.total); }).catch(()=>{});
}, [apiFetch, selClient]);

useEffect(() => { apiFetch("/admin/clients").then(setClients).catch(()=>{}); }, []);
useEffect(() => { load(); }, [load]);

const uploadAndCreate = async () => {
if (!form.client_id) return setMsg("Select a client first");
setUploading(true); setMsg("");
try {
let scan_url = "", r2_key = "";
if (scanFile) {
const fd = new FormData(); fd.append("file", scanFile);
const res = await fetch(API+"/upload", { method:"POST", headers:{Authorization:`Bearer ${localStorage.getItem("em_token")}`}, body:fd });
const up = await res.json();
scan_url = up.url; r2_key = up.r2_key;
}
await apiFetch("/mail-items", { method:"POST", body:JSON.stringify({...form, scan_url, r2_key}) });
setMsg("✅ Mail item created!"); setShowUpload(false);
setForm({client_id:"",sender:"",mail_type:"Letter",tag:"General",notes:""});
setScanFile(null); load();
} catch(e) { setMsg("Error: "+e.message); }
setUploading(false);
};

const openEdit = (item) => {
setEditId(item.id);
setEditForm({ sender: item.sender||"", mail_type: item.mail_type||"Letter", tag: item.tag||"General", notes: item.notes||"", status: item.status||"New" });
setEditFile(null); setEditMsg("");
};

const deleteItem = async (item) => {
if (!window.confirm(`Delete mail item ${item.item_id || item.id}? This permanently removes it and cannot be undone.`)) return;
try { await apiFetch(`/admin/mail-items/${item.id}/delete`, { method: "DELETE" }); setMsg("Mail item deleted"); load(); }
catch (e) { setMsg("Delete failed: " + e.message); }
};

const saveEdit = async () => {
setEditSaving(true); setEditMsg("");
try {
let scan_url = editForm.scan_url, r2_key = editForm.r2_key;
if (editFile) {
const fd = new FormData(); fd.append("file", editFile);
const res = await fetch(API+"/upload", { method:"POST", headers:{Authorization:`Bearer ${localStorage.getItem("em_token")}`}, body:fd });
const up = await res.json();
scan_url = up.url; r2_key = up.r2_key;
}
await apiFetch(`/admin/mail-items/${editId}`, { method:"PUT", body:JSON.stringify({...editForm, scan_url, r2_key}) });
setEditMsg("✅ Saved!"); setEditId(null); load();
} catch(e) { setEditMsg("Error: "+e.message); }
setEditSaving(false);
};

return (
<div>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20}}>
<h2 style={{...h2Style,margin:0}}>Mail Items ({total})</h2>
<div style={{display:"flex",gap:10}}>
<select value={selClient} onChange={e=>setSelClient(e.target.value)} style={selectStyle}>
<option value="">All Clients</option>
{clients.map(c=><option key={c.id} value={c.id}>#{c.mailbox_number||"?"} {clientName(c)}</option>)}
</select>
<button onClick={()=>setShowUpload(true)} style={btnStyle}>+ Add Mail Item</button>
</div>
</div>

{showUpload && (
<div style={{background:"#fff",borderRadius:10,padding:24,marginBottom:20,boxShadow:"0 2px 8px rgba(0,0,0,0.1)"}}>
<h3 style={{margin:"0 0 16px",fontSize:16}}>New Mail Item</h3>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
<div>
<label style={labelStyle}>Client *</label>
<select value={form.client_id} onChange={e=>setForm({...form,client_id:e.target.value})} style={selectStyle}>
<option value="">Select client...</option>
{clients.map(c=><option key={c.id} value={c.id}>#{c.mailbox_number||"?"} {clientName(c)} ({c.user_email})</option>)}
</select>
</div>
<div>
<label style={labelStyle}>Sender</label>
<input value={form.sender} onChange={e=>setForm({...form,sender:e.target.value})} style={inputStyle} placeholder="e.g. USPS, Amazon"/>
</div>
<div>
<label style={labelStyle}>Mail Type</label>
<select value={form.mail_type} onChange={e=>setForm({...form,mail_type:e.target.value})} style={selectStyle}>
{["Letter","Package","Magazine","Legal","Check","Other"].map(t=><option key={t}>{t}</option>)}
</select>
</div>
<div>
<label style={labelStyle}>Tag</label>
<select value={form.tag} onChange={e=>setForm({...form,tag:e.target.value})} style={selectStyle}>
{["General","Personal","Business","Legal","Financial","Government"].map(t=><option key={t}>{t}</option>)}
</select>
</div>
<div style={{gridColumn:"1/-1"}}>
<label style={labelStyle}>Notes</label>
<input value={form.notes} onChange={e=>setForm({...form,notes:e.target.value})} style={inputStyle} placeholder="Optional notes"/>
</div>
<div style={{gridColumn:"1/-1"}}>
<label style={labelStyle}>Scan / Photo (optional)</label>
<input type="file" accept="image/*,application/pdf" onChange={e=>setScanFile(e.target.files[0])} style={{fontSize:13}}/>
</div>
</div>
{msg && <p style={{color:msg.startsWith("✅")?"#48bb78":"#e53e3e",fontSize:13,marginTop:8}}>{msg}</p>}
<div style={{display:"flex",gap:10,marginTop:16}}>
<button onClick={uploadAndCreate} disabled={uploading} style={btnStyle}>{uploading?"Uploading...":"Create Mail Item"}</button>
<button onClick={()=>setShowUpload(false)} style={btnOutline}>Cancel</button>
</div>
</div>
)}

<div style={{background:"#fff",borderRadius:10,boxShadow:"0 1px 4px rgba(0,0,0,0.08)",overflow:"hidden"}}>
<table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}>
<thead><tr style={{background:"#f7fafc"}}>
{["Item ID","Client","Type","Sender","Status","Date","Scan",""].map(h=><th key={h} style={thStyle}>{h}</th>)}
</tr></thead>
<tbody>
{items.length===0 && <tr><td colSpan={8} style={{textAlign:"center",padding:32,color:"#718096"}}>No mail items</td></tr>}
{items.map(item=>(
<React.Fragment key={item.id}>
<tr style={{borderTop:"1px solid #edf2f7",background:editId===item.id?"#ebf8ff":"transparent"}}>
<td style={tdStyle}><span style={{fontFamily:"monospace",fontWeight:600,color:"#4299e1"}}>{item.item_id}</span></td>
<td style={tdStyle}><div style={{fontWeight:500}}>{item.client_name}</div><div style={{color:"#718096",fontSize:11}}>#{item.mailbox_number}</div></td>
<td style={tdStyle}>{item.mail_type}</td>
<td style={tdStyle}>{item.sender||"—"}</td>
<td style={tdStyle}><StatusBadge s={item.status}/></td>
<td style={tdStyle}>{item.created_at?.slice(0,10)}</td>
<td style={tdStyle}>{item.scan_url ? <a href={r2Url(item.scan_url)} target="_blank" rel="noreferrer" style={{color:"#4299e1",fontSize:12}}>View Scan</a> : <span style={{color:"#a0aec0",fontSize:12}}>None</span>}</td>
<td style={tdStyle}>
{editId===item.id
? <button onClick={()=>setEditId(null)} style={{...btnSmall,background:"#718096"}}>Cancel</button>
: <><button onClick={()=>openEdit(item)} style={{...btnSmall,background:"#667eea"}}>Edit</button> <button onClick={()=>deleteItem(item)} style={{...btnSmall,background:"#e53e3e",marginLeft:4}}>Delete</button></>}
</td>
</tr>
{editId===item.id && (
<tr style={{borderTop:"1px solid #bee3f8"}}>
<td colSpan={8} style={{padding:"16px 20px",background:"#ebf8ff"}}>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr 1fr",gap:12,marginBottom:12}}>
<div>
<label style={labelStyle}>Sender</label>
<input value={editForm.sender} onChange={e=>setEditForm({...editForm,sender:e.target.value})} style={inputStyle} placeholder="e.g. USPS, Amazon"/>
</div>
<div>
<label style={labelStyle}>Mail Type</label>
<select value={editForm.mail_type} onChange={e=>setEditForm({...editForm,mail_type:e.target.value})} style={selectStyle}>
{["Letter","Package","Magazine","Legal","Check","Other"].map(t=><option key={t}>{t}</option>)}
</select>
</div>
<div>
<label style={labelStyle}>Tag</label>
<select value={editForm.tag} onChange={e=>setEditForm({...editForm,tag:e.target.value})} style={selectStyle}>
{["General","Personal","Business","Legal","Financial","Government"].map(t=><option key={t}>{t}</option>)}
</select>
</div>
<div>
<label style={labelStyle}>Status</label>
<select value={editForm.status} onChange={e=>setEditForm({...editForm,status:e.target.value})} style={selectStyle}>
{["New","Opened","Forward","Pickup","Shred"].map(t=><option key={t}>{t}</option>)}
</select>
</div>
<div style={{gridColumn:"1/-1"}}>
<label style={labelStyle}>Notes</label>
<input value={editForm.notes} onChange={e=>setEditForm({...editForm,notes:e.target.value})} style={inputStyle}/>
</div>
<div style={{gridColumn:"1/-1"}}>
<label style={labelStyle}>{item.scan_url ? "Replace Scan / PDF" : "Upload Scan / PDF"}</label>
<input type="file" accept="image/*,application/pdf" onChange={e=>setEditFile(e.target.files[0])} style={{fontSize:13}}/>
{item.scan_url && <span style={{fontSize:11,color:"#718096",marginLeft:8}}>Current: <a href={r2Url(item.scan_url)} target="_blank" rel="noreferrer" style={{color:"#4299e1"}}>View existing scan</a></span>}
</div>
</div>
{editMsg && <p style={{color:editMsg.startsWith("✅")?"#48bb78":"#e53e3e",fontSize:13,margin:"0 0 8px"}}>{editMsg}</p>}
<div style={{display:"flex",gap:8}}>
<button onClick={saveEdit} disabled={editSaving} style={btnStyle}>{editSaving?"Saving...":"Save Changes"}</button>
<button onClick={()=>setEditId(null)} style={btnOutline}>Cancel</button>
</div>
</td>
</tr>
)}
</React.Fragment>
))}
</tbody>
</table>
</div>
</div>
);
}

// ─── Requests Tab ────────────────────────────────────────────────────────────
function RequestsTab({ apiFetch }) {
const [items, setItems] = useState([]);
const [filter, setFilter] = useState("Pending");
const [notes, setNotes] = useState({});
const [scanFiles, setScanFiles] = useState({});
const [busyReq, setBusyReq] = useState({});

const load = useCallback(() => {
apiFetch(`/admin/requests?status=${filter}`).then(setItems).catch(()=>{});
}, [apiFetch, filter]);

useEffect(()=>{ load(); },[load]);

const update = async (id, status, staff_notes) => {
await apiFetch(`/requests/${id}`, { method:"PUT", body:JSON.stringify({status, staff_notes}) });
load();
};

const fulfillScan = async (r) => {
const file = scanFiles[r.id];
if (!file) return;
setBusyReq(b=>({...b,[r.id]:true}));
try {
const fd = new FormData(); fd.append("file", file);
const res = await fetch(API+"/upload", { method:"POST", headers:{Authorization:`Bearer ${localStorage.getItem("em_token")}`}, body:fd });
if (!res.ok) throw new Error("Upload failed");
const up = await res.json();
await apiFetch(`/admin/mail-items/${r.mail_item_id}`, { method:"PUT", body:JSON.stringify({ scan_url: up.url, r2_key: up.r2_key }) });
await apiFetch(`/requests/${r.id}`, { method:"PUT", body:JSON.stringify({ status:"Completed", staff_notes: notes[r.id]||"Scan uploaded" }) });
try { await apiFetch(`/admin/notify-scan-ready`, { method:"POST", body:JSON.stringify({ mail_item_id: r.mail_item_id }) }); } catch(_) {}
setScanFiles(f=>{ const n={...f}; delete n[r.id]; return n; });
load();
} catch(e) { alert("Error: "+e.message); }
setBusyReq(b=>({...b,[r.id]:false}));
};

return (
<div>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20}}>
<h2 style={{...h2Style,margin:0}}>Requests</h2>
<select value={filter} onChange={e=>setFilter(e.target.value)} style={selectStyle}>
{["Pending","Approved","Completed","Rejected"].map(s=><option key={s}>{s}</option>)}
</select>
</div>
<div style={{display:"flex",flexDirection:"column",gap:12}}>
{items.length===0 && <div style={{textAlign:"center",padding:40,color:"#718096",background:"#fff",borderRadius:10}}>No {filter.toLowerCase()} requests</div>}
{items.map(r=>(
<div key={r.id} style={{background:"#fff",borderRadius:10,padding:20,boxShadow:"0 1px 4px rgba(0,0,0,0.08)"}}>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
<div>
<span style={{fontWeight:600,color:"#1a202c"}}>{r.request_type}</span>
<span style={{marginLeft:8}}><StatusBadge s={r.status}/></span>
<div style={{fontSize:13,color:"#718096",marginTop:4}}>
{r.client_name} • #{r.mailbox_number} • Item: <span style={{fontFamily:"monospace",color:"#4299e1"}}>{r.item_id||r.mail_item_id}</span>
</div>
{r.shipping_address && <div style={{fontSize:12,color:"#718096",marginTop:4}}>Ship to: {r.shipping_address}</div>}
{r.notes && <div style={{fontSize:12,color:"#718096",marginTop:2}}>Note: {r.notes}</div>}
</div>
<div style={{fontSize:12,color:"#718096"}}>{r.created_at?.slice(0,10)}</div>
</div>
{filter==="Pending" && (/scan/i.test(r.request_type) ? (
<div style={{marginTop:12,display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}}>
<span style={{fontSize:12,color:"#718096"}}>Upload scan:</span>
<input type="file" accept="image/*,application/pdf" onChange={e=>setScanFiles({...scanFiles,[r.id]:e.target.files[0]})} style={{fontSize:13}}/>
<button onClick={()=>fulfillScan(r)} disabled={busyReq[r.id]||!scanFiles[r.id]} style={{...btnStyle,background:"#38b2ac",padding:"8px 14px"}}>{busyReq[r.id]?"Uploading...":"Upload & Complete"}</button>
<button onClick={()=>update(r.id,"Rejected",notes[r.id])} style={{...btnStyle,background:"#e53e3e",padding:"8px 14px"}}>Reject</button>
</div>
) : (
<div style={{marginTop:12,display:"flex",gap:8,alignItems:"center"}}>
<input placeholder="Staff notes (optional)" value={notes[r.id]||""} onChange={e=>setNotes({...notes,[r.id]:e.target.value})} style={{...inputStyle,flex:1,marginBottom:0}}/>
<button onClick={()=>update(r.id,"Approved",notes[r.id])} style={{...btnStyle,background:"#48bb78",padding:"8px 14px"}}>Approve</button>
<button onClick={()=>update(r.id,"Rejected",notes[r.id])} style={{...btnStyle,background:"#e53e3e",padding:"8px 14px"}}>Reject</button>
</div>
))}
</div>
))}
</div>
</div>
);
}

// ─── Clients Tab ──────────────────────────────────────────────────────────────
function AdminUsagePanel({ apiFetch, clientId }) {
const now = new Date();
const [month, setMonth] = useState(`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}`);
const [u, setU] = useState(null);
const [err, setErr] = useState("");
const [savingId, setSavingId] = useState(null);
const load = useCallback(() => {
setU(null); setErr("");
apiFetch(`/admin/clients/${clientId}/usage?month=${month}`).then(setU).catch(e=>setErr(e.message||String(e)));
}, [apiFetch, clientId, month]);
useEffect(()=>{ load(); }, [load]);
const money = n => `${Number(n||0).toFixed(2)}`;
const savePages = async (itemId, pages) => {
setSavingId(itemId);
try { await apiFetch(`/admin/mail-items/${itemId}/pages`, { method:"PUT", body:JSON.stringify({pages:Number(pages)||0}) }); load(); } catch(e) {}
setSavingId(null);
};
if (err) return <div style={{color:"#e53e3e",fontSize:13}}>Couldn't load usage: {err}</div>;
if (!u) return <div style={{color:"#718096",fontSize:13}}>Loading usage...</div>;
return (
<div>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:12}}>
<div style={{fontWeight:600,fontSize:14}}>📊 Usage & Billing {u.trial && <span style={{marginLeft:8,fontSize:11,color:"#276749",background:"#f0fff4",border:"1px solid #9ae6b4",borderRadius:8,padding:"2px 8px"}}>Free trial — $0</span>}</div>
<input type="month" value={month} onChange={e=>setMonth(e.target.value)} style={{...inputStyle,width:160,marginBottom:0}}/>
</div>
<div style={{display:"flex",gap:24,marginBottom:12,fontSize:13}}>
<div><strong>{u.scan_pages}</strong> scan pages <span style={{color:"#a0aec0"}}>({u.scan_free} free)</span></div>
<div><strong>{u.forward_count}</strong> forwards</div>
<div><strong>{u.shred_count}</strong> shreds</div>
</div>
<div style={{background:"#fff",borderRadius:8,padding:"10px 14px",maxWidth:380,fontSize:13,border:"1px solid #e2e8f0"}}>
<div style={{display:"flex",justifyContent:"space-between",padding:"3px 0",color:"#4a5568"}}><span>Scans ({u.scan_billable} × $0.75)</span><span>{money(u.charges.scan)}</span></div>
<div style={{display:"flex",justifyContent:"space-between",padding:"3px 0",color:"#4a5568"}}><span>Forwarding ({u.forward_count} × $2)</span><span>{money(u.charges.forward)}</span></div>
<div style={{display:"flex",justifyContent:"space-between",padding:"3px 0",color:"#4a5568"}}><span>Shred ({u.shred_count} × $1)</span><span>{money(u.charges.shred)}</span></div>
<div style={{display:"flex",justifyContent:"space-between",borderTop:"1px solid #edf2f7",marginTop:6,paddingTop:8,fontWeight:700}}><span>Total</span><span>{u.trial?"$0.00 (trial)":money(u.charges.total)}</span></div>
</div>
{u.scan_items && u.scan_items.length>0 && (
<div style={{marginTop:12}}>
<div style={{fontSize:12,fontWeight:600,color:"#718096",marginBottom:6}}>Scan page counts (edit a number to correct it)</div>
{u.scan_items.map(it=>(
<div key={it.id} style={{display:"flex",alignItems:"center",gap:8,marginBottom:4,fontSize:13}}>
<span style={{color:"#4a5568",minWidth:80}}>Item #{it.id}</span>
<input defaultValue={it.pages} onBlur={e=>{ if(Number(e.target.value)!==it.pages) savePages(it.id, e.target.value); }} style={{...inputStyle,width:70,marginBottom:0}}/>
<span style={{color:"#a0aec0",fontSize:11}}>pages {savingId===it.id?"· saving...":""}</span>
</div>
))}
</div>
)}
<p style={{fontSize:11,color:"#a0aec0",marginTop:10}}>{u.note}</p>
</div>
);
}

function ClientsTab({ apiFetch, onMessage }) {
const [clients, setClients] = useState([]);
const [search, setSearch] = useState("");
const [editing, setEditing] = useState(null);
const [editData, setEditData] = useState({});
const [msg, setMsg] = useState("");
const [showAdd, setShowAdd] = useState(false);
const [addData, setAddData] = useState({name:"",email:"",password:"",plan:"Standard",mailbox_number:"",status:"Active",notes:"",trial_ends:""});
const [adding, setAdding] = useState(false);
const [pwValue, setPwValue] = useState("");
const [pwMsg, setPwMsg] = useState("");
const [pwSaving, setPwSaving] = useState(false);
const [sortDir, setSortDir] = useState("asc");
const [usageId, setUsageId] = useState(null);
const [editEmail, setEditEmail] = useState("");

const load = useCallback(() => {
const q = search ? `?search=${encodeURIComponent(search)}` : "";
apiFetch("/admin/clients"+q).then(setClients).catch(()=>{});
}, [apiFetch, search]);

useEffect(()=>{ load(); },[load]);

const save = async () => {
    try { await apiFetch(`/admin/clients/${editing}/company`,{method:"POST",body:JSON.stringify({company:editData.company||""})}); } catch(e){}
try {
await apiFetch(`/admin/clients/${editing}`, { method:"PUT", body:JSON.stringify(editData) });
try { await apiFetch(`/admin/clients/${editing}/trial`, { method:"PUT", body:JSON.stringify({trial_ends:editData.trial_ends||""}) }); } catch(e){}
if (editEmail && editEmail.trim()) { await apiFetch(`/admin/clients/${editing}/email`, { method:"PUT", body:JSON.stringify({email:editEmail.trim()}) }); }
setMsg("✅ Saved"); setEditing(null); load();
} catch(e) { setMsg("Error: "+e.message); }
};

const resetPassword = async (clientId) => {
if (!pwValue || pwValue.length < 6) return setPwMsg("Password must be at least 6 characters");
setPwSaving(true); setPwMsg("");
try {
await apiFetch(`/admin/clients/${clientId}/password`, { method:"PUT", body:JSON.stringify({password:pwValue}) });
setPwMsg("✅ Password reset!"); setPwValue("");
} catch(e) { setPwMsg("Error: "+e.message); }
setPwSaving(false);
};

const addClient = async () => {
if (!addData.name || !addData.email || !addData.password) return setMsg("Name, email, and password are required");
setAdding(true); setMsg("");
try {
const created = await apiFetch("/admin/clients", { method:"POST", body:JSON.stringify(addData) });
if (addData.trial_ends && created && created.client_id) { try { await apiFetch(`/admin/clients/${created.client_id}/trial`, { method:"PUT", body:JSON.stringify({trial_ends:addData.trial_ends}) }); } catch(e){} }
setMsg("✅ Client added!"); setShowAdd(false);
setAddData({name:"",email:"",password:"",plan:"Standard",mailbox_number:"",status:"Active",notes:"",trial_ends:""});
load();
} catch(e) { setMsg("Error: "+e.message); }
setAdding(false);
};

return (
<div>
<div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:20}}>
<h2 style={{...h2Style,margin:0}}>Clients ({clients.length})</h2>
<div style={{display:"flex",gap:10}}>
<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search name, email, mailbox#..." style={{...inputStyle,width:260,marginBottom:0}}/>
<button onClick={()=>{setShowAdd(true);setMsg("");}} style={btnStyle}>+ Add Client</button>
</div>
</div>
{msg && <div style={{background:msg.startsWith("✅")?"#f0fff4":"#fff5f5",color:msg.startsWith("✅")?"#276749":"#c53030",padding:"10px 14px",borderRadius:8,marginBottom:12,fontSize:13}}>{msg}</div>}
{showAdd && (
<div style={{background:"#fff",borderRadius:10,padding:24,marginBottom:20,boxShadow:"0 2px 8px rgba(0,0,0,0.1)"}}>
<h3 style={{margin:"0 0 16px",fontSize:16}}>Add New Client</h3>
<div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:12}}>
<div><label style={labelStyle}>Full Name *</label><input value={addData.name} onChange={e=>setAddData({...addData,name:e.target.value})} style={inputStyle} placeholder="e.g. Jason Chen"/></div>
<div><label style={labelStyle}>Email *</label><input value={addData.email} onChange={e=>setAddData({...addData,email:e.target.value})} style={inputStyle} placeholder="client@email.com"/></div>
<div><label style={labelStyle}>Password *</label><input type="password" value={addData.password} onChange={e=>setAddData({...addData,password:e.target.value})} style={inputStyle} placeholder="Set initial password"/></div>
<div><label style={labelStyle}>Mailbox Number</label><input value={addData.mailbox_number} onChange={e=>setAddData({...addData,mailbox_number:e.target.value})} style={inputStyle} placeholder="e.g. 142"/></div>
<div><label style={labelStyle}>Plan</label><select value={addData.plan} onChange={e=>setAddData({...addData,plan:e.target.value})} style={selectStyle}>{["Free Trial (Virtual)","Weekly Courtesy Envelope Photo (Free)","Essential","Grow","Primary","Standard"].map(p=><option key={p}>{p}</option>)}</select></div>
<div><label style={labelStyle}>Status</label><select value={addData.status} onChange={e=>setAddData({...addData,status:e.target.value})} style={selectStyle}>{["Active","Pending","Suspended"].map(s=><option key={s}>{s}</option>)}</select></div><div><label style={labelStyle}>Trial Ends</label><input type="date" value={addData.trial_ends} onChange={e=>setAddData({...addData,trial_ends:e.target.value})} style={inputStyle}/></div>
<div style={{gridColumn:"1/-1"}}><label style={labelStyle}>Notes</label><input value={addData.notes} onChange={e=>setAddData({...addData,notes:e.target.value})} style={inputStyle} placeholder="Internal notes (optional)"/></div>
</div>
<div style={{display:"flex",gap:10,marginTop:16}}>
<button onClick={addClient} disabled={adding} style={btnStyle}>{adding?"Adding...":"Add Client"}</button>
<button onClick={()=>setShowAdd(false)} style={btnOutline}>Cancel</button>
</div>
</div>
)}
<div style={{background:"#fff",borderRadius:10,boxShadow:"0 1px 4px rgba(0,0,0,0.08)",overflow:"hidden"}}>
<table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}>
<thead><tr style={{background:"#f7fafc"}}>
{["Mailbox #","Name","Email","Plan","Status","Mail","Actions"].map(h=>h==="Mailbox #"?<th key={h} style={{...thStyle,cursor:"pointer",userSelect:"none"}} onClick={()=>setSortDir(d=>d==="asc"?"desc":"asc")}>{h} {sortDir==="asc"?"▲":"▼"}</th>:<th key={h} style={thStyle}>{h}</th>)}
</tr></thead>
<tbody>
{[...clients].sort((a,b)=>{const va=a.mailbox_number,vb=b.mailbox_number;if(!va&&!vb)return 0;if(!va)return 1;if(!vb)return -1;const na=parseInt(va,10),nb=parseInt(vb,10);if(isNaN(na)||isNaN(nb))return String(va).localeCompare(String(vb));return sortDir==="asc"?na-nb:nb-na;}).map(c=>(
<>
<tr key={c.id} style={{borderTop:"1px solid #edf2f7"}}>
<td style={tdStyle}>
{c.mailbox_number
? <span style={{fontFamily:"monospace",fontWeight:700,color:"#4299e1"}}>#{c.mailbox_number}</span>
: <span style={{color:"#e53e3e",fontSize:12}}>Not assigned</span>}
</td>
<td style={tdStyle}><div style={{fontWeight:500}}>{clientName(c)}</div></td>
<td style={tdStyle}>{c.user_email}</td>
<td style={tdStyle}>{c.plan}{c.trial_ends && (()=>{const d=new Date(c.trial_ends+"T00:00:00");const t=new Date();t.setHours(0,0,0,0);const days=Math.round((d-t)/86400000);const col=days<0?"#e53e3e":days<=7?"#dd6b20":"#718096";return <div style={{fontSize:11,color:col}}>Trial ends {c.trial_ends}{days<0?" (expired)":""}</div>;})()}</td>
<td style={tdStyle}><StatusBadge s={c.status}/></td>
<td style={tdStyle}>{c.mail_count}</td>
<td style={tdStyle}>
<div style={{display:"flex",gap:6}}>
<button onClick={()=>{setEditing(c.id);setEditData({mailbox_number:c.mailbox_number||"",plan:c.plan,status:c.status,notes:c.notes||"",trial_ends:c.trial_ends||"",company:c.company||""});setMsg("");setPwValue("");setPwMsg("");setEditEmail(c.user_email||"");}} style={{...btnSmall,background:"#4299e1"}}>Edit</button>
<button onClick={()=>onMessage(c)} style={{...btnSmall,background:"#9f7aea",position:"relative"}}>
Msg {c.unread_messages>0 && <span style={{position:"absolute",top:-4,right:-4,background:"#e53e3e",color:"#fff",borderRadius:8,fontSize:10,padding:"0 4px"}}>{c.unread_messages}</span>}
</button>
<button onClick={()=>setUsageId(usageId===c.id?null:c.id)} style={{...btnSmall,background:"#38b2ac"}}>Usage</button>
</div>
</td>
</tr>
{usageId===c.id && (
<tr key={`usage-${c.id}`} style={{background:"#f7fafc"}}>
<td colSpan={7} style={{padding:16}}>
<AdminUsagePanel apiFetch={apiFetch} clientId={c.id}/>
</td>
</tr>
)}
{editing===c.id && (
<tr key={`edit-${c.id}`} style={{background:"#f7fafc"}}>
<td colSpan={7} style={{padding:16}}>
<div style={{fontSize:13,color:"#4a5568",marginBottom:12,fontWeight:600}}>Renter ID {c.id}{c.company?" · "+c.company:""}</div><div style={{display:"grid",gridTemplateColumns:"repeat(4,1fr)",gap:12}}><div><label style={labelStyle}>Company</label><input value={editData.company||""} onChange={e=>setEditData({...editData,company:e.target.value})} style={inputStyle} placeholder="Company name"/></div>
<div>
<label style={labelStyle}>Mailbox Number</label>
<input value={editData.mailbox_number} onChange={e=>setEditData({...editData,mailbox_number:e.target.value})} style={inputStyle} placeholder="e.g. 142"/>
</div>
<div>
<label style={labelStyle}>Plan</label>
<select value={editData.plan} onChange={e=>setEditData({...editData,plan:e.target.value})} style={selectStyle}>
{["Free Trial (Virtual)","Weekly Courtesy Envelope Photo (Free)","Essential","Grow","Primary","Standard"].map(p=><option key={p}>{p}</option>)}
</select>
</div>
<div>
<label style={labelStyle}>Status</label>
<select value={editData.status} onChange={e=>setEditData({...editData,status:e.target.value})} style={selectStyle}>
{["Active","Suspended","Pending","Cancelled"].map(s=><option key={s}>{s}</option>)}
</select>
</div>
<div>
<label style={labelStyle}>Notes</label>
<input value={editData.notes} onChange={e=>setEditData({...editData,notes:e.target.value})} style={inputStyle} placeholder="Internal notes"/>
</div>
<div>
<label style={labelStyle}>Trial Ends</label>
<input type="date" value={editData.trial_ends||""} onChange={e=>setEditData({...editData,trial_ends:e.target.value})} style={inputStyle}/>
</div>
<div style={{gridColumn:"1/-1"}}>
<label style={labelStyle}>Email</label>
<input value={editEmail} onChange={e=>setEditEmail(e.target.value)} style={inputStyle} placeholder="client@email.com"/>
</div>
</div>
<div style={{display:"flex",gap:8,marginTop:12}}>
<button onClick={save} style={btnStyle}>Save Changes</button>
<button onClick={()=>setEditing(null)} style={btnOutline}>Cancel</button>
</div>
<div style={{marginTop:16,paddingTop:16,borderTop:"1px dashed #cbd5e0"}}>
<label style={labelStyle}>🔑 Reset Password</label>
<div style={{display:"flex",gap:8,alignItems:"center",maxWidth:480}}>
<input value={pwValue} onChange={e=>setPwValue(e.target.value)} style={{...inputStyle,marginBottom:0}} placeholder="New password (min 6 characters)"/>
<button onClick={()=>resetPassword(c.id)} disabled={pwSaving} style={{...btnStyle,background:"#dd6b20",flexShrink:0}}>{pwSaving?"Saving...":"Reset"}</button>
</div>
{pwMsg && <p style={{color:pwMsg.startsWith("✅")?"#48bb78":"#e53e3e",fontSize:13,margin:"6px 0 0"}}>{pwMsg}</p>}
<p style={{fontSize:11,color:"#718096",margin:"6px 0 0"}}>Sets a new password for this client. Tell them the new password — they can change it after logging in.</p>
</div>
</td>
</tr>
)}
</>
))}
</tbody>
</table>
</div>
</div>
);
}

// ─── Messages Tab ────────────────────────────────────────────────────────────
function PaymentsTab({ apiFetch }) {
  const [clients, setClients] = useState([]);
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState({client_id:"",amount:"",method:"Stripe",paid_at:"",note:""});
  const [links, setLinks] = useState({});
  const [lmsg, setLmsg] = useState("");
  const [msg, setMsg] = useState("");
  const load = () => apiFetch("/admin/payments").then(d=>setRows(Array.isArray(d)?d:[])).catch(()=>{});
  useEffect(()=>{ apiFetch("/admin/clients").then(setClients).catch(()=>{}); load(); },[]);
  useEffect(()=>{ apiFetch("/admin/billing-links").then(d=>setLinks(d||{})).catch(()=>{}); },[]);
  const nameFor = (id) => { const c=clients.find(x=>String(x.id)===String(id)); return c?(c.display_name+" (#"+(c.mailbox_number||"?")+")"):("Client "+id); };
  const record = async () => {
    if(!form.client_id) return setMsg("Select a client");
    if(!form.amount || parseFloat(form.amount)<=0) return setMsg("Enter an amount");
    try { await apiFetch("/admin/payments",{method:"POST",body:JSON.stringify(form)}); setMsg("✅ Payment recorded"); setForm({client_id:"",amount:"",method:"Stripe",paid_at:"",note:""}); load(); }
    catch(e){ setMsg("Error: "+e.message); }
  };
  const voidPay = async (id) => { if(!window.confirm("Void this payment record?")) return; await apiFetch("/admin/payments/"+id,{method:"DELETE"}); load(); };
  const setLink = (k,v) => setLinks({...links,[k]:v});
  const saveLinks = async () => { try { await apiFetch("/admin/billing-links",{method:"POST",body:JSON.stringify({links})}); setLmsg("✅ Links saved"); } catch(e){ setLmsg("Error: "+e.message); } };
  const total = rows.reduce((a,r)=>a+parseFloat(r.amount||0),0);
  return (
    <div>
      <h2 style={h2Style}>Payments</h2>
      <div style={{background:"#fff",borderRadius:10,padding:20,marginBottom:20,boxShadow:"0 1px 4px rgba(0,0,0,0.08)"}}>
        <h3 style={{margin:"0 0 6px",fontSize:15}}>Stripe Payment Links</h3>
        <div style={{fontSize:12,color:"#718096",marginBottom:14}}>Paste each plan’s Stripe Payment Link (subscription) and your Customer Portal link. Clients then see a Subscribe / Manage Billing button in their portal.</div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(2,1fr)",gap:12}}>
          {["Essential","Grow","Primary"].flatMap(p=>[
            <div key={p+"_q"}><label style={labelStyle}>{p} — Quarterly</label><input value={links[p+"_q"]||""} onChange={e=>setLink(p+"_q",e.target.value)} style={inputStyle} placeholder="https://buy.stripe.com/..."/></div>,
            <div key={p+"_y"}><label style={labelStyle}>{p} — Yearly</label><input value={links[p+"_y"]||""} onChange={e=>setLink(p+"_y",e.target.value)} style={inputStyle} placeholder="https://buy.stripe.com/..."/></div>
          ])}
          <div style={{gridColumn:"1/-1"}}><label style={labelStyle}>Customer Portal link (Manage Billing)</label><input value={links["_portal"]||""} onChange={e=>setLink("_portal",e.target.value)} style={inputStyle} placeholder="https://billing.stripe.com/p/login/..."/></div>
        </div>
        {lmsg && <p style={{color:lmsg.startsWith("✅")?"#48bb78":"#e53e3e",fontSize:13,marginTop:8}}>{lmsg}</p>}
        <button onClick={saveLinks} style={{...btnStyle,marginTop:12}}>Save Links</button>
      </div>
      <div style={{background:"#fff",borderRadius:10,padding:20,marginBottom:20,boxShadow:"0 1px 4px rgba(0,0,0,0.08)"}}>
        <h3 style={{margin:"0 0 14px",fontSize:15}}>Record a Payment</h3>
        <div style={{display:"grid",gridTemplateColumns:"repeat(5,1fr)",gap:12}}>
          <div style={{gridColumn:"1/3"}}><label style={labelStyle}>Client *</label>
            <select value={form.client_id} onChange={e=>setForm({...form,client_id:e.target.value})} style={selectStyle}>
              <option value="">Select client...</option>
              {clients.map(c=><option key={c.id} value={c.id}>#{c.mailbox_number||"?"} {c.display_name}</option>)}
            </select></div>
          <div><label style={labelStyle}>Amount *</label><input value={form.amount} onChange={e=>setForm({...form,amount:e.target.value})} style={inputStyle} placeholder="0.00"/></div>
          <div><label style={labelStyle}>Method</label>
            <select value={form.method} onChange={e=>setForm({...form,method:e.target.value})} style={selectStyle}>
              {["Stripe","PayPal","Cash","Check","Zelle","Other"].map(m=><option key={m}>{m}</option>)}
            </select></div>
          <div><label style={labelStyle}>Date</label><input type="date" value={form.paid_at} onChange={e=>setForm({...form,paid_at:e.target.value})} style={inputStyle}/></div>
          <div style={{gridColumn:"1/-1"}}><label style={labelStyle}>Note</label><input value={form.note} onChange={e=>setForm({...form,note:e.target.value})} style={inputStyle} placeholder="e.g. August mailbox plan"/></div>
        </div>
        {msg && <p style={{color:msg.startsWith("✅")?"#48bb78":"#e53e3e",fontSize:13,marginTop:8}}>{msg}</p>}
        <button onClick={record} style={{...btnStyle,marginTop:12}}>Record Payment</button>
      </div>
      <div style={{background:"#fff",borderRadius:10,boxShadow:"0 1px 4px rgba(0,0,0,0.08)",overflow:"hidden"}}>
        <div style={{padding:"12px 16px",borderBottom:"1px solid #edf2f7",fontWeight:600,fontSize:14,display:"flex",justifyContent:"space-between"}}>
          <span>Payment History ({rows.length})</span><span style={{color:"#48bb78"}}>Total: ${total.toFixed(2)}</span>
        </div>
        <table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}>
          <thead><tr style={{background:"#f7fafc"}}>{["Date","Client","Amount","Method","Note","Status",""].map(h=><th key={h} style={thStyle}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.length===0 && <tr><td colSpan={7} style={{textAlign:"center",padding:32,color:"#718096"}}>No payments yet</td></tr>}
            {rows.map(r=>(
              <tr key={r.id} style={{borderTop:"1px solid #edf2f7"}}>
                <td style={tdStyle}>{(r.paid_at||r.created_at||"").slice(0,10)}</td>
                <td style={tdStyle}>{nameFor(r.client_id)}</td>
                <td style={tdStyle}>${parseFloat(r.amount||0).toFixed(2)}</td>
                <td style={tdStyle}>{r.method}</td>
                <td style={tdStyle}>{r.note}</td>
                <td style={tdStyle}><StatusBadge s={r.status||"Paid"}/></td>
                <td style={tdStyle}><button onClick={()=>voidPay(r.id)} style={{...btnSmall,background:"#e53e3e"}}>Void</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
function MessagesTab({ apiFetch, selectedClient, onClearClient }) {
const [clients, setClients] = useState([]);
const [activeClient, setActiveClient] = useState(selectedClient);
const [messages, setMessages] = useState([]);
const [newMsg, setNewMsg] = useState("");
const [sending, setSending] = useState(false);

useEffect(()=>{ apiFetch("/admin/clients").then(setClients).catch(()=>{}); },[]);
useEffect(()=>{ if(selectedClient) setActiveClient(selectedClient); },[selectedClient]);

useEffect(()=>{
if(!activeClient) return;
apiFetch(`/admin/messages?client_id=${activeClient.id}`).then(setMessages).catch(()=>{});
},[activeClient]);

const send = async () => {
if(!newMsg.trim()||!activeClient) return;
setSending(true);
await apiFetch("/admin/messages", { method:"POST", body:JSON.stringify({client_id:activeClient.id,message:newMsg}) });
setNewMsg("");
apiFetch(`/admin/messages?client_id=${activeClient.id}`).then(setMessages).catch(()=>{});
setSending(false);
};

return (
<div style={{display:"flex",gap:16,height:"calc(100vh - 120px)"}}>
<div style={{width:240,background:"#fff",borderRadius:10,boxShadow:"0 1px 4px rgba(0,0,0,0.08)",overflow:"auto"}}>
<div style={{padding:"12px 16px",borderBottom:"1px solid #edf2f7",fontWeight:600,fontSize:13,color:"#4a5568"}}>Clients</div>
{clients.map(c=>(
<button key={c.id} onClick={()=>{setActiveClient(c);if(onClearClient)onClearClient();}} style={{
display:"block",width:"100%",textAlign:"left",padding:"10px 16px",
background:activeClient?.id===c.id?"#ebf8ff":"transparent",
border:"none",borderTop:"1px solid #edf2f7",cursor:"pointer",position:"relative"
}}>
<div style={{fontSize:13,fontWeight:500,color:"#1a202c"}}>{clientName(c)}</div>
<div style={{fontSize:11,color:"#718096"}}>#{c.mailbox_number||"?"}</div>
{c.unread_messages>0 && <span style={{position:"absolute",right:12,top:"50%",transform:"translateY(-50%)",background:"#e53e3e",color:"#fff",borderRadius:10,fontSize:11,padding:"1px 6px"}}>{c.unread_messages}</span>}
</button>
))}
</div>
<div style={{flex:1,display:"flex",flexDirection:"column",background:"#fff",borderRadius:10,boxShadow:"0 1px 4px rgba(0,0,0,0.08)"}}>
{!activeClient ? (
<div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",color:"#718096"}}>Select a client to view messages</div>
) : (
<>
<div style={{padding:"14px 20px",borderBottom:"1px solid #edf2f7",fontWeight:600,fontSize:14}}>
{clientName(activeClient)} <span style={{color:"#718096",fontWeight:400,fontSize:12}}>#{activeClient.mailbox_number}</span>
</div>
<div style={{flex:1,overflowY:"auto",padding:16,display:"flex",flexDirection:"column",gap:10}}>
{messages.map(m=>(
<div key={m.id} style={{display:"flex",justifyContent:m.sender_type==="admin"?"flex-end":"flex-start"}}>
<div style={{maxWidth:"70%",padding:"10px 14px",borderRadius:12,background:m.sender_type==="admin"?"#4299e1":"#f7fafc",color:m.sender_type==="admin"?"#fff":"#1a202c",fontSize:13}}>
{m.message}
<div style={{fontSize:10,opacity:0.7,marginTop:4}}>{m.created_at?.slice(0,16)}</div>
</div>
</div>
))}
{messages.length===0 && <div style={{textAlign:"center",color:"#718096",marginTop:40}}>No messages yet</div>}
</div>
<div style={{padding:16,borderTop:"1px solid #edf2f7",display:"flex",gap:10}}>
<input value={newMsg} onChange={e=>setNewMsg(e.target.value)} onKeyDown={e=>e.key==="Enter"&&send()} placeholder="Type a message..." style={{...inputStyle,flex:1,marginBottom:0}}/>
<button onClick={send} disabled={sending} style={btnStyle}>Send</button>
</div>
</>
)}
</div>
</div>
);
}

// ─── Documents Tab ────────────────────────────────────────────────────────────
function DocumentsTab({ apiFetch }) {
const [clients, setClients] = useState([]);
const [activeClient, setActiveClient] = useState(null);
const [docs, setDocs] = useState([]);
const [file, setFile] = useState(null);
const [desc, setDesc] = useState("");
const [uploading, setUploading] = useState(false);
const [msg, setMsg] = useState("");

useEffect(() => { apiFetch("/admin/clients").then(setClients).catch(()=>{}); }, []);

const loadDocs = useCallback((clientId) => {
apiFetch(`/admin/clients/${clientId}/documents`).then(setDocs).catch(()=>{});
}, [apiFetch]);

useEffect(() => { if (activeClient) loadDocs(activeClient.id); }, [activeClient]);

const upload = async () => {
if (!file || !activeClient) return setMsg("Select a client and file first");
setUploading(true); setMsg("");
try {
const fd = new FormData();
fd.append("file", file);
if (desc) fd.append("description", desc);
const res = await fetch(API + `/admin/clients/${activeClient.id}/documents`, {
method: "POST",
headers: { Authorization: `Bearer ${localStorage.getItem("em_token")}` },
body: fd,
});
const data = await res.json();
if (!res.ok) throw new Error(data.message || "Upload failed");
setMsg("✅ Uploaded!"); setFile(null); setDesc("");
loadDocs(activeClient.id);
} catch(e) { setMsg("Error: " + e.message); }
setUploading(false);
};

const deleteDoc = async (docId) => {
if (!window.confirm("Delete this document?")) return;
try {
await apiFetch(`/admin/documents/${docId}`, { method: "DELETE" });
setDocs(docs.filter(d => d.id !== docId));
} catch(e) { setMsg("Error: " + e.message); }
};

return (
<div style={{display:"flex",gap:16,height:"calc(100vh - 120px)"}}>
{/* Client List */}
<div style={{width:240,background:"#fff",borderRadius:10,boxShadow:"0 1px 4px rgba(0,0,0,0.08)",overflow:"auto",flexShrink:0}}>
<div style={{padding:"12px 16px",borderBottom:"1px solid #edf2f7",fontWeight:600,fontSize:13,color:"#4a5568"}}>Clients</div>
{clients.map(c=>(
<button key={c.id} onClick={()=>{setActiveClient(c);setMsg("");setDocs([]);}} style={{
display:"block",width:"100%",textAlign:"left",padding:"10px 16px",
background:activeClient?.id===c.id?"#ebf8ff":"transparent",
border:"none",borderTop:"1px solid #edf2f7",cursor:"pointer"
}}>
<div style={{fontSize:13,fontWeight:500,color:"#1a202c"}}>{clientName(c)}</div>
<div style={{fontSize:11,color:"#718096"}}>#{c.mailbox_number||"?"}</div>
</button>
))}
</div>
*div>

{/* Document Panel */}
<div style={{flex:1,display:"flex",flexDirection:"column",background:"#fff",borderRadius:10,boxShadow:"0 1px 4px rgba(0,0,0,0.08)",overflow:"hidden"}}>
{!activeClient ? (
<div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",color:"#718096",fontSize:14}}>
Select a client to view their documents
</div>
) : (
<>
<div style={{padding:"14px 20px",borderBottom:"1px solid #edf2f7",fontWeight:600,fontSize:14}}>
📁 {clientName(activeClient)} <span style={{color:"#718096",fontWeight:400,fontSize:12}}>#{activeClient.mailbox_number}</span>
</div>

{/* Upload Area */}
<div style={{padding:"16px 20px",borderBottom:"1px solid #edf2f7",background:"#f7fafc"}}>
<div style={{display:"flex",gap:12,alignItems:"flex-end",flexWrap:"wrap"}}>
<div style={{flex:2,minWidth:180}}>
<label style={labelStyle}>Upload Document (PDF or Image)</label>
<input type="file" accept=".pdf,image/jpeg,image/png,image/gif,image/webp" onChange={e=>setFile(e.target.files[0])} style={{fontSize:13,width:"100%"}}/>
</div>
<div style={{flex:2,minWidth:180}}>
<label style={labelStyle}>Description (optional)</label>
<input value={desc} onChange={e=>setDesc(e.target.value)} style={{...inputStyle,marginBottom:0}} placeholder="e.g. Lease agreement, USPS 1583..."/>
</div>
<button onClick={upload} disabled={uploading||!file} style={{...btnStyle,flexShrink:0}}>{uploading?"Uploading...":"Upload"}</button>
</div>
{msg && <p style={{color:msg.startsWith("✅")?"#48bb78":"#e53e3e",fontSize:13,marginTop:8,marginBottom:0}}>{msg}</p>}
</div>

{/* Doc List */}
<div style={{flex:1,overflowY:"auto",padding:16}}>
{docs.length===0 ? (
<div style={{textAlign:"center",color:"#718096",marginTop:40}}>No documents yet — upload the first one above</div>
) : (
<div style={{display:"flex",flexDirection:"column",gap:10}}>
{docs.map(d=>(
<div key={d.id} style={{display:"flex",alignItems:"center",padding:"12px 16px",background:"#f7fafc",borderRadius:8,border:"1px solid #e2e8f0"}}>
<span style={{fontSize:28,marginRight:12}}>{d.file_type==="pdf"?"📄":"🖼️"}</span>
<div style={{flex:1,minWidth:0}}>
<div style={{fontWeight:500,fontSize:13,color:"#1a202c",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{d.original_filename}</div>
<div style={{fontSize:11,color:"#718096",marginTop:2}}>
{d.description && <span style={{marginRight:6}}>{d.description} •</span>}
<span style={{color:d.uploaded_by_type==="admin"?"#4299e1":"#48bb78",fontWeight:500}}>
{d.uploaded_by_type==="admin"?"Uploaded by admin":"Uploaded by client"}
</span>
{" • "}{d.created_at?.slice(0,10)}
{" • "}{(d.file_size/1024).toFixed(0)} KB
</div>
</div>
<div style={{display:"flex",gap:8,marginLeft:12,flexShrink:0}}>
<a href={r2Url(d.file_url)} target="_blank" rel="noreferrer" style={{...btnSmall,background:"#4299e1",color:"#fff",textDecoration:"none",display:"inline-flex",alignItems:"center"}}>View</a>
<button onClick={()=>deleteDoc(d.id)} style={{...btnSmall,background:"#e53e3e"}}>Delete</button>
</div>
</div>
))}
</div>
)}
</div>
</>
)}
</div>
</div>
);
}

// ─── Shared Styles ────────────────────────────────────────────────────────────
const inputStyle = {width:"100%",padding:"8px 12px",border:"1px solid #e2e8f0",borderRadius:6,fontSize:13,boxSizing:"border-box",outline:"none"};
const selectStyle = {width:"100%",padding:"8px 12px",border:"1px solid #e2e8f0",borderRadius:6,fontSize:13,background:"#fff",outline:"none"};
const btnStyle = {padding:"9px 18px",background:"#4299e1",color:"#fff",border:"none",borderRadius:6,cursor:"pointer",fontSize:13,fontWeight:500};
const btnOutline = {padding:"9px 18px",background:"#fff",color:"#4a5568",border:"1px solid #e2e8f0",borderRadius:6,cursor:"pointer",fontSize:13};
const btnSmall = {padding:"5px 10px",color:"#fff",border:"none",borderRadius:4,cursor:"pointer",fontSize:12,position:"relative"};
const thStyle = {padding:"10px 14px",textAlign:"left",fontSize:12,fontWeight:600,color:"#718096",textTransform:"uppercase"};
const tdStyle = {padding:"12px 14px",color:"#2d3748"};
const h2Style = {fontSize:20,fontWeight:700,color:"#1a202c",marginBottom:20};
const labelStyle = {fontSize:12,fontWeight:500,color:"#4a5568",display:"block",marginBottom:4};

const STATUS_COLORS = {New:"#4299e1",Opened:"#48bb78",Active:"#48bb78",Pending:"#ed8936",Approved:"#48bb78",Rejected:"#e53e3e",Completed:"#718096",Suspended:"#e53e3e",Cancelled:"#718096",Forward:"#9f7aea",Shred:"#e53e3e",Pickup:"#ed8936"};
const StatusBadge = ({s}) => <span style={{padding:"2px 8px",borderRadius:10,fontSize:11,fontWeight:600,background:(STATUS_COLORS[s]||"#718096")+"22",color:STATUS_COLORS[s]||"#718096"}}>{s}</span>;
const Loading = () => <div style={{textAlign:"center",padding:60,color:"#718096"}}>Loading...</div>;

// ─── App Root ─────────────────────────────────────────────────────────────────
function ForwardingTab({ apiFetch }) {
  const [clients, setClients] = useState([]);
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState({ client_id:"", package:"", postage:"" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [histFor, setHistFor] = useState(null);
  const [hist, setHist] = useState([]);
  const [openForm, setOpenForm] = useState({ client_id:"", amount:"" });
  const load = async () => {
    try { const b = await apiFetch("/admin/fwd/balances"); setRows(Array.isArray(b)?b:[]); } catch(e){}
    try { const c = await apiFetch("/admin/clients"); setClients(Array.isArray(c)?c:(c.clients||[])); } catch(e){}
  };
  useEffect(()=>{ load(); }, []);
  const total = 2 + (Number(form.package)||0) + (Number(form.postage)||0);
  const nameOf = (c) => c.company || c.name || c.user_email || ("Mailbox "+(c.mailbox_number||c.mailbox||""));
  const submit = async () => {
    if(!form.client_id){ setMsg("Pick a client first"); return; }
    setBusy(true); setMsg("");
    try {
      const r = await apiFetch("/admin/fwd/forward", { method:"POST", body: JSON.stringify({ client_id:Number(form.client_id), package:Number(form.package)||0, postage:Number(form.postage)||0 }) });
      setMsg("Recorded $"+Number(r.total).toFixed(2)+" - new balance $"+Number(r.balance).toFixed(2)+(r.low?" - LOW, needs top-up":""));
      setForm({ client_id:"", package:"", postage:"" }); load();
    } catch(e){ setMsg("Error: "+e.message); }
    setBusy(false);
  };
  const setOpening = async (cid, name) => {
    const v = window.prompt("Set opening balance for "+(name||"client")+" ($):", "");
    if(v===null) return;
    try { await apiFetch("/admin/fwd/opening", { method:"POST", body: JSON.stringify({ client_id:cid, amount:Number(v)||0 }) }); load(); } catch(e){ setMsg("Error: "+e.message); }
  };
  const adjust = async (cid, name) => {
    const v = window.prompt("Adjust balance for "+(name||"client")+" (use -5 to subtract, 5 to add):", "");
    if(v===null||v==="") return;
    const note = window.prompt("Note (optional):","")||"";
    try { await apiFetch("/admin/fwd/adjust", { method:"POST", body: JSON.stringify({ client_id:cid, amount:Number(v)||0, note }) }); load(); } catch(e){ setMsg("Error: "+e.message); }
  };
  const saveOpening = async () => {
    if(!openForm.client_id){ setMsg("Pick a client to set a balance"); return; }
    try { await apiFetch("/admin/fwd/opening", { method:"POST", body: JSON.stringify({ client_id:Number(openForm.client_id), amount:Number(openForm.amount)||0 }) }); setMsg("Opening balance set"); setOpenForm({ client_id:"", amount:"" }); load(); } catch(e){ setMsg("Error: "+e.message); }
  };
  const showHist = async (cid) => {
    if(histFor===cid){ setHistFor(null); setHist([]); return; }
    setHistFor(cid);
    try { const h = await apiFetch("/admin/fwd/ledger?client_id="+cid); setHist(Array.isArray(h)?h:[]); } catch(e){ setHist([]); }
  };
  return (
    <div>
      <h2 style={h2Style}>Mail Forwarding</h2>
      <div style={{background:"#fff",border:"1px solid #e2e8f0",borderRadius:12,padding:18,marginBottom:20,maxWidth:560}}>
        <div style={{fontWeight:700,marginBottom:12}}>Record a Forwarding</div>
        <select value={form.client_id} onChange={e=>setForm({...form,client_id:e.target.value})} style={fwdInput}>
          <option value="">Select client...</option>
          {clients.map(c=>(<option key={c.id} value={c.id}>{(c.mailbox_number||c.mailbox||"?")+" - "+nameOf(c)}</option>))}
        </select>
        <div style={{display:"flex",gap:10,marginTop:10}}>
          <div style={{flex:1}}><label style={fwdLbl}>Forwarding fee</label><input value="2.00" disabled style={{...fwdInput,background:"#f7fafc"}}/></div>
          <div style={{flex:1}}><label style={fwdLbl}>Package fee</label><input type="number" step="0.01" value={form.package} onChange={e=>setForm({...form,package:e.target.value})} placeholder="0.00" style={fwdInput}/></div>
          <div style={{flex:1}}><label style={fwdLbl}>Postage</label><input type="number" step="0.01" value={form.postage} onChange={e=>setForm({...form,postage:e.target.value})} placeholder="0.00" style={fwdInput}/></div>
        </div>
        <div style={{marginTop:12,fontSize:15}}>Total this forwarding: <b>{"$"+total.toFixed(2)}</b></div>
        <button onClick={submit} disabled={busy} style={{marginTop:12,background:"#2563eb",color:"#fff",border:"none",borderRadius:8,padding:"10px 18px",fontWeight:700,cursor:"pointer"}}>{busy?"Saving...":"Record Forwarding"}</button>
        {msg && <div style={{marginTop:10,fontSize:14,color:"#2d3748"}}>{msg}</div>}
      </div>
      <div style={{background:"#fff",border:"1px solid #e2e8f0",borderRadius:12,padding:18,marginBottom:20,maxWidth:560}}>
        <div style={{fontWeight:700,marginBottom:8}}>Set a Starting Balance</div>
        <div style={{fontSize:13,color:"#718096",marginBottom:10}}>Use once per forwarding client to enter the balance they already have (from Square).</div>
        <div style={{display:"flex",gap:10}}>
          <select value={openForm.client_id} onChange={e=>setOpenForm({...openForm,client_id:e.target.value})} style={fwdInput}>
            <option value="">Select client...</option>
            {clients.map(c=>(<option key={c.id} value={c.id}>{(c.mailbox_number||c.mailbox||"?")+" - "+nameOf(c)}</option>))}
          </select>
          <input type="number" step="0.01" value={openForm.amount} onChange={e=>setOpenForm({...openForm,amount:e.target.value})} placeholder="0.00" style={{...fwdInput,maxWidth:130}}/>
          <button onClick={saveOpening} style={{background:"#2f855a",color:"#fff",border:"none",borderRadius:8,padding:"9px 16px",fontWeight:700,cursor:"pointer",whiteSpace:"nowrap"}}>Set</button>
        </div>
      </div>
      <div style={{background:"#fff",border:"1px solid #e2e8f0",borderRadius:12,overflow:"hidden",maxWidth:720}}>
        <div style={{padding:"12px 16px",borderBottom:"1px solid #edf2f7",fontWeight:700}}>Balances</div>
        {rows.length===0 && <div style={{padding:16,color:"#718096",fontSize:14}}>No forwarding balances yet. Set an opening balance, or record a forwarding.</div>}
        {rows.map(c=>(
          <div key={c.client_id} style={{borderBottom:"1px solid #f1f5f9"}}>
            <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"10px 16px"}}>
              <div>
                <div style={{fontWeight:600}}>{(c.mailbox||"")+" "+(c.name||"")}</div>
                <div style={{fontSize:12,color:"#718096"}}>{c.email||""}</div>
              </div>
              <div style={{display:"flex",alignItems:"center",gap:10}}>
                <div style={{fontWeight:800,fontSize:16,color:(Number(c.balance)<10?"#e53e3e":"#2f855a")}}>{"$"+Number(c.balance).toFixed(2)}{Number(c.balance)<10?" (low)":""}</div>
                <button onClick={()=>showHist(c.client_id)} style={fwdMini}>History</button>
                <button onClick={()=>adjust(c.client_id,c.name)} style={fwdMini}>Adjust</button>
                <button onClick={()=>setOpening(c.client_id,c.name)} style={fwdMini}>Set</button>
              </div>
            </div>
            {histFor===c.client_id && (
              <div style={{padding:"4px 16px 12px",background:"#f8fafc"}}>
                {hist.length===0 && <div style={{fontSize:12,color:"#718096"}}>No history.</div>}
                {hist.map((h,i)=>(<div key={i} style={{fontSize:12,color:"#4a5568",padding:"3px 0",display:"flex",justifyContent:"space-between"}}><span>{(h.created_at||"").slice(0,16)+" - "+h.kind+(h.note?(" - "+h.note):"")}</span><span style={{color:(Number(h.amount)<0?"#e53e3e":"#2f855a")}}>{(Number(h.amount)<0?"-":"+")+"$"+Math.abs(Number(h.amount)).toFixed(2)+" -> $"+Number(h.balance_after).toFixed(2)}</span></div>))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
const fwdInput={width:"100%",padding:"9px 11px",border:"1px solid #cbd5e0",borderRadius:8,fontSize:14,boxSizing:"border-box"};
const fwdLbl={display:"block",fontSize:12,color:"#718096",marginBottom:4};
const fwdMini={background:"#edf2f7",border:"1px solid #cbd5e0",borderRadius:6,padding:"5px 10px",fontSize:12,cursor:"pointer",fontWeight:600};


export default function AdminDashboard() {
const { user, login, logout, apiFetch, loading } = useAuth();
const [tab, setTab] = useState("dashboard");
const [stats, setStats] = useState(null);
const [msgClient, setMsgClient] = useState(null);

useEffect(()=>{
if(!user) return;
apiFetch("/admin/stats").then(setStats).catch(()=>{});
const iv = setInterval(()=>apiFetch("/admin/stats").then(setStats).catch(()=>{}), 30000);
return ()=>clearInterval(iv);
},[user]);

const openMessage = (client) => { setMsgClient(client); setTab("messages"); };

if (loading) return <Loading/>;
if (!user) return <LoginScreen onLogin={login}/>;

return (
<div style={{display:"flex",fontFamily:"'Inter',system-ui,sans-serif",minHeight:"100vh",background:"#f0f4f8"}}>
<Sidebar active={tab} onChange={setTab} stats={stats} onLogout={logout}/>
<main style={{flex:1,padding:28,overflowY:"auto"}}>
{tab==="dashboard" && <DashboardTab apiFetch={apiFetch}/>}
{tab==="mail" && <MailTab apiFetch={apiFetch}/>}
{tab==="requests" && <RequestsTab apiFetch={apiFetch}/>}
{tab==="clients" && <ClientsTab apiFetch={apiFetch} onMessage={openMessage}/>}
{tab==="payments"  && <PaymentsTab apiFetch={apiFetch}/>}
        {tab==="messages" && <MessagesTab apiFetch={apiFetch} selectedClient={msgClient} onClearClient={()=>setMsgClient(null)}/>}
{tab==="forwarding" && <ForwardingTab apiFetch={apiFetch}/>}
          {tab==="documents" && <DocumentsTab apiFetch={apiFetch}/>}
</main>
</div>
);
}
