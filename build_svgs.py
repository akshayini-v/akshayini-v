"""Builds the animated SVGs for the profile README, in a light and a dark version.

Every animation is CSS keyframes, so GitHub plays them and
prefers-reduced-motion stops them. (SMIL <animate> tags are not stopped by
that media query, so they are not used.)

Run: python build_svgs.py   (writes into ./assets)
"""
from pathlib import Path

OUT = Path(__file__).parent / "assets"
OUT.mkdir(exist_ok=True)

THEMES = {
    "light": dict(ink="#1f2328", muted="#59636e", line="#d1d9e0", accent="#b4532a", fill="#f6f8fa"),
    "dark": dict(ink="#e6edf3", muted="#9198a1", line="#3d444d", accent="#e0875a", fill="#151b23"),
}

SANS = "-apple-system, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif"
MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
EASE = "cubic-bezier(.2,.7,.2,1)"

# Reduced motion: stop every animation and show each element's finished state.
REDUCED = (
    "@media (prefers-reduced-motion: reduce){"
    "*{animation:none!important}"
    ".rise,.show,.band,.flag,.lbl,.cap{opacity:1!important;transform:none!important}"
    ".trace,.curve{stroke-dashoffset:0!important}"
    "}"
)


def header(t):
    # One trace, three shapes: a glucose-like curve, packet bits, sequencer steps.
    d = (
        "M40 170 H120 "
        "C150 170 160 120 190 120 S230 160 260 150 S300 112 330 128 "  # glucotrack
        "H360 V140 H380 V118 H400 V140 H420 V118 H440 V140 H470 V128 H500 "  # netx
        "V150 H530 V110 H560 V150 H590 V130 H620 V150 H650 V110 H680 "  # sequencer
        "V150 H800"
    )
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="840" height="220" viewBox="0 0 840 220" role="img" aria-label="Akshayini. Student developer working on security, health data and networks.">
<style>
.name{{font:500 44px {SANS};fill:{t['ink']};letter-spacing:-.5px}}
.sub{{font:400 16px {SANS};fill:{t['muted']}}}
.lab{{font:400 11px {MONO};fill:{t['muted']}}}
.rise{{opacity:0;transform:translateY(8px);animation:rise .7s {EASE} forwards}}
.d1{{animation-delay:.12s}}.d2{{animation-delay:1.1s}}
.trace{{fill:none;stroke:{t['ink']};stroke-width:1.5;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:1;animation:draw 2.4s {EASE} .3s forwards}}
.end{{fill:{t['accent']};opacity:0;animation:rise .4s {EASE} 2.6s forwards}}
@keyframes rise{{to{{opacity:1;transform:none}}}}
@keyframes draw{{to{{stroke-dashoffset:0}}}}
{REDUCED}
</style>
<text class="name rise" x="40" y="62">Akshayini</text>
<text class="sub rise d1" x="40" y="92">Student developer. I build software around security, health data and networks.</text>
<path class="trace" pathLength="1" d="{d}"/>
<circle class="end show" cx="800" cy="150" r="4"/>
<g class="rise d2">
<text class="lab" x="225" y="200" text-anchor="middle">glucotrack</text>
<text class="lab" x="415" y="200" text-anchor="middle">netx</text>
<text class="lab" x="590" y="200" text-anchor="middle">sequencer</text>
</g>
</svg>
"""


def netx(t):
    steps = ["file", "AES-256-GCM", "RSA-OAEP", "Ed25519", "SHA-256 check"]
    notes = ["plaintext", "encrypt", "wrap key", "sign", "receiver"]
    w, gap, x0, y = 128, 40, 40, 60
    stride = w + gap
    cycle = 7.0  # seconds per loop
    # The packet sits on each box for 12% of the loop, then hops (20% per box).
    # Box i lights during its own 12% window, delayed by 20% of the loop per box.
    lit = "\n".join(
        f".h{i}{{animation:lit {cycle}s infinite;animation-delay:{0.2 * i * cycle:.1f}s}}" for i in range(5)
    )
    boxes = ""
    for i, (s, n) in enumerate(zip(steps, notes)):
        x = x0 + i * stride
        boxes += (
            f'<rect x="{x}" y="{y}" width="{w}" height="48" rx="6" class="box"/>'
            f'<rect x="{x}" y="{y}" width="{w}" height="48" rx="6" class="hot h{i}"/>'
            f'<text class="step" x="{x + w / 2}" y="{y + 29}" text-anchor="middle">{s}</text>'
            f'<text class="note" x="{x + w / 2}" y="{y + 76}" text-anchor="middle">{n}</text>'
        )
    links = "".join(
        f'<line x1="{x0 + i * stride + w}" y1="{y + 24}" x2="{x0 + (i + 1) * stride}" y2="{y + 24}" class="link"/>'
        for i in range(4)
    )
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="840" height="170" viewBox="0 0 840 170" role="img" aria-label="NetX transfer: a file is encrypted with AES-256-GCM, its key wrapped with RSA-OAEP, signed with Ed25519, and checked with SHA-256 by the receiver.">
<style>
.box{{fill:{t['fill']};stroke:{t['line']};stroke-width:1}}
.hot{{fill:none;stroke:{t['accent']};stroke-width:1.5;opacity:0}}
{lit}
@keyframes lit{{0%{{opacity:1}}12%{{opacity:1}}14%,100%{{opacity:0}}}}
.step{{font:500 13px {MONO};fill:{t['ink']}}}
.note{{font:400 11px {MONO};fill:{t['muted']}}}
.link{{stroke:{t['line']};stroke-width:1}}
.pkt{{fill:{t['accent']};animation:hop {cycle}s infinite}}
@keyframes hop{{0%,12%{{transform:translateX(0)}}20%,32%{{transform:translateX({stride}px)}}40%,52%{{transform:translateX({2 * stride}px)}}60%,72%{{transform:translateX({3 * stride}px)}}80%,92%{{transform:translateX({4 * stride}px);opacity:1}}100%{{transform:translateX({4 * stride}px);opacity:0}}}}
{REDUCED}
</style>
{links}
{boxes}
<rect class="pkt" x="{x0 + w / 2 - 4}" y="{y - 14}" width="8" height="8" rx="1"/>
</svg>
"""


def sequencer(t):
    # A fixed 16-step pattern, 4 voices. The playhead sweeps at 120 BPM (16ths).
    pattern = [
        "x...x...x...x...",
        "....x.......x...",
        "..x...x...x..x.x",
        "x......x..x.....",
    ]
    cell, gap, x0, y0 = 40, 8, 40, 20
    cells = []
    for r, row in enumerate(pattern):
        for c, ch in enumerate(row):
            x, y = x0 + c * (cell + gap), y0 + r * (22 + 6)
            cls = "on" if ch == "x" else "off"
            cells.append(f'<rect x="{x}" y="{y}" width="{cell}" height="22" rx="3" class="{cls}"/>')
    span = 16 * (cell + gap)
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="840" height="160" viewBox="0 0 840 160" role="img" aria-label="A 16-step sequencer pattern with a playhead sweeping across it.">
<style>
.on{{fill:{t['ink']}}}
.off{{fill:{t['fill']};stroke:{t['line']};stroke-width:1}}
.head{{fill:none;stroke:{t['accent']};stroke-width:1.5;animation:sweep 2s steps(16) infinite}}
.lab{{font:400 11px {MONO};fill:{t['muted']}}}
@keyframes sweep{{from{{transform:translateX(0)}}to{{transform:translateX({span}px)}}}}
{REDUCED}
</style>
{''.join(cells)}
<rect class="head" x="{x0 - 3}" y="{y0 - 4}" width="{cell + 6}" height="{4 * 28 + 2}" rx="5"/>
<text class="lab" x="40" y="{y0 + 4 * 28 + 18}">16 steps · 120 bpm · sine and square voices</text>
</svg>
"""


def glucotrack(t):
    # A reading curve over time. One reading climbs above the target band,
    # gets flagged once, and the label names it. Drawn once, then still.
    line = (
        "M40 132 C90 130 120 110 160 112 S230 146 270 140 "
        "S330 84 370 96 S430 150 470 146 S540 104 580 110 S650 78 690 88 S760 120 800 116"
    )
    px, py = 345, 90  # on the curve, at the peak above the band
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="840" height="200" viewBox="0 0 840 200" role="img" aria-label="A glucose-style reading curve over time. The target range is a band, and one reading rises above it.">
<style>
.band{{fill:{t['fill']};stroke:{t['line']};stroke-width:1;opacity:0;animation:fade .8s {EASE} .1s forwards}}
.curve{{fill:none;stroke:{t['ink']};stroke-width:1.5;stroke-linejoin:round;stroke-linecap:round;stroke-dasharray:1;stroke-dashoffset:1;animation:draw 2.4s {EASE} .3s forwards}}
.flag{{fill:{t['accent']};opacity:0;animation:fade .4s {EASE} 2.7s forwards}}
.ring{{fill:none;stroke:{t['accent']};stroke-width:1.5;opacity:0;transform-box:fill-box;transform-origin:center;animation:ring 1.2s ease-out 2.7s forwards}}
.lbl{{font:400 11px {MONO};fill:{t['muted']};opacity:0;animation:fade .5s {EASE} 2.9s forwards}}
.hot{{fill:{t['accent']}}}
.cap{{font:400 11px {MONO};fill:{t['muted']};opacity:0;animation:fade .6s {EASE} 1.2s forwards}}
@keyframes fade{{to{{opacity:1}}}}
@keyframes draw{{to{{stroke-dashoffset:0}}}}
@keyframes ring{{0%{{opacity:.8;transform:scale(1)}}100%{{opacity:0;transform:scale(3.5)}}}}
{REDUCED}
</style>
<rect class="band" x="40" y="96" width="760" height="44" rx="4"/>
<text class="lbl" x="52" y="88">target range</text>
<path class="curve" pathLength="1" d="{line}"/>
<circle class="ring" cx="{px}" cy="{py}" r="4"/>
<circle class="flag" cx="{px}" cy="{py}" r="4"/>
<text class="lbl hot" x="{px}" y="70" text-anchor="middle">above range</text>
<text class="cap" x="40" y="186">readings over time</text>
</svg>
"""


def campus(t):
    # Camera view. Two people walk, one of them enters the restricted zone,
    # the zone tints and the entry is logged. A third person stands still.
    cycle = 10  # seconds per loop
    figure = (
        '<circle cx="0" cy="118" r="6" class="figure"/>'
        '<rect x="-8" y="124" width="16" height="24" rx="6" class="figure"/>'
    )
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="840" height="200" viewBox="0 0 840 200" role="img" aria-label="A camera view of a campus space. A person walks into a restricted zone and the entry is logged.">
<style>
.frame{{fill:{t['fill']};stroke:{t['line']};stroke-width:1}}
.figure{{fill:{t['ink']}}}
.zone{{fill:{t['accent']};fill-opacity:0;stroke:{t['accent']};stroke-width:1.2;stroke-dasharray:4 4;animation:zone {cycle}s infinite}}
.lbl{{font:400 11px {MONO};fill:{t['muted']}}}
.trig{{font:400 11px {MONO};fill:{t['accent']};opacity:0;animation:logged {cycle}s infinite}}
.walk-a{{animation:walkA {cycle}s infinite}}
.walk-b{{animation:walkB {cycle}s infinite}}
@keyframes zone{{0%,55%{{fill-opacity:0}}65%,90%{{fill-opacity:.12}}100%{{fill-opacity:0}}}}
@keyframes logged{{0%,60%{{opacity:0}}66%,90%{{opacity:1}}100%{{opacity:0}}}}
@keyframes walkA{{0%{{transform:translateX(0);opacity:0}}5%{{opacity:1}}50%{{transform:translateX(-200px);opacity:1}}100%{{transform:translateX(-200px);opacity:0}}}}
@keyframes walkB{{0%{{transform:translateX(0);opacity:0}}5%{{opacity:1}}55%{{transform:translateX(560px);opacity:1}}100%{{transform:translateX(560px);opacity:0}}}}
{REDUCED}
</style>
<rect class="frame" x="40" y="30" width="760" height="130" rx="6"/>
<text class="lbl" x="52" y="50">camera view</text>
<rect class="zone" x="600" y="56" width="170" height="94" rx="4"/>
<text class="lbl" x="612" y="74">restricted</text>
<text class="trig" x="612" y="92">entry logged</text>
<g transform="translate(500 0)"><g class="walk-a">{figure}</g></g>
<g transform="translate(60 0)"><g class="walk-b">{figure}</g></g>
<g transform="translate(180 0)">{figure}</g>
<text class="lbl" x="40" y="186">restricted zone, entries logged</text>
</svg>
"""


for name, t in THEMES.items():
    (OUT / f"header-{name}.svg").write_text(header(t), encoding="utf-8")
    (OUT / f"netx-{name}.svg").write_text(netx(t), encoding="utf-8")
    (OUT / f"sequencer-{name}.svg").write_text(sequencer(t), encoding="utf-8")
    (OUT / f"glucotrack-{name}.svg").write_text(glucotrack(t), encoding="utf-8")
    (OUT / f"campus-{name}.svg").write_text(campus(t), encoding="utf-8")
print("wrote", sorted(p.name for p in OUT.iterdir()))
