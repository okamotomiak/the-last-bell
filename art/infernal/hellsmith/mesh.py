"""The Hellsmith's mesh as art/infernal/build.py makes it, in plain arrays."""
import json,types,sys
from pathlib import Path
import numpy as np
G=Path(__file__).resolve().parents[3]
def load():
    src=(G/'art/infernal/build.py').read_text()
    a=src.index("start()\nsculpt('powderGoblin'"); 
    b=src.index("start()\nsculpt('troll',0,.44)"); c=src.index("save('hellsmith')")
    ns={'__file__':str(G/'art/infernal/build.py'),'__name__':'x'}
    exec(compile(src[:a],'build','exec'),ns)
    lines=src[b:c].split('\n')
    # tag every statement
    import ast
    tree=ast.parse(src[b:c]); tags=[]
    for st in tree.body:
        n0=len(ns.get('vs',[])) if 'vs' in ns else 0
        exec(compile(ast.Module([st],[]),'hs','exec'),ns)
        n1=len(ns['vs']); 
        if n1>n0: tags.append((n0,n1,ast.unparse(st)[:90]))
    return ns,tags
