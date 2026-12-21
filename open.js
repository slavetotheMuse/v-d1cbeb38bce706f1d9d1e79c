'use strict';
(async () => {
  const token = /^#([A-Za-z0-9_-]{43})(?:\.[a-z0-9-]+)?$/.exec(location.hash)?.[1];
  const note = document.querySelector('#message');
  const recheck = () => location.reload();
  window.addEventListener('hashchange', recheck);
  if (!token) return;
  if (!window.crypto?.subtle) {
    note.textContent = 'Please open this link in a current browser over HTTPS.';
    return;
  }
  note.textContent = 'Opening the exhibition…';
  try {
    const raw = atob(token.replace(/-/g,'+').replace(/_/g,'/') + '=');
    const key = await crypto.subtle.importKey('raw',Uint8Array.from(raw,c=>c.charCodeAt(0)),{name:'AES-GCM'},false,['decrypt']);
    // Refresh the small viewer on entry. Its release ID versions every installation and detail.
    let revision = Date.now().toString(36);
    async function read(file) {
      const response = await fetch('./'+file+'?v='+revision,{credentials:'omit',referrerPolicy:'no-referrer',mode:'same-origin',redirect:'error'});
      if (!response.ok) throw new Error('Unavailable');
      const b = new Uint8Array(await response.arrayBuffer());
      if(file==='view.dat') revision = Array.from(b.subarray(0,12), x=>x.toString(16).padStart(2,'0')).join('');
      return crypto.subtle.decrypt({name:'AES-GCM',iv:b.subarray(0,12),additionalData:new TextEncoder().encode(file)},key,b.subarray(12));
    }
    const page = JSON.parse(new TextDecoder().decode(await read('view.dat')));
    const cache = new Map();
    function getFile(name) {
      if (!Object.hasOwn(page.files,name)) return Promise.reject(new Error('Unavailable'));
      if (!cache.has(name)) {
        const file = page.files[name];
        const type = name.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg';
        cache.set(name,read(file).then(buf => URL.createObjectURL(new Blob([buf],{type})))
          .catch(err=>{cache.delete(name);throw err}));
      }
      return cache.get(name);
    }
    const nav = {
      get hash(){return '#'+(location.hash.split('.')[1]||'entry')},
      set hash(id){location.hash = token+'.'+id.replace(/^#/,'')},
      url(id){return '#'+token+'.'+id}
    };
    const moduleURL = URL.createObjectURL(new Blob(['export default async function start(getFile,nav){\n',page.js,'\n}'],{type:'text/javascript'}));
    const {default:start} = await import(moduleURL);
    URL.revokeObjectURL(moduleURL);
    window.removeEventListener('hashchange',recheck);
    window.addEventListener('hashchange',()=>{
      if(location.hash.split('.')[0]!=='#'+token) {
        document.body.replaceChildren();
        location.reload();
      }
    });
    document.querySelector('#theme').textContent = page.css;
    document.title = page.title;
    document.body.innerHTML = page.body;
    for(const a of document.querySelectorAll('a[href^="#"]:not(#catalog)')) a.href=nav.url(a.getAttribute('href').slice(1));
    await start(getFile,nav);
  } catch (error) {
    if (!note.isConnected) {
      document.body.replaceChildren(note);
      note.style.cssText='margin:2rem;color:#ede1cb';
    }
    note.textContent = error.name === 'OperationError' ? 'Please open the complete invitation link.' : 'Couldn’t open the exhibition. Check your connection and reload this page.';
  }
})();
