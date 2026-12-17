# blender -b --factory-startup -P art/retinue.py -- public/retinue.glb [editable.blend]
# All dimensions in metres, +Z forward, Y up, relative to the animated sockets.
import bpy, math, sys, os
from mathutils import Vector, Euler
from math import sin, cos, tau, pi

bpy.ops.wm.read_factory_settings(use_empty=True)
palette = {}
sides = (-1, 1)
iron = "iron_465159"
steel = "iron_95a3ab"
glint = "iron_c0cdd0"
brass = "bronze_d7a353"
leather = "hide_523328"
strap = "hide_784e35"
shadow = "plain_231c1a"
ivory = "plain_e4d4ab"
skin = "skin_d29771"
dyed = "wool_ffffff_dye"
wood = "wood_915c33"
hair = "wool_50352a"
verts, faces, paint = [], [], []


def finish(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(x,-z,y) for x,y,z in verts], [], faces)
    slots = list(dict.fromkeys(paint))
    for key in slots:
        if key not in palette:
            mat = bpy.data.materials.new(key)
            rgb = bytes.fromhex(key.split("_")[1])
            mat.diffuse_color = [pow(c/255, 2.2) for c in rgb] + [1]
            mat.metallic = .63 if key.startswith(("iron", "bronze")) else 0
            mat.roughness = .4 if mat.metallic else .86
            mat.use_nodes = True
            shader = mat.node_tree.nodes.get("Principled BSDF")
            shader.inputs["Base Color"].default_value = mat.diffuse_color
            shader.inputs["Metallic"].default_value = mat.metallic
            shader.inputs["Roughness"].default_value = mat.roughness
            palette[key] = mat
        mesh.materials.append(palette[key])
    for poly, col in zip(mesh.polygons,paint):
        poly.material_index = slots.index(col)
        poly.use_smooth = len(poly.vertices)==4
    mesh.update()
    obj = bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    verts.clear()
    faces.clear()
    paint.clear()


def surface(col, rings, cap=True):
    n, start = len(rings[0]),len(verts)
    for j, row in enumerate(rings):
        verts.extend(row)
        if j:
            for i in range(n):
                a,b=start+(j-1)*n+i,start+(j-1)*n+(i+1)%n
                faces.append([a,b,b+n,a+n])
                paint.append(col)
    if cap:
        faces.extend([list(reversed(range(start,start+n))),list(range(len(verts)-n,len(verts)))])
        paint.extend([col,col])


def turn(col, rows, n=12, at=(0,0,0), rot=(0,0,0), folds=0, shape=None, cap=True):
    # rows are height, half width, half depth, optional forward offset
    M = Euler(rot).to_matrix()
    rings=[]
    for j,(y,w,d,*offset) in enumerate(rows):
        row=[]
        for i in range(n):
            a=tau*i/n
            f=1+folds*(sin(a*7+j*.28)+.5*sin(a*3))
            p=Vector((w*sin(a)*f, y, d*cos(a)*f+(offset[0] if offset else 0)))
            if shape:
                p=shape(p,a,j)
            row.append(Vector(at)+M@p)
        rings.append(row)
    surface(col,rings,cap)


def oval(col,at,r,rot=(0,0,0),n=8,m=4):
    rows=[]
    for j in range(m+1):
        a=(j/m-.5)*3.08
        rows.append((sin(a)*r[1],cos(a)*r[0],cos(a)*r[2]))
    turn(col,rows,n,at,rot)


def pin(col,a,b,r,top=None,n=7):
    v=Vector(b)-Vector(a)
    R=Vector((0,1,0)).rotation_difference(v).to_euler()
    end=r if top is None else top
    turn(col,[(0,r,r),(v.length,end,end)],n,a,R)


def edge(col,pts,r,n=5):
    for a,b in zip(pts,pts[1:]):
        pin(col,a,b,r,n=n)


def hoop(col,at,w,d,r,n=14,rot=(0,0,0)):
    turn(col,[(r*sin(tau*i/5),w+r*cos(tau*i/5),d+r*cos(tau*i/5)) for i in range(6)],n,at,rot,cap=False)


def stud(at,r=.009,col=brass):
    oval(col,at,(r,r,r),n=5,m=2)


def profile(p,a,j):
    # Narrow temples, recessed eye sockets, cheekbones and a squared chin.
    if cos(a)>0:
        k=math.exp(-((abs(p.x)-.046)/.029)**2)
        p.z+=k*[-.002,0,-.009,.009,-.014,.007,0,0,0][j]
        if j<3:
            p.z+=.008*sin(a)**2
    return p


def face(dead=False):
    flesh="skin_939779" if dead else skin
    shade="skin_5a604d" if dead else "skin_aa694b"
    turn(flesh if dead else 'face_d19975',[(.008,.038,.048,.054),(.032,.064,.075,.035),(.074,.079,.09,.023),
                (.105,.093,.104,.012),(.14,.093,.106,.004),(.166,.098,.112,.002),
                (.204,.096,.11,-.004),(.245,.074,.085,-.012),(.265,.034,.043,-.012)],20,shape=profile)
    for s in sides:
        oval(flesh,(s*.095,.108,-.007),(.017,.036,.019))
        oval(shade,(s*.106,.109,.001),(.007,.022,.013))
        a=(0,s*.32,s*.12)
        oval("plain_343332" if dead else "skin_734335",(s*.042,.133,.093),(.027,.023 if dead else .009,.011),a)
        oval("lamp_cfad6a" if dead else "plain_dcc6aa",(s*.042,.133,.102),(.015,.004,.005),a)
        if not dead:
            oval(shadow,(s*.042,.133,.107),(.006,.007,.003),a,n=6,m=3)
        oval(shade if dead else hair,(s*.042,.153,.099),(.034,.006,.007),a)
        oval(shade,(s*.013,.091,.124),(.008,.006,.01))
        if dead:
            pin("skin_6c4733",(s*.076,.119,.073),(s*.052,.047,.096),.009,.002)
    turn(flesh if dead else 'face_d19975',[(.086,.012,.009,.121),(.096,.019,.023,.122),(.119,.011,.019,.108),(.161,.009,.009,.105)],8)
    if dead:
        oval(shadow,(0,.057,.108),(.049,.026,.01),(0,0,-.16))
        for i in [-3,-2,0,1,3]:
            pin(ivory,(i*.011,.077,.117-abs(i)*.002),(i*.011,.06,.118-abs(i)*.002),.006,.004)
        for j in range(6):
            pin("wool_474436",(.013*j-.02,.246,-.038),(.015*j-.028,.294-.009*j,-.08),.014,.001)
    else:
        oval("skin_9d5846",(0,.064,.112),(.028,.006,.006))
        pin("skin_663729",(-.031,.065,.117),(.031,.065,.117),.0025)
        turn(hair,[(.175,.101,.109,-.009),(.22,.096,.111,-.01),(.254,.072,.083,-.01),(.271,.031,.045,-.01)],14,folds=.025)
        for s in sides:
            oval(hair,(s*.083,.159,-.031),(.016,.06,.077),(0,0,s*.14))
    finish("deadHead" if dead else "head")


face()
face(True)


# Coats close over the hip joint. Both dye and pale piping follow the cloth folds.
def hem(p,a,j):
    if not j:
        p.y+=.014*cos(a*4)+.024*abs(cos(a))**18
    return p


def belt(w=.214,d=.165):
    turn(leather,[(0,w-.006,d-.005),(.012,w,d),(.071,w,d),(.078,w-.005,d-.004)],18)
    for y in [.012,.071]:
        hoop(strap,(0,y,0),w,d,.004,18)
    for x in [-.043,.043]:
        pin(brass,(x,.008,d),(x,.071,d),.008)
    for y in [.01,.069]:
        pin(brass,(-.044,y,d),(.044,y,d),.008)
    pin(brass,(-.02,.04,d+.007),(.046,.04,d+.007),.005)
    for x in [.088,.119,-.119]:
        stud((x,.04,d*math.sqrt(1-(x/w)**2)))


for torn in [False,True]:
    def coat(p,a,j):
        p=hem(p,a,j)
        if torn and j==0:
            p.y+=.067*sin(a*11)+.035*cos(a*5)
        return p
    turn(dyed,[(-.26,.263,.19),(-.193,.254,.19),(-.055,.219,.152),(.04,.192,.141),(.133,.188,.135),(.3,.211,.153),(.44,.232,.146),(.506,.213,.13),(.558,.139,.105),(.579,.088,.082)],24,folds=.038,shape=coat)
    belt()
    turn("skin_889076" if torn else "wool_403632",[(.53,.108,.096),(.574,.095,.087),(.65,.074,.075)],12)
    if not torn:
        turn("wool_d4c6a1_dye",[(-.26,.265,.193),(-.239,.264,.193)],24,folds=.038,shape=hem,cap=False)
        hoop("wool_bfb095_dye",(0,.546,0),.135,.099,.009)
        for i in range(3):
            y=.356+i*.045
            pin(strap,(-.038,y,.16-i*.006),(.038,y+.019,.16-i*.006),.006)
            pin(strap,(.038,y,.161-i*.006),(-.038,y+.019,.161-i*.006),.006)
        oval(leather,(-.184,-.032,.1),(.071,.096,.047),(0,-.52,.17))
        oval(strap,(-.193,.002,.116),(.076,.046,.045),(0,-.52,.17))
        stud((-.208,-.012,.158))
    else:
        for i in range(4):
            pin("skin_767a63",(-.15,.36-.044*i,.119),(-.046,.34-.042*i,.161),.016,.007)
    finish("rags" if torn else "torso")

turn(dyed,[(-.453,.051,.064),(-.407,.082,.083),(-.33,.077,.081),(-.29,.09,.089),(-.255,.085,.088),(-.12,.104,.112),(.032,.094,.103)],10,folds=.036)
finish("thigh")
turn(dyed,[(-.249,.063,.068),(-.159,.077,.079),(-.127,.073,.076),(-.104,.083,.081),(-.071,.073,.075),(.03,.066,.069)],10,folds=.041)
turn(leather,[(-.382,.061,.08),(-.31,.062,.074),(-.29,.069,.081),(-.271,.062,.07),(-.168,.083,.088),(-.146,.088,.09)],10,folds=.02)
for y,r in [(-.17,.089),(-.288,.072)]:
    turn(strap,[(y,r,r+.005),(y+.026,r+.003,r+.008)],10)
    stud((0,y+.014,r+.006))
turn(leather,[(-.413,.072,.146,.054),(-.371,.072,.143,.054),(-.344,.065,.106,.025),(-.31,.059,.07)],12)
turn(shadow,[(-.42,.071,.145,.054),(-.4,.074,.149,.054)],12)
finish("shin")

turn(dyed,[(-.3,.046,.046),(-.265,.069,.068),(-.222,.075,.075),(-.207,.066,.071),(-.148,.088,.082),(-.066,.091,.09),(0,.096,.096),(.062,.074,.074),(.087,.028,.028)],10,folds=.042)
finish("upper")
for part in ["fore","hideSleeve","claws","gauntlet"]:
    claw=part=="claws"
    hand={"fore":skin,"hideSleeve":"skin_727c51","claws":"skin_909b7b","gauntlet":steel}[part]
    turn(hand if claw else steel if part=="gauntlet" else strap if part=="hideSleeve" else dyed,
         [(-.226,.045,.041),(-.195,.051,.052),(-.143,.057,.056),(-.087,.071,.065),(-.03,.071,.071),(.019,.047,.049)],10)
    if not claw:
        for i in range(2 if part!="gauntlet" else 4):
            y=-.214+i*(.043 if part=="gauntlet" else .129)
            w=.054+i*(.007 if part=="gauntlet" else .018)
            turn(iron if part!="fore" else leather,[(y,w,w),(y+.028,w+.006,w+.005)],10)
            stud((0,y+.014,w+.002),.007)
    oval(hand,(0,-.237,0),(.061,.058,.041))
    for j in range(4):
        x=(j-1.5)*.026
        if claw:
            pin(hand,(x,-.255,0),(x*1.27,-.359+abs(x)*.8,.021),.014,.009)
            pin(ivory,(x*1.27,-.359+abs(x)*.8,.021),(x*1.27,-.369+abs(x)*.8,.043),.009,.001)
        else:
            oval(hand,(x,-.266,.026),(.016,.036-abs(x)*.19,.023),(.32,0,0),6,3)
    oval(hand,(.033,-.246,.043),(.022,.04,.02),(.08,.13,-.6),6,3)
    finish(part)

# Headwear, mail skirts and visor fittings.
for part in ["kettle","helm","greatHelm","plume"]:
    closed=part in ("greatHelm","plume")
    band=brass if closed else iron
    if not closed:
        turn("mail_60696c",[(-.051,.145,.133),(.046,.128,.134),(.167,.122,.127)],16,
             shape=lambda p,a,j: p+Vector((0,.216*min(1,max(0,cos(a)*1.71))**2*(1-j*.5),-.012)),cap=False)
    turn(steel if not closed else glint,[(.155,.139,.146),(.204,.136,.143),(.255,.115,.118),(.297,.073,.083),(.317,.029,.036),(.331,.009,.009)],18)
    if part=="kettle":
        turn(steel,[(.155,.231,.226),(.168,.231,.226),(.205,.144,.15),(.215,.133,.14)],20,cap=False)
        hoop(iron,(0,.157,0),.23,.225,.007,20)
    if closed:
        turn(steel,[(-.035,.136,.126),(.055,.15,.162),(.112,.154,.172),(.143,.146,.162)],18)
        hoop(band,(0,-.028,0),.138,.13,.009,18)
        turn(shadow,[(.123,.14,.155),(.176,.14,.151)],18)
        for s in sides:
            for j in range(3):
                a=s*(.24+.165*j)
                for y in [.044,.073,.102]:
                    oval(shadow,(.153*sin(a),y,.163*cos(a)+(y-.04)*.11),(.006,.012,.006),n=5,m=2)
        pin(band,(0,.312,0),(0,.37,0),.032,.02)
        for i in range(7):
            a=-.23+i*.299
            oval(["wool_bd422b","wool_852925"][i%2] if part=="plume" else ["wool_ebdec1","wool_296753"][i%2],
                 (.015*sin(i*3),.31+.158*cos(a),-.021-.172*sin(a)),(.037,.11-i*.009,.048),(-a,0,.08*i-.25))
    if part!="kettle":
        edge(band,[(0,.32,.014),(0,.289,.089),(0,.233,.136),(0,.168,.153),(0,.081,.18 if closed else .159)],.014)
    turn(band,[(.157,.145,.155),(.187,.146,.152)],18)
    for i in range(10):
        a=tau*(i+.5)/10
        stud((.146*sin(a),.17,.154*cos(a)),.008,brass)
    finish(part)

def hood_shape(p,a,j):
    # Open the cowl at the face and gather the fabric below the chin.
    p.z-=max(cos(a),0)**3*[0,.021,.108,.121,.127,.073,0,0][j]
    return p

turn(dyed,[(-.109,.242,.21),(-.054,.204,.195),(.015,.158,.166),(.091,.137,.156),(.159,.137,.164),(.222,.139,.171),(.274,.1,.13),(.32,.027,.033,-.082)],20,
     at=(0,0,-.023),folds=.038,shape=hood_shape,cap=False)
for s in sides:
    edge("wool_f1d8b1_dye",[(0,-.039,.123),(s*.089,.027,.093),(s*.109,.14,.068),(s*.093,.204,.103),(0,.219,.129)],.011)
    pin(leather,(s*.021,-.024,.128),(s*.043,-.112,.168),.006)
pin(dyed,(0,.275,-.061),(0,.204,-.272),.07,.012)
stud((0,-.043,.141),.018)
finish("hood")
turn(dyed,[(.151,.115,.123),(.183,.13,.138),(.23,.149,.138,-.013),(.267,.131,.125,-.028),(.288,.065,.081,-.054)],14,folds=.038)
turn("wool_c3b299_dye",[(.148,.121,.127),(.159,.135,.132),(.19,.131,.135)],16)
hoop(strap,(0,.153,0),.128,.13,.005)
finish("cap")
for s in sides:
    for i in range(3):
        r=.127-i*.009
        at=(s*(.222+i*.019),.49-i*.041,0)
        rot=(0,0,-s*.39)
        turn(iron if i==1 else steel,[(-.038,r,r),(.026,r*.94,r*.94),(.069,r*.8,r*.8),(.092,r*.52,r*.52),(.106,.018,.018)],12,at,rot)
        hoop(brass if i==0 else iron,(at[0]-.013*s,at[1]-.035,0),r,r,.007,12,rot)
        stud((at[0],at[1],r))
finish("pauldron")

for part in ["beard","whiskers"]:
    col="wool_86462a" if part=="beard" else dyed
    if part=="beard":
        turn(col,[(.137,.11,.105,-.024),(.222,.112,.118,-.014),(.28,.074,.084),(.284,.041,.048)],16,folds=.045)
    for i in range(-5,6):
        z=.12-.046*(i/5)**2
        pin(col,(i*.015,.067,z-.021),(i*.014,-.089+.012*abs(i) if part=="beard" else -.013+.006*abs(i),z-.008),.026,.004)
    for s in sides:
        oval(col,(s*.031,.069,.118),(.044,.013,.018),(0,s*.3,-s*.26))
    finish(part)

# Fangs, brows and projecting jaw, posed over a separate neck.
for troll in [False,True]:
    hide="skin_858e7b" if troll else "skin_788a4d"
    low="skin_5b6359" if troll else "skin_475332"
    w=.166 if troll else .129
    turn(hide,[(-.045,.073,.092),(.046,w*.84,w,.045),(.121,w,w,.029),(.185,w,w*.92,.022),(.244,w*.83,w*.85),(.287,w*.49,.089),(.302,w*.14,.04)],16,folds=.022)
    oval(low,(0,.066,w+.018),(w*.82,.091,.097),n=14)
    oval(shadow,(0,.091,w+.094),(w*.7,.03,.027))
    oval(hide,(0,.041,w+.075),(w*.74,.048,.051))
    oval(hide,(0,.143,w+.062),(.062,.058,.048))
    for s in sides:
        oval(low,(s*.025,.122,w+.101),(.017,.008,.01))
        oval(shadow,(s*w*.47,.161,w+.017),(.047,.023,.029),(0,s*.35,s*.2))
        stud((s*w*.45,.16,w+.044),.012,"lamp_fdb445")
        oval(low,(s*w*.48,.196,w+.017),(.082,.03,.043),(0,s*.41,s*.28))
        pin(ivory,(s*w*.55,.054,w+.104),(s*w*.68,.174 if troll else .139,w+.125),.024,.002)
        for i in [1,2]:
            pin(ivory,(s*i*.018,.076,w+.119),(s*i*.018,.091,w+.12),.009,.004)
        pin(hide,(s*w*.77,.135,.018),(s*w*(1.29 if troll else 1.85),.266,-.052),.062,.002)
        if troll:
            for i in range(3):
                stud((s*(.106-.033*i),.24+i*.017,.111+i*.006),.019,low)
    if not troll:
        turn(iron,[(.212,.149,.167),(.276,.124,.128),(.306,.082,.086),(.319,.026,.028)],13)
        hoop(steel,(0,.222,0),.149,.167,.012)
        for i in range(5):
            pin("wool_973724",(0,.278,.103-i*.055),(0,.361,.127-i*.062),.032,.008)
    finish("trollHead" if troll else "orcHead")

oval("skin_717d71",(0,.36,-.024),(.318,.307,.234),n=14,m=7)
for j in range(3):
    oval(leather if j else strap,(-.233,.484+j*.052,-.019),(.18-.017*j,.093,.217-.013*j),(0,0,.44),12)
    for s in sides:
        stud((-.24+s*.078,.471+j*.05,.18-j*.014),.018)
for z in [-.119,0,.119]:
    pin(ivory,(-.268,.623,z),(-.358,.781-abs(z)*.4,z*1.23),.054,.002)
finish("mantle")

# Warg. The jaw, paws, hocks and tail retain separate motion tracks.
fur="wool_544a41"
ruff="wool_82715d"
mane="wool_383536"
turn(fur,[(-.558,.092,.13),(-.401,.224,.241),(-.19,.192,.204),(.069,.238,.267),(.296,.259,.331),(.468,.229,.272),(.621,.134,.141)],14,rot=(pi/2,0,0),folds=.032)
for i in range(9):
    z=i*.082-.286
    y=.19+i*.016
    pin(mane,(0,y,z),(0,y+.098,z-.233),.108,.008)
    for s in sides:
        if i>4:
            pin(ruff if i%2 else fur,(s*.157,.112,z),(s*.291,-.144,z-.159),.118,.004)
finish("barrel")
oval(fur,(0,0,0),(.202,.2,.243),n=14,m=7)
turn(ruff,[(.081,.155,.089),(.198,.123,.082),(.304,.102,.065),(.364,.091,.056)],12,(0,-.029,0),(pi/2,0,0))
oval(shadow,(0,.006,.354),(.088,.047,.046),n=10)
for s in sides:
    pin(mane,(s*.108,.112,-.061),(s*.19,.323,-.105),.093,.008)
    pin("hide_94665b",(s*.11,.14,.008),(s*.18,.295,-.073),.034,.003)
    oval(shadow,(s*.104,.049,.181),(.052,.028,.032),(0,s*.45,s*.31))
    oval("lamp_f9a636",(s*.103,.049,.207),(.022,.012,.01),(0,s*.45,s*.31))
    oval(mane,(s*.109,.09,.168),(.101,.033,.05),(0,s*.52,s*.34))
    for i in range(4):
        pin(ivory,(s*.078,-.068,.316-.033*i),(s*.082,-.171 if not i else -.114,.297-.033*i),.02 if not i else .012,.002)
        pin(ruff if i%2 else fur,(s*.143,.034-i*.041,.028),(s*(.26-.02*i),-.035-i*.068,-.133),.068,.004)
finish("wolf")
oval(ruff,(0,-.041,.118),(.108,.055,.168))
oval("skin_723832",(0,-.005,.143),(.094,.022,.143))
for s in sides:
    pin(ivory,(s*.057,-.031,.247),(s*.058,.039,.238),.014,.002)
finish("jaw")
for i in range(3):
    pin(fur if i<2 else mane,(0,0,-.12*i),(0,-.032,-.381-.12*i),.088,.014)
finish("brush")
for part,r,col in [("haunch",1,fur),("hock",.87,mane)]:
    turn(col,[(-.56,.38,.38),(-.431,.61,.62),(-.24,.59,.59),(.12,r,r),(.413,r*.91,r*.91),(.579,.56,.56)],9)
    finish(part)
oval(mane,(0,0,.025),(.077,.059,.088))
for i in [-1,0,1]:
    oval(fur,(.041*i,-.018,.087),(.026,.031,.051))
    pin("hide_96856e",(.04*i,-.021,.119),(.04*i,-.035,.158),.012,.002)
finish("paw")

# Shields. Board back at z=0, hand at the solver's negative grip depth.
forward=(pi/2,0,0)
axle=(0,0,-pi/2)
for part in ["round","heater","tower"]:
    depth=.155 if part=="tower" else .115
    pin(leather,(0,-.1,-depth),(0,.1,-depth),.02)
    for y in (-.1,.1):
        pin(iron,(0,y,-depth),(0,y,0),.018)
    if part=="round":
        turn("wood_ffffff_dye",[(-.017,.302,.302),(.019,.302,.302)],24,rot=forward)
        hoop(iron,(0,0,0),.3,.3,.024,24,forward)
        hoop(brass,(0,0,.022),.251,.251,.005,24,forward)
        for i in range(14):
            a=tau*i/14
            stud((.272*cos(a),.272*sin(a),.021))
        for i in range(4):
            a=tau*(i+.5)/4
            pin(shadow,(0,0,.019),(.197*cos(a),.197*sin(a),.019),.024)
        oval(steel,(0,0,.019),(.089,.089,.071),n=12)
        hoop(brass,(0,0,.034),.09,.09,.01,14,forward)
    else:
        tower=part=="tower"
        shape=([(-.31,.605),(.31,.605),(.345,.55),(.345,-.545),(.3,-.6),(-.3,-.6),(-.345,-.545),(-.345,.55)] if tower else
               [(-.24,.323),(.24,.323),(.235,.08),(.208,-.073),(.14,-.216),(0,-.38),(-.14,-.216),(-.208,-.073),(-.235,.08)])
        def lip(x):
            return (.025-.31*abs(x)) if tower else (.046-.61*x*x)
        surface("wood_ffffff_dye",[[(x,y,lip(x)+z) for x,y in reversed(shape)] for z in [-.039,0]],False)
        for i,(x,y) in enumerate(shape):
            u,v=shape[i-1]
            pin(iron,(x,y,lip(x)-.012),(u,v,lip(u)-.012),.023)
            stud((x*.92,y*.92,lip(x*.92)+.007),.012)
            for sign in sides:
                pts=[(0,0,lip(0)),(x,y,lip(x)),(u,v,lip(u))]
                start=len(verts)
                verts.extend([(a,b,c+(.001 if sign>0 else -.039)) for a,b,c in pts[::sign]])
                faces.append([start,start+1,start+2])
                paint.append("wood_f6eee2_dye" if sign>0 else strap)
        if tower:
            pin(iron,(0,-.603,.027),(0,.602,.027),.038,n=8)
            for y in [-.439,.439]:
                for s in sides:
                    pin(steel,(0,y,.028),(s*.343,y,-.079),.031)
                    for x in [.09,.29]:
                        stud((s*x,y,lip(x)+.032),.012)
            oval(iron,(0,0,.045),(.153,.153,.066))
            hoop(brass,(0,0,.071),.126,.126,.017,14,forward)
            stud((0,0,.109),.045)
        else:
            pin(ivory,(0,-.238,.053),(0,.257,.053),.033,n=4)
            for s in sides:
                pin(ivory,(0,.101,.055),(s*.17,.101,.036),.035,n=4)
                pin(brass,(s*.162,.101,.048),(s*.162,.101,.065),.024,n=4)
    finish(part)

for part in ["sword","longsword"]:
    big=part=="longsword"
    z=-.217 if big else -.095
    w=.041 if big else .027
    l=1.17 if big else .71
    pin(leather,(0,0,z),(0,0,.092),.022)
    for i in range(6):
        h=z+(.08-z)*i/6
        pin(strap,(0,0,h),(0,0,h+.009),.023)
    stud((0,0,z),.041)
    turn(glint,[(.096,w,.013),(.16,w,.012),(l*.851,w*.65,.009),(l,.001,.001)],4,rot=forward)
    pin(steel,(0,0,.118),(0,0,l*.8),.014,.009)
    for s in sides:
        x=(.151 if big else .098)*s
        pin(brass,(0,0,.087),(x,0,.112),.027,.012)
        stud((x,0,.112),.019)
    finish(part)

pin(wood,(0,0,-.8),(0,0,1.18),.021,.017,n=9)
for h in [-.79,-.14,.06,1.106,1.15]:
    pin(iron,(0,0,h),(0,0,h+.038),.024)
turn(glint,[(1.157,.018,.013),(1.26,.053,.018),(1.44,.001,.001)],4,rot=forward)
pin(brass,(-.057,0,1.18),(.057,0,1.18),.013)
finish("spear")
pin(wood,(0,0,-.23),(0,0,.788),.027,.022,n=9)
pin(leather,(0,0,-.17),(0,0,.115),.03)
turn(steel,[(-.247,.006,.171),(-.181,.016,.134),(-.105,.023,.075),(-.044,.041,.064),(.065,.044,.058),(.096,.031,.054)],10,(0,0,.694))
turn(glint,[(-.256,.002,.177),(-.207,.015,.163)],10,(0,0,.694))
for s in sides:
    stud((s*.042,.007,.701),.014)
finish("axe")

for i in range(-7,7):
    def stave(j):
        return (0,-.07+.2*(j/7)**2,.66*j/7)
    pin(wood if abs(i+.5)>1 else leather,stave(i),stave(i+1),.023-abs(i)*.0019,.023-abs(i+1)*.0019)
for j in [-7,-2,2,7]:
    pin(brass,stave(j),stave(j*.95),.014 if abs(j)==7 else .022)
finish("bow")

turn(strap,[(-.226,.049,.049),(-.158,.057,.057),(.17,.068,.068),(.22,.072,.072)],12,(.06,.28,-.2),(0,0,-.45))
for t in [-.198,.132,.218]:
    hoop(brass if t>.2 else leather,(.06+t*.435,.28+t*.901,-.2),.075 if t>0 else .056,.075 if t>0 else .056,.008,12,(0,0,-.45))
for j in range(7):
    z=-.2+.042*cos(j*2.4)
    x=.163+.044*sin(j*2.4)
    h=.696-.018*(j%4)
    pin(wood,(x-.035,.421,z),(x+.08,h,z),.007)
    oval(ivory if j%3 else "wool_992b24",(x+.058,h-.043,z),(.014,.062,.01),(0,0,-.41),5,3)
finish("quiver")

# Engine wheels, axle caps and forged hoop joints.
for name,r,w in [("ramWheels",.36,.12),("catapultWheels",.37,.12),("towerWheels",.4,.15)]:
    for col,r0,r1,width in [(wood,r-.085,r-.008,w),(iron,r-.018,r+.009,w+.004),(leather,.019,.104,w*1.64)]:
        turn(col,[(-width/2,r0,r0),(-width/2,r1,r1),(width/2,r1,r1),(width/2,r0,r0),(-width/2,r0,r0)],24,rot=axle,cap=False)
    for i in range(10):
        a=tau*i/10
        pin(wood,(0,.068*cos(a),.068*sin(a)),(0,(r-.064)*cos(a),(r-.064)*sin(a)),.038,.026,7)
        for s in sides:
            stud((s*w*.51,(r-.043)*cos(a),(r-.043)*sin(a)),.014,iron)
    pin(steel,(-w,0,0),(w,0,0),.067,n=10)
    for s in sides:
        hoop(iron,(s*w*.72,0,0),.097,.097,.019,12,axle)
        pin(iron,(s*w,0,0),(s*w*1.15,0,0),.041,n=6)
    finish(name)

turn("bark_855b38",[(-1.75,.22,.215),(-1.48,.219,.22),(1.62,.202,.207),(1.76,.2,.2)],16,rot=forward,folds=.02)
for z in [-1.59,-1.1,.2,1.2,1.61]:
    pin(iron,(0,0,z-.048),(0,0,z+.048),.234,.234,16)
    for i in range(8):
        stud((.231*cos(i*pi/4),.231*sin(i*pi/4),z),.019,steel)
turn(steel,[(1.648,.25,.25),(1.74,.28,.28),(1.94,.22,.21),(2.08,.152,.145),(2.18,.043,.05)],12,rot=forward)
for s in sides:
    pts=[(s*(.214+.071*i/15),.04+(.186-.007*i)*cos(i*.46),1.817+(.186-.007*i)*sin(i*.46)) for i in range(16)]
    edge(iron,pts,.047)
    stud((s*.17,.086,1.984),.033,brass)
finish("ramLog")


# Tailored panels: continuous folds across the dyed pattern, secured at the belt.
linen="wool_e9dfc6"
green="wool_205749"
for part in ["tabard","apron"]:
    for sign in sides if part=="tabard" else [1]:
        last=None
        for j,(y,w,d) in enumerate([(-.332,.151,.231),(-.19,.147,.219),(-.043,.136,.174),(.041,.125,.161),(.101,.124,.162),(.26,.129,.179),(.29,.132,.18),(.354,.13,.18),(.39,.128,.18),(.475,.124,.174),(.542,.109,.141),(.563,.091,.113)]):
            row=[]
            for t in [-1,-.93,-.74,-.48,-.25,0,.25,.48,.74,.93,1]:
                row.append(len(verts))
                verts.append((w*t,y+(.017*sin(t*7+.7) if j==0 else 0),sign*(d-.022*t*t+(.008 if j<2 else .004)*sin(9*t+.3*j))))
            if last:
                for k in range(10):
                    faces.append([last[k],last[k+1],row[k+1],row[k]][::sign])
                    cross=(5<=j<=9 and k in [4,5]) or (j==7 and 2<=k<=7)
                    trim=k in [0,9]
                    paint.append((leather if trim else "hide_ffffff_dye") if part=="apron" else
                                 green if cross or trim else linen)
            last=row
    belt(.222,.179)
    finish(part)

for part in ["cuisse","rerebrace","greave"]:
    arm=part=="rerebrace"
    boot=part=="greave"
    end=-.267 if arm else -.326 if boot else -.402
    w=.09 if arm else .081 if boot else .103
    turn(steel,[(end,w*.78,w*.84),(end+.04,w*.8,w*.85),(-.15,w*.94,w),(-.073,w,w*1.05),(.024,w*.92,w)],14,
         shape=lambda p,a,j:p+Vector((0,0,.012*max(0,cos(a))**14)))
    for h,r in [(end+.054,w*.83),(-.052,w)]:
        hoop(brass if h<-.1 else iron,(0,h,0),r,r*1.13,.008)
    if boot:
        turn(leather,[(-.419,.078,.149,.052),(-.364,.074,.144,.052),(-.31,.067,.087)],14)
        for j in range(4):
            oval(glint if j%2 else steel,(0,-.328-j*.018,.006+j*.046),(.08-j*.003,.053-j*.006,.077),n=10)
    else:
        oval(glint,(0,end,.001),(.092,.085,.098),n=10,m=6)
        for s in sides:
            stud((s*.09,end,0),.012)
    finish(part)

# Rounded auburn locks, linen kerchief and woven hats on the villagers.
for part in ["hair","scarf","straw"]:
    if part=="straw":
        turn("thatch_c6a354",[(.15,.304,.291),(.159,.31,.298),(.201,.153,.153),(.263,.139,.143),(.301,.102,.111),(.31,.041,.048)],22,folds=.013)
        hoop("rope_946337",(0,.152,0),.306,.293,.008,22)
        turn(dyed,[(.202,.155,.156),(.24,.149,.154)],18)
        for i in range(3):
            hoop("rope_e3bd6c",(0,.169+i*.01,0),.267-i*.037,.26-i*.037,.004,20)
    else:
        turn(dyed,[(.149,.12,.134,-.014),(.2,.126,.143,-.019),(.255,.112,.118,-.013),(.297,.054,.049)],16,folds=.041)
        if part=="scarf":
            oval(dyed,(0,.074,-.131),(.053,.061,.047))
            for s in sides:
                pin(dyed,(0,.076,-.121),(.061*s,-.097,-.185),.042,.003)
        for i in range(12):
            a=1.17+i*.362
            pin(dyed,(.091*sin(a),.183,.084*cos(a)-.018),(.138*sin(a),.048+.023*cos(i*3),.118*cos(a)-.021),.042,.017)
    finish(part)

# Padded vest, frog fastenings and a leather tool belt.
turn(dyed,[(-.353,.289,.208),(-.244,.267,.197),(-.05,.214,.161),(.04,.199,.141),(.236,.22,.153),(.427,.246,.168),(.504,.212,.144),(.572,.099,.091)],36,
     shape=lambda p,a,j: p*(1+.038*cos(a*18)))
belt(.225,.17)
for j in range(3):
    y=.171+.116*j
    pin(leather,(-.063,y,.156+j*.009),(.061,y,.156+j*.009),.012)
    stud((.035,y,.168+j*.009),.012)
turn(green,[(.528,.156,.128),(.566,.118,.116),(.643,.103,.095)],14)
finish("quilt")

# Grips stay at the origin, with bow tips exactly at the string anchors.
for part in ["hammer","mallet","mattock","club","brand"]:
    h={"hammer":.36,"mallet":.32,"mattock":.5,"club":.72,"brand":.48}[part]
    r=.044 if part=="club" else .023
    pin(wood,(0,0,-.415 if part=="mattock" else -.21 if part=="club" else -.112),(0,0,h+.015),r,r*.87)
    pin(leather,(0,0,-.093),(0,0,.084),r*1.08)
    if part=="club":
        turn("bark_5a3f2b",[(.29,.04,.04),(.42,.102,.103),(.693,.157,.156),(.772,.136,.136)],11,rot=forward,folds=.039)
        for y,radius in [(.467,.126),(.691,.169)]:
            pin(iron,(0,0,y-.032),(0,0,y+.032),radius,n=12)
            for j in range(9):
                a=tau*j/9
                stud((radius*cos(a),radius*sin(a),y),.019,steel)
    elif part=="brand":
        turn("rope_372b21",[(.35,.028,.028),(.4,.059,.059),(.52,.063,.062),(.56,.039,.039)],10,rot=forward)
        for z in [.421,.464,.51]:
            hoop(iron,(0,0,z),.061,.061,.007,10,forward)
    elif part=="mattock":
        turn(steel,[(-.224,.059,.008),(-.173,.054,.01),(-.055,.031,.028),(.051,.038,.035),(.172,.022,.021,-.022),(.292,.002,.002,-.067)],8,(0,0,h))
    else:
        turn(steel if part=="hammer" else wood,[(-.105,.047,.044),(-.08,.051,.05),(-.051,.043,.042),(.039,.05,.049),(.099,.038,.038)],8,(0,0,h))
        for y in [-.082,.063]:
            hoop(iron,(0,y,h),.051,.049,.009,8)
    finish(part)

turn(wood,[(-.242,.028,.046,.043),(-.113,.029,.039,.026),(.044,.028,.036),(.454,.029,.024),(.483,.019,.023)],8,rot=forward)
pin(steel,(0,.033,.1),(0,.033,.462),.008)
pin(iron,(-.041,.026,.071),(.041,.026,.071),.022)
for s in sides:
    for j in range(6):
        def limb(v):
            return (s*v*.37,.02,.46-v*v*.12)
        pin(steel,limb(j/6),limb((j+1)/6),.021-j*.002,.019-j*.002)
    stud((s*.031,.003,.11))
hoop("rope_b99a63",(0,0,.444),.047,.042,.014,12,forward)
hoop(iron,(0,0,.53),.058,.065,.009)
edge(iron,[(0,0,.064),(0,-.085,.026),(0,-.095,-.117)],.008)
finish("crossbow")

# Split rider's coat. Give the two skirts room to swing out past the kneecaps.
rows=[(-.465,.348,.288),(-.423,.344,.283),(-.308,.314,.255),(-.116,.266,.216),
      (.04,.216,.165),(.223,.231,.183),(.432,.25,.185),(.507,.218,.16),(.566,.144,.101)]
prev=None
for j,(y,w,d) in enumerate(rows):
    ring=[]
    for i in range(32):
        a=i*tau/32
        f=1+.038*sin(8*a+.21*j)+.019*sin(5*a)
        ring.append(len(verts))
        verts.append((w*sin(a)*f,y+(.059*abs(cos(a))**17 if j<2 else 0),d*cos(a)*f))
    if prev:
        for i in range(32):
            t=(i+1)%32
            faces.append([prev[i],prev[t],ring[t],ring[i]])
            paint.append(green if j==1 else linen if i<16 else "wool_d39b46")
    prev=ring
belt(.238,.188)
turn(steel,[(.508,.223,.17),(.573,.134,.116),(.656,.111,.099)],16)
hoop(brass,(0,.625,0),.118,.107,.008,16)
turn(green,[(.193,.11,.024),(.223,.073,.019),(.321,.062,.018),(.349,.027,.012)],14,(0,0,.197))
stud((0,.182,.208),.021,green)
hoop(brass,(0,.215,.196),.091,.022,.005)
finish("surcoat")

for s in sides:
    for j in range(3):
        x=s*(.223+.042*j)
        y=.495-.059*j
        r=.154-.013*j
        a=-s*(.59+.263*j)
        turn(steel if j!=1 else iron,[(0,r,r),(.043,.962*r,.962*r),(.079,.79*r,.79*r),
              (.11,.55*r,.55*r),(.14,.012,.012)],16,(x,y,0),(0,0,a),cap=False)
        hoop(brass if j==0 else glint,(x,y,0),r,r,.008,16,(0,0,a))
        stud((x+s*.027,y+.024,r*.967))
finish("spaulder")

turn(dyed,[(-.565,.353,.307),(-.514,.346,.298),(-.283,.302,.263),(-.171,.28,.228),(.006,.232,.175)],24,folds=.043)
turn("wool_d8c599_dye",[(-.581,.359,.314),(-.545,.36,.312)],24,folds=.043,cap=False)
for j,(y,w,d) in enumerate([(-.452,.188,.321),(-.344,.167,.301),(-.166,.152,.258),(.006,.132,.189)]):
    row=[]
    for i in range(9):
        t=i/4-1
        row.append(len(verts))
        verts.append((w*t,y+.012*cos(t*8),d-.034*t*t+.009*sin(t*8+j*.15)))
    if j:
        for k in range(8):
            faces.append([prev[k],prev[k+1],row[k+1],row[k]])
            paint.append(linen)
    prev=row
finish("skirt")

for i in range(15):
    a=tau*i/15
    oval("wool_533e30" if i%2 else "wool_6c5341",(.197*sin(a),.462,.153*cos(a)),
         (.074,.112,.077),(.27*cos(a),0,-.35*sin(a)),7,4)
    pin("wool_48392d",(.216*sin(a),.48,.177*cos(a)),(.241*sin(a),.321+.035*cos(i*7),.193*cos(a)),.044,.003)
finish("fur")

for j in range(5):
    for s in sides:
        oval(dyed,(s*.021,-j*.056+.048,-.147-j*.013),(.032,.054,.035),(.2,0,s*.52),7,4)
hoop(strap,(0,-.192,-.196),.036,.037,.008)
finish("braid")

# Slung field props and armour details.
turn(wood,[(-.138,.133,.133),(.125,.16,.16),(.133,.158,.158),(.126,.146,.146),(-.114,.121,.121)],14)
for h in [-.095,.083]:
    hoop(iron,(0,h,0),.148+.1*h,.148+.1*h,.012)
for s in sides:
    pin(iron,(s*.144,.035,0),(s*.195,.035,0),.023)
    stud((s*.175,.035,0),.015)
finish("bucket")
turn("plain_c6aa77",[(-.31,.038,.04),(-.281,.141,.123),(-.172,.191,.145),(.13,.164,.137),(.23,.091,.07),(.262,.044,.041),(.34,.104,.088)],16,rot=(1.35,0,0),folds=.081)
for z in [.242,.258]:
    hoop("rope_8c663c",(0,.055,z),.062,.052,.011,12,(1.35,0,0))
finish("bag")

for j in range(4):
    turn(dyed,[(-.018+j*.03,.13,.126),(.008+j*.03,.137,.135),(.022+j*.03,.132,.129)],14,(0,0,.013),folds=.022)
finish("mask")

turn(leather,[(-.135,.061,.048),(.072,.069,.052),(.127,.074,.063)],10,(-.24,-.097,.027),(.12,.25,-.12))
for j in range(6):
    pin(wood,(-.272+j*.013,-.011,.039),(-.26+j*.013,.098-j%2*.02,.042),.006)
    oval(ivory,(-.26+j*.013,.074-j%2*.02,.042),(.008,.028,.012),n=5,m=3)
hoop(brass,(-.225,.018,.039),.075,.063,.006)
finish("boltCase")
pin(wood,(0,0,0),(0,0,.362),.009)
pin(steel,(0,0,.345),(0,0,.431),.023,.001,n=4)
for s in sides:
    oval(ivory,(s*.016,.006,.059),(.019,.005,.06),(0,0,s*.4),5,3)
finish("quarrel")
paths=sys.argv[sys.argv.index("--")+1:]
bpy.ops.export_scene.gltf(filepath=os.path.abspath(paths[0]), export_format="GLB",export_yup=True,export_normals=True)
if len(paths)>1:
    # Spread the parts out for inspection in the editable file only.
    for i,obj in enumerate(bpy.context.scene.objects):
        obj.location=(i%7*1.6, i//7*3.3,0)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(paths[1]))
