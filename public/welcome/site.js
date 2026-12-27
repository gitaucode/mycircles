(function(){
  var d=document,h=d.documentElement;h.classList.add('js');
  var still=matchMedia('(prefers-reduced-motion:reduce)').matches;
  // the circle of friends turns as you scroll
  var who=d.getElementById('who');
  if(who&&!still)addEventListener('scroll',function(){if(scrollY<innerHeight*1.2)who.style.setProperty('--turn',(scrollY/9).toFixed(1)+'deg')},{passive:true});
  // the album: every photo turns over together when you reach it
  var nine=d.getElementById('nine');
  if(nine){
    var open=function(){nine.classList.add('out')};
    if('IntersectionObserver'in window)new IntersectionObserver(function(e,o){if(e[e.length-1].isIntersecting){o.disconnect();setTimeout(open,still?0:700)}},{threshold:.25}).observe(d.getElementById('sheet'));else open();
    d.getElementById('again').addEventListener('click',function(){nine.classList.remove('out');setTimeout(open,1100)});
  }
  // a ghost post runs out of time while you look at it, then comes back so the next person can read it
  var boo=d.getElementById('boo');
  if(boo&&'IntersectionObserver'in window){
    var slot=d.getElementById('slot'),timer=0;
    new IntersectionObserver(function(e){if(e[e.length-1].isIntersecting)boo.classList.add('see')},{threshold:.05}).observe(boo);
    new IntersectionObserver(function(e){
      var now=e[e.length-1].isIntersecting;
      if(now&&!timer)timer=setTimeout(function(){slot.classList.add('gone')},4200);
      else if(!now){clearTimeout(timer);timer=0;slot.classList.remove('gone')}
    },{threshold:[0,.9]}).observe(slot);
  }
  // tap a circle to bring it to the front, like swiping
  var cards=d.getElementById('cards');
  if(cards)cards.addEventListener('click',function(e){var c=e.target.closest('li');if(c)cards.scrollTo({left:c.offsetLeft-parseFloat(getComputedStyle(cards).paddingLeft),behavior:still?'auto':'smooth'})});
  // say Me too, and watch it become a plan
  var too=d.getElementById('too');
  if(too)too.addEventListener('click',function(){
    var free=d.getElementById('free'),on=d.getElementById('on');
    if(free.classList.contains('yes')){free.classList.remove('yes','set');too.textContent='Me too';on.textContent='2 in. It needs 5.';return}
    free.classList.add('yes');too.textContent='You’re in';too.disabled=true;
    setTimeout(function(){free.classList.add('set');on.textContent='It’s on. See you at 19:30.';too.textContent='Do that again';too.disabled=false},still?0:1500);
  });
  // the story plays by itself while you look at it; tap for the next one
  var tale=d.getElementById('tale');
  if(tale){
    var at=0,turn=0,held=0,seen=0,sets=['.pics img','.bars i','.who2 p','.by3 button'].map(function(q){return tale.querySelectorAll(q)}),stop=d.getElementById('pause');
    var play=function(){clearTimeout(turn);var go=seen&&!held&&!still;tale.classList.toggle('run',!!seen);tale.classList.toggle('held',!!held);if(go)turn=setTimeout(function(){show(at+1)},5000)};
    var show=function(n){at=n%3;sets.forEach(function(l){l.forEach(function(x,i){x.classList.toggle('now',i===at);x.classList.toggle('past',i<at)})});play()};
    stop.addEventListener('click',function(e){e.stopPropagation();held=!held;stop.textContent=held?'Play':'Pause';if(held)play();else show(at+1)});
    d.getElementById('scr').addEventListener('click',function(){show(at+1)});
    sets[3].forEach(function(x,i){x.addEventListener('click',function(){show(i)})});
    if('IntersectionObserver'in window)new IntersectionObserver(function(e){seen=e[e.length-1].isIntersecting;play()},{threshold:.4}).observe(d.getElementById('scr'));
  }
})();

// The record plays a small tune made here, note by note, so it is nobody's song.
(() => {
  const box = document.getElementById('tune'), button = document.getElementById('play'), Audio = window.AudioContext || window.webkitAudioContext;
  if (!box || !button) return;
  if (!Audio) { button.hidden = true; return; }
  const words = button.querySelector('span');
  // Steps of the scale, one per eighth, then the bass under every bar.
  const tune = [4, null, 7, 9, 7, null, 4, 2, 0, null, 4, 7, 4, null, 2, null, -3, null, 0, 4, 2, null, 0, 2, 4, null, 7, 11, 9, null, 7, null], bass = [0, -3, -7, -5], beat = 0.21;
  let sound, out, timer, step = 0, next = 0;
  const hz = (n) => 392 * 2 ** (n / 12);
  function note(pitch, at, long, loud, shape) {
    const o = sound.createOscillator(), g = sound.createGain();
    o.type = shape; o.frequency.value = pitch;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0008, at + long);
    o.connect(g); g.connect(out); o.start(at); o.stop(at + long + 0.03);
  }
  function ahead() {
    while (next < sound.currentTime + 0.25) {
      const n = tune[step % tune.length], b = bass[Math.floor(step / 8) % 4];
      if (n !== null) { note(hz(n), next, 0.7, 0.16, 'triangle'); note(hz(n) * 2, next, 0.35, 0.035, 'sine'); }
      if (step % 4 === 0) note(hz(b) / 4, next, 0.75, 0.24, 'sine');
      if (step % 4 === 2) for (const up of [0, 4, 7]) note(hz(b + up) / 2, next, 0.3, 0.035, 'triangle');
      step += 1; next += beat;
    }
  }
  function stop() {
    clearInterval(timer); timer = 0; box.classList.remove('on'); button.setAttribute('aria-pressed', 'false'); words.textContent = 'Press play';
    if (sound) { out.gain.cancelScheduledValues(sound.currentTime); out.gain.setTargetAtTime(0, sound.currentTime, 0.05); }
  }
  async function start() {
    sound = sound || new Audio(); await sound.resume();
    out = sound.createGain(); out.gain.value = 0.9; out.connect(sound.destination);
    step = 0; next = sound.currentTime + 0.05; ahead(); timer = setInterval(ahead, 80);
    box.classList.add('on'); button.setAttribute('aria-pressed', 'true'); words.textContent = 'Pause';
  }
  button.addEventListener('click', () => (timer ? stop() : start()));
  document.addEventListener('visibilitychange', () => { if (document.hidden && timer) stop(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { if (!e.isIntersecting && timer) stop(); }).observe(box);
})();
