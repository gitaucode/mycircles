(function(){
  var d=document,h=d.documentElement;h.classList.add('js');
  var still=matchMedia('(prefers-reduced-motion:reduce)').matches;
  // the circle of friends turns as you scroll
  var who=d.getElementById('who');
  if(who&&!still)addEventListener('scroll',function(){if(scrollY<innerHeight*1.2)who.style.setProperty('--turn',(scrollY/9).toFixed(1)+'deg')},{passive:true});
  // nine o'clock: it happens to everyone at once
  var nine=d.getElementById('nine');
  if(nine){
    var clock=d.getElementById('clock'),sheet=d.getElementById('sheet'),isOpen=0,seen=0;
    var out=function(){if(isOpen&&seen)nine.classList.add('out')};
    var open=function(){isOpen=1;clock.textContent='09:00';nine.classList.add('open');setTimeout(out,still?0:450)};
    if('IntersectionObserver'in window){
      if(!still)clock.textContent='08:59';
      // the clock strikes while you are looking at it, and the photos turn over when you reach them
      var watch=function(el,at,then){new IntersectionObserver(function(e,o){if(e[e.length-1].isIntersecting){o.disconnect();then()}},{threshold:at}).observe(el)};
      watch(clock,.9,function(){setTimeout(open,still?0:1100)});
      watch(sheet,.25,function(){seen=1;if(!isOpen)setTimeout(open,still?0:700);else out()});
    }else{seen=1;open()}
    d.getElementById('again').addEventListener('click',function(){isOpen=0;nine.classList.remove('open','out');clock.textContent='08:59';setTimeout(open,900)});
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
})();
