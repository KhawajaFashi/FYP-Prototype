"""Fixed source-only Joern job: no application imports, installs or network calls."""
import os, pathlib, subprocess, time, resource, json, hashlib
OUT=pathlib.Path('/tmp/crucible'); OUT.mkdir(); os.chdir(OUT)
start=time.monotonic()
def cgroup(name):
 try:return (pathlib.Path('/sys/fs/cgroup')/name).read_text().strip()
 except OSError:return None
cpu_start=cgroup('cpu.stat')
env={**os.environ,'JAVA_TOOL_OPTIONS':'-Xmx1536m','HOME':'/tmp'}
commands=[['joern-parse','/input/source','--language','JAVASCRIPT','--output',str(OUT/'cpg.bin')],['joern-export',str(OUT/'cpg.bin'),'--repr','all','--format','graphson','--out',str(OUT/'export')]]
with open('tool.log','w') as log:
 for cmd in commands:subprocess.run(cmd,env=env,stdout=log,stderr=log,check=True,timeout=180)
export=OUT/'export/export.json'
if export.stat().st_size>300*1024*1024:raise RuntimeError('Export exceeds bounded source-analysis limit')
raw=json.loads(export.read_text())['@value']
def unwrap(x):
 if isinstance(x,dict) and '@value' in x:return unwrap(x['@value'])
 if isinstance(x,list):return [unwrap(y) for y in x]
 return x
keys={'NAME','FULL_NAME','FILENAME','LINE_NUMBER','LINE_NUMBER_END','COLUMN_NUMBER','CODE','IS_EXTERNAL','METHOD_FULL_NAME','DISPATCH_TYPE','ARGUMENT_INDEX','INDEX','TYPE_FULL_NAME','VERSION','LANGUAGE'}
nodes=[]
for n in raw['vertices']:
 p={}
 for k,v in n['properties'].items():
  if k not in keys or (k=='CODE' and n['label']=='METHOD'):continue
  value=unwrap(v)
  if isinstance(value,list) and len(value)==1:value=value[0]
  p[k]=value[:300] if isinstance(value,str) else value
 nodes.append({'id':unwrap(n['id']),'label':n['label'],'p':p})
edges=[{'source':unwrap(e['outV']),'target':unwrap(e['inV']),'label':e['label']} for e in raw['edges'] if e['label'] in ['AST','CALL','REF','ARGUMENT']]
version=next(pathlib.Path('/opt/joern/joern-cli/lib').glob('io.joern.joern-cli-*.jar')).name.removeprefix('io.joern.joern-cli-').removesuffix('.jar')
compact={'schemaVersion':1,'toolVersion':version,'rawCounts':{'nodes':len(raw['vertices']),'edges':len(raw['edges'])},'nodes':nodes,'edges':edges}
(OUT/'facts.json').write_text(json.dumps(compact,separators=(',',':')))
export.unlink() # discard the large interchange format after extracting tool facts
r=resource.getrusage(resource.RUSAGE_CHILDREN)
elapsed=time.monotonic()-start
cpu_end=cgroup('cpu.stat')
def usage(s):return int(dict(line.split() for line in (s or '').splitlines()).get('usage_usec',0))/1e6
cpu=usage(cpu_end)-usage(cpu_start)
metrics={'wallSeconds':elapsed,'containerCpuSeconds':cpu,'averageOneCoreCpuPercent':100*cpu/elapsed,'childCpuSeconds':r.ru_utime+r.ru_stime,'largestChildPeakRssMiB':r.ru_maxrss/1024,'containerPeakBytes':int(cgroup('memory.peak') or 0),'cpuLimitCores':2,'memoryLimitMiB':4096,'measurement':'cgroup v2 memory.peak and cpu.stat for this disposable analysis container; includes parsing, export and interchange reduction','applicationExecuted':False,'network':'none'}
(OUT/'resources.json').write_text(json.dumps(metrics,indent=2))
print(json.dumps({'success':True,'resources':metrics,'factsBytes':(OUT/'facts.json').stat().st_size}))
