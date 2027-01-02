"""Astro events for the Crypto Gann chart's Astro layer (Jan 2027): retrograde/direct stations, conjunctions and oppositions,
sign changes (tropical and sidereal Lahiri), perihelion/aphelion, Moon perigee/apogee and eclipses, 2009 to 2031.
Swiss Ephemeris (Moshier built-in, no data files), geocentric, mean node. Run: python scripts/astro_events.py > astro.json
Needs: pip install pyswisseph (on Python 3.12 or older)."""
import swisseph as swe, json, sys
swe.set_sid_mode(swe.SIDM_LAHIRI)
F=swe.FLG_MOSEPH|swe.FLG_SPEED
J0=swe.julday(2009,1,1,0);J1=swe.julday(2031,1,1,0)
P={"Sun":swe.SUN,"Moon":swe.MOON,"Mercury":swe.MERCURY,"Venus":swe.VENUS,"Mars":swe.MARS,"Jupiter":swe.JUPITER,"Saturn":swe.SATURN,
   "Uranus":swe.URANUS,"Neptune":swe.NEPTUNE,"Pluto":swe.PLUTO,"Rahu":swe.MEAN_NODE}
def calc(n,j,fl=F):
  if n=="Ketu":x=calc("Rahu",j,fl);return ((x[0]+180)%360,)+tuple(x[1:])
  return swe.calc_ut(j,P[n],fl)[0]
def sid(l,j):return (l-swe.get_ayanamsa_ut(j))%360
wrap=lambda a:(a+180)%360-180
def roots(f,a,b,step,lim=None):
  out=[];j=a;fa=f(j)
  while j<b:
    k=min(j+step,b);fk=f(k)
    if (fa<0)!=(fk<0) and (lim is None or (abs(fa)<lim and abs(fk)<lim)):
      lo,hi,flo=j,k,fa
      for _ in range(45):
        m=(lo+hi)/2;fm=f(m)
        if (fm<0)==(flo<0):lo,flo=m,fm
        else:hi=m
      out.append(((lo+hi)/2,flo))
    j,fa=k,fk
  return out
T=lambda j:int(round((j-2440587.5)*86400))
ev=[]
# 1 stations: speed changes sign; flo<0 before means it was retrograde, so it turns direct
for n in["Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto"]:
  for j,flo in roots(lambda j:calc(n,j)[3],J0,J1,1.0):ev.append([T(j),"D" if flo<0 else "R",n])
# 2 conjunctions and oppositions (tropical geocentric longitude)
B=["Sun","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto"]
for i,a in enumerate(B):
  for b in B[i+1:]:
    if a=="Sun" and b in("Mercury","Venus"):asps=[0]
    else:asps=[0,180]
    if (a,b)==("Mercury","Venus"):asps=[0]
    for asp in asps:
      for j,_ in roots(lambda j:wrap(calc(a,j)[0]-calc(b,j)[0]-asp),J0,J1,0.5,90):ev.append([T(j),"C" if asp==0 else "O",a,b])
# 3 sign changes, tropical (t) and sidereal (s)
for n in["Sun","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto","Rahu","Ketu"]:
  st=0.25 if n in("Mercury","Venus","Sun","Mars") else 1.0
  for z in"ts":
    lon=(lambda j:calc(n,j)[0]) if z=="t" else (lambda j:sid(calc(n,j)[0],j))
    for k in range(12):
      for j,_ in roots(lambda j:wrap(lon(j)-30*k),J0,J1,st,20):
        sp=calc(n,j)[3];ev.append([T(j),"I"+z,n,k if sp>=0 else (k-1)%12,k if sp>=0 else k,1 if sp<0 else 0])
# 4 perihelion / aphelion (heliocentric distance; Earth from the Sun's geocentric distance)
HF=F|swe.FLG_HELCTR
for n in["Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto","Earth"]:
  d=(lambda j:calc("Sun",j)[5]) if n=="Earth" else (lambda j:calc(n,j,HF)[5])
  for j,flo in roots(d,J0,J1,1.0 if n!="Mercury" else .5):ev.append([T(j),"Ph" if flo<0 else "Ah",n])
# 5 Moon perigee / apogee
for j,flo in roots(lambda j:calc("Moon",j)[5],J0,J1,0.25):ev.append([T(j),"Pg" if flo<0 else "Ag","Moon"])
# 6 eclipses
ST={swe.ECL_TOTAL:"Total",swe.ECL_ANNULAR:"Annular",swe.ECL_PARTIAL:"Partial",swe.ECL_ANNULAR_TOTAL:"Hybrid",swe.ECL_PENUMBRAL:"Penumbral"}
def kind(f):
  for b,nm in ST.items():
    if f&b:return nm
  return "?"
j=J0
while True:
  r=swe.sol_eclipse_when_glob(j,swe.FLG_MOSEPH);jm=r[1][0]
  if jm>J1:break
  ev.append([T(jm),"Es",kind(r[0])]);j=jm+20
j=J0
while True:
  r=swe.lun_eclipse_when(j,swe.FLG_MOSEPH);jm=r[1][0]
  if jm>J1:break
  ev.append([T(jm),"El",kind(r[0])]);j=jm+20
ev.sort(key=lambda e:e[0])
SG=["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"]
json.dump({"note":"Astro events for the Crypto Gann chart, 2009 to 2030. Time = Unix seconds (UTC). R/D station retrograde/direct; C/O conjunction/opposition; It/Is sign change tropical/sidereal Lahiri [from sign, to sign, retrograde]; Ph/Ah perihelion/aphelion; Pg/Ag Moon perigee/apogee; Es/El solar/lunar eclipse. Swiss Ephemeris (Moshier), mean node.","signs":SG,"ev":ev},sys.stdout,separators=(",",":"))
