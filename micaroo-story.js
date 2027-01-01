/* Micaroo story animation. Plain SVG + JavaScript, no libraries.
   Needs an empty element with id="micaroo-story" on the page. */
(function () {
  'use strict';
  var root = document.getElementById('micaroo-story');
  if (!root) return;

  var NAVY = '#14213D', ORANGE = '#FF7A1A', GREEN = '#0B7A4B', RED = '#C2261C';
  var SLATE = '#525A68', HAND = '#9FB2D3', HAND_DARK = '#8299C2';
  var DURATION = 19;
  var LOGO_W = 838.0, LOGO_K = 560 / LOGO_W, LOGO_X = 80, LOGO_Y = 110;

  var CAPTIONS = [
    [0, 'On a call, but your PC has no mic?'],
    [2.4, 'Your phone has one.'],
    [4.6, 'Set up your PC once. Install, then restart.'],
    [8.0, 'Scan the code. Tap Start Mic.'],
    [10.6, 'Choose CABLE Output in your call app.'],
    [13.0, 'Now they can hear you.'],
    [16.2, 'Turn your phone into a PC mic. No phone app to install.']
  ];

  function qr() {
    var s = '', n = 13, c = 12, i, j;
    function finder(x, y) {
      return '<path fill-rule="evenodd" d="M' + x * c + ' ' + y * c + 'h48v48h-48zM' + (x * c + 9) + ' ' + (y * c + 9) +
        'h30v30h-30z"/><rect x="' + (x * c + 16) + '" y="' + (y * c + 16) + '" width="16" height="16"/>';
    }
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
      if ((i < 5 && j < 5) || (i > 7 && j < 5) || (i < 5 && j > 7)) continue;
      if ((i * 7 + j * 5 + i * j * 3) % 5 < 2) s += '<rect x="' + i * c + '" y="' + j * c + '" width="12" height="12"/>';
    }
    return '<g fill="' + NAVY + '">' + s + finder(0, 0) + finder(9, 0) + finder(0, 9) + '</g>';
  }
  function text(x, y, size, fill, weight, str, anchor) {
    return '<text x="' + x + '" y="' + y + '" font-size="' + size + '" font-weight="' + weight + '" fill="' + fill +
      '" text-anchor="' + (anchor || 'middle') + '">' + str + '</text>';
  }

  root.innerHTML =
    '<style>' +
    '.ms{max-width:820px;margin:0 auto;font-family:Figtree,system-ui,"Segoe UI",Roboto,sans-serif;color:' + NAVY + '}' +
    '.ms svg{display:block;width:100%;height:auto;border-radius:20px;background:#E6ECF5}' +
    '.ms text{font-family:inherit}' +
    '.ms-row{display:flex;align-items:center;gap:16px;margin-top:14px}' +
    '.ms-cap{flex:1;margin:0;font-size:clamp(17px,2.4vw,22px);font-weight:700;line-height:1.3;min-height:2.6em;display:flex;align-items:center}' +
    '.ms-btn{font:inherit;font-weight:700;font-size:15px;min-width:84px;min-height:44px;padding:0 16px;border:2px solid ' + NAVY + ';border-radius:10px;background:#fff;color:' + NAVY + ';cursor:pointer}' +
    '.ms-btn:focus-visible{outline:3px solid ' + ORANGE + ';outline-offset:2px}' +
    '.ms-bar{height:4px;border-radius:2px;background:#D5DCE8;margin-top:12px;overflow:hidden}' +
    '.ms-bar i{display:block;height:100%;width:100%;background:' + ORANGE + ';transform-origin:0 50%;transform:scaleX(0)}' +
    '</style>' +
    '<div class="ms"><svg viewBox="0 0 720 440" role="img" aria-label="How Micaroo works: your PC has no mic, so you set up the PC once, scan a code with your phone, choose CABLE Output in your call app, and the phone becomes the mic.">' +
    '<defs><clipPath id="ms-scr"><rect x="284" y="64" width="372" height="226" rx="8"/></clipPath>' +
    '<clipPath id="ms-ph"><rect x="-34" y="-53" width="68" height="106" rx="14"/></clipPath></defs>' +
    '<g data-k="room"><rect y="372" width="720" height="68" fill="#CBD6E8"/>' +
    '<g data-k="pc"><path d="M446 300h48v58h-48z" fill="#22335A"/><rect x="404" y="354" width="132" height="18" rx="9" fill="' + NAVY + '"/>' +
    '<rect x="270" y="50" width="400" height="254" rx="18" fill="' + NAVY + '"/><rect x="284" y="64" width="372" height="226" rx="8" fill="#fff"/>' +
    '<g clip-path="url(#ms-scr)">' +
      '<g data-k="s1"><circle cx="470" cy="144" r="42" fill="#E6ECF5"/><g fill="none" stroke="' + NAVY + '" stroke-width="6" stroke-linecap="round"><rect x="460" y="121" width="20" height="30" rx="10" fill="' + NAVY + '" stroke="none"/><path d="M451 141a19 19 0 0 0 38 0M470 161v8"/></g><path data-k="slash" d="M443 117L497 171" stroke="' + RED + '" stroke-width="9" stroke-linecap="round"/>' + text(470, 236, 32, RED, 700, 'No mic found') + '</g>' +
      '<g data-k="s3">' + text(470, 148, 30, NAVY, 700, 'Audio driver') + '<rect x="350" y="176" width="240" height="20" rx="10" fill="#D5DCE8"/><rect data-k="fill" x="350" y="176" width="240" height="20" rx="10" fill="' + ORANGE + '"/></g>' +
      '<g data-k="s3b"><rect x="284" y="64" width="372" height="226" fill="#22335A"/><circle cx="470" cy="150" r="30" fill="none" stroke="#3C5080" stroke-width="9"/><path data-k="spin" d="M470 120a30 30 0 0 1 30 30" fill="none" stroke="' + ORANGE + '" stroke-width="9" stroke-linecap="round"/>' + text(470, 232, 28, '#fff', 700, 'Restarting') + '</g>' +
      '<g data-k="s4"><g transform="translate(392 99)">' + qr() + '</g></g>' +
      '<g data-k="ok"><circle cx="470" cy="177" r="46" fill="' + GREEN + '" stroke="#fff" stroke-width="10"/><path d="M449 178l15 15 28-31" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/></g>' +
      '<g data-k="s5">' + text(314, 112, 26, SLATE, 700, 'Microphone', 'start') +
        '<rect x="310" y="130" width="320" height="58" rx="10" fill="#EEF2F8"/>' + text(330, 168, 27, SLATE, 400, 'No device', 'start') +
        '<rect data-k="opt" x="310" y="200" width="320" height="58" rx="10" fill="#EEF2F8"/>' + text(330, 238, 27, NAVY, 700, 'CABLE Output', 'start') +
        '<path data-k="tick" d="M590 229l9 9 16-19" fill="none" stroke="' + NAVY + '" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></g>' +
      '<g data-k="s6"><circle cx="470" cy="146" r="46" fill="' + GREEN + '"/><path d="M449 147l15 15 28-31" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>' + text(470, 240, 32, NAVY, 700, 'We hear you') + '</g>' +
      '<path data-k="cur" d="M0 0v34l9-8 7 15 8-4-7-15h12z" fill="' + NAVY + '" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>' +
    '</g></g></g>' +
    '<g data-k="waves" fill="none" stroke="' + ORANGE + '" stroke-width="8" stroke-linecap="round"><path/><path/><path/></g>' +
    '<rect data-k="endbg" width="720" height="440" fill="#F5F7FA"/>' +
    '<circle data-k="disc" fill="' + NAVY + '"/>' +
    '<g data-k="stand"><path d="M-65.5 8.5V39a45.5 45.5 0 0 0 45.500 45.500H20a45.500 45.500 0 0 0 45.500-45.500V8.500M0 84.500v24M-32 108.500H32" fill="none" stroke="' + ORANGE + '" stroke-width="15" stroke-linecap="round" stroke-linejoin="round"/></g>' +
    '<g data-k="handB"><path d="M-56 50C-60 78-46 92-38 104C-33 112-33 120-34 134H30C29 118 34 108 44 96C58 80 62 56 60 30L54-8C50-16 40-18 32-16L-36-4z" fill="' + HAND + '"/><path d="M-36 126h68l10 214H-52z" fill="#22335A"/><rect x="-42" y="120" width="80" height="17" rx="8.500" fill="#3C5080"/></g>' +
    '<g data-k="phone"><rect data-k="body" x="-45" y="-64" width="90" height="128" rx="25" fill="#fff"/><rect data-k="bez" x="-34" y="-53" width="68" height="106" rx="14" fill="' + NAVY + '"/>' +
      '<rect x="-13" y="-45" width="26" height="8" rx="4" fill="#fff"/>' +
      '<g data-k="scan" clip-path="url(#ms-ph)" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M-22 -14v-9h9M22 -14v-9h-9M-22 14v9h9M22 14v9h-9"/><path data-k="line" d="M-24 0H24" stroke="' + ORANGE + '"/></g>' +
      '<g data-k="start"><rect x="-27" y="-15" width="54" height="30" rx="15" fill="' + ORANGE + '"/><path d="M-6 -8L9 0L-6 8z" fill="' + NAVY + '"/></g>' +
      '<g data-k="bars" fill="' + ORANGE + '">' + [-30, -17, -4, 9, 22].map(function (x) { return '<rect x="' + x + '" width="8" rx="4"/>'; }).join('') + '</g></g>' +
    '<g data-k="handF"><g transform="translate(33 -13) rotate(10)"><rect x="0" y="-9.5" width="25" height="19" rx="8.500" fill="' + HAND + '" stroke="' + HAND_DARK + '" stroke-width="1.600"/><rect x="2.500" y="-4" width="11" height="8" rx="4" fill="#D3DDED"/></g><g transform="translate(31 4) rotate(8)"><rect x="0" y="-9.5" width="28" height="19" rx="8.500" fill="' + HAND + '" stroke="' + HAND_DARK + '" stroke-width="1.600"/><rect x="2.500" y="-4" width="11" height="8" rx="4" fill="#D3DDED"/></g><g transform="translate(32 21) rotate(6)"><rect x="0" y="-9.5" width="27" height="19" rx="8.500" fill="' + HAND + '" stroke="' + HAND_DARK + '" stroke-width="1.600"/><rect x="2.500" y="-4" width="11" height="8" rx="4" fill="#D3DDED"/></g><g transform="translate(35 38) rotate(4)"><rect x="0" y="-9.5" width="22" height="19" rx="8.500" fill="' + HAND + '" stroke="' + HAND_DARK + '" stroke-width="1.600"/><rect x="2.500" y="-4" width="11" height="8" rx="4" fill="#D3DDED"/></g><path d="M-38 104C-58 92-70 70-69 46C-68 26-62 8-54-8C-49-18-35-16-35-4C-35 8-42 18-42 30C-42 46-30 54-27 68C-25 82-30 96-38 104z" fill="' + HAND + '"/><path d="M-42 30C-42 46-30 54-27 68C-25 80-28 90-34 98" fill="none" stroke="' + HAND_DARK + '" stroke-width="2.500" stroke-linecap="round"/><rect x="-5" y="-7" width="10" height="14" rx="5" transform="translate(-45 -4) rotate(22)" fill="#D3DDED"/></g>' +
    '<g data-k="pop" fill="none" stroke="' + ORANGE + '" stroke-width="9" stroke-linecap="round"><path d="M0 -84v-16M36 -78l9-14M-36 -78l-9-14M-64 -56l-14-10"/></g>' +
    '<g data-k="word" fill="' + NAVY + '"><path d="M303.4 176V71H325.8L356.4 116.3L386.9 71H409.1V176H388.8V103.1L356.4 150.8L323.9 103.2V176ZM427.3 176V101H447.1V176ZM437.2 88.9Q432.7 88.9 429.2 85.5Q425.8 82.1 425.8 77.5Q425.8 72.8 429.2 69.4Q432.7 66 437.2 66Q441.8 66 445.2 69.4Q448.6 72.8 448.6 77.5Q448.6 82.1 445.2 85.5Q441.8 88.9 437.2 88.9ZM498.5 177.8Q486.8 177.8 477.7 172.8Q468.5 167.8 463.4 158.8Q458.3 149.9 458.3 138.5Q458.3 127 463.4 118.1Q468.5 109.2 477.5 104.2Q486.5 99.2 498.2 99.2Q509.5 99.2 518.8 104.8Q528.1 110.3 532.3 120.8L513.7 127.4Q511.6 123.1 507.2 120.4Q502.7 117.8 497.3 117.8Q491.8 117.8 487.6 120.4Q483.4 123.1 481 127.7Q478.6 132.3 478.6 138.5Q478.6 144.7 481 149.2Q483.4 153.8 487.8 156.5Q492.1 159.2 497.6 159.2Q503 159.2 507.5 156.3Q511.9 153.5 514 148.8L532.8 155.4Q528.4 166.1 519.2 171.9Q509.9 177.8 498.5 177.8ZM565.6 177.8Q552.1 177.8 544.7 171.8Q537.2 165.8 537.2 154.8Q537.2 142.8 545.3 136.8Q553.3 130.7 567.9 130.7H585.5Q584.5 123.8 581.2 120.1Q577.9 116.5 571.8 116.5Q567 116.5 563 118.6Q559.1 120.7 556.5 125L539 119Q541.1 114.2 545.2 109.6Q549.2 105 555.8 102.1Q562.3 99.2 571.8 99.2Q583.1 99.2 590.7 103.6Q598.3 107.9 602 115.8Q605.6 123.7 605.5 134.4L605 176H586.6L586.3 167.3Q583.5 172.4 578.3 175.1Q573.1 177.8 565.6 177.8ZM568.9 161.3Q573.7 161.3 577.6 159.1Q581.5 156.8 583.8 153.2Q586 149.6 586 145.7V145.4H574.8Q565 145.4 561.2 147.7Q557.5 150.1 557.5 154.2Q557.5 157.6 560.5 159.4Q563.5 161.3 568.9 161.3ZM618.2 176V101H638.1V114.8Q642.7 107.8 649.8 104.2Q657 100.7 664.6 100.7V119.9Q657.7 119.9 651.6 121.6Q645.6 123.2 641.8 126.9Q638.1 130.7 638.1 136.6V176ZM707.4 177.8Q696 177.8 687 172.8Q678.1 167.8 673.1 158.9Q668.1 150.1 668.1 138.5Q668.1 127 673 118.1Q678 109.2 686.8 104.2Q695.7 99.2 707.1 99.2Q718.6 99.2 727.5 104.2Q736.3 109.2 741.2 118.1Q746.2 127 746.2 138.5Q746.2 150.1 741.2 158.9Q736.3 167.8 727.5 172.8Q718.8 177.8 707.4 177.8ZM707.4 159.5Q712.9 159.5 717.1 156.8Q721.3 154.1 723.6 149.4Q726 144.7 726 138.5Q726 132.3 723.6 127.6Q721.2 122.9 716.9 120.2Q712.6 117.5 707.1 117.5Q701.7 117.5 697.4 120.2Q693.1 122.9 690.7 127.6Q688.3 132.3 688.3 138.5Q688.3 144.7 690.7 149.4Q693.1 154.1 697.5 156.8Q701.8 159.5 707.4 159.5ZM791.5 177.8Q780.1 177.8 771.2 172.8Q762.2 167.8 757.2 158.9Q752.2 150.1 752.2 138.5Q752.2 127 757.2 118.1Q762.1 109.2 771 104.2Q779.8 99.2 791.2 99.2Q802.8 99.2 811.6 104.2Q820.5 109.2 825.4 118.1Q830.4 127 830.4 138.5Q830.4 150.1 825.4 158.9Q820.5 167.8 811.7 172.8Q802.9 177.8 791.5 177.8ZM791.5 159.5Q797.1 159.5 801.2 156.8Q805.5 154.1 807.8 149.4Q810.1 144.7 810.1 138.5Q810.1 132.3 807.7 127.6Q805.3 122.9 801 120.2Q796.8 117.5 791.2 117.5Q785.8 117.5 781.5 120.2Q777.2 122.9 774.9 127.6Q772.5 132.3 772.5 138.5Q772.5 144.7 774.9 149.4Q777.2 154.1 781.6 156.8Q786 159.5 791.5 159.5Z"/></g>' +
    '<g data-k="tag">' + text(360, 352, 34, NAVY, 700, 'Your mic is already in your pocket.') + '</g>' +
    '</svg><div class="ms-bar" aria-hidden="true"><i></i></div>' +
    '<div class="ms-row"><p class="ms-cap" aria-hidden="true"></p><button class="ms-btn" type="button">Pause</button></div></div>';

  var E = {};
  root.querySelectorAll('[data-k]').forEach(function (n) { E[n.getAttribute('data-k')] = n; });
  var cap = root.querySelector('.ms-cap'), btn = root.querySelector('.ms-btn'), bar = root.querySelector('.ms-bar i');
  var waves = E.waves.children, bars = E.bars.children;

  function clamp(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function p(t, a, b) { return clamp((t - a) / (b - a)); }
  function io(x) { return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function out(x) { return 1 - Math.pow(1 - x, 3); }
  function back(x) { var c = 1.4; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); }
  function bounce(x) {
    if (x < 0.55) return Math.pow(x / 0.55, 2);
    var q = (x - 0.55) / 0.45; return 1 - 0.1 * Math.sin(Math.PI * q) * (1 - q * 0.4);
  }
  function mix(a, b, k) { return a + (b - a) * k; }
  function op(n, v) { n.style.opacity = v; n.style.visibility = v <= 0.001 ? 'hidden' : 'visible'; }
  function tf(n, x, y, s, r) { n.setAttribute('transform', 'translate(' + x.toFixed(2) + ' ' + y.toFixed(2) + ') rotate(' + (r || 0).toFixed(2) + ') scale(' + Math.max(s, 0.0001).toFixed(4) + ')'); }
  function about(n, x, y, s) { n.setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(' + Math.max(s, 0.0001) + ') translate(' + -x + ' ' + -y + ')'); }
  function win(t, a, b) { return Math.min(p(t, a, a + 0.3), 1 - p(t, b - 0.3, b)); }

  function draw(t) {
    /* screens */
    op(E.s1, Math.min(1, 1 - p(t, 4.5, 4.8)));
    var sl = p(t, 0.4, 0.75);
    E.slash.style.strokeDasharray = 80; E.slash.style.strokeDashoffset = 80 * (1 - out(sl));
    E.s1.setAttribute('transform', 'translate(' + (t > 0.75 && t < 1.25 ? Math.sin((t - 0.75) * 38) * 7 * (1.25 - t) * 2 : 0) + ' 0)');
    op(E.s3, win(t, 4.7, 6.65)); E.fill.setAttribute('width', Math.max(20, 240 * io(p(t, 5.0, 6.3))));
    op(E.s3b, win(t, 6.45, 8.1)); E.spin.setAttribute('transform', 'rotate(' + (t * 330) % 360 + ' 470 150)');
    op(E.s4, win(t, 7.9, 10.7)); about(E.s4, 470, 177, mix(0.9, 1, out(p(t, 7.9, 8.4))));
    op(E.ok, Math.min(p(t, 9.55, 9.6), 1 - p(t, 10.4, 10.7))); about(E.ok, 470, 177, back(p(t, 9.55, 9.95)));
    op(E.s5, win(t, 10.6, 14.4));
    var picked = t > 11.95;
    E.opt.setAttribute('fill', picked ? ORANGE : t > 11.6 ? '#DCE5F3' : '#EEF2F8');
    op(E.tick, picked ? 1 : 0); E.tick.style.strokeDasharray = 42; E.tick.style.strokeDashoffset = 42 * (1 - p(t, 11.95, 12.25));
    op(E.cur, win(t, 10.9, 12.9));
    var cm = io(p(t, 11.0, 11.8)), click = t > 11.85 && t < 12.05 ? 0.85 : 1;
    tf(E.cur, mix(600, 540, cm), mix(270, 236, cm), click);
    op(E.s6, p(t, 14.35, 14.6)); about(E.s6, 470, 177, mix(0.8, 1, back(p(t, 14.35, 14.8))));

    /* phone path */
    var x = 145, y = 600, s = 1.5, r = 0, k;
    k = p(t, 2.3, 3.2); y = mix(600, 205, back(k)); r = mix(-14, 0, out(k));
    k = io(p(t, 4.5, 5.2)); y = mix(y, 232, k); s = mix(1.5, 1.35, k);
    k = io(p(t, 8.0, 8.7)) * (1 - io(p(t, 10.0, 10.6))); x = mix(x, 164, k); y = mix(y, 190, k); s = mix(s, 1.5, k); r = mix(r, 7, k);
    if (t > 3.2 && t < 13) y += Math.sin(t * 2.2) * 2.5 * Math.min(p(t, 3.2, 3.8), 1 - p(t, 12.6, 13));
    k = io(p(t, 12.9, 13.35)); x = mix(x, 142, k); y = mix(y, 140, k); s = mix(s, 1.35, k);
    k = bounce(p(t, 13.55, 14.05)); y = mix(y, 213, k);
    var e = io(p(t, 15.9, 16.9));
    x = mix(x, LOGO_X + 128 * LOGO_K, e); y = mix(y, LOGO_Y + 99 * LOGO_K, e); s = mix(s, LOGO_K, e);
    tf(E.phone, x, y, s, r);
    E.bez.setAttribute('fill', NAVY);

    /* phone outline needs contrast on the light room: dark body, white once it sits on the navy disc */
    E.body.setAttribute('stroke', NAVY); E.body.setAttribute('stroke-width', mix(5, 0, e));

    /* hand */
    var h = io(p(t, 13.55, 14.2)), hy = y + h * 320, ho = t < 2.3 ? 0 : 1 - p(t, 14.1, 14.2);
    if (t > 13.55) hy = 140 + h * 360;
    tf(E.handB, x, hy, s, r); tf(E.handF, x, hy, s, r); op(E.handB, ho); op(E.handF, ho);

    /* idea lines */
    k = p(t, 3.15, 3.5); op(E.pop, Math.min(k, 1 - p(t, 4.1, 4.5))); tf(E.pop, x, y, mix(1.2, 1.55, back(k)));

    /* phone screen */
    op(E.scan, win(t, 8.3, 9.75)); E.line.setAttribute('transform', 'translate(0 ' + Math.sin((t - 8.3) * 5) * 20 + ')');
    op(E.start, Math.min(p(t, 9.8, 10.0), 1 - p(t, 10.45, 10.65)));
    about(E.start, 0, 0, t > 10.15 && t < 10.32 ? 0.84 : back(p(t, 9.8, 10.1)));
    op(E.bars, p(t, 10.6, 10.8));
    var talk = p(t, 14.05, 14.4) * (1 - e), rest = [20, 52, 32, 62, 24];
    for (var i = 0; i < 5; i++) {
      var live = 16 + 46 * Math.abs(Math.sin(t * (4.1 + i * 0.7) + i * 1.9) * Math.cos(t * 1.7 + i));
      var hgt = mix(mix(8, rest[i], e), live, talk);
      bars[i].setAttribute('height', hgt); bars[i].setAttribute('y', 6 - hgt / 2);
    }

    /* stand */
    k = p(t, 12.9, 13.5); op(E.stand, k > 0 ? 1 : 0);
    var sx = mix(142, LOGO_X + 128 * LOGO_K, e), sy = mix(213, LOGO_Y + 99 * LOGO_K, e);
    tf(E.stand, sx, mix(sy + 300, sy, back(k)), mix(1.35, LOGO_K, e));

    /* sound to PC */
    op(E.waves, Math.min(p(t, 14.1, 14.4), 1 - p(t, 15.6, 15.9)));
    for (i = 0; i < 3; i++) {
      var w = ((t * 1.1 + i / 3) % 1), wx = mix(238, 262, w), wr = 10 + i * 0 + w * 14;
      waves[i].setAttribute('d', 'M' + wx + ' ' + (190 - wr) + 'q' + wr * 0.55 + ' ' + wr + ' 0 ' + 2 * wr);
      waves[i].style.opacity = Math.sin(w * Math.PI);
    }

    /* ending */
    op(E.endbg, p(t, 15.8, 16.3));
    op(E.disc, e > 0 ? 1 : 0);
    E.disc.setAttribute('cx', x); E.disc.setAttribute('cy', y + 29 * s);
    E.disc.setAttribute('r', 126 * s * out(p(t, 15.95, 16.7)));
    k = out(p(t, 16.7, 17.3)); op(E.word, k);
    E.word.setAttribute('transform', 'translate(' + (LOGO_X - 30 * (1 - k)) + ' ' + LOGO_Y + ') scale(' + LOGO_K + ')');
    k = out(p(t, 17.1, 17.6)); op(E.tag, k); E.tag.setAttribute('transform', 'translate(0 ' + 14 * (1 - k) + ')');

    k = 1 - p(t, 18.5, 18.95);
    op(E.phone, t > 18.4 ? k : 1);
    if (t > 18.4) { [E.stand, E.disc, E.word, E.tag, E.endbg].forEach(function (n) { op(n, k); }); op(E.s6, 0); op(E.s1, 1 - k); E.slash.style.strokeDashoffset = 80; }

    bar.style.transform = 'scaleX(' + t / DURATION + ')';
    var c = CAPTIONS[0][1]; CAPTIONS.forEach(function (q) { if (t >= q[0]) c = q[1]; });
    if (cap.textContent !== c) cap.textContent = c;
  }

  var time = 0, last = null, playing = false, visible = true, frame = 0;
  function loop(now) {
    frame = 0;
    if (!playing || !visible) { last = null; return; }
    if (last !== null) time = (time + Math.min(now - last, 100) / 1000) % DURATION;
    last = now; draw(time); frame = requestAnimationFrame(loop);
  }
  function run() { if (playing && visible && !frame) { last = null; frame = requestAnimationFrame(loop); } }
  function setPlaying(v) { playing = v; btn.textContent = v ? 'Pause' : 'Play'; run(); }
  btn.addEventListener('click', function () { setPlaying(!playing); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { visible = en[en.length - 1].isIntersecting; run(); }).observe(root);
  }
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (calm) time = 15.2;
  draw(time); setPlaying(!calm);
  window.micarooStory = { seek: function (t) { setPlaying(false); time = t; draw(t); }, duration: DURATION };
})();
