"""The Succubus: skeleton and skin. Game axes, +Y up, +Z forward, so her right hand is at -X.
Every joint rests unturned; the pose is a rotation (and maybe an offset) about its pivot, in its parent's frame.
Material tiles are those of art/infernal/materials.jpg."""
import numpy as np
from math import pi,sin,cos
skin,wing,horn,fur,gold,bronze,silver,iron,stone,rock,oak,hide,velvet,cloth,fire,ice=range(16)
singer,mirror,trim,mail,plate,quilt=18,23,28,29,30,31
A=lambda *p:np.array(p,float)
lerp=lambda a,b,t:a+(b-a)*t
RIG={}
def joint(k,p,parent=''):RIG[k]=(parent,A(*p))
def skeleton():
    joint('base',(0,1.0,0));joint('spine',(0,1.09,-.005),'base');joint('chest',(0,1.26,-.012),'spine')
    joint('neck',(0,1.50,-.015),'chest');joint('head',(0,1.60,.01),'neck')
    for s in(-1,1):
        t=str(s)
        joint('clav'+t,(s*.035,1.455,-.01),'chest');joint('arm'+t,(s*.178,1.445,-.015),'clav'+t)
        joint('elbow'+t,(s*.232,1.165,-.025),'arm'+t);joint('hand'+t,(s*.262,.915,.03),'elbow'+t)
        joint('hip'+t,(s*.092,.965,0),'base');joint('knee'+t,(s*.102,.525,.015),'hip'+t)
        joint('foot'+t,(s*.105,.095,-.02),'knee'+t);joint('toe'+t,(s*.11,.035,.10),'foot'+t)
        # The hand hangs with its palm to the thigh: fingers in a row along Z, thumb in front.
        for i in range(4):
            z=.062-.026*i
            joint(f'fin{i}_0{t}',(s*.272,.825,z+.012),'hand'+t);joint(f'fin{i}_1{t}',(s*.274,.783,z+.014),f'fin{i}_0{t}')
        joint('thumb0'+t,(s*.255,.885,.068),'hand'+t);joint('thumb1'+t,(s*.250,.85,.093),'thumb0'+t)
        W=WING(s)
        joint('wing'+t,W['root'],'chest');joint('wingE'+t,W['elbow'],'wing'+t);joint('wingW'+t,W['wrist'],'wingE'+t)
        for i in range(4):
            joint(f'wf{i}_0{t}',W['wrist'],'wingW'+t);joint(f'wf{i}_1{t}',lerp(W['wrist'],W['tips'][i],.48)+W['bow'][i],f'wf{i}_0{t}')
        R=RIBBON(s)
        for i in range(4):joint(f'propRibbon{i}{t}',R[i],'elbow'+t if i==0 else f'propRibbon{i-1}{t}')
        for i in range(3):joint(f'lock{i}{t}',LOCK(s)[i],'head' if i==0 else f'lock{i-1}{t}')
    joint('propBell',(.240,.822,.040),'hand1');joint('propClapper',(.240,.722,.040),'propBell')
    for i in range(4):joint(f'mane{i}',MANE[i],'head' if i==0 else f'mane{i-1}')
    for c in range(8):
        for r in range(3):joint(f'gown{c}_{r}',GOWN(c,r),'base' if r==0 else f'gown{c}_{r-1}')
def WING(s):
    f=lambda x,y,z:A(s*x,y,z)
    return dict(root=f(.065,1.40,-.115),elbow=f(.27,1.55,-.25),wrist=f(.47,1.90,-.27),
        tips=[f(1.40,1.80,-.44),f(1.33,1.24,-.50),f(1.02,.88,-.48),f(.62,.74,-.42)],
        bow=[f(.02,.10,.03),f(.05,.05,.03),f(.05,.02,.02),f(.02,0,.01)],side=[f(.27,1.02,-.24),f(.07,1.14,-.14)])
RIBBON=lambda s:[A(s*.245,1.06,-.03),A(s*.285,.86,-.07),A(s*.31,.64,-.12),A(s*.325,.42,-.17),A(s*.33,.22,-.22)]
LOCK=lambda s:[A(s*.108,1.80,-.005),A(s*.137,1.58,.035),A(s*.14,1.38,.09),A(s*.125,1.21,.125)]
MANE=[A(0,1.74,-.09),A(0,1.55,-.135),A(0,1.37,-.17),A(0,1.19,-.19),A(0,1.0,-.20)]
GY=[1.0,.68,.36,.05]
def GOWN(c,r):
    a=c*pi/4;f=.5+.5*cos(a) # 1 in front, 0 behind
    y=GY[r]+([0,0,.01,.06][r]*f);rad=[.158,.215,.275,lerp(.43,.335,f)][r]
    return A(rad*sin(a),y,rad*cos(a)*[.84,.92,.97,1][r]-[0,.005,.015,.03][r])
P=[];UV=[];W=[];F=[];S=[] # points, tile coordinates, {joint:weight}, faces, smoothing group
def vert(m,p,u,v,w):
    P.append(A(*p));UV.append(((m%4+.045+.91*u)/8,(m//4+.045+.91*v)/8))
    W.append({w:1.} if isinstance(w,str) else dict(w));return len(P)-1
def mix(a,b,t):
    t=min(1,max(0,t));o={}
    for d,k in((a,1-t),(b,t)):
        for j,x in(({d:1.} if isinstance(d,str) else d).items()):
            if x*k>1e-4:o[j]=o.get(j,0)+x*k
    return o
def tube(m,rings,n=8,face=False,caps=True,ax=(1,0,0),u0=0,u1=1):
    """rings: (centre, half width, half depth, weights). A first axis that never flips keeps the seam behind."""
    pts=[A(*r[0]) for r in rings];axis=A(*ax);rows=[]
    for j,(c,w,d,wt) in enumerate(rings):
        t=pts[min(len(pts)-1,j+1)]-pts[max(0,j-1)];t/=np.linalg.norm(t)
        if abs(axis@t)>.97:axis=A(0,0,1)
        z=np.cross(axis,t);z/=np.linalg.norm(z);axis=np.cross(t,z)
        row=[]
        for i in range(n+1):
            a=2*pi*(i/n-.5);u=max(0,min(1,(.5+(.40 if m==singer else .5)*sin(a) if cos(a)*(pts[-1]-pts[0])[1]>0 else .5+(.5-.1*abs(sin(a)))*np.sign(sin(a))))) if face else lerp(u0,u1,i/n)
            row.append(vert(m,pts[j]+axis*(sin(a)*w)+z*(cos(a)*d),u,j/(len(rings)-1),wt))
        rows.append(row)
    if face:
        top=P[rows[0][0]][1];low=P[rows[-1][0]][1]
        for row in rows:
            for k in row:
                x=(top-P[k][1])/(top-low);x=min(1,max(0,(x-face)/(1.02-face)));UV[k]=(UV[k][0],(m//4+.045+.91*x)/8)
    elif (pts[-1]-pts[0])[1]>0: # the pictures stand the right way up
        for row in rows:
            for k in row:
                u,v=UV[k];q=v*8;f=np.floor(q);UV[k]=(u,(f+1-(q-f))/8)
    for a,b in zip(rows,rows[1:]):
        for i in range(n):F.append((a[i],a[i+1],b[i+1],b[i]))
    if caps:
        for row,flip in((rows[0],1),(rows[-1],0)):
            c=vert(m,np.mean([P[k] for k in row[:-1]],0),.5,.5,W[row[0]])
            for i in range(n):F.append((c,row[i+1],row[i]) if flip else (c,row[i],row[i+1]))
    return rows
def ball(m,c,w,h,d,wt,n=9,face=False):
    tube(m,[((c[0],c[1]+h*t,c[2]),w*r,d*r,wt) for t,r in[(-1,.07),(-.8,.6),(-.42,.91),(0,1),(.42,.91),(.8,.6),(1,.07)]],n,face)
def line(m,pts,radii,wts,n=6,flat=1,**k):tube(m,[(p,r,r*flat,w) for p,r,w in zip(pts,radii,wts)],n,**k)
def ring(m,c,w,h,r,wt,axis='z',n=12):
    path=[]
    for i in range(n+1):
        a=2*pi*i/n;q=A(cos(a)*w,sin(a)*h,0);path.append(A(*c)+(q if axis=='z' else A(0,q[1],q[0])))
    tube(m,[(p,r,r,wt) for p in path],5,caps=False,ax=(0,0,1) if axis=='z' else (1,0,0))
def spline(pts,n):
    pts=[A(*p) for p in pts];q=[2*pts[0]-pts[1]]+pts+[2*pts[-1]-pts[-2]];o=[]
    for i in range(n):
        x=i/(n-1)*(len(pts)-1);k=min(int(x),len(pts)-2);t=x-k;a,b,c,d=q[k:k+4]
        o.append(.5*(2*b+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return o
def chain(names,x):
    """Weights along a chain of joints, x in joints: a bend is shared by the two either side of it."""
    k=int(np.floor(x));t=x-k;n=len(names)
    here=names[min(n-1,max(0,k))]
    if t<.3:return mix(names[min(n-1,max(0,k-1))],here,.5+t/.6)
    if t>.7:return mix(here,names[min(n-1,k+1)],(t-.7)/.6)
    return {here:1.}

def torso():
    # A plate bodice up to the throat, closed at the neck.
    w=lambda y:mix('base','spine',(y-1.0)/.12) if y<1.16 else mix('spine','chest',(y-1.16)/.14)
    rings=[(.93,.150,.120,0),(1.0,.146,.118,0),(1.06,.130,.105,0),(1.12,.122,.100,0),(1.19,.130,.106,0),(1.27,.150,.120,.006),(1.35,.166,.124,.006),(1.42,.166,.108,-.004),(1.465,.135,.088,-.012),(1.50,.080,.066,-.014),(1.515,.055,.052,-.012)]
    tube(plate,[((0,y,z),a,b,w(y)) for y,a,b,z in rings],20)
    tube(hide,[((0,y,0),a,a*.80,mix('base','spine',.25)) for y,a in[(.955,.158),(.97,.166),(1.03,.158),(1.045,.148)]],20,caps=False)
    ball(gold,(0,.995,.128),.046,.046,.018,mix('base','spine',.25),12)
    # The silver face on her breastplate, watching: a shield boss, set in a gold rim.
    tube(mirror,[((0,1.335-.092*t,.121+.006*(1-t*t)),.064*r,.022*r,'chest') for t,r in[(-1,.1),(-.75,.66),(-.4,.92),(0,1),(.4,.9),(.75,.62),(1,.1)]],14,face=.03)
    ring(gold,(0,1.335,.130),.069,.098,.0085,'chest',n=18)
    tube(skin,[((0,y,z),r,r,mix('chest','neck',(y-1.46)/.08) if y<1.56 else mix('neck','head',(y-1.56)/.07)) for y,r,z in[(1.47,.060,-.012),(1.52,.048,-.010),(1.57,.045,0),(1.63,.050,.012)]],12)
    tube(gold,[((0,y,z),r,r*.94,mix('chest','neck',.5)) for y,r,z in[(1.485,.082,-.013),(1.497,.074,-.013),(1.540,.061,-.010),(1.552,.066,-.010)]],14,caps=False)
def head():
    h='head';y0,z0=1.735,.045
    prof=[(-1,.22,.30),(-.88,.50,.62),(-.70,.68,.80),(-.55,.77,.86),(-.41,.84,.90),(-.29,.90,.92),(-.15,.95,.95),(-.02,.97,.96),(.08,.98,.95),(.17,.985,.94),(.26,.99,.94),(.44,.98,.93),(.66,.88,.86),(.85,.64,.66),(1,.13,.21)]
    first=len(P);tube(singer,[((0,y0+.150*t,z0+.016*float(np.interp(t,[-.75,-.15,.1],[1,.45,0]))),.112*a,.118*b,h) for t,a,b in prof][::-1],20,face=.2)
    for k in range(first,len(P)): # a nose, or the painted face is flat from the side
        x,y,z=P[k]
        if z>z0+.05:P[k][2]+=.013*np.exp(-(x/.016)**2)*np.interp(y,[1.655,1.690,1.735,1.80],[0,1,.45,0])
    for s in(-1,1): # ears
        tube(skin,[((s*.112,y0-.01,z0-.02),.012,.022,h),((s*.140,y0+.035,z0-.045),.010,.016,h),((s*.185,y0+.075,z0-.085),.002,.003,h)],6)
    # Hair: a cap over the skull, then the mane down her back and a lock on either side.
    tube(fur,[((0,y,z),a,b,h) for y,a,b,z in[(1.60,.075,.045,-.055),(1.66,.108,.082,-.045),(1.74,.122,.105,-.030),(1.82,.121,.112,-.014),(1.875,.098,.100,-.004),(1.905,.055,.060,0),(1.915,.008,.008,0)]],16)
    names=[f'mane{i}' for i in range(4)];q=spline(MANE,13)
    tube(fur,[(p,r,r*.42,chain(names,i/12*4-.0) if i else mix('head','mane0',.5)) for i,(p,r) in enumerate(zip(q,[.085,.112,.122,.128,.130,.130,.127,.121,.112,.100,.082,.055,.012]))],10)
    for s in(-1,1):
        names=[f'lock{i}{s}' for i in range(3)];q=spline(LOCK(s),9)
        line(fur,q,[.014,.034,.041,.041,.038,.034,.027,.017,.003],[mix('head',names[0],.4) if i==0 else chain(names,i/8*3) for i in range(9)],7,.62)
        c=[(s*.070,1.845,.055),(s*.098,1.900,.050),(s*.142,1.965,.010),(s*.158,2.040,-.055),(s*.132,2.105,-.085),(s*.108,2.135,-.080)]
        line(horn,spline(c,11),[.030,.029,.0275,.025,.0225,.020,.0165,.013,.009,.005,.001],['head']*11,8)
        line(gold,[c[0],lerp(A(*c[0]),A(*c[1]),.45)],[.036,.034],['head']*2,9)
def arms():
    for s in(-1,1):
        t=str(s);J=lambda k:RIG[k+t][1];a,e,h=J('arm'),J('elbow'),J('hand')
        # shoulder to elbow in her own red skin, then a plate vambrace to the wrist
        up=[(-.10,.030,.034),(-.02,.050,.055),(.08,.053,.056),(.25,.047,.049),(.5,.042,.043),(.75,.038,.039),(.92,.037,.039),(1.0,.037,.040),(1.08,.036,.038)]
        def wa(x):
            if x<.2:return mix('clav'+t,'arm'+t,.45+x*2.7)
            return mix('arm'+t,'elbow'+t,.5+(x-1)/.24) if x>.88 else {'arm'+t:1.}
        tube(skin,[(lerp(a,e,x) if x<=1 else lerp(e,h,(x-1)*1.1),w,d,wa(x)) for x,w,d in up],12)
        fo=[(.06,.036,.038),(.14,.043,.046),(.30,.045,.047),(.6,.037,.038),(.86,.031,.030),(.95,.033,.031)]
        tube(plate,[(lerp(e,h,x),w,d,mix('elbow'+t,'hand'+t,(x-.86)/.3)) for x,w,d in fo],12)
        for x in(.13,.90):tube(gold,[(lerp(e,h,x+k),(.047 if x<.5 else .035),(.050 if x<.5 else .034),'elbow'+t) for k in(-.02,.02)],12)
        # small pauldron: three lames
        for i,(dy,w,x) in enumerate([(.018,.070,-.004),(-.022,.066,.014),(-.058,.058,.024)]):
            c=a+A(s*x,dy,0);wt=mix('clav'+t,'arm'+t,[.35,.65,.9][i])
            tube(plate if i<2 else iron,[(c+A(0,-.028,0),w,w*.98,wt),(c,w*.96,w*.94,wt),(c+A(0,.024,0),w*.72,w*.72,wt),(c+A(0,.036,0),w*.22,w*.24,wt)],12)
            if i==0:tube(gold,[(c+A(0,-.031,0),w*1.02,w*1.0,wt),(c+A(0,-.024,0),w*1.02,w*1.0,wt)],12)
        hand(s)
        R=RIBBON(s);q=spline(R,13);names=[f'propRibbon{i}{t}' for i in range(4)]
        tube(trim,[(p,.010+.030*min(1,i/7),.0045,mix('elbow'+t,names[0],.5) if i==0 else chain(names,i/12*4)) for i,p in enumerate(q)],6,ax=(0,0,1))
def hand(s):
    t=str(s);m=skin if s>0 else hide;g=RIG['hand'+t][1]
    tube(m,[(g+A(0,.02,0),.022,.026,mix('elbow'+t,'hand'+t,.5)),(g+A(s*.002,-.015,.004),.019,.031,'hand'+t),(g+A(s*.006,-.055,.008),.018,.044,'hand'+t),(g+A(s*.010,-.092,.006),.0145,.045,'hand'+t),(g+A(s*.010,-.100,.006),.008,.038,'hand'+t)],10)
    for i in range(4):
        a,b=RIG[f'fin{i}_0{t}'][1],RIG[f'fin{i}_1{t}'][1];d=(b-a);L=[1,1.08,1.02,.85][i];r=.0098
        if s<0: # the glove: a gold talon as long again as the finger
            line(m,[a+A(0,.012,0),a,lerp(a,b,.5),b,b+d*.55],[r*1.1,r*1.15,r*1.05,r*1.1,r],[mix('hand'+t,f'fin{i}_0{t}',.4),mix('hand'+t,f'fin{i}_0{t}',.7),f'fin{i}_0{t}',mix(f'fin{i}_0{t}',f'fin{i}_1{t}',.5),f'fin{i}_1{t}'],6)
            tip=b+d*.4;line(gold,[tip,tip+A(0,-.05*L,.002),tip+A(-s*.006,-.115*L,.004),tip+A(-s*.028,-.185*L,.006)],[r*1.45,r*1.15,r*.75,.0008],[f'fin{i}_1{t}']*4,6)
            line(gold,[lerp(a,b,.25),lerp(a,b,.75)],[r*1.35,r*1.3],[f'fin{i}_0{t}']*2,6)
        else:
            line(m,[a+A(0,.012,0),a,lerp(a,b,.5),b,b+d*.6,b+d*L],[r*1.1,r*1.1,r,r,r*.9,r*.55],[mix('hand'+t,f'fin{i}_0{t}',.4),mix('hand'+t,f'fin{i}_0{t}',.7),f'fin{i}_0{t}',mix(f'fin{i}_0{t}',f'fin{i}_1{t}',.5),f'fin{i}_1{t}',f'fin{i}_1{t}'],6)
            q=b+d*L*.9;line(iron,[q,q+A(0,-.022,.002)],[r*.7,.0008],[f'fin{i}_1{t}']*2,5)
    a,b=RIG['thumb0'+t][1],RIG['thumb1'+t][1];d=b-a
    line(m,[a-d*.3,a,b,b+d*.8],[.013,.0135,.0115,.008],['hand'+t,mix('hand'+t,'thumb0'+t,.6),mix('thumb0'+t,'thumb1'+t,.5),'thumb1'+t],6)
    if s<0:line(gold,[b+d*.5,b+d*1.4,b+d*2.3+A(0,-.02,0)],[.013,.009,.0008],['thumb1'+t]*3,6)
def bell():
    c=RIG['propBell'][1];x,y,z=c
    ring(gold,(x,y-.012,z),.030,.022,.0065,'propBell','x',10) # the ring through her fist
    prof=[(-.040,.012),(-.052,.026),(-.066,.036),(-.095,.041),(-.125,.049),(-.146,.063),(-.156,.069)]
    tube(gold,[((x,y+t,z),r,r,'propBell') for t,r in prof],16,caps=False)
    tube(gold,[((x,y+t,z),r*.93,r*.93,'propBell') for t,r in prof][::-1],16,caps=False)
    tube(bronze,[((x,y+t,z),r,r,'propBell') for t,r in[(-.118,.050),(-.127,.053)]],16,caps=False)
    line(iron,[(x,y-.06,z),(x,y-.135,z)],[.004,.004],['propClapper']*2,5);ball(silver,(x,y-.150,z),.0155,.018,.0155,'propClapper',8)
def legs():
    for s in(-1,1):
        t=str(s);h,k,f=RIG['hip'+t][1],RIG['knee'+t][1],RIG['foot'+t][1]
        th=[(-.02,.050,.070),(.1,.066,.078),(.35,.068,.078),(.7,.058,.063),(.93,.050,.054),(1.05,.049,.053)]
        tube(cloth,[(lerp(h,k,x),w,d,mix('base','hip'+t,.5+x*3) if x<.2 else mix('hip'+t,'knee'+t,.5+(x-1)/.3)) for x,w,d in th],10)
        sh=[(-.04,.053,.058),(.08,.055,.062),(.3,.054,.064),(.6,.044,.050),(.9,.037,.043),(1.0,.038,.046)]
        tube(plate,[(lerp(k,f,x)+A(0,0,-.010*sin(pi*min(1,max(0,x)))),w,d,mix('hip'+t,'knee'+t,.5+(x+.0)/.2) if x<.1 else mix('knee'+t,'foot'+t,(x-.85)/.3)) for x,w,d in sh],10)
        ball(iron,k+A(0,.005,.045),.040,.052,.026,mix('hip'+t,'knee'+t,.5),9)
        x=f[0]
        tube(iron,[((x,.070,-.075),.022,.030,'foot'+t),((x,.055,-.050),.036,.048,'foot'+t),((x,.060,0),.039,.052,'foot'+t),((x+s*.002,.045,.055),.041,.038,'foot'+t),((x+s*.004,.034,.105),.040,.028,mix('foot'+t,'toe'+t,.5)),((x+s*.004,.027,.150),.031,.021,'toe'+t),((x+s*.002,.022,.195),.010,.012,'toe'+t)],10,ax=(1,0,0))
SLIT=(.36,.27) # radians from straight ahead: how far the front panel reaches, and where the skirts begin under it
def skirt(m,a0,a1,N,columns,out=0.,fold=1.,turns=3.,hem=True):
    """Cloth hung from some of the eight lines. It is one open sheet: nothing is sewn across the slits."""
    M=14;rows=[];line_=lambda k:spline([GOWN(k%8,r) for r in range(4)],M+1)
    for j in range(M+1):
        g=j/M*3;row=[]
        for i in range(N+1):
            x=i/N;a=lerp(a0,a1,x);c=a/(pi/4);c0=int(np.floor(c));tc=c-c0;p0,p1=line_(c0)[j],line_(c0+1)[j]
            p=lerp(p0,p1,tc);want=lerp(np.hypot(p0[0],p0[2]),np.hypot(p1[0],p1[2]),tc);n=np.hypot(p[0],p[2]);p=p*A(want/n,1,want/n)
            q=1+fold*((.050*(j/M)**1.3)*cos(a*10)+.012*(j/M)*cos(a*20));p=p*A(q,1,q);n=np.hypot(p[0],p[2]);p=p*A(1+out/n,1,1+out/n)
            wt={};lo,hi=columns;e=min(max(c,lo),hi);e0=int(np.floor(e));te=e-e0
            for q_,y_ in((e0%8,1-te),((e0+1)%8,te)):
                if y_<1e-6:continue
                for n_,y in chain([f'gown{q_}_{r}' for r in range(3)],g).items():wt[n_]=wt.get(n_,0)+y_*y
            if j==0:wt={'base':1.}
            elif g<.5:wt=mix('base',wt,g/.5)
            row.append((p,wt))
        rows.append(row)
    T_=int(turns)
    for t in range(T_):
        lo,hi=N*t//T_,N*(t+1)//T_;g=[[vert(m,*[row[i][0]],(i-lo)/(hi-lo),j/M,row[i][1]) for i in range(lo,hi+1)] for j,row in enumerate(rows)]
        for a,b in zip(g,g[1:]):
            for i in range(hi-lo):F.append((a[i],a[i+1],b[i+1],b[i]))
    if hem:
        for grow in(1,-1):
            top=[];bot=[]
            for i in range(N+1):
                p,w=rows[-1][i];q=rows[-2][i][0];n=p*A(1,0,1);n/=np.linalg.norm(n)*grow
                top.append(vert(gold,lerp(p,q,.45)+n*.004,(i%8)/8,.35,w));bot.append(vert(gold,p+n*.004-A(0,.004,0),(i%8)/8,.6,w))
            for i in range(N):F.append((top[i],top[i+1],bot[i+1],bot[i]))
    return rows
def gown():
    skirt(quilt,SLIT[1],2*pi-SLIT[1],36,(1,7))          # the skirts, from one slit round behind her to the other
    skirt(trim,-SLIT[0],SLIT[0],6,(0,0),out=.014,fold=0,turns=1,hem=False) # the panel in front, in red and gold
def vert_like(k,u):
    UV.append(((quilt%4+.045+.91*u)/8,UV[k][1]));P.append(P[k]);W.append(W[k]);return len(P)-1
def wings():
    for s in(-1,1):
        t=str(s);D=WING(s);r,e,w=D['root'],D['elbow'],D['wrist']
        line(skin,spline([r+A(-s*.03,-.02,.03),r,lerp(r,e,.5)+A(0,.012,0),e],7),[.030,.040,.042,.037,.032,.030,.030],['chest',mix('chest','wing'+t,.6),'wing'+t,'wing'+t,'wing'+t,mix('wing'+t,'wingE'+t,.3),mix('wing'+t,'wingE'+t,.5)],8)
        line(skin,spline([e,lerp(e,w,.5)+A(s*.012,0,.012),w],6),[.030,.028,.025,.022,.021,.023],[mix('wing'+t,'wingE'+t,.5),mix('wing'+t,'wingE'+t,.8),'wingE'+t,'wingE'+t,'wingE'+t,mix('wingE'+t,'wingW'+t,.5)],8)
        line(horn,[w+A(0,0,.004),w+A(s*.004,.055,.022),w+A(s*.030,.115,.055)],[.017,.012,.001],['wingW'+t]*3,7) # the thumb claw
        fing=[]
        for i in range(4):
            a,b=f'wf{i}_0{t}',f'wf{i}_1{t}';mid=RIG[b][1];q=spline([w,mid,D['tips'][i]],9);wt=[]
            for k in range(9):
                x=k/8*2;wt.append({a:1.} if x<.6 else mix(a,b,(x-.6)/.8))
            wt[0]=mix('wingW'+t,a,.5);fing.append((q,wt))
            line(skin,q,[.017,.0145,.0125,.011,.0115,.0095,.0075,.005,.001],wt,6)
        # the skin between: two sheets a hair apart would fight, so one sheet drawn from both sides
        sd=D['side'];body=spline([lerp(e,w,.0),lerp(e,sd[0],.5)+A(s*.02,0,0),sd[0]],9);bw=[mix('wing'+t,'wingE'+t,.5-.35*k/8) for k in range(9)]
        root=spline([r,lerp(r,sd[1],.5),sd[1]],9);rw=[mix('chest','wing'+t,.5-.4*k/8) for k in range(9)]
        cols=fing+[(body,bw),(root,rw)];C=7;prev=None
        for g,((qa,wa_),(qb,wb)) in enumerate(zip(cols,cols[1:])):
            grid=[]
            for k in range(9):
                row=[]
                for c in range(C):
                    x=c/(C-1);p=lerp(qa[k],qb[k],x);sag=4*x*(1-x);v=k/8
                    top=w if g<3 else lerp(w,e,x) if g==3 else lerp(e,r,x)
                    p=lerp(p,lerp(top,p,1-.13*v),sag*v)+A(0,0,-.045*sag*v*(1-.3*v)) # scalloped edge, belly between the fingers
                    row.append(vert(wing,p,.04+.92*(x if g%2==0 else 1-x),.06+.9*v,mix(wa_[k],wb[k],x)))
                grid.append(row)
            for a,b in zip(grid,grid[1:]):
                for c in range(C-1):F.append((a[c],a[c+1],b[c+1],b[c]))
def build():
    for l in(P,UV,W,F):l.clear()
    RIG.clear();skeleton();torso();head();arms();bell();legs();gown();wings()
    order=list(RIG);pos=np.array(P);uv=np.array(UV);tri=[]
    for f in F:
        for i in range(1,len(f)-1):
            t=(f[0],f[i],f[i+1]);a,b,c=pos[list(t)]
            if np.linalg.norm(np.cross(b-a,c-a))>1e-10:tri.append(t)
    tri=np.array(tri);B=np.zeros((len(P),4),int);Wt=np.zeros((len(P),4))
    for i,w in enumerate(W):
        top=sorted(w.items(),key=lambda kv:-kv[1])[:4];s=sum(x for _,x in top)
        for k,(n,x) in enumerate(top):B[i,k]=order.index(n);Wt[i,k]=x/s
    # normals shared by every vertex at the same place whose faces lie within 75 degrees
    fn=np.cross(pos[tri[:,1]]-pos[tri[:,0]],pos[tri[:,2]]-pos[tri[:,0]]);nor=np.zeros_like(pos)
    for k in range(3):np.add.at(nor,tri[:,k],fn)
    nor/=np.linalg.norm(nor,axis=1,keepdims=True)+1e-12
    key={}
    for i,p in enumerate(np.round(pos,5)):key.setdefault((*p,int(uv[i,0]*8),int(uv[i,1]*8)),[]).append(i)
    out=nor.copy()
    for g in key.values():
        if len(g)>1:
            for i in g:
                m=sum((nor[j] for j in g if nor[j]@nor[i]>.25),nor[i]*1e-6);out[i]=m/(np.linalg.norm(m)+1e-12)
    return dict(rig={k:(p,q.copy()) for k,(p,q) in RIG.items()},pos=pos,nor=out,uv=uv,tri=tri,bones=B,blend=Wt)
if __name__=='__main__':
    m=build();print(len(m['pos']),'vertices',len(m['tri']),'triangles',len(m['rig']),'joints')
