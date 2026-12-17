// East +X, south +Z. Declination and the equation of time are low-order approximations.
const rad=Math.PI/180
export function solar(hour,day=172){
 const a=2*Math.PI*(day-1)/365
 const minutes=229.18*(.000075+.001868*Math.cos(a)-.032077*Math.sin(a)-.014615*Math.cos(2*a)-.040849*Math.sin(2*a))
 const d=.006918-.399912*Math.cos(a)+.070257*Math.sin(a)-.006758*Math.cos(2*a)+.000907*Math.sin(2*a)-.002697*Math.cos(3*a)+.00148*Math.sin(3*a)
 const phi=25.19719*rad
 const noon=12-(minutes+4*(55.27439-60))/60
 const half=Math.acos(-Math.tan(phi)*Math.tan(d))/rad/15
 const ha=15*(hour-noon)*rad
 const east=-Math.cos(d)*Math.sin(ha),up=Math.sin(phi)*Math.sin(d)+Math.cos(phi)*Math.cos(d)*Math.cos(ha)
 const south=Math.sin(phi)*Math.cos(d)*Math.cos(ha)-Math.cos(phi)*Math.sin(d)
 return {east,up,south,rise:noon-half,set:noon+half,noon}
}
export function localSolar(date=new Date()){
 const clock=new Date(date.getTime()+14400000)
 const day=Math.floor((clock-Date.UTC(clock.getUTCFullYear(),0,1))/86400000)+1
 const hour=clock.getUTCHours()+clock.getUTCMinutes()/60+clock.getUTCSeconds()/3600
 return {hour,day,...solar(hour,day)}
}
export function hourString(h){const m=Math.floor(h*60)%1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')}
