import { useEffect, useRef, useState } from 'react';
import { Activity, Camera, Check, Clapperboard, Download, FileVideo, Link2, Pause, Play, Radio, Scissors, Square, Upload, Video, X } from 'lucide-react';
import './v2.css';

type Source = 'file' | 'live' | 'youtube';
type Clip = { id:string; name:string; tag:string; start:number; end:number; source:Source; blob?:Blob; url?:string; status:string };
type Chunk = { at:number; data:Blob };
const TAGS=['Action positive','Action à corriger','Transition','Attaque placée','Défense','Coup de pied arrêté','Occasion / But','Autre'];
const uid=()=>Math.random().toString(36).slice(2,10);
const time=(n:number)=>{const s=Math.max(0,n||0);return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(Math.floor(s%60)).padStart(2,'0')}`};
const mime=()=>['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(x=>MediaRecorder.isTypeSupported(x))||'';

declare global { interface Window { YT?:any; onYouTubeIframeAPIReady?:()=>void } }

export default function V2App(){
 const [source,setSource]=useState<Source>('file');
 const [fileUrl,setFileUrl]=useState(''); const [fileName,setFileName]=useState('');
 const [youtubeUrl,setYoutubeUrl]=useState(''); const [youtubeId,setYoutubeId]=useState('');
 const [live,setLive]=useState(false); const [recording,setRecording]=useState(false);
 const [clips,setClips]=useState<Clip[]>([]); const [tag,setTag]=useState(TAGS[0]);
 const [preRoll,setPreRoll]=useState(5); const [postRoll,setPostRoll]=useState(5);
 const [inPoint,setInPoint]=useState<number|null>(null); const [outPoint,setOutPoint]=useState<number|null>(null);
 const [currentTime,setCurrentTime]=useState(0); const [duration,setDuration]=useState(0);
 const [notice,setNotice]=useState(''); const [busy,setBusy]=useState(false);
 const video=useRef<HTMLVideoElement>(null); const liveVideo=useRef<HTMLVideoElement>(null); const fileInput=useRef<HTMLInputElement>(null);
 const stream=useRef<MediaStream|null>(null); const recorder=useRef<MediaRecorder|null>(null); const chunks=useRef<Chunk[]>([]); const initChunk=useRef<Blob|null>(null); const liveStartedAt=useRef(0);
 const ytHost=useRef<HTMLDivElement>(null); const ytPlayer=useRef<any>(null); const ytTimer=useRef<number>(0);

 const notify=(s:string)=>{setNotice(s);window.setTimeout(()=>setNotice(''),2800)};
 const stopLive=()=>{try{recorder.current?.stop()}catch{};stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;setLive(false);setRecording(false)};
 useEffect(()=>()=>{stopLive();if(fileUrl)URL.revokeObjectURL(fileUrl);if(ytPlayer.current)ytPlayer.current.destroy?.();window.clearInterval(ytTimer.current)},[]);

 const loadFile=(f?:File)=>{if(!f)return;if(fileUrl)URL.revokeObjectURL(fileUrl);const u=URL.createObjectURL(f);setFileUrl(u);setFileName(f.name);setSource('file');setCurrentTime(0);setDuration(0);setInPoint(null);setOutPoint(null);notify('Vidéo chargée. Tu peux créer et exporter des clips.')};
 const startLive=async()=>{try{const s=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:1920},height:{ideal:1080}},audio:true});stream.current=s;if(liveVideo.current){liveVideo.current.srcObject=s;await liveVideo.current.play()}chunks.current=[];initChunk.current=null;liveStartedAt.current=performance.now();const r=new MediaRecorder(s,mime()?{mimeType:mime()}:undefined);recorder.current=r;r.ondataavailable=e=>{if(e.data.size){if(!initChunk.current)initChunk.current=e.data;chunks.current.push({at:performance.now(),data:e.data});const cutoff=performance.now()-75000;chunks.current=chunks.current.filter(c=>c.at>=cutoff)}};r.start(500);setLive(true);setRecording(true);setSource('live');notify('Direct actif : buffer glissant de 75 secondes.')}catch(e){notify('Accès caméra/micro refusé ou indisponible.')}};
 const tagLive=()=>{const mark=performance.now();const label=tag;const before=preRoll*1000;const after=postRoll*1000;notify(`Action marquée · capture de ${preRoll}s avant et ${postRoll}s après…`);window.setTimeout(()=>{const selected=chunks.current.filter(c=>c.data!==initChunk.current&&c.at>=mark-before&&c.at<=mark+after).map(c=>c.data);if(!selected.length||!initChunk.current){notify('Buffer insuffisant pour créer ce clip.');return}const blob=new Blob([initChunk.current,...selected],{type:recorder.current?.mimeType||'video/webm'});const url=URL.createObjectURL(blob);setClips(v=>[{id:uid(),name:label+' · '+time((mark-liveStartedAt.current)/1000),tag:label,start:Math.max(0,(mark-liveStartedAt.current-before)/1000),end:(mark-liveStartedAt.current+after)/1000,source:'live',blob,url,status:'Clip live prêt à exporter'},...v]);notify('Clip live créé et prêt à exporter.')},after)};
 const markIn=()=>{const t=source==='youtube'?(ytPlayer.current?.getCurrentTime?.()||0):(video.current?.currentTime||0);setInPoint(t);setOutPoint(null);notify('Point IN enregistré.')};
 const markOut=()=>{const t=source==='youtube'?(ytPlayer.current?.getCurrentTime?.()||0):(video.current?.currentTime||0);if(inPoint===null||t<=inPoint){notify('Place un point IN avant le point OUT.');return}setOutPoint(t);notify('Point OUT enregistré.')};
 const addReplayClip=()=>{if(inPoint===null||outPoint===null||outPoint<=inPoint){notify('Définis d’abord les points IN et OUT.');return}const item:Clip={id:uid(),name:`Séquence ${clips.length+1}`,tag,start:inPoint,end:outPoint,source,status:source==='youtube'?'Référence YouTube · timecodes uniquement':'Prêt à exporter'};setClips(v=>[item,...v]);notify(source==='youtube'?'Séquence référencée (YouTube ne fournit pas de fichier exportable ici).':'Séquence ajoutée. Utilise Exporter pour créer le fichier vidéo.')};
 const exportReplay=async(c:Clip)=>{const el=video.current as any;if(!el?.captureStream){notify('Capture vidéo non prise en charge par ce navigateur.');return}setBusy(true);try{el.pause();el.currentTime=c.start;await new Promise<void>(resolve=>{const f=()=>{el.removeEventListener('seeked',f);resolve()};el.addEventListener('seeked',f,{once:true})});const s=el.captureStream();const r=new MediaRecorder(s,mime()?{mimeType:mime()}:undefined);const parts:Blob[]=[];r.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};const done=new Promise<Blob>(resolve=>{r.onstop=()=>resolve(new Blob(parts,{type:r.mimeType||'video/webm'}))});r.start(250);await el.play();await new Promise<void>(resolve=>{const check=()=>{if(el.currentTime>=c.end){el.pause();resolve()}else requestAnimationFrame(check)};check()});r.stop();const blob=await done;s.getTracks().forEach((t:MediaStreamTrack)=>t.stop());const url=URL.createObjectURL(blob);setClips(v=>v.map(x=>x.id===c.id?{...x,blob,url,status:'Fichier vidéo exportable'}:x));download(blob,`${safe(c.name)}.webm`);notify('Clip vidéo exporté.')}catch{notify('Impossible de capturer ce segment dans ce navigateur.')}finally{setBusy(false)}};
 const download=(blob:Blob,name:string)=>{const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download=name;a.click();window.setTimeout(()=>URL.revokeObjectURL(u),3000)};
 const safe=(s:string)=>s.toLowerCase().replace(/[^a-z0-9-]+/g,'-').replace(/^-|-$/g,'')||'clip';
 const exportClip=(c:Clip)=>{if(c.blob){download(c.blob,`${safe(c.name)}.webm`);return}if(c.source==='file'){void exportReplay(c);return}notify('Cette séquence est un repère YouTube : le fichier source ne peut pas être extrait depuis le lecteur intégré.')};
 const loadYoutube=()=>{const m=youtubeUrl.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|live\/|embed\/|shorts\/))([\w-]{11})/);if(!m){notify('Lien YouTube non reconnu.');return}setYoutubeId(m[1]);setSource('youtube');setInPoint(null);setOutPoint(null)};
 useEffect(()=>{if(source!=='youtube'||!youtubeId||!ytHost.current)return;let dead=false;const init=()=>{if(dead||!window.YT?.Player||!ytHost.current)return;ytPlayer.current=new window.YT.Player(ytHost.current,{videoId:youtubeId,playerVars:{playsinline:1,rel:0},events:{onReady:(e:any)=>setDuration(e.target.getDuration()||0),onStateChange:()=>{window.clearInterval(ytTimer.current);ytTimer.current=window.setInterval(()=>{if(ytPlayer.current){setCurrentTime(ytPlayer.current.getCurrentTime?.()||0);setDuration(ytPlayer.current.getDuration?.()||0)}},250)}}})};if(window.YT?.Player)init();else{let s=document.querySelector<HTMLScriptElement>('script[data-youtube-api]');if(!s){s=document.createElement('script');s.src='https://www.youtube.com/iframe_api';s.dataset.youtubeApi='true';document.head.appendChild(s)}window.onYouTubeIframeAPIReady=init;s.addEventListener('load',init)}return()=>{dead=true;window.clearInterval(ytTimer.current);ytPlayer.current?.destroy?.();ytPlayer.current=null}},[source,youtubeId]);
 const playClip=(c:Clip)=>{if(c.source==='file'&&video.current){video.current.currentTime=c.start;void video.current.play()}else if(c.source==='youtube'&&ytPlayer.current){ytPlayer.current.seekTo(c.start,true);ytPlayer.current.playVideo()}};
 const removeClip=(id:string)=>setClips(v=>v.filter(c=>c.id!==id));
 const sourceTitle=source==='file'?'Replay vidéo':source==='live'?'Direct caméra':'YouTube';
 return <div className="v2-shell">
  <header className="v2-top"><div className="v2-brand"><span className="v2-logo"><Activity/></span><div><b>TACTICAL VIDEO ANALYST</b><small>STUDIO · VERSION 2</small></div></div><div className="v2-version">BÊTA V2</div></header>
  <main className="v2-layout">
   <section className="v2-main">
    <div className="v2-heading"><div><span className="v2-eyebrow">MOTEUR DE SÉQUENÇAGE</span><h1>Analyse & clips vidéo</h1><p>Un espace unique pour capturer, classer et revoir les moments importants.</p></div><span className="v2-source-pill"><Radio size={14}/>{sourceTitle}</span></div>
    <div className="v2-source-tabs">
     <button className={source==='file'?'active':''} onClick={()=>setSource('file')}><FileVideo/> Replay / fichier</button>
     <button className={source==='live'?'active':''} onClick={()=>setSource('live')}><Camera/> Direct / caméra</button>
     <button className={source==='youtube'?'active':''} onClick={()=>setSource('youtube')}><Link2/> YouTube</button>
    </div>
    {source==='file'&&<div className="v2-source-tools"><input ref={fileInput} type="file" accept="video/*" hidden onChange={e=>loadFile(e.target.files?.[0])}/><button className="v2-action" onClick={()=>fileInput.current?.click()}><Upload size={16}/> Importer une vidéo</button><span>{fileName||'MP4, WebM ou autre format pris en charge par le navigateur'}</span></div>}
    {source==='live'&&<div className="v2-source-tools"><button className={live?'v2-danger':'v2-action'} onClick={live?stopLive:()=>void startLive()}>{live?<><Square size={15}/> Arrêter le direct</>:<><Camera size={16}/> Démarrer caméra + micro</>}</button><span>{live?'Buffer circulaire actif · conservation des 75 dernières secondes':'Autorise la caméra et le micro pour démarrer la capture locale.'}</span></div>}
    {source==='youtube'&&<div className="v2-source-tools"><input value={youtubeUrl} onChange={e=>setYoutubeUrl(e.target.value)} placeholder="Colle le lien d’une vidéo ou d’un live YouTube"/><button className="v2-action" onClick={loadYoutube}>Charger</button></div>}
    <div className="v2-player">
     {source==='file'&&<>{fileUrl?<video ref={video} src={fileUrl} controls playsInline onTimeUpdate={e=>setCurrentTime(e.currentTarget.currentTime)} onLoadedMetadata={e=>setDuration(e.currentTarget.duration)}/>:<div className="v2-empty"><Video/><b>Importe un replay pour commencer</b><span>Les clips pourront être découpés puis exportés en fichier vidéo.</span><button className="v2-action" onClick={()=>fileInput.current?.click()}>Choisir un fichier</button></div>}</>}
     {source==='live'&&<>{live?<video ref={liveVideo} autoPlay muted playsInline/>:<div className="v2-empty"><Camera/><b>Prêt pour le direct</b><span>La caméra sera enregistrée localement dans un buffer glissant.</span><button className="v2-action" onClick={()=>void startLive()}>Démarrer le direct</button></div>}</>}
     {source==='youtube'&&<>{youtubeId?<div className="v2-youtube" ref={ytHost}/>:<div className="v2-empty"><Link2/><b>Analyse d’une vidéo YouTube</b><span>Les séquences seront enregistrées comme timecodes, sans extraction du média.</span></div>}</>}
    </div>
    <div className="v2-player-footer"><span>{source==='live'?(live?'● CAPTURE ACTIVE':'DIRECT INACTIF'):source==='youtube'?'LECTEUR YOUTUBE':fileName||'AUCUNE VIDÉO CHARGÉE'}</span><b>{time(currentTime)} <i>/ {time(duration)}</i></b></div>
    {source!=='live'&&<div className="v2-marking"><div className="v2-mark-values"><div><small>IN</small><b>{inPoint===null?'--:--':time(inPoint)}</b></div><div><small>OUT</small><b>{outPoint===null?'--:--':time(outPoint)}</b></div><div><small>DURÉE</small><b>{inPoint!==null&&outPoint!==null?time(outPoint-inPoint):'--:--'}</b></div></div><div className="v2-mark-actions"><button onClick={markIn} disabled={!fileUrl&&source!=='youtube'}>IN · I</button><button onClick={markOut} disabled={inPoint===null}>OUT · O</button><button className="v2-action" onClick={addReplayClip} disabled={inPoint===null||outPoint===null}> <Scissors size={15}/> Créer le clip</button></div></div>}
    {source==='live'&&<div className="v2-live-controls"><div className="v2-prepost"><label>Pré-roll <b>{preRoll}s</b><input type="range" min="0" max="20" value={preRoll} onChange={e=>setPreRoll(Number(e.target.value))}/></label><label>Post-roll <b>{postRoll}s</b><input type="range" min="0" max="20" value={postRoll} onChange={e=>setPostRoll(Number(e.target.value))}/></label></div><div className="v2-tag-grid">{TAGS.map(t=><button key={t} className={tag===t?'chosen':''} onClick={()=>setTag(t)}>{t}</button>)}</div><button className="v2-tag-now" disabled={!live||!recording} onClick={tagLive}><Radio size={17}/> TAGUER L’ACTION ET CRÉER LE CLIP <small>−{preRoll}s / +{postRoll}s</small></button></div>}
   </section>
   <aside className="v2-library"><div className="v2-library-head"><div><span className="v2-eyebrow">COLLECTION</span><h2>Mes clips</h2></div><span>{clips.length}</span></div><div className="v2-library-info"><Clapperboard/><div><b>Séquences du match</b><small>Clips vidéo exportables et repères YouTube au même endroit.</small></div></div>
    <div className="v2-clips">{clips.length===0?<div className="v2-no-clips"><Scissors/><b>Aucun clip pour le moment</b><span>Crée un clip depuis un replay ou tague une action en direct.</span></div>:clips.map(c=><article className="v2-clip" key={c.id}><div className="v2-clip-icon"><Video size={16}/></div><div className="v2-clip-content"><b>{c.name}</b><span>{c.tag}</span><small>{time(c.start)} → {time(c.end)} · {c.status}</small></div><div className="v2-clip-actions">{c.source!=='live'&&c.source!=='youtube'&&<button title="Lire" onClick={()=>playClip(c)}><Play size={14}/></button>}<button title="Exporter" onClick={()=>exportClip(c)} disabled={busy||c.source==='youtube'}><Download size={14}/></button><button title="Supprimer" onClick={()=>removeClip(c.id)}><X size={14}/></button></div></article>)}</div>
    <div className="v2-library-foot"><Check size={15}/><span>Traitement local dans le navigateur. Les fichiers vidéo ne sont pas envoyés sur un serveur.</span></div>
   </aside>
  </main>
  <footer className="v2-footer"><span>TACTICAL VIDEO ANALYST · BÊTA V2</span><span>Direct · Replay · YouTube · iPad · Ordinateur · Smartphone</span></footer>
  {notice&&<div className="v2-toast">{notice}</div>}
 </div>
}
