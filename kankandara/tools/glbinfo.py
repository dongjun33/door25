import json,struct,sys
for f in sys.argv[1:]:
    b=open(f,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); print(f.split('/')[-1],len(b)//1024,'KB',[m['name'] for m in j.get('materials',[])],'nodes',len(j['nodes']),j['meshes'][0]['primitives'][0]['attributes'].keys()); 
    if len(j['nodes'])<200: print([x.get('name') for x in j['nodes']])
