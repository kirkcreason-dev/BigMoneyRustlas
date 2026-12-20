// Safari's visible viewport changes when browser chrome opens, rotates or restores.
// Embedded games receive their available size from the containing iframe.
export function fitGameViewport(win, app) {
  let frame=0;
  const sync=()=>{
    frame=0;
    const v=win.parent===win?win.visualViewport:null;
    const bounds={width:v?.width||win.innerWidth,height:v?.height||win.innerHeight,left:v?.offsetLeft||0,top:v?.offsetTop||0};
    for(const [key,value] of Object.entries(bounds))app.style.setProperty(`--view-${key}`,`${value}px`);
  };
  const schedule=()=>{if(!frame)frame=win.requestAnimationFrame(sync);};
  for(const event of ['resize','orientationchange','pageshow'])win.addEventListener(event,schedule);
  win.visualViewport?.addEventListener('resize',schedule);
  win.visualViewport?.addEventListener('scroll',schedule);
  win.document.addEventListener('visibilitychange',schedule);
  sync();
}
