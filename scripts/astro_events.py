"""Astro events for the Crypto Gann chart's Astro layer, taken from the Krishnamukh astro calendar (UnboxingBitcoin/astro-calendar:
past.json, the d-data block in index.html, future.json), so both sites show the same dates. Jan 2027.
Kept: retrograde/direct stations (Mercury to Pluto), aspects between Sun..Pluto (0, 60, 90, 120, 180), sign changes tropical and
sidereal (Sun..Pluto, Rahu), perihelion/aphelion, Moon perigee/apogee, eclipses. 2009 to 2035.
Run: python scripts/astro_events.py /path/to/astro-calendar > astro.json"""
import json,re,sys
src=sys.argv[1]
h=open(src+"/index.html").read();dd=json.loads(re.search(r'<script[^>]*id="d-data"[^>]*>(.*?)</script>',h,re.S).group(1))
past=json.load(open(src+"/past.json"));fut=json.load(open(src+"/future.json"))
T=lambda j:int(round((j-2440587.5)*86400))
W0,W1=T(2454832.5),T(2464328.5)  # 1 Jan 2009 .. 1 Jan 2035
B9={"Sun","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto"}
out=set()
for e in past["ev"]+dd["ev"]+fut["ev"]:
  t=T(e["j"]);k=e["T"]
  if not(W0<=t<W1):continue
  if k=="stn" and e["p"] in B9:out.add((t,"R" if e["r"] else "D",e["p"]))
  elif k=="asp" and e["p"] in B9 and e.get("q") in B9:a,b=sorted([e["p"],e["q"]]);out.add((t,"A",a,b,e["a"]))
  elif k=="ing" and e["p"] in B9|{"Rahu"}:out.add((t,"It" if e["z"]=="t" else "Is",e["p"],e["s"],1 if e.get("r") and e["p"]!="Rahu" else 0))
  elif k=="ecl":out.add((t,"Es" if e["x"]=="Solar" else "El",e["k"]))
for o in past["orb"]+dd["orb"]:
  if o["p"]=="Chiron":continue
  t=T(o["j"])
  if not(W0<=t<W1):continue
  k={"Perihelion":"Ph","Aphelion":"Ah","Perigee":"Pg","Apogee":"Ag"}[o["k"]];out.add((t,k,o["p"]))
ev=sorted(map(list,out),key=lambda e:(e[0],e[1]))
json.dump({"note":"Astro events for the Crypto Gann chart, 2009 to 2034, from the Krishnamukh astro calendar (Swiss Ephemeris, IST dates there). Time = Unix seconds (UTC). R/D station retrograde/direct; A aspect [p, q, angle 0/60/90/120/180]; It/Is sign change tropical/sidereal Lahiri [body, new sign 0 Aries..11 Pisces, 1 if moving backwards]; Ph/Ah perihelion/aphelion; Pg/Ag Moon perigee/apogee; Es/El solar/lunar eclipse [kind].","ev":ev},sys.stdout,separators=(",",":"))
