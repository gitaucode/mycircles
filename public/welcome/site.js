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

// The record plays a tune made for this page (scripts/make-tune.py), so it is nobody's song. Nothing downloads until someone presses play.
(() => {
  const box = document.getElementById('tune'), button = document.getElementById('play'), Audio = window.AudioContext || window.webkitAudioContext;
  if (!box || !button) return;
  if (!Audio) { button.hidden = true; return; }
  const words = button.querySelector('span'), LONG = 8 * 4 * 60 / 78, EDGE = 0.5; // the file has half a second spare at each end
  let sound, out, song, on = false, from = null;
  const say = (text, playing) => { box.classList.toggle('on', playing); button.setAttribute('aria-pressed', String(playing)); words.textContent = text; };
  const load = () => (song = song || fetch('/welcome/tune.mp3').then((r) => { if (!r.ok) throw r; return r.arrayBuffer(); }).then((d) => new Promise((yes, no) => sound.decodeAudioData(d, yes, no))).catch((e) => { song = null; throw e; }));
  function stop() {
    on = false; say('Press play', false);
    if (from) { out.gain.setTargetAtTime(0, sound.currentTime, 0.09); from.stop(sound.currentTime + 0.6); from = null; }
  }
  async function start() {
    on = true; say('One moment', false);
    try {
      sound = sound || new Audio(); sound.resume();
      const buffer = await load();
      if (!on || from) return;
      out = sound.createGain(); out.gain.value = 0; out.gain.setTargetAtTime(0.7, sound.currentTime, 0.05); out.connect(sound.destination);
      from = sound.createBufferSource(); from.buffer = buffer; from.loop = true; from.loopStart = EDGE; from.loopEnd = EDGE + LONG; from.connect(out); from.start(0, EDGE);
      say('Pause', true);
    } catch { on = false; say('Try again', false); }
  }
  button.addEventListener('click', () => (on ? stop() : start()));
  document.addEventListener('visibilitychange', () => { if (document.hidden && on) stop(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { if (!e.isIntersecting && on) stop(); }).observe(box);
})();
