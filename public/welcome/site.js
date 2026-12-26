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
})();
