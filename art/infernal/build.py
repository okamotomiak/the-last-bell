"""Run node art/infernal/forms.mjs first, then blender -b -t 2 -P art/infernal/build.py from the project root.
Authored in game coordinates (+Z forward, +Y up). Named pivots are consumed
by the instanced animation palette in src/game/view/infernal.ts.
"""
import bpy, json, math, os
from math import pi, sin, cos
from mathutils import Vector as V
from pathlib import Path

out = Path(__file__).resolve().parents[2] / 'public/actors/infernal'
bpy.ops.wm.read_factory_settings(use_empty=True)
mat = bpy.data.materials.new('Host')
mat.use_nodes = True
nodes = mat.node_tree.nodes
tex = nodes.new('ShaderNodeTexImage')
tex.image = bpy.data.images.load(str(Path(__file__).parent / 'materials.jpg'))
mat.node_tree.links.new(tex.outputs[0],nodes['Principled BSDF'].inputs['Base Color'])
skin, wing, horn, fur, gold, bronze, silver, iron, stone, rock, oak, hide, velvet, cloth, fire, ice = range(16)
imp, cinder, singer, king, mask, garg, smith, mirror, winter, glass, roll, seal, trim, mail, plate, quilt = range(16,32)
sides=(-1,1)
def joint(key,p=(0,0,0),parent='chest'):
    global bone
    bone=len(rig)
    rig[key]=[parent,list(p)]
def use(key):
    global bone
    bone=list(rig).index(key)
def start():
    global vs,uv,fs,ids,rig,second,mix
    second,mix=[],[]
    vs,uv,fs,ids,rig=[],[],[],[],{}
    joint('base',(0,.87,0),'')
    joint('chest',(0,.91,0),'base')
def save(name):
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(vs,[],fs)
    mesh.update()
    mesh.validate()
    for p in mesh.polygons:p.use_smooth=True
    uv0=mesh.uv_layers.new()
    uv0.data.foreach_set('uv',[v for l in mesh.loops for v in uv[l.vertex_index]])
    mesh.attributes.new('_joint','FLOAT','POINT').data.foreach_set('value',ids)
    mesh.attributes.new('_second','FLOAT','POINT').data.foreach_set('value',second)
    mesh.attributes.new('_mix','FLOAT','POINT').data.foreach_set('value',mix)
    mesh.materials.append(mat)
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj['pivots']=json.dumps(rig,separators=(',',':'))
    bpy.context.view_layer.objects.active=obj
    obj.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(out.parent/(name+'.glb')),use_selection=True,export_format='GLB',export_extras=True,export_attributes=True,export_image_format='NONE')
    print(name,len(vs),'vertices',len(rig),'pivots')
    bpy.data.objects.remove(obj,do_unlink=True)

def vert(m,p,u,v):
    x,y,z=p
    vs.append((x,-z,y))
    uv.append(((m%4+.045+.91*u)/8,1-(m//4+.045+.91*v)/8))
    ids.append(bone)
    second.append(bone)
    mix.append(0)
    return len(vs)-1

# Sweep a varying cross section through a series of centres. Material coordinates
# wrap from the nape around the face and meet again at the nape.
def sweep(m,path,n=8,flat=1,face=False):
    pts=[V(p[:3]) for p in path]
    axis=V((1,0,0))
    first=len(vs)
    for j,(p,b) in enumerate(zip(pts,path)):
        y=(pts[min(len(pts)-1,j+1)]-pts[max(0,j-1)]).normalized()
        if abs(axis.dot(y))>.96:axis=V((0,0,1)) if abs(y.z)<.95 else V((0,1,0))
        z=axis.cross(y).normalized()
        axis=y.cross(z).normalized()
        for i in range(n+1):
            a=2*pi*(i/n-.5)
            u=max(0,min(1,.5+.56*sin(a))) if face else i/n
            k=vert(m,p+axis*(sin(a)*b[3])+z*(cos(a)*(b[4] if len(b)>4 else b[3]*flat)),u,1-j/(len(pts)-1))
            if j and i:fs.append((k-n-2,k-n-1,k,k-1))
    fs.extend([tuple(range(first+n-1,first-1,-1)),tuple(range(len(vs)-n-1,len(vs)-1))])
def ball(m,x,y,z,w,h=None,d=None,n=9,face=False):
    h=h or w
    d=d or w
    sweep(m,[(x,y+h*t,z,w*r,d*r) for t,r in [(-1,.07),(-.72,.72),(-.24,.97),(.3,.96),(.77,.65),(1,.07)]],n,face=face)
def pole(m,a,b,r,s=None,n=7):
    sweep(m,[(*a,r),(*b,s if s!=None else r)],n)
def link(m,x,y,z,w,h,r,side=False):
    path=[]
    for i in range(11):
        a=i*pi/5
        path.append((x+(0 if side else cos(a)*w),y+sin(a)*h,z+(cos(a)*w if side else 0),r))
    sweep(m,path,5)
def disc(m,x,y,z,w,h,d=.01,n=12):
    for j in range(1,n+1):
        a,b=(j-1)*2*pi/n,j*2*pi/n
        pts=[(x,y,z+d,.5,.5)]+[(x+w*cos(t),y+h*sin(t),z,.5+.5*cos(t),.5-.5*sin(t)) for t in [a,b]]
        fs.append(tuple(vert(m,p[:3],*p[3:]) for p in pts))
def quad(m,a,b,c,d):
    fs.append(tuple(vert(m,p,u,v) for p,(u,v) in zip((a,b,c,d),[(0,1),(1,1),(1,0),(0,0)])))
def box(m,x,y,z,w,h,d):
    a,b,c,e,f,g=x-w,x+w,y-h,y+h,z-d,z+d
    for l,r,s,t in [(a,b,g,g),(b,a,f,f),(a,a,f,g),(b,b,g,f)]:
        quad(m,(l,c,s),(r,c,t),(r,e,t),(l,e,s))
    quad(m,(a,e,g),(b,e,g),(b,e,f),(a,e,f))
    quad(m,(a,c,f),(b,c,f),(b,c,g),(a,c,g))
def bell(x,y,z,r,inv=1):
    sweep(gold,[(x,y+t*r*inv,z,k*r) for t,k in [(-.75,1),(-.61,1),(-.46,.8),(.55,.64),(.88,.42),(.89,.15)]],10)
    if inv==1:ball(bronze,x,y-r*.87,z,.26*r,n=6)
def horns(y,z,w,h,mat=horn):
    for s in sides:
        sweep(mat,[(s*w*.7,y,z,w*.35),(s*w*1.14,y+.05*h,z,w*.31),(s*w*1.5,y+.46*h,z-.04,w*.22),(s*w*1.42,y+.8*h,z-.085,w*.12),(s*w*1.18,y+h,z-.12,.002)])
        pole(gold,(s*w*.9,y,z),(s*w*1.05,y+.05*h,z),w*.37)
def bat(m,b,span,high):
    for s in sides:
        joint('wing'+str(s),(.18*s,1.38,-.12))
        def p(x,y,z):return (x*s*span,1.38+y*high,z)
        root=p(.14,0,-.1)
        peak=p(.56,.77,-.38)
        sweep(b,[(*root,.082),(*p(.38,.44,-.23),.066),(*peak,.06),(*p(.51,.95,-.36),.006)])
        last=root
        for x,y,z in [(.38,-.58,-.36),(.69,-.43,-.56),(.91,-.34,-.65),(1,.05,-.71),(.85,.52,-.51)]:
            tip=p(x,y,z)
            mid=(V(last)+V(tip))*.5+V((0,.14*high,-.035))
            quad(m,peak,last,mid,tip)
            sweep(b,[(*peak,.047),(*((V(peak)+V(tip))*.5+V((s*.07,.09,0))),.029),(*tip,.011)],6)
            last=tip
        pole(b,peak,last,.061,.037)
    use('chest')
# Retarget the existing game sculpts onto the Host's shared skeleton. Keep the
# two dominant influences across each seam, including the quadruped's jaw.
def sculpt(name,tile,w=0,bulk=1):
    data=json.loads((out.parents[2]/'build/infernal'/(name+'.json')).read_text())
    first=len(vs)
    dog=name=='warg'
    large=name=='troll'
    if dog:
        def leg(k):
            tag='-1' if k.endswith('_R') else '1'
            if k.startswith(('hip_', 'stifle')):return 'hip'+tag
            if k.startswith(('hock','hindpaw')):return 'knee'+tag
            if k.startswith(('scapula','shoulder')):return 'hip'+tag+'F'
            if k.startswith(('elbow','wrist','paw')):return 'knee'+tag+'F'
            if k.startswith('tail'):return 'tail'
            if k.startswith(('head','neck2','jaw','muzzle','bite','ear','tongue')):return 'head'
            return 'chest'
        names=[leg(k) for k in data['joints']]
    else:
        names=['chest','chest','arm-1','elbow-1','hip-1','knee-1','arm1','elbow1','hip1','knee1','elbow-1','elbow1','elbow-1','elbow1']
        for s in sides:
            tag=str(s)
            joint('hip'+tag,(s*w*.49,.872,0),'base')
            joint('knee'+tag,(s*w*.58,.478,.052),'hip'+tag)
            joint('arm'+tag,(s*w*.91,1.396,0))
            joint('elbow'+tag,(s*w*1.23,1.063,.025),'arm'+tag)
    indices=[list(rig).index(k) for k in names]
    for i in range(len(data['p'])//3):
        x,y,z=data['p'][i*3:i*3+3]
        u,v=data['uv'][i*2:i*2+2]
        weights={}
        for k in range(i*4,i*4+4):
            b=indices[data['bones'][k]]
            weights[b]=weights.get(b,0)+data['blend'][k]
        order=sorted(weights,key=weights.get,reverse=True)
        a,b=order[0],order[1] if len(order)>1 else order[0]
        if dog:
            x,y,z=(x+.012)*4.2,y*4.2,z*4.2
        else:
            arm=sum(value for key,value in weights.items() if list(rig)[key].startswith(('arm','elbow')))/255
            # Match both the shoulder and the tool hand without changing the legs.
            k=min(1,max(0,(.75-y)/(.445 if large else .25)))*arm
            x=x*(w/(.226 if large else .145))*(1-k*(.055 if large else .365))
            y=y*(1.81 if large else 1.87)+k*(.189 if large else -.158)
            z=z*(1.64 if large else 2.02)*bulk
            if large:z-=.063*k
            # Taper the original head into the socket below its new face.
            t=min(1,max(0,(y-1.46)/.16))
            if large:t*=max(0,1-abs(x)*2.52)
            x*=1-.81*t
            z*=1-.78*t
            y-=.23*t
        vs.append((x,-z,y))
        uv.append((.5+(tile%2+u)*.25,1-(tile//2+v)*.25))
        ids.append(a)
        second.append(b)
        mix.append(weights[b]/(weights[a]+weights[b]) if a!=b else 0)
    ii=data['idx']
    fs.extend(tuple(first+j for j in ii[t:t+3]) for t in range(0,len(ii),3))
    use('chest')

def limbs(body,w,arms,boots,bracer,claws=False):
    for s in sides:
        tag=str(s)
        x=w*s*.5
        joint('hip'+tag,(x,.87,0),'base')
        sweep(body,[(x*1.28,.48,.045,w*.29),(x*1.1,.65,.045,w*.37),(x,.86,0,w*.35),(x,.95,0,w*.25)])
        x*=1.28
        joint('knee'+tag,(x,.48,.045),'hip'+tag)
        sweep(boots,[(x,.1,0,w*.22),(x,.33,.025,w*.29),(x,.48,.04,w*.25),(x,.54,.045,w*.15)])
        pole(bracer,(x,.33,.03),(x,.38,.03),w*.3)
        ball(boots,x,.1,.065,w*.33,.102,.174)
        if claws:
            for k in [-1,0,1]:pole(horn,(x+k*w*.15,.08,.16),(x+k*w*.17,.022,.27),.028,.002,5)
        x=w*s
        joint('arm'+tag,(x,1.42,0))
        sweep(body,[(x*1.26,1.09,0,arms*.74),(x*1.19,1.26,0,arms),(x,1.43,0,arms*1.08),(x,1.52,0,arms*.6)])
        x*=1.26
        joint('elbow'+tag,(x,1.11,0),'arm'+tag)
        sweep(bracer,[(x,.82,.13,arms*.67),(x,.99,.056,arms*.91),(x,1.1,0,arms*.79),(x,1.16,0,arms*.58)])
        pole(gold,(x,.82,.127),(x,.86,.11),arms*.74)
        pole(bronze,(x,1,.049),(x,1.045,.028),arms*.94)
        ball(body,x,.77,.16,arms*.8,.116,arms*.8,n=7)
        if claws:
            for k in [-1,0,1]:
                sweep(iron,[(x+k*arms*.42,.77,.21,arms*.23),(x+k*arms*.45,.67,.216,arms*.17),(x+k*arms*.45,.62,.26,.004)],5)
    use('chest')
def frame(body,w,arms,boots,bracer,torso,claws=False):
    limbs(body,w,arms,boots,bracer,claws)
    sweep(torso,[(0,.78,0,w*.62,.18),(0,.97,0,w*.68,.17),(0,1.12,0,w*.61,.18),(0,1.38,0,w,.245),(0,1.47,0,w,.21),(0,1.56,0,w*.45,.13)],12)
    pole(hide,(0,.91,0),(0,1,0),w*.76,n=12)
    disc(gold,0,.95,w*.77,.068,.068)
    pole(body,(0,1.46,0),(0,1.72,.05),w*.4)
def face(m,w,y=1.72,z=.08,h=.234,eyes=True):
    joint('head',(0,1.55,z))
    profile=[(-1,.25,.32),(-.87,.57,.69),(-.69,.71,.82),(-.49,.78,.87),(-.29,.9,.91),(-.09,.98,.96),(.08,.97,.92),(.26,.99,.93),(.44,.98,.93),(.66,.89,.86),(.85,.66,.67),(1,.13,.21)]
    sweep(m,[(0,y+h*t,z+(.035 if t<-.35 else 0),w*rx,w*rz) for t,rx,rz in profile],18,face=True)
    if eyes:
        for s in sides:
            pole(iron,(.09*w*s,y,z+w*.95),(.77*w*s,y+h*.23,z+.73*w),w*.15,w*.085)
            ball(fire,w*.38*s,y-h*.015,z+w*.88,w*.17,h*.058,w*.10,n=6)
    # Cover the rear of portrait UVs with the nape.
    ball(fur if m in (king,singer,smith) else stone if m==garg else cloth if m==mask else skin,0,y,z-.056,w*1.02,h*1.015,w*.95)
def pad(w,m):
    for s in sides:
        use('arm'+str(s))
        x=w*s
        ball(m,x,1.443,0,.17,.16,.204)
        pole(gold,(x,1.401,0),(x,1.438,0),.199,.21,10)
    use('chest')
def grasp(tag,x,y,z,r,m=hide):
    use('elbow'+str(tag))
    ball(m,x,y,z,r,r*1.13,r)
    for k in [-1,0,1]:
        ball(m,x+tag*.02,y+k*r*.49,z+r*.64,r*.84,r*.34,r*.48,n=7)
    pole(bronze,(x,y+r*.89,z-.03),(x,y+r*1.24,z-.057),r*1.12,r*1.22,n=10)
def greaves(x,w,m,boot):
    for s in sides:
        use('knee'+str(s))
        sweep(m,[(s*x,.095,.013,w*.77,w*.82),(s*x,.26,.022,w*.92,w),(s*x,.47,.054,w*.99,w*.96),(s*x,.515,.052,w*.76,w*.89)],9)
        pole(bronze,(s*x,.395,.043),(s*x,.436,.05),w*1.09,n=10)
        ball(boot,s*x,.098,.096,w*1.11,.106,w*1.62)
        ball(m,s*x,.474,w*.92,w*.81,w*.78,w*.48)
    use('chest')
def pick(x):
    pole(oak,(x,.52,.16),(x,1.2,.16),.03)
    sweep(iron,[(x,1.05,-.12,.006),(x,1.17,.065,.05),(x,1.17,.23,.061),(x,1.05,.48,.004)])
start()
sculpt('powderGoblin',6,.307)
face(imp,.278,1.68,.17,.258,False)
ball(gold,0,1.93,.16,.296,.197,.316,16)
pole(bronze,(0,1.85,.16),(0,1.873,.16),.297,.309,16)
for n in range(11):
    x=.289*cos(n*pi/10)
    z=.153+.306*sin(n*pi/10)
    ball(gold,x,1.861,z,.014,n=5)
for s in sides:
    ball(fire,s*.114,1.732,.411,.047,.026,.024)
horns(1.98,.11,.21,.27)
joint('ear',(-.2,1.71,.1),'head')
sweep(skin,[(-.2,1.65,.14,.05),(-.36,1.78,.08,.112),(-.65,2.07,-.04,.004)],7,.43)
use('head')
pole(skin,(.21,1.71,.1),(.36,1.87,-.1),.093,.004)
pole(hide,(.285,1.76,0),(.31,1.8,-.04),.074)
joint('clappers',(0,.966,.218),'base')
for k in range(5):
    x=.085*(k-2)
    z=.24-x*x*2
    pole(bronze,(x,.965,z),(x,.755,z+.04),.017)
    ball(gold,x,.738-.024*(k%2),z+.04,.043,n=6)
    pole(horn,(x,.781,z+.04),(x,.837,z+.04),.042)
joint('tail',(0,.92,-.15),'base')
sweep(skin,[(0,.92,-.15,.07),(.23,.65,-.53,.05),(.61,.9,-.67,.04),(.77,1.43,-.51,.025)])
pole(skin,(.77,1.41,-.52),(.81,1.61,-.44),.093,.002,4)
use('elbow-1')
grasp(-1,-.354,.718,.16,.063,skin)
pick(-.354)
save('imp')

start()
# The tracker has four independently jointed legs, a long spine and a trailing chain.
for s in sides:
    for front in sides:
        z=front*.736
        x=s*.332
        tag=str(s) if front<0 else str(s)+'F'
        joint('hip'+tag,(x,1.12,z),'chest')
        joint('knee'+tag,(x,.602,z-.136),'hip'+tag)
joint('tail',(0,1.3,-1.02),'chest')
joint('head',(0,1.13,.89))
sculpt('warg',3)
use('head')
pole(velvet,(0,1.31,.82),(0,1.38,1.17),.5,.443,12)
for s in sides:
    pole(gold,(0,1.339+s*.024,.977+s*.135),(0,1.346+s*.024,1.013+s*.135),.501-s*.02,n=12)
    joint('ear'+str(s),(.25*s,1.432,1.24),'head')
    pole(fur,(.25*s,1.432,1.24),(.39*s,1.884,1.13),.148,.004)
    use('head')
    box(plate,s*.476,1.37,.98,.034,.123,.114)
    box(hide,s*.516,1.37,.98,.012,.05,.078)
sweep(cloth,[(0,1.01,1.461,.436,.412),(0,1.24,1.42,.416,.441),(0,1.503,1.326,.24,.315),(0,1.561,1.287,.044,.045)],12)
joint('leash',(-.41,1.36,.9),'head')
for i in range(10):link(iron,-.443-.027*i,1.38-.122*i,.9-.05*i,.055,.09,.021,i%2)
for i in range(7):link(iron,-.7-.022*i,.16+.029*i,.35-.151*i,.093,.044,.02,True)
save('hellhound')

start()
sculpt('troll',0,.487)
greaves(.28,.163,iron,iron)
for side in sides:
    use('knee'+str(side))
    ball(iron,.275*side,.096,.093,.2,.114,.262)
    pole(iron,(.275*side,.096,.026),(.275*side,.244,.026),.162,.139)
use('chest')
joint('belly',(0,1.14,.092))
ball(rock,0,1.09,.1,.582,.555,.56,14)
for i in range(4):
    y=.8+i*.174
    r=(.59**2-(y-1.1)**2)**.5
    pole(bronze,(0,y,.1),(0,y+.041,.1),r,r+.008,16)
for s in sides:
    sweep(bronze,[(.165*s,.63,.395,.043),(.32*s,.94,.566,.044),(.33*s,1.25,.571,.046),(.21*s,1.55,.37,.041)])
    for k in range(3):
        joint('vent'+str(2*k+(1+s)//2),(s*.155,.91+k*.17,.64),'belly')
        ball(fire,s*.155,.91+k*.17,.62 if k==1 else .605,.065,.048,.066,n=7)
use('belly')
bell(-.5,1.03,.43,.114)
face(cinder,.268,1.702,.133,.217,False)
for s in sides:ball(skin,s*.181,1.65,.29,.137,.118,.119)
horns(1.8,.07,.225,.295)
joint('fuse',(0,1.625,.34),'head')
sweep(hide,[(0,1.625,.34,.041),(.14,1.58,.57,.041),(.34,1.77,.684,.037),(.53,1.85,.687,.033)])
ball(fire,.53,1.85,.687,.071)
save('cinderborn')

start()
sculpt('orc',7,.354)
for k in range(3):
    link(iron,0,1.52+k*.055,0,.307,.24,.019)
pad(.366,iron)
greaves(.197,.11,iron,hide)
grasp(1,.462,.777,.14,.079,iron)
grasp(-1,-.462,.777,.14,.079,iron)
face(mask,.19,1.72,.134,.256,False)
use('chest')
box(oak,0,1.55,-.225,.79,.089,.093)
for s in sides:
    link(iron,s*.695,1.4,-.226,.086,.12,.029)
    box(iron,s*.695,1.55,-.225,.038,.103,.1)
    joint('spur'+str(s),(s*.24,.205,-.046),'knee'+str(s))
    pole(iron,(s*.24,.205,-.046),(s*.24,.014,-.205),.061,.001)
    use('chest')
joint('cage',(.695,1.32,-.226))
for y in [.944,1.196]:pole(bronze,(.695,y,-.226),(.695,y+.032,-.226),.124)
for i in range(8):
    x=.695+.114*cos(i*pi/4)
    z=-.226+.114*sin(i*pi/4)
    pole(iron,(x,.956,z),(x,1.21,z),.009)
    pole(iron,(x,1.21,z),(.695,1.316,-.226),.009)
joint('prisoner',(.695,1.06,-.226),'cage')
for s in sides:ball(horn,.695+s*.061,1.056,-.136,.032,.039,.04,n=6)
joint('drum',(-.49,.95,.106),'elbow-1')
pole(bronze,(-.67,.95,.106),(-.35,.95,.106),.159,n=12)
for i in range(12):
    a=i*pi/6
    box(gold,-.67,.95+.161*sin(a),.106+.161*cos(a),.019,.023,.024)
use('elbow-1')
for i in range(13):link(iron,-.48+i*.078,.8-.22*sin(i*pi/12),.237,.055,.039,.015,False)
joint('tooth',(.47,.74,.171),'elbow1')
for i in range(4):link(iron,.47,.74-i*.08,.171,.037,.056,.016,i%2)
sweep(iron,[(.47,.47,.17,.051),(.47,.296,.197,.045),(.57,.24,.21,.043),(.67,.31,.21,.03),(.655,.421,.24,.001)])
pole(oak,(.446,.398,.184),(.534,.304,.24),.023,.01)
save('chainFiend')

start()
sculpt('orc',5,.357,1.18)
greaves(.198,.116,stone,stone)
pad(.317,stone)
for s in sides:
    use('elbow'+str(s))
    for k in [-1,0,1]:
        sweep(stone,[(.46*s+k*.039,.809,.125,.051),(.48*s+k*.051,.663,.178,.042),(.49*s+k*.061,.601,.277,.004)],6)
bat(glass,stone,1.61,1.12)
use('wing1')
for y in [1.65,1.76]:
    sweep(iron,[(1.31,y,-.555,.024),(1.405,y,-.49,.021),(1.46,y,-.53,.022),(1.46,y,-.67,.022)])
face(garg,.247,1.678,.183,.246,False)
ball(ice,-.093,1.72,.392,.046)
horns(1.804,.13,.215,.22,stone)
use('chest')
bell(0,1.322,.291,.106)
save('gargoyle')
start()
frame(skin,.261,.087,iron,plate,plate)
bat(wing,skin,1.22,.86)
sweep(quilt,[(0,.022,-.097,.43,.361),(0,.45,-.065,.304,.26),(0,.86,0,.218,.184),(0,1.013,0,.173,.17)],14)
for s in sides:
    x=s*.329
    joint('ribbon'+str(s),(x,.856,.119),'elbow'+str(s))
    sweep(trim,[(x,.856,.119,.046),(s*.526,.568,-.004,.059),(s*.609,.257,-.28,.065),(s*.42,.063,-.61,.079)],6,.32)
    if s<0:
        joint('glove',(x,.768,.18),'elbow-1')
        for i in range(5):
            pole(gold,(x+.025*(i-2),.768,.18),(x+.104*(i-2),.445,.27),.014,.006,5)
    else:
        use('elbow1')
        bell(x,.609,.188,.103,-1)
        joint('drop',(x,.442,.18),'elbow1')
        ball(silver,x,.442,.18,.028)
use('chest')
disc(mirror,0,1.373,.24,.094,.125,.052)
pole(gold,(0,1.503,0),(0,1.563,0),.173)
face(singer,.174,1.734,.105,.208,False)
horns(1.831,.052,.156,.293)
for s in sides:
    sweep(fur,[(s*.11,1.88,-.04,.1),(s*.165,1.66,-.06,.088),(s*.181,1.28,-.21,.078),(s*.105,1.036,-.243,.006)])
save('succubus')

start()
sculpt('troll',0,.44)
greaves(.246,.154,hide,iron)
grasp(-1,-.556,.736,.16,.114,iron)
use('chest')
sweep(hide,[(0,.477,.065,.39,.246),(0,.69,.041,.361,.255),(0,.95,.054,.385,.315),(0,1.311,0,.348,.314)],13)
pole(iron,(0,.836,.02),(0,.923,.02),.392,.407,n=14)
disc(seal,0,.886,.423,.085,.086)
for side in sides:
    pole(hide,(side*.237,1.265,.266),(side*.274,1.614,.208),.062)
    use('elbow'+str(side))
    pole(iron,(side*.562,.813,.126),(side*.546,1.065,.059),.139,.163,10)
    use('chest')
ball(hide,0,1.103,.002,.414,.384,.32)
box(plate,0,1.369,.229,.245,.106,.054)
joint('grate',(0,1.381,.284))
for i in range(6):box(fire,-.175+.07*i,1.381,.285,.016,.075,.012)
joint('pack',(0,1.26,-.286))
for i in range(6):box(wing if i%2==0 else trim,.16,1.018+i*.107,-.344,.408,.06,.156)
for y in [1,1.68]:box(bronze,.16,y,-.344,.437,.038,.18)
pole(gold,(.564,1.035,-.34),(.788,.967,-.291),.074,.023)
use('knee1')
box(iron,.29,.494,.19,.139,.048,.081)
pole(silver,(.4,.49,.19),(.571,.517,.19),.07,.006)
use('elbow-1')
pole(oak,(-.556,.5,.16),(-.556,1.36,.16),.038)
box(iron,-.556,1.261,.224,.135,.147,.16)
disc(seal,-.556,1.259,.392,.119,.115)
box(fire,-.556,1.118,.245,.126,.016,.138)
sweep(iron,[(-.556,1.26,.09,.134),(-.556,1.29,-.083,.093),(-.556,1.193,-.319,.012)])
face(smith,.249,1.704,.137,.263,False)
for s in sides:
    disc(bronze,s*.109,1.846,.311,.095,.083,.031)
    disc(fire,s*.109,1.846,.339,.065,.053,.017)
horns(1.758,.065,.264,.229)
for s in sides:
    pole(fur,(s*.098,1.623,.271),(s*.159,1.393,.327),.09,.021)
    pole(gold,(s*.145,1.46,.307),(s*.151,1.421,.32),.044)
save('hellsmith')

start()
sculpt('troll',4,.55,1.27)
greaves(.313,.197,rock,rock)
pad(.515,plate)
for side in sides:
    use('arm'+str(side))
    ball(rock,.536*side,1.46,.047,.249,.223,.314)
    for k in range(3):
        pole(rock,(side*(.4+.121*k),1.578-.042*k,.082),(side*(.46+.202*k),1.885-.065*k,.062),.103,.002,5)
    use('elbow'+str(side))
    pole(rock,(side*.694,.75,.215),(side*.693,1.147,.064),.188,.213,8)
    for y in [.791,1.029]:pole(iron,(side*.691,y,.502-.38*y),(side*.69,y+.074,.482-.38*y),.219,.227,9)
    use('chest')
    for k in range(3):
        ball(rock,side*(.152+.036*k),1.14+.137*k,.262,.16+.021*k,.133,.172,n=8)
for s in sides:
    use('elbow'+str(s))
    for k in range(3):ball(rock,s*(.566+.085*k),.711,.26,.088,.118,.083,n=6)
    use('chest')
    pole(hide,(.231*s,.86,.221),(.37*s,1.49,.162),.054)
    for k in range(3):
        ball(rock,s*(.102+.014*k),1.08+.134*k,.177,.142+.043*k,.105,.114,n=6)
bell(0,.914,.39,.123)
face(rock,.243,1.51,.378,.259)
for side in sides:
    sweep(rock,[(side*.147,1.588,.416,.106),(side*.297,1.556,.435,.081),(side*.398,1.764,.392,.048),(side*.364,1.869,.372,.004)],6)
joint('basket',(0,1.48,-.274))
box(oak,0,1.63,-.327,.616,.093,.268)
for x in [-.433,0,.433]:
    z=-.249 if x else -.14
    pole(oak,(x,1.65,z),(x,2.048,z),.18,.221,10)
    for y in [1.723,2.021]:pole(bronze,(x,y,z),(x,y+.037,z),.219,.22,10)
    disc(seal,x,1.89,z+.21,.064,.078)
for s in sides:
    pole(oak,(s*.371,1.608,-.474),(s*.371,2.619,-.474),.041)
    for i in range(10):
        link(iron,s*(.598+.029*sin(i*.3)),1.956-i*.113,-.221+.036*i,.053,.081,.022,i%2)
box(oak,0,2.621,-.466,.456,.034,.327)
pole(plate,(0,2.649,-.463),(0,2.964,-.463),.599,.02,4)
ball(gold,0,2.964,-.463,.068)
joint('toll',(0,2.613,-.397),'basket')
bell(0,2.47,-.397,.158)
for i,x in enumerate([0,.433,-.433]):
    z=-.249 if x else -.14
    joint('rider'+str(i),(x,1.957,z),'basket')
    ball(skin,x,2.052,z,.106,.124,.085)
    ball(imp,x,2.195,z+.048,.114,.116,.104,10,True)
    ball(gold,x,2.267,z+.044,.115,.092,.108)
    for s in sides:
        pole(horn,(x+s*.063,2.291,z+.044),(x+s*.146,2.392,z),.037,.002)
        pole(skin,(x+s*.072,2.108,z),(x+s*.124,2.068,z+.174),.036,.028)
        ball(skin,x+s*.124,2.068,z+.174,.036,n=6)
save('infernalGolem')

start()
sculpt('necromancer',2,.293)
sweep(cloth,[(0,.034,-.124,.516,.407),(0,.56,-.07,.387,.297),(0,1.165,0,.239,.209),(0,1.491,0,.354,.226)],14)
pad(.301,plate)
grasp(1,.381,.76,.16,.077,iron)
grasp(-1,-.381,.76,.16,.077,iron)
face(cloth,.246,1.783,.051,.315,False)
disc(winter,0,1.768,.26,.164,.191,.047)
link(gold,0,1.768,.262,.177,.2,.013)
for i in range(6):
    x=(i%3-1)*.126
    joint('strip'+str(i),(x,1.112,.212))
    sweep(roll,[(x,1.112,.212,.046),(x+.023,.713,.223,.051),(x*1.59+.072*sin(i),.143+i*.062,.29,.051)],6,.17)
use('elbow1')
pole(oak,(.381,.04,.16),(.381,2.368,.16),.043)
sweep(silver,[(.395,2.28,.16,.11),(.128,2.39,.16,.113),(-.207,2.371,.16,.096),(-.48,2.181,.16,.064),(-.694,1.837,.16,.003)],9,.32)
pole(gold,(.381,2.017,.16),(.381,2.316,.16),.061)
link(iron,.094,2.431,.16,.06,.091,.021)
box(bronze,.052,2.447,.165,.048,.047,.055)
joint('chapel',(-.381,.761,.16),'elbow-1')
for i in range(3):link(gold,-.381,.72-i*.064,.16,.034,.053,.011,i%2)
x=-.381
pole(plate,(x,.464,.16),(x,.641,.16),.167,.012,6)
pole(iron,(x,.19,.16),(x,.474,.16),.12,n=6)
for y in [.203,.446]:pole(gold,(x,y,.16),(x,y+.024,.16),.152,n=6)
for i in range(6):
    a=pi*i/3
    u=x+.115*cos(a)
    z=.16+.115*sin(a)
    joint('light'+str(i),(u,.335,z),'chapel')
    ball(ice,u,.335,z,.052,.106,.052,n=6)
save('soulReaper')

start()
sculpt('orc',1,.381,1.17)
greaves(.206,.131,plate,iron)
grasp(-1,-.48,.794,.16,.096,iron)
grasp(1,.48,.794,.16,.096,iron)
use('chest')
sweep(plate,[(0,.965,0,.253,.192),(0,1.114,.005,.286,.239),(0,1.381,.011,.379,.266),(0,1.521,.017,.308,.181)],12)
pole(bronze,(0,.916,0),(0,1,0),.277,.27,n=12)
disc(seal,0,.946,.291,.082,.08)
bat(wing,wing,1.45,1.083)
pad(.387,plate)
quad(trim,(-.112,.133,.29),(.112,.133,.29),(.148,.946,.241),(-.148,.946,.241))
joint('office',(0,1.337,.18))
for s in sides:
    sweep(gold,[(.302*s,1.337,.18,.071),(.236*s,1.145,.256,.052),(.059*s,1.226,.34,.049),(.037*s,1.374,.33,.025)])
    ball(gold,s*.031,1.329,.332,.034,.091,.048)
face(king,.191,1.726,.083,.251,False)
horns(1.781,.021,.277,.357)
sweep(gold,[(-.376,2.03,-.043,.032),(-.215,2.165,-.06,.034),(0,2.195,-.06,.035),(.215,2.165,-.06,.034),(.376,2.03,-.043,.032)])
for i in range(5):
    x=(i-2)*.111
    pole(gold,(x,1.958,-.06),(x,2.26-abs(x)*.31,-.06),.029,.002)
use('elbow-1')
x=-.48
pole(hide,(x,.076,.16),(x,1.682,.16),.039)
pole(gold,(x,1.327,.16),(x,1.709,.16),.054)
pole(bronze,(x,1.567,.085),(x,1.567,.405),.121,.162,10)
disc(seal,x,1.567,.41,.154,.156)
sweep(iron,[(x,1.355,-.313,.003),(x,1.489,-.194,.11),(x,1.572,.006,.156),(x,1.756,-.135,.111),(x,1.937,-.212,.005)],9,.48)
sweep(fire,[(x,1.355,-.313,.009),(x,1.532,-.229,.028),(x,1.756,-.194,.025),(x,1.937,-.212,.005)])
save('pitLord')
