import "@/styles/trade-in-device.css";

export interface TradeInDeviceProps {
  /** id grup yang sedang disorot, mis. "k" atau "faceid" */
  group?: string;
  /** nilai opsi yang disorot, mis. "cr" */
  value?: string;
  /** area yang disorot: atas / tengah / bawah bodi */
  focus?: string;
  /** bentuk layar seri: island / notch / home */
  model?: "island" | "notch" | "home";
  /** seri Pro (LIDAR + bezel lebih rapat) */
  pro?: boolean;
}

export function TradeInDevice({
  group = "",
  value = "ok",
  focus = "",
  model = "island",
  pro = false,
}: TradeInDeviceProps) {
  const k = group === "k" ? value : "ok";
  const t = group === "t" ? value : "ok";
  const p = group === "p" ? value : "ok";
  const f = group === "f" ? value : "";
  // Kamera depan dan belakang memakai satu adegan yang sama.
  const scene = group === "camfront" || group === "camback" ? "cam" : group;
  const i = scene ? scene : "";
  return (
<svg className="ti-ph" viewBox="0 0 240 500" data-g={group} data-v={value} data-k={k} data-f={f} data-t={t} data-p={p} data-i={i} data-m={model} data-pro={pro ? 1 : 0} data-focus={focus} role="img" aria-label="Ilustrasi iPhone yang berubah sesuai kondisi yang dipilih">
<defs><clipPath id="ti-sc"><rect x="24" y="16" width="192" height="468" rx="34"/></clipPath>
<linearGradient id="ti-wp" x1="0" y1="0" x2=".6" y2="1"><stop offset="0" stopColor="hsl(222 85% 48%)"/><stop offset="1" stopColor="hsl(262 70% 46%)"/></linearGradient>
<radialGradient id="ti-gl"><stop offset="0" stopColor="#fff" stopOpacity=".35"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></radialGradient>
<radialGradient id="ti-sp"><stop offset="0" stopColor="#fff"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></radialGradient>
<radialGradient id="ti-fgR"><stop offset="0" stopColor="hsl(90 30% 8%)" stopOpacity=".75"/><stop offset="1" stopColor="hsl(90 30% 8%)" stopOpacity="0"/></radialGradient>
<linearGradient id="ti-sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="hsl(205 80% 68%)"/><stop offset="1" stopColor="hsl(40 90% 80%)"/></linearGradient>
<pattern id="ti-ht" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="8" stroke="hsl(0 0% 80%)" strokeWidth="1.5"/></pattern>
<filter id="ti-wb" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="20"/></filter><filter id="ti-ws2" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.5"/></filter>
<g id="ti-wpg"><rect x="24" y="16" width="192" height="468" fill="url(#ti-wp)"/><image href="/assets/tradein-wallpaper.jpg" x="24" y="16" width="192" height="468" preserveAspectRatio="xMidYMid slice"/></g>
<linearGradient id="ti-biE" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#000" stopOpacity=".38"/><stop offset=".14" stopColor="#000" stopOpacity=".08"/><stop offset=".3" stopColor="#000" stopOpacity="0"/><stop offset=".7" stopColor="#000" stopOpacity="0"/><stop offset=".86" stopColor="#000" stopOpacity=".08"/><stop offset="1" stopColor="#000" stopOpacity=".38"/></linearGradient>
<filter id="ti-bl"><feGaussianBlur stdDeviation="4"/></filter></defs>
<g className="ti-bg">
<rect className="ti-bt ti-bl" x="8" y="100" width="6" height="18" rx="2"/><rect className="ti-bt ti-bl" x="8" y="140" width="6" height="36" rx="2"/><rect className="ti-bt ti-bl" x="8" y="188" width="6" height="36" rx="2"/><rect className="ti-bt ti-br" x="226" y="160" width="6" height="66" rx="2"/>
<rect className="ti-fm" x="14" y="6" width="212" height="488" rx="44"/><rect x="20" y="12" width="200" height="476" rx="38" fill="#050505"/>
<use href="#ti-wpg" clipPath="url(#ti-sc)"/>
<g clipPath="url(#ti-sc)">
<circle cx="120" cy="290" r="130" fill="url(#ti-gl)"/><rect className="ti-dimw" x="24" y="16" width="192" height="468" fill="#000"/>
<text x="120" y="96" textAnchor="middle" fontSize="11" fill="#fff" opacity=".7">Sabtu, 28 November</text><text x="120" y="150" textAnchor="middle" fontSize="52" fontWeight="600" fill="#fff" opacity=".9">9:41</text>
<g transform="translate(80 262) scale(.18)" fill="#fff"><path d="M291.325 88.5156C173.033 117.574 109.189 140.799 0 195.335C107.764 176.759 158.905 168.416 215.132 161.347L174.048 232.684C259.197 210.017 325.081 181.093 450.433 111.299L262.939 165.829L291.325 88.5156Z"/><circle cx="271.903" cy="37.3494" r="37.3494"/></g>
<text x="120" y="326" textAnchor="middle" fontSize="11" fill="#fff" opacity=".75">Ivalora Gadget</text>
<g fill="#fff" opacity=".16"><rect x="40" y="384" width="34" height="34" rx="9"/><rect x="84" y="384" width="34" height="34" rx="9"/><rect x="128" y="384" width="34" height="34" rx="9"/><rect x="172" y="384" width="34" height="34" rx="9"/></g>
<g className="ti-fx ti-bi"><rect x="24" y="16" width="192" height="468" fill="hsl(210 14% 95%)"/><g fill="hsl(215 8% 40%)"><rect x="40" y="32" width="26" height="6" rx="3" opacity=".25"/><rect x="170" y="32" width="36" height="6" rx="3" opacity=".25"/><rect x="62" y="56" width="116" height="7" rx="3.5" opacity=".18"/><rect x="40" y="84" width="34" height="34" rx="9" opacity="0.2"/><rect x="45" y="124" width="24" height="3" rx="1.5" opacity="0.14"/><circle cx="57" cy="101" r="8" fill="#fff" opacity=".35"/><rect x="84" y="84" width="34" height="34" rx="9" opacity="0.26"/><rect x="89" y="124" width="24" height="3" rx="1.5" opacity="0.18"/><path d="M101 93l2.6 5.6 6 .8-4.4 4.1 1.1 6-5.3-3-5.3 3 1.1-6-4.4-4.1 6-.8z" fill="#fff" opacity=".4"/><rect x="128" y="84" width="34" height="34" rx="9" opacity="0.17"/><rect x="133" y="124" width="24" height="3" rx="1.5" opacity="0.12"/><rect x="172" y="84" width="34" height="34" rx="9" opacity="0.23"/><rect x="177" y="124" width="24" height="3" rx="1.5" opacity="0.16"/><circle cx="189" cy="101" r="8" fill="#fff" opacity=".35"/><rect x="40" y="138" width="34" height="34" rx="9" opacity="0.23"/><rect x="45" y="178" width="24" height="3" rx="1.5" opacity="0.16"/><path d="M57 147l2.6 5.6 6 .8-4.4 4.1 1.1 6-5.3-3-5.3 3 1.1-6-4.4-4.1 6-.8z" fill="#fff" opacity=".4"/><rect x="84" y="138" width="34" height="34" rx="9" opacity="0.2"/><rect x="89" y="178" width="24" height="3" rx="1.5" opacity="0.14"/><rect x="128" y="138" width="34" height="34" rx="9" opacity="0.26"/><rect x="133" y="178" width="24" height="3" rx="1.5" opacity="0.18"/><circle cx="145" cy="155" r="8" fill="#fff" opacity=".35"/><rect x="172" y="138" width="34" height="34" rx="9" opacity="0.17"/><rect x="177" y="178" width="24" height="3" rx="1.5" opacity="0.12"/><path d="M189 147l2.6 5.6 6 .8-4.4 4.1 1.1 6-5.3-3-5.3 3 1.1-6-4.4-4.1 6-.8z" fill="#fff" opacity=".4"/><rect x="40" y="192" width="34" height="34" rx="9" opacity="0.17"/><rect x="45" y="232" width="24" height="3" rx="1.5" opacity="0.12"/><rect x="84" y="192" width="34" height="34" rx="9" opacity="0.23"/><rect x="89" y="232" width="24" height="3" rx="1.5" opacity="0.16"/><circle cx="101" cy="209" r="8" fill="#fff" opacity=".35"/><rect x="128" y="192" width="34" height="34" rx="9" opacity="0.2"/><rect x="133" y="232" width="24" height="3" rx="1.5" opacity="0.14"/><path d="M145 201l2.6 5.6 6 .8-4.4 4.1 1.1 6-5.3-3-5.3 3 1.1-6-4.4-4.1 6-.8z" fill="#fff" opacity=".4"/><rect x="172" y="192" width="34" height="34" rx="9" opacity="0.26"/><rect x="177" y="232" width="24" height="3" rx="1.5" opacity="0.18"/><rect x="40" y="246" width="34" height="34" rx="9" opacity="0.26"/><rect x="45" y="286" width="24" height="3" rx="1.5" opacity="0.18"/><circle cx="57" cy="263" r="8" fill="#fff" opacity=".35"/><rect x="84" y="246" width="34" height="34" rx="9" opacity="0.17"/><rect x="89" y="286" width="24" height="3" rx="1.5" opacity="0.12"/><path d="M101 255l2.6 5.6 6 .8-4.4 4.1 1.1 6-5.3-3-5.3 3 1.1-6-4.4-4.1 6-.8z" fill="#fff" opacity=".4"/><rect x="128" y="246" width="34" height="34" rx="9" opacity="0.23"/><rect x="133" y="286" width="24" height="3" rx="1.5" opacity="0.16"/><rect x="172" y="246" width="34" height="34" rx="9" opacity="0.2"/><rect x="177" y="286" width="24" height="3" rx="1.5" opacity="0.14"/><circle cx="189" cy="263" r="8" fill="#fff" opacity=".35"/><rect x="40" y="300" width="34" height="34" rx="9" opacity="0.2"/><rect x="45" y="340" width="24" height="3" rx="1.5" opacity="0.14"/><path d="M57 309l2.6 5.6 6 .8-4.4 4.1 1.1 6-5.3-3-5.3 3 1.1-6-4.4-4.1 6-.8z" fill="#fff" opacity=".4"/><rect x="84" y="300" width="34" height="34" rx="9" opacity="0.26"/><rect x="89" y="340" width="24" height="3" rx="1.5" opacity="0.18"/><rect x="128" y="300" width="34" height="34" rx="9" opacity="0.17"/><rect x="133" y="340" width="24" height="3" rx="1.5" opacity="0.12"/><circle cx="145" cy="317" r="8" fill="#fff" opacity=".35"/><rect x="172" y="300" width="34" height="34" rx="9" opacity="0.23"/><rect x="177" y="340" width="24" height="3" rx="1.5" opacity="0.16"/><path d="M189 309l2.6 5.6 6 .8-4.4 4.1 1.1 6-5.3-3-5.3 3 1.1-6-4.4-4.1 6-.8z" fill="#fff" opacity=".4"/><rect x="40" y="426" width="34" height="34" rx="9" opacity=".3"/><rect x="84" y="426" width="34" height="34" rx="9" opacity=".3"/><rect x="128" y="426" width="34" height="34" rx="9" opacity=".3"/><rect x="172" y="426" width="34" height="34" rx="9" opacity=".3"/><rect x="86" y="472" width="68" height="4" rx="2" opacity=".35"/></g><rect x="24" y="16" width="192" height="468" fill="url(#ti-biE)"/></g>
<g className="ti-fx ti-dt"><rect x="40" y="340" width="100" height="100" fill="url(#ti-ht)" opacity=".35"/><rect x="40" y="340" width="100" height="100" fill="none" stroke="#ddd" strokeDasharray="5 4"/></g>
<g className="ti-fx ti-ws"><circle cx="150" cy="230" r="14" fill="url(#ti-sp)"/><circle cx="70" cy="190" r="9" fill="url(#ti-sp)"/><circle cx="170" cy="400" r="11" fill="url(#ti-sp)"/></g>
<g className="ti-fx ti-ln"><rect x="118" y="16" width="3" height="468" fill="hsl(320 90% 55%)"/><rect x="24" y="270" width="192" height="2" fill="hsl(190 90% 50%)"/></g>
<rect className="ti-fx ti-gs" x="24" y="16" width="192" height="468" fill="hsl(142 80% 40%)" opacity=".5"/>
<g className="ti-fx ti-sl" fill="none" stroke="#fff" strokeWidth=".8" opacity=".8"><path d="M44 210L190 176M60 250L200 238M80 150L170 142"/></g>
<g className="ti-fx ti-sd" fill="none" strokeLinecap="round"><path d="M44 200L200 170" stroke="#000" strokeWidth="2.4" opacity=".6"/><path d="M44 202L200 172" stroke="#fff" strokeWidth="1.2" opacity=".9"/><path d="M70 340L180 310" stroke="#fff" strokeWidth="1.6" opacity=".7"/></g>
<g className="ti-fx ti-cr" fill="none" stroke="#fff" strokeWidth="1.3" strokeLinejoin="round"><path d="M212 20L160 118L176 152L112 246M160 118L104 138M112 246L60 304M112 246L134 332M176 152L212 176"/><path d="M212 20L160 118L176 152L112 246" stroke="#000" strokeWidth=".8" transform="translate(1.5 1.5)"/></g>
<rect className="ti-fx ti-off" x="24" y="16" width="192" height="468" fill="#030303"/>
<g className="ti-u ti-u-cam"><g className="ti-sc"><rect x="24" y="16" width="192" height="468" fill="url(#ti-sk)"/><circle cx="176" cy="150" r="22" fill="#ffd76a"/><path d="M24 330Q90 270 150 320T216 300V484H24Z" fill="hsl(142 40% 38%)"/><rect x="92" y="296" width="40" height="30" fill="#e8d5b5"/><path d="M88 296L112 276L136 296Z" fill="hsl(10 60% 45%)"/><rect x="104" y="308" width="10" height="18" fill="hsl(25 40% 30%)"/><path d="M24 400Q100 350 216 410V484H24Z" fill="hsl(142 45% 28%)"/></g>
<g className="ti-fg"><ellipse cx="80" cy="200" rx="30" ry="20" fill="url(#ti-fgR)"/><ellipse cx="170" cy="330" rx="24" ry="30" fill="url(#ti-fgR)"/><path d="M150 260l20-14l14 6M150 260l-12 22l-18 4M80 200l-14 16l-10-4" stroke="hsl(90 25% 12%)" strokeWidth=".8" fill="none" opacity=".6"/><path d="M40 380Q120 300 204 340" stroke="hsl(320 100% 60%)" strokeWidth="3" fill="none" opacity=".55"/><path d="M40 386Q120 306 204 346" stroke="hsl(270 100% 60%)" strokeWidth="6" fill="none" opacity=".18"/></g>
<rect x="24" y="16" width="192" height="52" fill="#000"/><rect x="24" y="412" width="192" height="72" fill="#000"/>
<text className="ti-lb" x="120" y="62" textAnchor="middle" fontSize="10" fill="#fff">Kamera belakang</text><text className="ti-lb ti-lb2" x="120" y="62" textAnchor="middle" fontSize="10" fill="#fff">Kamera depan</text>
<circle cx="120" cy="448" r="20" fill="none" stroke="#fff" strokeWidth="2"/><circle cx="120" cy="448" r="15" fill="#fff"/><circle cx="184" cy="448" r="12" fill="#333"/>
<rect className="ti-fs" x="92" y="200" width="56" height="56" fill="none" stroke="#fcd34d" strokeWidth="2"/>
<g className="ti-cb"><rect x="24" y="16" width="192" height="468" fill="#000"/><path d="M120 200L112 232L130 252L116 280M112 232L90 238" stroke="#f87171" strokeWidth="2" fill="none"/><text x="120" y="320" textAnchor="middle" fontSize="11" fill="#f87171">Kamera tidak bisa dibuka</text></g></g>
<g className="ti-u ti-u-fid"><use href="#ti-wpg"/><rect x="110" y="64" width="20" height="16" rx="3" fill="#fff"/><path d="M114 64v-5a6 6 0 0 1 12 0v5" stroke="#fff" strokeWidth="2" fill="none"/>
<g className="ti-fc"><path className="ti-cn" d="M82 160v-18q0-8 8-8h18M158 160v-18q0-8-8-8h-18M82 240v18q0 8 8 8h18M158 240v18q0 8-8 8h-18"/><path d="M104 185v8M136 185v8M120 190v14h-5M106 222q14 10 28 0" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" fill="none"/><rect className="ti-scn" x="86" y="160" width="68" height="3" rx="1.5" fill="#4ade80"/></g>
<text className="ti-vk" x="120" y="300" textAnchor="middle" fontSize="12" fill="#4ade80">Terbuka</text><text className="ti-vb" x="120" y="292" textAnchor="middle" fontSize="11" fill="#f87171">Face ID gagal atau<tspan x="120" dy="14">tidak tersedia</tspan></text></g>
<g className="ti-u ti-u-px"><use href="#ti-wpg"/><circle cx="120" cy="120" r="28" fill="#444"/><text x="120" y="180" textAnchor="middle" fontSize="20" fontWeight="600" fill="#fff">Budi</text><text x="120" y="198" textAnchor="middle" fontSize="11" fill="#fff" opacity=".7">Menelepon...</text><circle cx="120" cy="430" r="24" fill="#ef4444"/>
<text className="ti-vb" x="120" y="292" textAnchor="middle" fontSize="11" fill="#f87171">Layar tidak mati<tspan x="120" dy="14">saat didekatkan</tspan></text><rect className="ti-dm" x="24" y="16" width="192" height="468" fill="#000"/></g>
<g className="ti-u ti-u-bt"><g className="ti-a"><rect x="34" y="190" width="10" height="100" rx="5" fill="#fff" opacity=".3"/><rect x="34" y="230" width="10" height="60" rx="5" fill="#fff"/></g>
<g className="ti-a ti-a2"><rect x="40" y="410" width="160" height="46" rx="23" fill="#fff" opacity=".2"/><circle cx="63" cy="433" r="18" fill="#ef4444"/><text x="130" y="437" textAnchor="middle" fontSize="9" fill="#fff">geser untuk mematikan</text></g>
<g className="ti-a ti-a3"><rect x="70" y="60" width="100" height="32" rx="16" fill="#000" stroke="#fff" strokeOpacity=".3"/><circle cx="90" cy="76" r="9" fill="#fb923c"/><text x="132" y="80" textAnchor="middle" fontSize="11" fill="#fff">Senyap</text></g></g>
<g className="ti-u ti-u-fl"><rect x="24" y="16" width="192" height="468" fill="hsl(0 0% 12%)"/><circle className="ti-hl" cx="120" cy="220" r="80" fill="hsl(48 100% 60%)" opacity=".5"/><rect className="ti-tl" x="90" y="190" width="60" height="60" rx="16"/><path d="M110 206h20l-4 14v22h-12v-22z" fill="#fff"/><path className="ti-vx" d="M96 196L144 244M144 196L96 244" stroke="#f87171" strokeWidth="3"/>
<g><rect className="ti-bb ti-b1" x="82" y="288" width="16" height="12" rx="3"/><rect className="ti-bb ti-b2" style={{ animationDelay: ".5s" }} x="104" y="282" width="16" height="18" rx="3"/><rect className="ti-bb ti-b3" style={{ animationDelay: "1s" }} x="126" y="276" width="16" height="24" rx="3"/><rect className="ti-bb ti-b4" style={{ animationDelay: "1.5s" }} x="148" y="270" width="16" height="30" rx="3"/></g>
<text className="ti-vd" x="120" y="326" textAnchor="middle" fontSize="10" fill="#f87171">Terang tidak bisa diatur</text><text className="ti-vx" x="120" y="326" textAnchor="middle" fontSize="10" fill="#f87171">Senter tidak mau menyala</text></g>
<g className="ti-u-tt"><rect x="24" y="16" width="192" height="468" fill="hsl(35 100% 55%)"/></g>
</g>
<g className="ti-is"><rect x="92" y="26" width="56" height="17" rx="8.5" fill="#000"/></g>
<g className="ti-nt"><path d="M70 16h100v4q0 12-14 12h-72q-14 0-14-12z" fill="#000"/></g>
<g className="ti-hm"><rect x="24" y="16" width="192" height="30" fill="#050505"/><rect x="108" y="28" width="24" height="4" rx="2" fill="#333"/><rect x="24" y="436" width="192" height="48" fill="#050505"/><circle cx="120" cy="460" r="16" fill="none" stroke="#555" strokeWidth="2"/></g>
<rect className="ti-port" x="104" y="488" width="32" height="4" rx="2"/>
<circle className="ti-fr ti-ft" cx="120" cy="32" r="32"/><rect className="ti-fr ti-fb" x="56" y="440" width="128" height="46" rx="16"/><rect className="ti-fr ti-fo" x="8" y="0" width="224" height="500" rx="48"/>
</g></svg>
  );
}
