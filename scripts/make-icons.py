# Draws every app icon from one shape: three people, one circle. Run from the project folder.
import cairocffi as c, math
NIGHT=(15/255,14/255,18/255)
DISCS=[((.545,.27),((.62,.42,.98),(.36,.20,.72))),((.30,.62),((1,.55,.40),(.80,.26,.20))),((.70,.655),((.99,.78,.36),(.80,.50,.10)))]
def draw(size,scale,back=None,mono=False,path=None,edge=NIGHT):
    s=c.ImageSurface(c.FORMAT_ARGB32,size,size);x=c.Context(s)
    if back: x.set_source_rgb(*back);x.paint()
    x.translate(size/2,size/2);x.scale(size*scale,size*scale);x.translate(-.5,-.478)
    for (cx,cy),(top,low) in DISCS:
        r=.262
        x.new_path();x.arc(cx,cy,r+.032,0,2*math.pi) # a gap round each one, so they sit in front of each other
        if edge: x.set_source_rgb(*edge);x.fill()
        else: x.set_operator(c.OPERATOR_CLEAR);x.fill();x.set_operator(c.OPERATOR_OVER)
        x.arc(cx,cy,r,0,2*math.pi)
        if mono: x.set_source_rgb(1,1,1)
        else:
            g=c.LinearGradient(cx,cy-r,cx,cy+r);g.add_color_stop_rgb(0,*top);g.add_color_stop_rgb(1,*low);x.set_source(g)
        x.fill()
    s.write_to_png(path)
draw(1024,.80,NIGHT,path='assets/icon.png')
draw(1024,.52,path='assets/android-icon-foreground.png',edge=None)
draw(1024,.52,mono=True,path='assets/android-icon-monochrome.png',edge=None)
draw(1024,.62,path='assets/splash-icon.png',edge=None)
draw(96,.92,mono=True,path='assets/notification-icon.png',edge=None)
draw(96,.92,NIGHT,path='assets/favicon.png')
