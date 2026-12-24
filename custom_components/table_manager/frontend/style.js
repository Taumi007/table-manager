// Colours come from the Home Assistant theme.
export const STYLE = `
:host{display:block;height:100%;position:relative;overflow:hidden;--bg:var(--primary-background-color,#f5f5f5);--card:var(--card-background-color,#fff);--fg:var(--primary-text-color,#222);--line:var(--divider-color,#ddd);--acc:var(--primary-color,#0079a5);--onacc:var(--text-primary-color,#fff);--head:var(--app-header-background-color,var(--acc));--headfg:var(--app-header-text-color,#fff);--muted:color-mix(in srgb,var(--fg) 74%,var(--card));--soft:color-mix(in srgb,var(--acc) 14%,var(--card));--ok:color-mix(in srgb,var(--success-color,#43a047) 78%,var(--fg));--oks:color-mix(in srgb,var(--success-color,#43a047) 18%,var(--card));--warn:color-mix(in srgb,#e07800 78%,var(--fg));--warns:color-mix(in srgb,#ff9800 18%,var(--card));--err:var(--error-color,#db4437);--errs:color-mix(in srgb,var(--err) 14%,var(--card));--hatch:color-mix(in srgb,var(--fg) 9%,var(--card));color:var(--fg);background:var(--bg);font:16px/1.4 var(--ha-font-family-body,Roboto,system-ui,sans-serif);-webkit-tap-highlight-color:transparent}
*{box-sizing:border-box;min-width:0}
button,input,select,textarea{font:inherit;color:inherit}
button{cursor:pointer;touch-action:manipulation}
button:focus-visible,input:focus-visible,select:focus-visible,[tabindex]:focus-visible{outline:3px solid var(--acc);outline-offset:1px}
svg.i{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round;flex:none}
#app{height:100%;display:flex;flex-direction:column}
header{display:flex;align-items:center;gap:8px;height:58px;padding:0 14px 0 8px;background:var(--head);color:var(--headfg);border-bottom:1px solid color-mix(in srgb,var(--headfg) 14%,var(--head));flex:none}
header h1{font-size:19px;font-weight:400;margin:0 10px 0 0;white-space:nowrap}
header .ib{background:none;border:0;color:inherit;width:44px;height:44px;display:grid;place-items:center}
nav{display:flex;flex:1;height:100%;overflow-x:auto;scrollbar-width:none}
nav button{background:none;border:0;border-bottom:3px solid transparent;color:inherit;opacity:.8;padding:3px 12px 0;white-space:nowrap;font-size:15px}
nav button.on{opacity:1;border-color:currentColor;font-weight:500}
.new{background:var(--headfg);color:var(--head);border:0;border-radius:9px;height:44px;padding:0 16px;font-weight:600;display:flex;align-items:center;gap:8px;white-space:nowrap}
main{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:12px;min-height:0}
.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px}
h2{font-size:18px;font-weight:500;margin:0 0 10px}h3{font-size:15px;font-weight:600;margin:0 0 6px}
p{margin:0 0 8px}.mut{color:var(--muted)}.sm{font-size:14px}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.gr{flex:1}
.b{min-height:44px;padding:0 15px;border:1px solid var(--line);background:var(--card);border-radius:9px;display:inline-flex;align-items:center;justify-content:center;gap:8px;white-space:nowrap}
.b.p{background:var(--acc);border-color:var(--acc);color:var(--onacc);font-weight:600}.b.d{color:var(--err)}.b.g{background:var(--ok);border-color:var(--ok);color:#fff;font-weight:600}
.b:disabled{opacity:.45;cursor:default}
.chips{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding:2px}
.c{min-height:44px;padding:0 13px;border:1px solid var(--line);background:var(--card);border-radius:22px;white-space:nowrap;flex:none;font-size:15px}
.c.on{background:var(--acc);color:var(--onacc);border-color:var(--acc);font-weight:500}
.c.zu{color:var(--muted);text-decoration:line-through}
input,select,textarea{font-size:16px;min-height:44px;padding:0 10px;border:1px solid var(--line);border-radius:8px;background:var(--card)}
input[type=checkbox]{width:24px;height:24px;min-height:0;accent-color:var(--acc);margin:0;flex:none}
table{border-collapse:collapse;width:100%}th{font-size:13px;text-align:left;color:var(--muted);font-weight:500;padding:8px;border-bottom:1px solid var(--line);white-space:nowrap}
td{padding:7px 8px;border-bottom:1px solid var(--line)}
.scroll{overflow-x:auto}
.num{font-variant-numeric:tabular-nums}
.pill{display:inline-block;font-size:13px;padding:2px 9px;border-radius:11px;background:var(--hatch);white-space:nowrap}
.pill.res{background:var(--soft);color:var(--acc)}.pill.here{background:var(--oks);color:var(--ok)}.pill.late{background:var(--warns);color:var(--warn)}.pill.noshow,.pill.cancel{background:var(--errs);color:var(--err)}
/* Übersicht */
.ov{flex:1;display:grid;grid-template-columns:minmax(0,1fr) 262px;gap:12px;min-height:0}
.ov>.card{min-height:0}
.tl{overflow:auto;height:100%;position:relative;overscroll-behavior:contain;padding:0}
.tw{position:relative}
.th{position:sticky;top:0;z-index:5;height:52px;background:var(--card);border-bottom:1px solid var(--line)}
.th .dl{position:absolute;top:0;height:28px;display:flex;border-left:2px solid var(--fg)}
.th .dl b{position:sticky;left:138px;padding:4px 8px;font-size:14px;font-weight:600;white-space:nowrap}
.th .h{position:absolute;top:28px;font-size:13px;color:var(--muted);transform:translateX(-50%)}
.crn{position:sticky;left:0;z-index:7;width:130px;height:52px;background:var(--card);border-right:1px solid var(--line);display:flex;align-items:end;padding:6px 10px;font-size:13px;color:var(--muted)}
.gl{position:relative;height:28px;background:var(--bg);border-bottom:1px solid var(--line)}
.gl span{position:sticky;left:0;display:inline-block;padding:4px 10px;font-size:13px;font-weight:600}
.tr{position:relative;height:44px;border-bottom:1px solid var(--line)}
.tr.dropok{background:var(--soft)}.tr.dropno{background:var(--errs)}
.tr .n{position:sticky;left:0;z-index:4;width:130px;height:43px;background:var(--card);border-right:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;padding:0 10px;font-weight:600}
.tr .n small{font-weight:400;color:var(--muted);font-size:13px}
.shade{position:absolute;top:52px;bottom:0;background:repeating-linear-gradient(135deg,transparent 0 6px,var(--hatch) 6px 10px);pointer-events:none}
.shade.z{display:flex;justify-content:center;background:var(--hatch)}.shade.z span{position:sticky;top:120px;height:max-content;writing-mode:vertical-rl;color:var(--muted);font-size:14px;padding-top:20px}
.gridl{position:absolute;top:52px;bottom:0;width:1px;background:var(--line);opacity:.6;pointer-events:none}
.now{position:absolute;top:44px;bottom:0;width:2px;background:var(--err);z-index:1;pointer-events:none}
.bk{position:absolute;top:3px;height:37px;border:1px solid var(--acc);background:var(--soft);color:var(--fg);border-radius:7px;padding:2px 8px;text-align:left;overflow:hidden;white-space:nowrap;font-size:14px;line-height:1.15;z-index:2;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;display:flex;align-items:center;gap:7px}
.bk b{font-size:15px}.bk.here{border-color:var(--ok);background:var(--oks)}.bk.late{border-color:var(--warn);background:var(--warns)}.bk.done{opacity:.5;border-style:dashed;border-color:var(--muted);background:var(--hatch)}
.bk.drag{opacity:.35}.ghost{position:absolute!important;z-index:60;box-shadow:0 8px 24px #0006;pointer-events:none;opacity:1!important}
.nx{display:flex;flex-direction:column;overflow:auto}
.ni{display:grid;grid-template-columns:52px 1fr auto;gap:2px 8px;align-items:center;padding:8px 0;border-top:1px solid var(--line)}
.ni b,.ni span{overflow:hidden;text-overflow:ellipsis}
.ni .b{padding:0 12px}
.kp{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px}.kp div{background:var(--bg);border-radius:9px;padding:8px 10px;font-size:13px;color:var(--muted)}.kp b{display:block;font-size:22px;color:var(--fg);font-weight:500}
/* Erfassung */
#bk{position:absolute;inset:0;background:var(--bg);z-index:20;display:flex;flex-direction:column}
.fs{display:grid;grid-template-columns:1.45fr .8fr .75fr 1.5fr 1.2fr;gap:8px;padding:10px 12px;background:var(--card);border-bottom:1px solid var(--line)}
.f{border:2px solid var(--line);border-radius:10px;background:var(--card);height:70px;text-align:left;padding:7px 11px;overflow:hidden;white-space:nowrap}
.f small{display:block;font-size:13px;color:var(--muted)}.f b{font-size:24px;font-weight:500;line-height:1.25}
.f.on{border-color:var(--acc);background:var(--soft)}.f .ph{color:var(--muted);font-weight:400}
.f.dt{display:flex;padding:0;align-items:stretch}.f.dt button{background:none;border:0;text-align:left;padding:7px 4px 7px 11px;flex:none}.f.dt button.on b{color:var(--acc);text-decoration:underline;text-underline-offset:5px}
.f.dt .wd{align-self:end;padding:0 8px 11px 2px;font-size:14px;color:var(--muted);overflow:hidden;text-overflow:ellipsis}
.bg{flex:1;display:grid;grid-template-rows:minmax(0,1fr);grid-template-columns:minmax(0,1.08fr) minmax(0,1fr);gap:12px;padding:12px;min-height:0}
.lf{display:flex;flex-direction:column;gap:12px;min-height:0}
.ch{flex:1;min-height:0;overflow:auto}
.cals{display:grid;grid-template-columns:1fr 1fr;gap:18px}
.cal{display:grid;grid-template-columns:repeat(7,1fr);gap:2px}
.cal i{font-style:normal;text-align:center;font-size:13px;color:var(--muted)}
.cal button{height:40px;border:0;background:none;border-radius:8px;padding:0;position:relative;font-size:16px}
.cal button:disabled{opacity:.3}.cal .zu{color:var(--muted);text-decoration:line-through}.cal .td{box-shadow:inset 0 0 0 2px var(--line)}.cal .on{background:var(--acc);color:var(--onacc);font-weight:600;text-decoration:none}
.cal .ld::after{content:"";position:absolute;bottom:4px;left:50%;height:3px;width:var(--l);transform:translateX(-50%);background:var(--acc);border-radius:2px}.cal .on::after{background:var(--onacc)}
.ct{display:flex;align-items:center;justify-content:space-between;height:40px;font-weight:500}
.slots{display:grid;grid-template-columns:repeat(auto-fill,minmax(82px,1fr));gap:7px;margin-bottom:12px}
.slots .b{padding:0;height:52px;font-size:18px;flex-direction:column;gap:0;line-height:1.1}.slots small{font-size:13px;color:var(--muted)}.slots .on small{color:inherit}
.slots .on{background:var(--acc);color:var(--onacc);border-color:var(--acc)}
.kb{display:grid;grid-template-columns:300px minmax(0,1fr);gap:12px}
.pad{display:grid;grid-template-columns:repeat(4,1fr);grid-template-rows:repeat(4,54px);gap:6px}
.pad button,.qw button{border:1px solid var(--line);background:var(--card);border-radius:9px;font-size:23px;box-shadow:0 1px 0 var(--line);padding:0}
.pad button:active,.qw button:active{background:var(--soft)}
.pad .en{grid-row:3/5;grid-column:4;background:var(--acc);color:var(--onacc);font-size:16px;font-weight:600}.pad .z{grid-column:1/3}.pad .z.w3{grid-column:1/4}
.qw{display:grid;gap:6px}.qw div{display:flex;gap:5px}.qw button{flex:1;height:54px;font-size:20px}.qw .w{flex:1.6;font-size:15px}.qw .sp{flex:5}.qw .en{flex:2.2;background:var(--acc);color:var(--onacc);font-size:16px;font-weight:600}
.wi{display:flex;flex-wrap:wrap;gap:6px;align-content:start}.wi .c{padding:0 11px;font-size:14px}
.rt{display:flex;flex-direction:column;gap:10px;min-height:0}
.al{border-radius:10px;padding:10px 12px;background:var(--warns);color:var(--warn);font-weight:500;font-size:15px}.al.e{background:var(--errs);color:var(--err)}
.al .b{margin-top:6px;color:var(--fg)}
.ls{flex:1;overflow:auto;min-height:0;display:flex;flex-direction:column;gap:7px}
.t{display:grid;grid-template-columns:auto 1fr auto;gap:0 12px;align-items:center;text-align:left;border:1px solid var(--line);background:var(--card);border-radius:10px;padding:8px 12px;min-height:56px;flex:none}
.t b{font-size:20px}.t span{font-size:14px;color:var(--muted)}.t.on{border:2px solid var(--acc);background:var(--soft)}.t.sg{min-height:78px}.t.sg b{font-size:28px}
.tag{font-size:13px;font-weight:600;color:var(--acc)}
.sv{min-height:62px;font-size:19px}
/* Grundriss */
.fp{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr);gap:12px}.fp.ed{grid-template-columns:minmax(0,1fr) 270px}
.fp svg.m{width:100%;height:100%;display:block;touch-action:manipulation}.ed svg.m{touch-action:none}
.fp .card{min-height:0;padding:6px;overflow:auto}.fp .in{padding:14px}
.rm{fill:var(--card);stroke:var(--fg);stroke-width:2.5}.ar{fill:var(--bg);stroke:var(--line);stroke-width:1}
.m text{fill:var(--fg);font-family:inherit}.lb{font-size:13px}.rl{font-size:16px;font-weight:600}
.tb rect.s,.tb circle.s{fill:var(--card);stroke:var(--muted);stroke-width:1.6}.tb .k{fill:var(--line)}.tb{cursor:pointer}
.tb.res .s{fill:var(--soft);stroke:var(--acc);stroke-width:2.5}.tb.here .s{fill:var(--oks);stroke:var(--ok);stroke-width:2.5}.tb.late .s{fill:var(--warns);stroke:var(--warn);stroke-width:2.5}.tb.soon .s{stroke:var(--acc);stroke-dasharray:4 3;stroke-width:2}.tb.sel .s{stroke:var(--err);stroke-width:3.5}.tb.pick .s{fill:var(--acc);stroke:var(--acc)}.tb.pick text{fill:var(--onacc)}.tb.no{opacity:.45}.tb.no .s{fill:var(--hatch)}
.cl{stroke:var(--acc);stroke-width:5;opacity:.35;stroke-linecap:round}
.selr{stroke:var(--err)!important;stroke-width:3!important}
.sl{display:grid;grid-template-columns:auto 1fr auto;gap:12px;align-items:center}.sl input{width:100%;padding:0;accent-color:var(--acc)}
.fl{display:grid;gap:4px;font-size:14px;color:var(--muted);margin-bottom:10px}.fl input,.fl select{color:var(--fg);width:100%}
.lg{display:flex;gap:14px;font-size:14px;flex-wrap:wrap}.lg i{display:inline-block;width:14px;height:14px;border-radius:4px;border:2px solid var(--muted);margin-right:5px;vertical-align:-2px}
.pr{flex:1;min-height:0;display:grid;grid-template-columns:270px minmax(0,1fr);gap:12px}.pr>.card:first-child{align-self:start}.pr iframe{width:100%;height:100%;min-height:500px;border:1px solid var(--line);border-radius:12px;background:#fff}
.bw{overflow:auto;min-height:0;background:var(--hatch);border:1px solid var(--line);border-radius:12px;padding:20px}.bon{box-sizing:border-box;margin:0 auto;background:#fff;color:#111;padding:20px 16px;font:14px/1.45 ui-monospace,Menlo,Consolas,monospace;box-shadow:0 2px 10px #0003}.bon p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}.bon hr{border:0;border-top:1px dashed #555;margin:9px 0}.bon .xt{text-align:center;font-size:24px;font-weight:700}.bon .xc{text-align:center}.bon .xh{font-weight:700;font-size:18px;letter-spacing:-.03em}.bon .xb{font-weight:700}
.se{flex:1;min-height:0;display:grid;grid-template-columns:250px minmax(0,1fr);gap:16px}
.sn{display:flex;flex-direction:column;gap:2px;overflow:auto}.sn button{background:none;border:0;border-radius:10px;color:var(--fg);text-align:left;padding:9px 14px;min-height:54px}.sn button:hover{background:var(--hatch)}.sn b{display:block;font-weight:500}.sn small{color:var(--muted);font-size:13px}.sn button.on,.sn button.on:hover{background:var(--soft)}.sn .on b{color:var(--acc);font-weight:600}.sn .ver{margin-top:auto;padding:10px 14px}
.sb{overflow:auto;min-height:0;display:flex;flex-direction:column;gap:12px}.sb>.card{flex:none;width:100%;max-width:820px}
.li{display:flex;align-items:center;gap:10px;border-top:1px solid var(--line);min-height:52px;padding:4px 0}
.st{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:9px;overflow:hidden}.st button{width:44px;height:42px;border:0;background:var(--bg);font-size:20px}.st b{min-width:62px;text-align:center;font-weight:500}
.mb{position:absolute;inset:0;background:#0008;z-index:30;display:grid;place-items:center;padding:16px}
.mo{background:var(--card);border-radius:14px;padding:18px;width:min(560px,100%);max-height:100%;overflow:auto}
.mo dl{display:grid;grid-template-columns:auto 1fr;gap:6px 16px;margin:0 0 14px}.mo dt{color:var(--muted)}.mo dd{margin:0}
#to{position:absolute;left:50%;bottom:22px;transform:translateX(-50%);background:#20282c;color:#fff;border-radius:10px;padding:6px 8px 6px 16px;z-index:70;display:flex;align-items:center;gap:12px;min-height:50px;max-width:94vw}
#to button{background:none;border:0;color:#7fd3f5;font-weight:600;min-height:40px}#to:empty{display:none}
#cp{position:absolute;top:12px;left:50%;transform:translateX(-50%);width:min(620px,calc(100% - 24px));max-height:calc(100% - 24px);overflow:auto;background:var(--card);border:2px solid var(--ok);border-radius:16px;padding:14px 16px;z-index:50;box-shadow:0 12px 40px #0007}#cp:empty{display:none}#cp .nm{font-size:22px}
.pr1{display:flex;flex-wrap:wrap;align-items:center;gap:8px;border-top:1px solid var(--line);margin-top:10px;padding-top:10px}.pr1 .gr{min-width:200px}:host(.w6) .pr1 .gr{flex-basis:100%}:host(.w6) .pr1 .b{flex:1;justify-content:center}
.ring{width:46px;height:46px;border-radius:50%;display:grid;place-items:center;background:var(--hatch);flex:none}.ring.on{background:var(--ok);color:#fff;animation:ring 1.2s infinite}@keyframes ring{50%{box-shadow:0 0 0 9px var(--oks)}}@media (prefers-reduced-motion:reduce){.ring.on{animation:none}}
.sim{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.sim .b{min-width:130px;justify-content:center}
.call{display:flex;flex-wrap:wrap;align-items:center;gap:10px;background:var(--oks);border:1px solid var(--ok);border-radius:12px;padding:8px 12px;flex:none}.demo{font-size:13px;color:var(--muted);text-align:center;flex:none}

.upd{display:flex;align-items:center;gap:10px;background:var(--soft);border:1px solid var(--acc);border-radius:12px;padding:8px 12px;flex:none}
/* booking: people and seats */
.cnt{border:1px solid var(--line);background:var(--card);border-radius:10px;padding:9px 12px;flex:none}.cnt.full{border-color:var(--ok);background:var(--oks)}
.cnt .top{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.cnt .top b{font-size:21px}.cnt .top span:last-child{margin-left:auto}
.dots{display:flex;flex-wrap:wrap;gap:4px;margin-top:7px}.dots i{width:16px;height:16px;border-radius:50%;border:2px solid var(--muted)}.dots i.on{background:var(--ok);border-color:var(--ok)}
.pv{flex:1;min-height:0;display:flex;flex-direction:column;gap:8px}.pv svg.m{flex:1;min-height:0;height:auto;margin:0 auto}
nav{min-width:0;overflow-x:auto;scrollbar-width:none}nav button{flex:none}.f[data-v=tel] b{font-size:18px;line-height:28px}
.zone{cursor:pointer}.zone.pickable{fill:var(--soft);stroke:var(--acc);stroke-width:2}.zone.has{fill:color-mix(in srgb,var(--acc) 34%,var(--card));stroke-width:4}.rm.zone:hover,.ar.zone:hover{fill:color-mix(in srgb,var(--acc) 26%,var(--card))}.zone:focus-visible{outline:none;stroke:var(--fg);stroke-width:6}
.zt text{paint-order:stroke;stroke:var(--card);stroke-width:5px;stroke-linejoin:round}.hd{fill:var(--err);cursor:nwse-resize}
.tb.pick .k{fill:var(--acc)}
.ro .tb{cursor:default}
pre.raw{background:var(--bg);border-radius:8px;padding:10px;font:13px/1.4 ui-monospace,monospace;overflow:auto;max-height:200px;margin:0;user-select:text}
.url{font:13px ui-monospace,monospace;overflow-wrap:anywhere;user-select:all;background:var(--bg);border-radius:8px;padding:8px 10px}
/* classes are set by the width of the panel (the sidebar takes part of the screen) */
:host(.w10) header h1{display:none}:host(.w10) #bk h1{display:block}
:host(.w9) .ov{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}:host(.w9) .nx{order:-1;max-height:200px}:host(.w9) .pr{grid-template-columns:minmax(0,1fr);grid-template-rows:auto 1fr}:host(.one) .fs{grid-template-columns:repeat(6,1fr)}:host(.one) .fs>*{grid-column:span 2}:host(.one) .fs>:nth-child(n+4){grid-column:span 3}:host(.one) .bg{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(330px,1fr);overflow:auto}:host(.one) .lf{min-height:auto}:host(.one) .ch{overflow:visible;flex:none}:host(.w9) .fp.ed{grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(260px,1fr) auto}
:host(.one) .bg{grid-template-rows:auto auto}:host(.w9) .se{grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);gap:12px}:host(.w9) .sn{flex-direction:row;gap:6px;scrollbar-width:none}:host(.w9) .sn button{flex:none;min-height:44px;padding:0 14px;border:1px solid var(--line);border-radius:22px;background:var(--card)}:host(.w9) .sn .on{background:var(--soft);border-color:var(--acc)}:host(.w9) .sn small{display:none}
:host(.one) .pv{flex:none;margin-bottom:14px}:host(.one) .pv svg.m{flex:none;width:100%;height:auto;max-height:max(200px,calc(var(--bgh,700px) - 314px))}:host(.one) .rt{min-height:max-content;height:auto;overflow:visible}:host(.one) .sv{position:sticky;bottom:0;box-shadow:0 0 0 6px var(--bg)}:host(.one) .sv:disabled{opacity:1;background:color-mix(in srgb,var(--acc) 45%,var(--bg));border-color:transparent}
:host(.w6) header{padding:0 6px}:host(.w6) nav button{padding:3px 9px 0}:host(.w6) .new span{display:none}:host(.w6) .kb,:host(.w6) .cals{grid-template-columns:minmax(0,1fr)}:host(.w6) .f b{font-size:18px}:host(.w6) .fs>:first-child{grid-column:span 6}:host(.w6) .fs>:nth-child(2),:host(.w6) .fs>:nth-child(3){grid-column:span 3}:host(.w6) .qw div{gap:3px}:host(.w6) .qw button{font-size:17px}:host(.w6) #bk h1,:host(.w6) table .hide{display:none}:host(.w6) .row .gr{flex-basis:200px}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important}}
`;
