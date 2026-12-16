// CDP uses viewport coordinates. Sample the actual hit target twice across
// render frames so a layout shift, scroll animation, disabled control or
// overlay is never mistaken for a clickable button. The caller may wait for
// readiness; it must dispatch the actual click only once, never retry a move.
export function stableControlPoint(expression) {
  return `(async()=>{
    const select=()=> (${expression});
    const control=select();
    const actionable=e=>e&&e.isConnected&&!e.disabled&&e.getAttribute('aria-disabled')!=='true'&&!e.closest('[inert]');
    if(!actionable(control))return null;
    control.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
    const sample=()=>{
      if(!actionable(control)||select()!==control)return null;
      const rect=control.getBoundingClientRect();
      if(rect.width<=0||rect.height<=0)return null;
      const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
      if(!Number.isFinite(x)||!Number.isFinite(y))return null;
      const hit=document.elementFromPoint(x,y);
      if(!hit||!control.contains(hit))return null;
      return {x,y,width:rect.width,height:rect.height};
    };
    const first=sample();
    if(!first)return null;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    const second=sample();
    if(!second||['x','y','width','height'].some(key=>Math.abs(first[key]-second[key])>0.25))return null;
    return {x:second.x,y:second.y};
  })()`;
}
