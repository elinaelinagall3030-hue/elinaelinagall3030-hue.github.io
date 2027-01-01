const filters = [...document.querySelectorAll('[data-filter]')];
const cards = [...document.querySelectorAll('.project-card')];
const projectGrid = document.querySelector('.project-grid');
document.querySelectorAll('[data-plan-step]').forEach(button => {
  const track = button.closest('.plan-carousel').querySelector('.plan-track');
  button.addEventListener('click', () => {
    const count = track.children.length;
    const current = Math.round(track.scrollLeft / track.clientWidth);
    const next = (current + Number(button.dataset.planStep) + count) % count;
    track.scrollTo({
      left: next * track.clientWidth,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    });
  });
});
if (projectGrid) {
  const progress = document.querySelector('.project-progress');
  const section = projectGrid.closest('.projects-section');
  const reducedMotion = matchMedia('(prefers-reduced-motion:reduce)');
  let target = null, wheelEnd, lastWheel = 0, wheelDelta = 0;
  const moveByCard = direction => {
    const first = projectGrid.querySelector('.project-card:not([hidden])');
    if (!first) return;
    const limit = projectGrid.scrollWidth - projectGrid.clientWidth;
    const step = first.getBoundingClientRect().width + parseFloat(getComputedStyle(projectGrid).columnGap);
    const index = Math.round((target ?? projectGrid.scrollLeft) / step);
    target = Math.min(limit,Math.max(0,(index + direction)*step));
    projectGrid.scrollTo({left:target,behavior:reducedMotion.matches?'instant':'smooth'});
    clearTimeout(wheelEnd);
    wheelEnd=setTimeout(()=>{target=null},500);
  };
  const showProgress = () => {
    const travel = projectGrid.scrollWidth-projectGrid.clientWidth;
    const pos = Math.max(0,Math.min(travel,projectGrid.scrollLeft));
    progress.style.setProperty('--progress',(projectGrid.clientWidth+pos)/projectGrid.scrollWidth);
    document.querySelector('[data-project-prev]').disabled = pos <= 1;
    document.querySelector('[data-project-next]').disabled = pos >= travel-1;
  };
  projectGrid.addEventListener('scroll', showProgress, {passive:true});
  new ResizeObserver(showProgress).observe(projectGrid);
  section.addEventListener('wheel', event => {
    if (event.ctrlKey || event.metaKey || event.defaultPrevented) return;
    const sideways = Math.abs(event.deltaX)>Math.abs(event.deltaY);
    if (sideways && projectGrid.contains(event.target)) return;
    const delta = sideways ? event.deltaX : event.deltaY;
    if (!delta) return;
    const limit = projectGrid.scrollWidth - projectGrid.clientWidth;
    if (limit <= 1 || (delta > 0 ? projectGrid.scrollLeft >= limit - 1 : projectGrid.scrollLeft <= 1)) return;
    event.preventDefault();
    const elapsed=event.timeStamp-lastWheel;
    lastWheel=event.timeStamp;
    if(elapsed>160 || wheelDelta*delta<0) wheelDelta=0;
    wheelDelta += event.deltaMode ? delta*40 : delta;
    if(Math.abs(wheelDelta)<32 && elapsed<160) return;
    if(target!==null && elapsed<75 && Math.abs(delta)<75) return;
    wheelDelta=0;
    moveByCard(Math.sign(delta));
  }, {passive:false});
  section.addEventListener('pointerdown',()=>{target=null;wheelDelta=0},{passive:true});
  document.querySelectorAll('[data-project-prev],[data-project-next]').forEach(button => {
    button.addEventListener('click', () => moveByCard(button.hasAttribute('data-project-prev') ? -1 : 1));
  });
}
filters.forEach(button => {
  button.addEventListener('click', () => {
    filters.forEach(filter => filter.setAttribute('aria-pressed', String(filter === button)));
    cards.forEach(card => {
      card.hidden = button.dataset.filter !== 'all' && !card.dataset.tags.split(' ').includes(button.dataset.filter);
    });
    projectGrid.scrollTo({left:0, behavior:'instant'});
    projectGrid.dispatchEvent(new Event('scroll'));
  });
});

const backToTop = document.querySelector('.back-to-top');
if (backToTop) {
  const updateBackToTop = () => {
    backToTop.hidden = window.scrollY < Math.min(360, window.innerHeight / 2);
  };
  window.addEventListener('scroll', updateBackToTop, {passive:true});
  window.addEventListener('pageshow', updateBackToTop);
  window.addEventListener('resize', updateBackToTop);
  backToTop.addEventListener('click', () => {
    document.querySelector('.site-header .mark').focus({preventScroll:true});
  });
  updateBackToTop();
}

const projectVideos = document.querySelectorAll('.project-video video');
if (projectVideos.length && 'IntersectionObserver' in window) {
  const start = video => {
    video.muted = true;
    if (video.paused && !document.hidden) video.play().catch(() => {});
  };
  const visible = new Set();
  const warmup = new IntersectionObserver(entries => {
    for (const {target:video,isIntersecting} of entries) {
      if (!isIntersecting) continue;
      video.preload=navigator.connection?.saveData ? 'metadata' : 'auto';
      warmup.unobserve(video);
    }
  },{rootMargin:'0px 0px '+Math.round(innerHeight*2.5)+'px 0px'});
  const observer = new IntersectionObserver(entries => {
    for (const {target: video, isIntersecting} of entries) {
      if (isIntersecting) {
        visible.add(video);
        start(video);
      } else {
        visible.delete(video);
        video.pause();
      }
    }
  });
  projectVideos.forEach(video => { warmup.observe(video); observer.observe(video); });
  document.addEventListener('visibilitychange',()=>visible.forEach(video => document.hidden ? video.pause() : start(video)));
  document.addEventListener('touchend',()=>visible.forEach(start),{passive:true});
}

const dialog = document.querySelector('dialog');
const links = [...document.querySelectorAll('.zoom-link')];
links.forEach(link=>{
  const img=link.querySelector('img');
  if(!link.classList.contains('cover-link') && +img.getAttribute('width')/+img.getAttribute('height') > 2.2)
    link.classList.add('wide-drawing');
});
if (dialog && dialog.showModal && links.length) {
  const viewport = dialog.querySelector('.viewer-image');
  const photo = viewport.querySelector('img');
  const caption = dialog.querySelector('.viewer-caption');
  const less = dialog.querySelector('[data-less]');
  const more = dialog.querySelector('[data-more]');
  let current = 0;
  let zoom = 100;
  let opener;
  let touchStart;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const strip = dialog.querySelector('.viewer-strip');
  const thumbs = links.map((link, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', link.dataset.caption);
    const thumbnail = document.createElement('img');
    const preview = link.querySelector('img');
    thumbnail.dataset.src = preview.srcset.split(' ')[0] || preview.src;
    thumbnail.alt = '';
    thumbnail.loading = 'lazy';
    button.append(thumbnail);
    button.onclick = () => show(index, Math.sign(index-current));
    strip.append(button);
    return button;
  });
  const tones = ['#ece5dc','#e7e9e8','#eeeae4','#e5e9ec'];
  photo.addEventListener('load', () => {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(photo,0,0,1,1);
      const rgb = [...ctx.getImageData(0,0,1,1).data].slice(0,3);
      dialog.style.setProperty('--frame-tone', 'rgb('+rgb.map(v=>Math.round(255*.72+v*.28)).join(' ')+')');
    } catch {
      // Local file previews can block pixel reads.
    }
  });

  function scale(amount, x, y) {
    const frame = viewport.getBoundingClientRect();
    const before = photo.getBoundingClientRect();
    x ??= frame.left + frame.width/2;
    y ??= frame.top + frame.height/2;
    const px = Math.min(1,Math.max(0,(x-before.left)/before.width));
    const py = Math.min(1,Math.max(0,(y-before.top)/before.height));
    const max = matchMedia('(max-width:760px)').matches ? 800 : 500;
    zoom = Math.min(max, Math.max(100, amount));
    viewport.classList.remove('is-zoomed');
    if (zoom>100) {
      photo.style.setProperty('--zoom', photo.getBoundingClientRect().width*zoom/100+'px');
      viewport.classList.add('is-zoomed');
      const after = photo.getBoundingClientRect();
      viewport.scrollBy(after.left+px*after.width-x,after.top+py*after.height-y);
    }
    less.disabled = zoom === 100;
    more.disabled = zoom === max;
  }

  function show(index, direction = 0) {
    current = (index + links.length) % links.length;
    const item = links[current];
    photo.src = item.href;
    dialog.style.setProperty('--frame-tone', item.dataset.tone || tones[current % tones.length]);
    thumbs.forEach((button, i) => button.setAttribute('aria-current', String(i === current)));
    if(dialog.open) thumbs[current].scrollIntoView({block:'nearest',inline:'nearest'});
    if(direction && !reduced.matches && photo.animate) {
      photo.getAnimations().forEach(animation => animation.cancel());
      photo.animate([{opacity:.3,transform:'translateX('+ (direction*22) +'px) scale(.985)'},{opacity:1,transform:'none'}],{duration:270,easing:'ease-out'});
    }
    photo.alt = item.dataset.caption;
    caption.textContent = (current+1)+' / '+links.length+' · '+photo.alt;
    scale(100);
    viewport.scrollTo(0,0);
  }

  links.forEach((link,index) => link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    opener = link;
    show(index);
    dialog.showModal();
    thumbs.forEach(button=>{
      const img=button.firstElementChild;
      if(!img.src) img.src=img.dataset.src;
    });
    thumbs[index].scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
    dialog.querySelector('[data-close]').focus({preventScroll:true});
  }));
  dialog.querySelector('[data-prev]').onclick = () => show(current-1,-1);
  dialog.querySelector('[data-next]').onclick = () => show(current+1,1);
  dialog.querySelector('[data-close]').onclick = () => dialog.close();
  more.onclick = () => scale(zoom+50);
  less.onclick = () => scale(zoom-50);
  dialog.addEventListener('close', () => opener.focus({preventScroll:true}));
  dialog.addEventListener('keydown', event => {
    if (event.target === viewport && zoom > 100) return;
    if (event.key === 'ArrowLeft') show(current-1,-1);
    if (event.key === 'ArrowRight') show(current+1,1);
  });
  let pinch, lastTap;
  const distance=([a,b])=>Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
  viewport.addEventListener('touchstart', event => {
    if(event.touches.length===2) {
      pinch={distance:distance(event.touches),zoom};
      lastTap=null;
    }
    touchStart = zoom === 100 && event.touches.length === 1 ? event.touches[0] : null;
  }, {passive:true});
  viewport.addEventListener('touchmove',event=>{
    if (!pinch || event.touches.length!==2) return;
    if (event.cancelable) event.preventDefault();
    const [a,b]=event.touches;
    scale(pinch.zoom*distance(event.touches)/pinch.distance,(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2);
  },{passive:false});
  viewport.addEventListener('touchcancel',()=>{pinch=touchStart=lastTap=null});
  viewport.addEventListener('pointerup',event=>{
    if(event.pointerType!=='touch' || pinch) return;
    const {clientX:x,clientY:y,timeStamp:t}=event;
    if(lastTap && t-lastTap.t<300 && Math.hypot(x-lastTap.x,y-lastTap.y)<24) {
      scale(zoom>100?100:250,x,y);
      lastTap=touchStart=null;
    } else lastTap={x,y,t};
  });
  window.addEventListener('resize',()=>{if(dialog.open) scale(100)});
  viewport.addEventListener('touchend', event => {
    if(event.touches.length<2) pinch=null;
    if (!touchStart || zoom !== 100) return;
    const end = event.changedTouches[0];
    const dx = end.clientX-touchStart.clientX;
    const dy = end.clientY-touchStart.clientY;
    touchStart = null;
    if(Math.abs(dx)>55 && Math.abs(dx)>Math.abs(dy)*1.4) {
      const step = dx<0 ? 1 : -1;
      show(current+step,step);
    }
  }, {passive:true});
}
