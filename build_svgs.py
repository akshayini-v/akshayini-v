"""Builds the animated SVGs for the profile README, in a light and a dark version.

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
REDUCED = "@media (prefers-reduced-motion: reduce){*{animation:none!important}.rise{opacity:1;transform:none}.trace{stroke-dashoffset:0}}"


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
<circle class="end" cx="800" cy="150" r="4"/>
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
    period = 7  # seconds per loop
    boxes = []
    for i, (s, n) in enumerate(zip(steps, notes)):
        x = x0 + i * (w + gap)
        # Each box lights up while the packet sits on it, then goes quiet again.
        a = i / 6
        b = a + 0.12
        boxes.append(
            f'<g><rect x="{x}" y="{y}" width="{w}" height="48" rx="6" class="box"/>'
            f'<rect x="{x}" y="{y}" width="{w}" height="48" rx="6" class="hot">'
            f'<animate attributeName="opacity" dur="{period}s" repeatCount="indefinite" '
            f'keyTimes="0;{a:.3f};{a + 0.02:.3f};{b:.3f};{b + 0.04:.3f};1" values="0;0;1;1;0;0"/></rect>'
            f'<text class="step" x="{x + w / 2}" y="{y + 29}" text-anchor="middle">{s}</text>'
            f'<text class="note" x="{x + w / 2}" y="{y + 76}" text-anchor="middle">{n}</text></g>'
        )
    centers = [x0 + i * (w + gap) + w / 2 for i in range(5)]
    links = "".join(
        f'<line x1="{x0 + i * (w + gap) + w}" y1="{y + 24}" x2="{x0 + (i + 1) * (w + gap)}" y2="{y + 24}" class="link"/>'
        for i in range(4)
    )
    # Packet hops box to box, holds, then fades before the loop restarts.
    kt, vals = [], []
    for i, c in enumerate(centers):
        a = i / 6
        kt += [a, a + 0.1]
        vals += [c, c]
    kt.append(1)
    vals.append(centers[-1])
    keytimes = ";".join(f"{k:.3f}" for k in kt)
    values = ";".join(f"{v - 4:.1f}" for v in vals)
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="840" height="170" viewBox="0 0 840 170" role="img" aria-label="NetX transfer: a file is encrypted with AES-256-GCM, its key wrapped with RSA-OAEP, signed with Ed25519, and checked with SHA-256 by the receiver.">
<style>
.box{{fill:{t['fill']};stroke:{t['line']};stroke-width:1}}
.hot{{fill:none;stroke:{t['accent']};stroke-width:1.5;opacity:0}}
.step{{font:500 13px {MONO};fill:{t['ink']}}}
.note{{font:400 11px {MONO};fill:{t['muted']}}}
.link{{stroke:{t['line']};stroke-width:1}}
.pkt{{fill:{t['accent']}}}
{REDUCED}
</style>
{links}
{''.join(boxes)}
<rect class="pkt" y="{y - 14}" width="8" height="8" rx="1">
<animate attributeName="x" dur="{period}s" repeatCount="indefinite" calcMode="spline" keyTimes="{keytimes}" values="{values}"
 keySplines="{';'.join(['.2 .7 .2 1'] * (len(kt) - 1))}"/>
<animate attributeName="opacity" dur="{period}s" repeatCount="indefinite" keyTimes="0;.02;.9;.96;1" values="0;1;1;0;0"/>
</rect>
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


for name, t in THEMES.items():
    (OUT / f"header-{name}.svg").write_text(header(t), encoding="utf-8")
    (OUT / f"netx-{name}.svg").write_text(netx(t), encoding="utf-8")
    (OUT / f"sequencer-{name}.svg").write_text(sequencer(t), encoding="utf-8")
print("wrote", sorted(p.name for p in OUT.iterdir()))
