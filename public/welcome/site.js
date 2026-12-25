(function(){
  var d=document,h=d.documentElement;h.classList.add('js');
  var still=matchMedia('(prefers-reduced-motion:reduce)').matches;
  // the circle of friends turns as you scroll
  var who=d.getElementById('who');
  if(who&&!still)addEventListener('scroll',function(){if(scrollY<innerHeight*1.2)who.style.setProperty('--turn',(scrollY/9).toFixed(1)+'deg')},{passive:true});
  // "Me too" makes the plan, just like in the app
  var me=d.getElementById('metoo');
  if(me)me.addEventListener('click',function(){
    if(me.dataset.on){d.getElementById('s2').scrollIntoView({behavior:still?'auto':'smooth',block:'center'});return}
    me.dataset.on='1';me.textContent='See the plan';
    var f=new Image();f.src='/welcome/img/a2.webp';f.alt='';f.className='new';d.getElementById('in').appendChild(f);
    d.getElementById('incount').textContent="3 in, it's on";
  });
  // every tap of the shutter seals one more
  var shut=d.getElementById('shut'),box=d.getElementById('sealed'),n=5;
  if(shut)shut.addEventListener('click',function(){
    if(n<9){var i=d.createElement('i');i.className='new';i.innerHTML=box.children[0].innerHTML;box.appendChild(i)}
    n++;d.getElementById('sealcount').textContent=n+' sealed photos';d.getElementById('left').textContent=Math.max(0,24-(n-5))+' of your 24 left';
    if(n>=29)shut.disabled=true;
  });
  // the countdown to nine, from half past seven
  var c=d.getElementById('count');
  if(c&&!still){var s=13*3600+29*60+41;setInterval(function(){s--;c.textContent=[s/3600|0,(s%3600)/60|0,s%60].map(function(x){return String(x).padStart(2,'0')}).join(':')},1000)}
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
})();
