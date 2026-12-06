import { LaunchDone } from './LaunchDone';

/**
 * The Android app's loading screen: a night sky with an aurora drifting across it, the ring and the name.
 * Plain HTML and CSS (globals.css, "Launch screen"), so it is on screen from the first paint, before any
 * script runs. LAUNCH_BOOT (in <head>) turns it on only in the app (or with ?launch on the website, for a
 * preview), once per app session; LaunchDone fades it out when the page is ready.
 */
export const LAUNCH_BOOT = `try{var c=window.Capacitor,a=(c&&c.isNativePlatform&&c.isNativePlatform())||/; wv\\)/.test(navigator.userAgent),p=/[?&]launch\\b/.test(location.search);if(p||(a&&!sessionStorage.getItem('pl.launched')))document.documentElement.classList.add('launching')}catch(e){}`;

/**
 * The aurora, drawn on a canvas as soon as the parser reaches it: three translucent curtains made of soft
 * vertical rays (bright green at the foot, through teal, to a faint violet top). Each curtain's lower edge is a
 * slow wave that drifts across the screen while the rays brighten and dim along it. One sprite per ray, added
 * with 'lighter', so it is cheap to draw. Stops when the loading screen goes; a single still frame for
 * reduced motion.
 */
export const LAUNCH_AURORA = `(function(){var h=document.documentElement;if(!h.classList.contains('launching'))return;
var c=document.currentScript.previousElementSibling,g=c.getContext('2d');if(!g)return;
var d=Math.min(2,window.devicePixelRatio||1),W=0,H=0;function size(){W=c.clientWidth;H=c.clientHeight;c.width=W*d;c.height=H*d;g.setTransform(d,0,0,d,0,0)}size();addEventListener('resize',size);
var s=document.createElement('canvas');s.width=16;s.height=256;var q=s.getContext('2d'),y=q.createLinearGradient(0,256,0,0);
y.addColorStop(0,'rgba(140,255,90,0)');y.addColorStop(.06,'rgba(140,255,90,.95)');y.addColorStop(.22,'rgba(90,255,120,.7)');y.addColorStop(.5,'rgba(60,220,170,.32)');y.addColorStop(.8,'rgba(150,100,255,.12)');y.addColorStop(1,'rgba(150,100,255,0)');
q.fillStyle=y;q.fillRect(0,0,16,256);q.globalCompositeOperation='destination-in';var x=q.createLinearGradient(0,0,16,0);x.addColorStop(0,'rgba(0,0,0,0)');x.addColorStop(.5,'#000');x.addColorStop(1,'rgba(0,0,0,0)');q.fillStyle=x;q.fillRect(0,0,16,256);
var C=[{b:.62,a:.07,k:2.1,w:.22,v:.05,h:.42,o:.9,p:0},{b:.5,a:.06,k:3.3,w:-.17,v:-.035,h:.3,o:.55,p:2},{b:.7,a:.05,k:1.5,w:.3,v:.07,h:.22,o:.45,p:4}];
var R=matchMedia('(prefers-reduced-motion: reduce)').matches,t0=performance.now();
function frame(now){if(!h.classList.contains('launching')){removeEventListener('resize',size);return}
var t=(now-t0)/1000;g.clearRect(0,0,W,H);g.globalCompositeOperation='lighter';
for(var i=0;i<C.length;i++){var k=C[i],step=Math.max(3,W/140);for(var px=-20;px<W+20;px+=step){var u=px/W+k.v*t;
var base=H*(k.b+k.a*Math.sin(u*k.k*6.283+t*k.w*6.283+k.p)+.025*Math.sin(u*17+t*1.3+k.p));
var br=.5+.5*Math.sin(u*9+t*.9+k.p);br=br*br*(.6+.4*Math.sin(u*31-t*2.1));if(br<.03)continue;
var len=H*k.h*(.7+.5*br);g.globalAlpha=Math.min(1,k.o*br);g.drawImage(s,px-step,base-len,step*2.2,len)}}
g.globalAlpha=1;if(!R)requestAnimationFrame(frame)}requestAnimationFrame(frame)})();`;

export function LaunchScreen() {
  return (
    <>
      <div className="launch" aria-hidden="true">
        <div className="launch-stars" />
        <canvas className="launch-aurora" />
        <script dangerouslySetInnerHTML={{ __html: LAUNCH_AURORA }} />
        <svg className="launch-land" viewBox="0 0 400 60" preserveAspectRatio="none">
          <path d="M0 60V36l22-10 18 7 26-19 20 11 14-7 30 16 24-13 28 9 22-15 26 13 20-7 34 17 22-10 28 8 30-16 16 9 20 6V60Z" fill="#0a1410" />
          <path d="M0 60V46l40-7 36 6 44-8 40 7 52-6 38 7 46-7 44 5 60-6V60Z" fill="#000" />
        </svg>
        <div className="launch-brand">
          <svg className="launch-ring" viewBox="70 112 372 288" width="186" height="144">
            <defs>
              <linearGradient id="lring" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#B6FF94" /><stop offset=".5" stopColor="#6CFF2B" /><stop offset="1" stopColor="#2FA84A" /></linearGradient>
              <radialGradient id="ldot"><stop offset="0" stopColor="#fff" /><stop offset=".45" stopColor="#B6FF94" /><stop offset="1" stopColor="#6CFF2B" stopOpacity="0" /></radialGradient>
              <filter id="lglow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="12" /></filter>
            </defs>
            <g transform="translate(256 256) rotate(-22)">
              <ellipse rx="158" ry="100" fill="none" stroke="#6CFF2B" strokeWidth="30" opacity=".55" filter="url(#lglow)" />
              <ellipse rx="158" ry="100" fill="none" stroke="url(#lring)" strokeWidth="24" />
            </g>
            <circle className="launch-halo" cx="256" cy="256" r="58" fill="url(#ldot)" />
            <circle cx="256" cy="256" r="20" fill="#fff" />
          </svg>
          <div className="launch-name"><span>POLAR</span> <span className="hl">LIGHTS</span></div>
        </div>
      </div>
      <LaunchDone />
    </>
  );
}
