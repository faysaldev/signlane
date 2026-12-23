/** What the first requests of the signing page answered, before the page's code was there. */
export interface Early { id: string; token?: string; opened: boolean; status: number; text: string }
declare global { interface Window { __sign?: { id: string; result: Promise<Early> } } }
/**
 * Runs while the page's code is still on its way, so a slow phone does both at once.
 * It swaps the secret part of the link for a cookie, takes it out of the address bar and asks for the request.
 */
export const EARLY_SCRIPT = `(function(){var id=location.pathname.split('/')[2],m=/#token=([\\w-]+)/.exec(location.hash),token=m&&m[1],opened=!token;
if(!/^[\\w-]+$/.test(id||''))return;if(token)history.replaceState(history.state,'',location.pathname);
function get(p,o){return fetch('/api/sign/'+id+p,o).then(function(r){return r.text().then(function(t){return{ok:r.ok,status:r.status,text:t}})})}
function out(r){return{id:id,token:token||undefined,opened:opened,status:r.status,text:r.text}}
var first=token?get('/open',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:token})}):Promise.resolve({ok:true});
window.__sign={id:id,result:first.then(function(r){if(!r.ok)return out(r);opened=true;return get('').then(out)}).catch(function(){return out({status:0,text:''})})}})()`;
