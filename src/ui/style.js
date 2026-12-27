// The look of the interface. Sizes are written as `12u`: twelve design units on a 1600x900 screen, scaled by --k.
import '@fontsource/bagel-fat-one/latin.css';
import '@fontsource/figtree/latin-500.css';
import '@fontsource/figtree/latin-600.css';
import '@fontsource/figtree/latin-700.css';

const CSS = `
#acui{position:fixed;inset:0;z-index:5;pointer-events:none;overflow:hidden;overflow:clip;font:600 15u/1.35 Figtree,system-ui,sans-serif;color:#3b1024;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;
 --ink:#3b1024;--cream:#fff6ec;--track:#e4d6cf;--soft:#6b4555;--ml:max(25u,env(safe-area-inset-left));--mr:max(25u,env(safe-area-inset-right));--mt:max(23u,env(safe-area-inset-top));--mb:max(25u,env(safe-area-inset-bottom));--sh:0 5u 12u -1u rgba(40,8,24,.34),0 1u 3u rgba(40,8,24,.18)}
#acui *{box-sizing:border-box}#acui .ic{width:1em;height:1em;display:block;flex:none}
#acui button{font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;cursor:pointer;pointer-events:auto;touch-action:manipulation}
#acui h1,#acui h2,#acui h3,#acui .n{font-family:'Bagel Fat One',Figtree,sans-serif;font-weight:400;margin:0;letter-spacing:.2u}
#acui p{margin:0}#acui :focus{outline:none}#acui :focus-visible{outline:4u solid #3b1024;outline-offset:3u;box-shadow:0 0 0 3u #fff}
#acui .card{position:absolute;background:var(--cream);border-radius:22u;box-shadow:var(--sh);pointer-events:auto}
#acui .hide{display:none!important}
#acui .hud{position:absolute;inset:0;transition:opacity .35s}#acui .hud.off{opacity:0;visibility:hidden}#acui .hud.off *{pointer-events:none!important}

/* season card, clock buttons */
#acui .season{left:var(--ml);top:var(--mt);height:64u;padding:0 21u 0 9u;display:flex;align-items:center;gap:8u;text-align:left}
#acui .season .dial{position:relative;width:48u;height:48u;display:grid;place-items:center;font-size:34u}
#acui .season .dial>svg.arc{position:absolute;inset:0;width:100%;height:100%;transform:rotate(-90deg)}
#acui .season .n{font-size:22u;line-height:1.05}#acui .season small{display:block;font-size:14.5u;font-weight:500;color:#5a3345;white-space:nowrap;font-variant-numeric:tabular-nums}
#acui .clock{left:var(--ml);top:calc(var(--mt) + 74u);height:54u;padding:4u;display:flex;gap:2u;border-radius:20u}
#acui .clock button{width:46u;height:46u;border-radius:16u;display:grid;place-items:center;font-size:24u;transition:background .15s,transform .15s}
#acui .clock button .n{font-size:18u}#acui .clock button:hover{background:#f7e6d6}#acui .clock button:active{transform:scale(.92)}
#acui .clock button[aria-pressed=true]{background:#ffcf1f}#acui .clock .p[aria-pressed=true]{background:#ff5d8f}#acui .clock i{width:2u;margin:9u 3u;background:#eedfd2;border-radius:2u}
#acui.short .clock{left:calc(var(--ml) + var(--sw) + 10u);top:calc(var(--mt) + 5u)}
#acui .paused{position:absolute;inset:0;box-shadow:inset 0 0 0 5u rgba(255,93,143,.75);opacity:0;transition:opacity .2s}#acui .paused.on{opacity:1}

/* stores */
#acui .stores{right:var(--mr);top:var(--mt);height:54u;padding:4u 9u;display:flex;border-radius:20u}
#acui .stores button{height:46u;padding:0 11u;border-radius:14u;display:flex;align-items:center;gap:9u;font-size:25u;min-width:44u}#acui .stores button:hover{background:#f7e6d6}
#acui .stores .n{font-size:22u;font-variant-numeric:tabular-nums}#acui .stores .low .n{color:#d3124a}

/* boss bar */
#acui .boss{left:50%;top:var(--mt);width:414u;height:67u;margin-left:-207u;padding:9u 21u 0 74u;transition:transform .35s cubic-bezier(.3,1.4,.5,1),opacity .25s;text-align:left}
#acui .boss.off{transform:translateY(-140%);opacity:0;pointer-events:none}
#acui .boss>.ic{position:absolute;left:21u;top:14u;font-size:38u}#acui .boss .row{display:flex;justify-content:space-between;align-items:baseline;gap:12u}#acui .boss .row .n{font-size:22u;line-height:1.3;white-space:nowrap}#acui .boss .row span{font-size:16u;white-space:nowrap}
#acui .bar{height:10u;border-radius:9u;background:var(--track);overflow:hidden;position:relative}#acui .bar>b{display:block;height:100%;width:100%;transform-origin:0 50%;border-radius:9u;background:var(--c,#35cdbb)}
#acui .boss .bar{height:11u;margin-top:2u}

/* job ring */
#acui .ring{left:var(--ml);bottom:var(--mb);width:332u;height:179u;border-radius:90u 28u 28u 90u;z-index:1}
#acui .ring>svg{position:absolute;left:14u;top:14u;width:151u;height:151u;overflow:visible;touch-action:none}
#acui .ring .hit{fill:none;stroke:transparent;stroke-width:44;pointer-events:stroke;cursor:grab}#acui .ring .hd{cursor:grab;outline:none}#acui .ring .hd circle.v{fill:#fff;stroke:#3b1024;stroke-width:3.6;transition:r .12s}
#acui .ring .hd:hover circle.v,#acui .ring .hd.on circle.v{r:11.500px}#acui .ring .hd:focus-visible{outline:none;box-shadow:none}#acui .ring .hd:focus-visible circle.v{stroke-width:5;r:12.500px}
#acui .ring .tot{position:absolute;left:47u;top:47u;width:85u;height:85u;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1}
#acui .ring .tot .n{font-size:34u;line-height:.95}#acui .ring .tot small{font-size:14.5u;font-weight:600;margin-top:4u}
#acui .ring .list{position:absolute;left:174u;right:9u;top:34u;display:flex;flex-direction:column}
#acui .ring .list button{height:27u;display:grid;grid-template-columns:14u 1fr auto;align-items:center;gap:9u;text-align:left;padding:0 8u 0 7u;border-radius:10u;font-size:16.500u;touch-action:none;position:relative}
#acui .ring .list button:hover{background:#f9e8d9}#acui .ring .list i{width:14u;height:14u;border-radius:50%}#acui .ring .list .n{font-size:18.500u;min-width:25u;font-variant-numeric:tabular-nums}
#acui .ring .list em{font:700 12u Figtree;color:#fff;background:#3b1024;border-radius:9u;padding:1u 5u;position:absolute;left:calc(100% - 3u);top:50%;transform:translateY(-50%);opacity:0;transition:opacity .2s;white-space:nowrap;box-shadow:0 0 0 2u var(--cream)}#acui .ring .list em.on{opacity:1}
#acui.compact .ring{width:179u;border-radius:50%}#acui.compact .ring .list{display:none}
#acui .jobs{left:var(--ml);bottom:calc(var(--mb) + 189u);width:370u;padding:15u 16u 12u;z-index:3}
#acui .jobs h3{font-size:20u;margin:0 4u 7u}#acui .jobs .r{display:grid;grid-template-columns:1fr 46u 40u 46u;gap:6u;align-items:center;padding:6u 0 6u 14u;position:relative}
#acui .jobs .r:before{content:'';position:absolute;left:2u;top:11u;bottom:11u;width:6u;border-radius:6u;background:var(--c)}
#acui .jobs .r p{font-size:13.500u;font-weight:500;color:var(--soft);line-height:1.25}#acui .jobs .r b{font-size:16u}#acui .jobs .r .n{font-size:22u;text-align:center}
#acui .round{width:46u;height:46u;border-radius:50%;background:#f6e3d3!important;display:grid;place-items:center;font-size:22u!important;transition:transform .12s,background .12s}#acui .round:hover{background:#ffd9b8!important}#acui .round:active{transform:scale(.9)}

/* scent brush */
#acui .brush{left:50%;bottom:var(--mb);width:420u;height:139u;margin-left:-210u;border-radius:28u}
#acui .brush .bs{display:flex;position:absolute;left:16u;right:16u;top:8u}
#acui .brush .bs button{flex:1;display:flex;flex-direction:column;align-items:center;border-radius:20u;padding-top:8u;height:92u}
#acui .brush .bs span{width:58u;height:58u;border-radius:50%;display:grid;place-items:center;font-size:33u;background:var(--c);transition:transform .16s cubic-bezier(.3,1.6,.5,1),box-shadow .12s}
#acui .brush .bs button:hover span{transform:scale(1.06)}#acui .brush .bs button:active span{transform:scale(.94)}
#acui .brush .bs button[aria-pressed=true] span{box-shadow:0 0 0 3.500u var(--cream),0 0 0 7.500u var(--ink)}
#acui .brush .bs button:focus-visible{outline-offset:-2u}
#acui .brush .bs em{font-style:normal;font-size:15.500u;margin-top:5u}
#acui .brush .sc{position:absolute;left:28u;right:28u;bottom:12u;display:flex;align-items:center;gap:11u;font-size:14.500u}
#acui .brush .bar{flex:1;height:9u}#acui .brush .bar b{position:absolute;inset:0;transition:background .2s}#acui .brush .bar .g{background:var(--ink);opacity:.38}#acui .brush .bar .pv{background:repeating-linear-gradient(115deg,#fff 0 4u,transparent 4u 8u);opacity:.8;border-radius:0}
#acui .brush.empty .sc{animation:acshake .4s 2}#acui .brush.empty .bar{box-shadow:0 0 0 3u #ff5d8f}#acui .brush.over .bar{box-shadow:0 0 0 3u #ff5d8f}
@keyframes acshake{25%{transform:translateX(-5u)}75%{transform:translateX(5u)}}

/* the one alert card, also used by lessons */
#acui .alert{right:var(--mr);bottom:var(--mb);width:var(--aw,290u);border-radius:24u;padding:16u 18u 16u 72u;text-align:left;display:block;transition:transform .35s cubic-bezier(.3,1.35,.5,1),opacity .25s}
#acui .alert.off{transform:translateX(112%);opacity:0;visibility:hidden}#acui .alert>.ic{position:absolute;left:22u;top:19u;font-size:33u}
#acui .alert h3{font-size:22.500u;line-height:1.12;margin-bottom:5u;text-wrap:balance}#acui .alert p{font-size:15.500u;line-height:1.38;font-weight:500;color:#4c2536}
#acui .alert .go{position:absolute;left:24u;top:60u;font-size:11.500u;font-weight:700;color:var(--soft);width:30u;text-align:center}
#acui .alert.hot>.ic{animation:acbeat .7s ease-in-out infinite alternate}@keyframes acbeat{from{transform:scale(.94)}to{transform:scale(1.12)}}#acui .alert.click:hover{background:#fffdf9}
#acui .lesson{width:max(var(--aw,290u),min(330u,calc(50vw - 249u)))}#acui .lesson{min-height:106u}#acui .lesson .acts{display:flex;gap:8u;margin-top:11u;align-items:center;flex-wrap:wrap}#acui .lesson .note{font-size:14u;font-weight:700;color:#a3164f;margin-top:7u}
#acui .lesson .pb{margin-top:10u;height:9u}#acui .lesson .dots{display:flex;gap:5u;position:absolute;left:21u;bottom:20u;flex-wrap:wrap;width:34u}#acui .lesson .dots i{width:7u;height:7u;border-radius:50%;background:var(--track)}#acui .lesson .dots i.d{background:#35cdbb}#acui .lesson .dots i.c{background:#3b1024}
#acui .pill{height:46u;padding:0 18u;border-radius:23u;background:#ffcf1f!important;font-weight:700!important;font-size:16u!important;display:inline-flex;align-items:center;justify-content:center;gap:8u;transition:transform .12s,filter .12s}#acui .pill:hover{filter:brightness(1.06)}#acui .pill:active{transform:scale(.95)}#acui .pill.quiet{background:#f6e3d3!important}#acui .pill.bad{background:#ff5d8f!important}#acui .pill .ic{font-size:22u}

/* world tags */
#acui .tags{position:absolute;inset:0}
#acui .tag{position:absolute;left:0;top:0;will-change:transform,opacity;height:42u;padding:0 16u 0 11u;border-radius:21u;background:var(--cream);box-shadow:var(--sh);display:flex;align-items:center;gap:11u;white-space:nowrap;font-size:17u;font-weight:600;transition:opacity .2s;opacity:0}
#acui .tag.tap{pointer-events:auto;cursor:pointer}#acui .tag>.ic{font-size:23u}#acui .tag.b{height:48u;border-radius:24u;padding:0 16u 0 11u}
#acui .tag .bar{height:7u;margin-top:3u;min-width:90u}#acui .tag .tx{line-height:1.2}
#acui .tag.sm{height:34u;font-size:15u;padding:0 12u 0 7u;gap:7u;border-radius:17u}#acui .tag.sm .chip{width:22u;height:22u;border-radius:50%;display:grid;place-items:center;font-size:15u;background:var(--c)}
#acui .tag.say{height:auto;max-width:300u;white-space:normal;padding:9u 16u 10u;display:block;border-radius:20u;font-size:15u;font-weight:500;line-height:1.3}#acui .tag.say b{display:block;font:400 18u 'Bagel Fat One'}
#acui .tag.say:after{content:'';position:absolute;left:50%;bottom:-6u;width:14u;height:14u;background:var(--cream);transform:translateX(-50%) rotate(45deg);border-radius:3u}
#acui .tag .x{display:none;height:44u;margin:0 -12u 0 2u;padding:0 14u 0 10u;border-radius:22u;background:#ff5d8f;align-items:center;gap:6u;font-weight:700}#acui .tag.open .x{display:flex}#acui .tag.open{height:52u;border-radius:26u}
#acui .tag .dn{position:absolute;left:50%;top:calc(100% + 4u);height:0;border-left:5u dotted #fff;margin-left:-2.500u}#acui .tag .lf{position:absolute;left:-60%;top:calc(100% + 14u);width:85%;border-top:6u dotted #7fdcff}
#acui .toast{position:absolute;left:0;top:0;height:36u;padding:0 15u;border-radius:18u;background:var(--ink);color:var(--cream);display:flex;align-items:center;font-size:15.500u;font-weight:700;white-space:nowrap;box-shadow:var(--sh);will-change:transform,opacity}#acui .toast.good{background:#0f7d70}#acui .toast.bad{background:#c4134f}

/* cursor */
#acui .cur{position:absolute;left:0;top:0;will-change:transform;opacity:0}#acui .cur.on{opacity:1}
#acui .cur .o{position:absolute;border-radius:50%;border:5u solid var(--c);box-shadow:0 1u 0 rgba(59,16,36,.25),inset 0 1u 0 rgba(59,16,36,.25);left:0;top:0;will-change:transform}
#acui .cur.act .o{background:color-mix(in srgb,var(--c) 28%,transparent)}#acui .cur .a{position:absolute;left:-4u;top:-4u;width:54u;height:64u}#acui .cur.touch .a{display:none}
#acui .cur .s{position:absolute;left:34u;top:44u;width:28u;height:28u;border-radius:50%;background:var(--c);display:grid;place-items:center;font-size:19u;box-shadow:0 0 0 3u var(--cream),0 3u 6u rgba(40,8,24,.4)}#acui .cur.touch .s{left:28u;top:-62u}
.acnocur canvas{cursor:none!important}

/* small explanations and the room picker */
#acui .pop{z-index:4;padding:15u 19u;width:300u;border-radius:22u;font-size:15u;font-weight:500;line-height:1.42}#acui .pop h3{font-size:20u;margin-bottom:3u}#acui .pop .bar{margin:8u 0}
#acui .pick{z-index:6;padding:14u 14u 12u;border-radius:30u;width:640u;animation:acpop .22s cubic-bezier(.3,1.4,.5,1)}
@keyframes acpop{from{transform:scale(.8);opacity:0}}
#acui .pick .hd{display:flex;align-items:center;justify-content:space-between;padding:0 4u 6u 12u;gap:10u}#acui .pick .hd h3{font-size:22u}#acui .pick .hd p{font-size:15u;font-weight:500;color:var(--soft)}
#acui .pick .g{display:grid;grid-template-columns:repeat(5,1fr);gap:4u}#acui .pick .g button{border-radius:22u;padding:9u 5u;display:flex;flex-direction:column;align-items:center;text-align:center;transition:background .12s}
#acui .pick .g button:hover,#acui .pick .g button:focus-visible{background:#ffe9d2}#acui .pick .g .o{width:66u;height:66u;border-radius:50%;display:grid;place-items:center;font-size:38u;background:var(--c);position:relative;box-shadow:inset 0 -5u 0 rgba(59,16,36,.08)}#acui .pick .g button:hover .o{transform:scale(1.06)}
#acui .pick .g b{font-size:16u;margin-top:7u;line-height:1.15}#acui .pick .g small{font-size:13.500u;font-weight:500;line-height:1.25;color:var(--soft);margin-top:3u}#acui .pick .o u{position:absolute;right:-5u;top:-4u;width:25u;height:25u;border-radius:50%;background:#fff;display:grid;place-items:center;font-size:19u;box-shadow:0 2u 5u rgba(40,8,24,.3)}
#acui.stack .pick{width:calc(100vw - 20px)}#acui.stack .pick .g{grid-template-columns:repeat(3,1fr)}

/* narrow screens: the brush keeps the bottom, the ring sits just above it on the left */
#acui.stack{--ml:max(12u,env(safe-area-inset-left));--mr:max(12u,env(safe-area-inset-right));--mt:max(12u,env(safe-area-inset-top));--mb:max(12u,env(safe-area-inset-bottom))}
#acui.stack .ring{bottom:calc(var(--mb) + 149u)}#acui.stack .alert{bottom:calc(var(--mb) + 149u)}#acui.stack .jobs{bottom:calc(var(--mb) + 338u);width:min(370u,calc(100vw - 24u))}
#acui.stack .boss{top:calc(var(--mt) + 138u);width:min(414u,calc(100vw - 24u));margin-left:max(-207u,calc(-50vw + 12u))}
#acui.stack .stores{padding:4u 3u}#acui.stack .stores button{padding:0 6u;gap:5u}#acui.stack .season{padding-right:14u;gap:5u}#acui.stack .season small{font-size:13.500u}
#acui.short .alert p{font-size:14.500u;line-height:1.3}#acui.short .alert{padding-top:12u;padding-bottom:12u}
#acui.short{--mt:max(12u,env(safe-area-inset-top));--mb:max(12u,env(safe-area-inset-bottom));--ml:max(14u,env(safe-area-inset-left));--mr:max(14u,env(safe-area-inset-right))}

#acui.short .boss{top:calc(var(--mt) + 62u);width:360u;margin-left:-180u}#acui.short .jobs{left:calc(var(--ml) + 189u);bottom:var(--mb)}#acui.short .lesson,#acui.stack .lesson{width:var(--aw,290u)}
#acui.stack .lesson{padding-left:58u}#acui.stack .alert>.ic{left:14u}#acui.stack .alert{padding-right:12u;padding-left:58u}#acui.stack .alert .pill{padding:0 13u;font-size:15u!important}#acui.stack .lesson .dots{left:14u}

/* lessons drawn over the world */
#acui .ghost{position:absolute;inset:0;width:100%;height:100%;overflow:visible}#acui .ghost .l{fill:none;stroke-linecap:round;stroke-linejoin:round;stroke:#fff;stroke-dasharray:2 16;stroke-width:7;opacity:.95}#acui .ghost .t{fill:none;stroke-linecap:round;stroke-linejoin:round;opacity:.62}
#acui .hand{position:absolute;left:0;top:0;font-size:58u;margin:-6u 0 0 -22u;will-change:transform;filter:drop-shadow(0 4u 5u rgba(40,8,24,.45))}#acui .hand .ic{transform-origin:40% 20%}
#acui .glow{animation:acglow 1.1s ease-in-out infinite alternate}@keyframes acglow{from{box-shadow:var(--sh),0 0 0 3u rgba(255,207,31,.5)}to{box-shadow:var(--sh),0 0 0 11u rgba(255,207,31,.95)}}
#acui .brush .bs button.glow{animation:none}#acui .brush .bs button.glow span{animation:acglow 1.1s ease-in-out infinite alternate}

/* full screens */
#acui .scr{position:absolute;inset:0;pointer-events:auto;overflow:auto;display:flex;z-index:10;animation:acfade .25s}@keyframes acfade{from{opacity:0}}
#acui .scr.dim{background:rgba(48,10,32,.62);align-items:center;justify-content:center;padding:20u}
#acui .sheet{background:var(--cream);border-radius:36u;box-shadow:0 20u 60u rgba(30,4,18,.5);padding:28u 34u;width:660u;max-width:100%;max-height:100%;overflow:auto;position:relative;margin:auto;animation:acpop .25s cubic-bezier(.3,1.25,.5,1);scrollbar-width:thin;scrollbar-color:#d9bfae transparent}
#acui .sheet h2{font-size:36u;line-height:1.1}#acui .sheet .top{display:flex;align-items:center;gap:14u;margin-bottom:16u}#acui .sheet .top h2{flex:1}
#acui .sheet .lead{font-size:18u;font-weight:500;color:#4c2536;margin-bottom:18u;line-height:1.45}
#acui .big{height:64u;border-radius:32u;background:var(--cream)!important;font:400 24u 'Bagel Fat One'!important;padding:0 28u;display:flex;align-items:center;gap:15u;text-align:left;box-shadow:0 6u 0 rgba(59,16,36,.35),0 12u 22u rgba(40,8,24,.3);transition:transform .13s,box-shadow .13s,filter .13s;width:100%;white-space:nowrap}
#acui .big .ic{font-size:30u}#acui .big small{font:600 14.500u Figtree;color:#5a3345;margin-left:auto}#acui .big:hover{transform:translateY(-2u);filter:brightness(1.03)}#acui .big:active{transform:translateY(5u);box-shadow:0 1u 0 rgba(59,16,36,.35)}
#acui .big.y{background:#ffcf1f!important}#acui .big.r{background:#ff5d8f!important}#acui .sheet .big{background:#f9e6d5!important;box-shadow:0 5u 0 rgba(59,16,36,.16)}#acui .sheet .big.y{background:#ffcf1f!important}#acui .sheet .big.r{background:#ff5d8f!important}
#acui .stackb{display:flex;flex-direction:column;gap:14u}
#acui .title{background:linear-gradient(90deg,rgba(48,8,32,.5),rgba(48,8,32,.12) 48%,transparent 62%);padding:max(40u,env(safe-area-inset-top)) max(74u,env(safe-area-inset-right)) max(30u,env(safe-area-inset-bottom)) max(74u,env(safe-area-inset-left));flex-direction:column;justify-content:center}
#acui .title h1{font-size:148u;line-height:.84;color:#fff6ec;margin:auto 0 10u;letter-spacing:-1u;paint-order:stroke fill;-webkit-text-stroke:16u #3b1024;filter:drop-shadow(0 9u 0 rgba(59,16,36,.55))}#acui .title h1 span{display:block}#acui .title h1 span+span{color:#ffcf1f;margin-left:36u}
#acui .title .tl{font-size:21u;font-weight:600;color:#fff6ec;text-shadow:0 2u 6u rgba(40,8,24,.8);margin:16u 0 24u}#acui .title .stackb{width:400u;max-width:100%}
#acui .title .cr{margin:auto 0 0;padding-top:18u;font-size:13.500u;font-weight:500;color:#ffe9d8;text-shadow:0 1u 4u rgba(40,8,24,.9)}
#acui.short .title h1{font-size:88u;-webkit-text-stroke-width:11u}#acui.short .title h1 span{display:inline}#acui.short .title h1 span+span{margin-left:18u}#acui.short .title{padding-top:18u;padding-bottom:12u}#acui.short .title .tl{margin-bottom:12u}#acui.short .title .stackb{display:grid;grid-template-columns:1fr 1fr;gap:12u;width:660u}#acui.short .title .cr{padding-top:10u}
#acui.stack .title{padding-left:22u;padding-right:22u;background:linear-gradient(rgba(48,8,32,.45),rgba(48,8,32,.1) 50%,rgba(48,8,32,.45))}#acui.stack .title h1{font-size:112u;-webkit-text-stroke-width:13u}#acui.stack .title .stackb{width:100%}
#acui .gardens{width:1240u}#acui .gs{display:grid;grid-template-columns:repeat(4,1fr);gap:16u;margin-bottom:18u}#acui .gc{border-radius:26u;background:#fdebdc!important;overflow:hidden;text-align:left;display:flex!important;flex-direction:column;position:relative;transition:transform .15s,box-shadow .15s;box-shadow:0 5u 0 rgba(59,16,36,.13)}
#acui .gc:hover{transform:translateY(-3u)}#acui .gc[aria-checked=true]{box-shadow:0 0 0 4u var(--cream),0 0 0 10u #ffcf1f,0 0 0 13u #3b1024}#acui .gc svg.art{width:100%;display:block;aspect-ratio:3/2}#acui .gc .t{padding:12u 15u 15u;flex:1}#acui .gc h3{font-size:22u;margin-bottom:3u}#acui .gc p{font-size:14.500u;font-weight:500;line-height:1.38;color:#4c2536}#acui .gc .st{font-weight:700;font-size:14u;margin-top:8u;display:flex;gap:7u;align-items:center;color:#7c3350}#acui .gc .st .ic{font-size:19u}
#acui .gc.lock svg.art{filter:grayscale(.85) brightness(.82)}#acui .gc .lk{position:absolute;right:12u;top:12u;width:46u;height:46u;border-radius:50%;background:var(--cream);display:grid;place-items:center;font-size:27u;box-shadow:var(--sh)}
#acui .opt{display:grid;grid-template-columns:1fr 1fr 260u;gap:22u;align-items:start}#acui .lab{font-size:15u;font-weight:700;margin-bottom:7u;display:block}#acui .hint{font-size:14u;font-weight:500;color:var(--soft);margin-top:7u;min-height:1.400em;line-height:1.35}
#acui .seg{display:flex;background:#f3dfcf;border-radius:25u;padding:4u;gap:3u}#acui .seg button{flex:1;height:46u;border-radius:22u;font-weight:700;font-size:15.500u;padding:0 10u;transition:background .12s}#acui .seg button:hover{background:#fbeadb}#acui .seg button[aria-checked=true]{background:#3b1024;color:#fff6ec}
#acui .sk{display:flex;flex-wrap:wrap;gap:7u}#acui .sk button{height:46u;border-radius:23u;padding:0 15u 0 9u;background:#f3dfcf;display:flex;align-items:center;gap:7u;font-size:14.500u}#acui .sk button[aria-pressed=true]{background:#35cdbb}#acui .sk .ic{font-size:22u}
#acui.stack .gs{grid-template-columns:1fr 1fr}#acui.stack .opt,#acui.mid .opt{grid-template-columns:1fr}#acui.stack .sheet{padding:18u 16u;border-radius:28u}#acui.stack .scr.dim{padding:10u}#acui.stack .gc p{font-size:13.500u}#acui.short .sheet{padding:16u 22u;border-radius:26u}#acui.short .sheet h2{font-size:28u}#acui.short .scr.dim{padding:8u}#acui.short .sheet .top{margin-bottom:10u}
#acui.short .opt .big{padding:0 16u;font-size:22u!important;gap:10u}#acui.short .opt{grid-template-columns:1fr 1fr 240u}#acui.short .gc svg.art{aspect-ratio:12/5}#acui.short .gc .t{padding:7u 12u 10u}#acui.short .gc p{font-size:13u;line-height:1.28}#acui.short .gc .st{margin-top:4u;font-size:13u}#acui.short .gs{margin-bottom:10u}
#acui.stack .gardens .opt>:last-child{position:sticky;bottom:-18u;background:linear-gradient(transparent,var(--cream) 14u);padding:14u 6u 18u;margin:0 -6u;z-index:2}#acui.stack .two .big{padding:0 15u;font-size:20u!important;gap:10u}
#acui.tight .title h1{font-size:112u;-webkit-text-stroke-width:13u}#acui.tight .title .stackb{gap:11u}#acui.tight .title .big{height:58u}#acui.tight .title{padding-top:20u;padding-bottom:16u}
#acui .set .r.h{grid-template-columns:1fr auto}#acui .set .tg{display:grid;grid-template-columns:1fr 1fr;gap:0 34u}#acui.stack .set .tg{grid-template-columns:1fr}#acui.stack .set .tg .r{grid-template-columns:1fr auto}#acui .set{display:grid;grid-template-columns:1fr;gap:3u}#acui .set .r{display:grid;grid-template-columns:200u 1fr;gap:16u;align-items:center;min-height:58u;border-bottom:2u solid #f6e6d9;padding:5u 0}#acui .set .r:last-child{border:0}#acui .set .r>span{font-size:17u}#acui .set .r>span small{display:block;font-size:13.500u;font-weight:500;color:var(--soft);line-height:1.3}
#acui.stack .set .r{grid-template-columns:1fr;gap:4u;padding:9u 0}
#acui input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:46u;background:none;margin:0;cursor:pointer;pointer-events:auto;--p:50%}#acui input[type=range]::-webkit-slider-runnable-track{height:12u;border-radius:9u;background:linear-gradient(90deg,#35cdbb var(--p),#e4d6cf var(--p))}#acui input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:32u;height:32u;margin-top:-10u;border-radius:50%;background:#fff;border:5u solid #3b1024}
#acui input[type=range]::-moz-range-track{height:12u;border-radius:9u;background:linear-gradient(90deg,#35cdbb var(--p),#e4d6cf var(--p))}#acui input[type=range]::-moz-range-thumb{width:22u;height:22u;border-radius:50%;background:#fff;border:5u solid #3b1024}
#acui .sw{width:84u;height:46u;border-radius:23u;background:#d9c6bb;position:relative;justify-self:start;transition:background .15s}#acui .sw:after{content:'';position:absolute;left:5u;top:5u;width:36u;height:36u;border-radius:50%;background:#fff;box-shadow:0 2u 4u rgba(40,8,24,.3);transition:transform .15s}#acui .sw[aria-checked=true]{background:#35cdbb}#acui .sw[aria-checked=true]:after{transform:translateX(38u)}
#acui .warsheet .note{display:flex;gap:10u;align-items:center;font-size:15.500u;font-weight:500;background:#f9e6d5;border-radius:18u;padding:12u 16u;margin-bottom:16u}#acui .warsheet .note .ic{font-size:26u}#acui .warsheet .stackb{margin-top:16u}
#acui .how{width:760u}#acui .how svg.art{width:100%;aspect-ratio:5/2;display:block;border-radius:24u;margin-bottom:16u}#acui .how h3{font-size:26u;margin-bottom:6u}#acui .how .tx{font-size:18u;font-weight:500;line-height:1.48;min-height:5.900em}#acui .how .nav{display:flex;align-items:center;justify-content:space-between;gap:10u;margin-top:12u}#acui .how .dd{display:flex;gap:9u}#acui .how .dd i{width:12u;height:12u;border-radius:50%;background:var(--track)}#acui .how .dd i.c{background:#3b1024}
#acui.short .how svg.art{aspect-ratio:7/2;object-fit:cover;margin-bottom:8u}#acui.short .how .tx{min-height:4.500em;font-size:16u}
#acui .two{display:grid;grid-template-columns:1fr 1fr;gap:12u}#acui .sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
@media (prefers-reduced-motion:reduce){#acui *,#acui{animation-duration:.01s!important;animation-iteration-count:1!important;transition-duration:.01s!important}#acui .glow,#acui .brush .bs button.glow span{box-shadow:0 0 0 7u #ffcf1f}}
`;
export const units = (css) => css.replace(/(-?\d*\.?\d+)u\b/g, 'calc(var(--k)*$1px)');
export function installStyle() {
  if (document.getElementById('acui-css')) return;
  const s = document.createElement('style'); s.id = 'acui-css';
  s.textContent = units(CSS); document.head.appendChild(s);
}
