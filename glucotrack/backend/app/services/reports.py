"""PDF screening report (ReportLab)."""
from __future__ import annotations

import io
from datetime import datetime, timezone

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import (KeepTogether, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle)

from ..ml.predictor import FIELDS, ORDER, explain

TEAL = colors.HexColor("#0f766e")
INK = colors.HexColor("#0f172a")
MUTED = colors.HexColor("#475569")
LINE = colors.HexColor("#cbd5e1")
SOFT = colors.HexColor("#f1f5f9")
BAND_COLORS = {"Low": colors.HexColor("#15803d"), "Moderate": colors.HexColor("#b45309"),
               "High": colors.HexColor("#b91c1c")}

DISCLAIMER = ("This report is produced by a screening model and is not a medical diagnosis. The model is a logistic "
              "regression trained on the public Pima Indians Diabetes dataset (768 female patients of Pima heritage, "
              "aged 21 and over) and has not been clinically validated for other populations. A diagnosis of diabetes "
              "requires laboratory tests (for example HbA1c, fasting plasma glucose or an oral glucose tolerance test) "
              "interpreted by a qualified clinician. Do not start, stop or change treatment based on this report alone.")


def _fmt_date(iso: str) -> str:
    return datetime.strptime(iso, "%Y-%m-%dT%H:%M:%SZ").strftime("%d %b %Y, %H:%M UTC")


# The built-in PDF fonts cannot draw "µ" or "²", so units use plain ASCII forms in the report.
PDF_UNITS = {"µU/mL": "uU/mL", "kg/m²": "kg/m2"}


def _unit(u: str) -> str:
    return PDF_UNITS.get(u, u)


def _num(v: float) -> str:
    return f"{v:g}" if abs(v) >= 1 else f"{v:.3g}"


def build_report(hospital: dict, patient: dict, a: dict, previous: dict | None, visit_no: int,
                 total_visits: int, generated_by: str) -> bytes:
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm,
                            bottomMargin=18 * mm, title=f"GlucoTrack screening report {patient['reference_id']}",
                            author="GlucoTrack", subject="Diabetes risk screening report")
    ss = getSampleStyleSheet()
    body = ParagraphStyle("b", parent=ss["Normal"], fontName="Helvetica", fontSize=9.5, leading=13.5, textColor=INK)
    small = ParagraphStyle("s", parent=body, fontSize=8.3, leading=11.5, textColor=MUTED)
    h2 = ParagraphStyle("h2", parent=body, fontName="Helvetica-Bold", fontSize=11.5, leading=15, spaceBefore=10,
                        spaceAfter=5, textColor=INK)
    cell = ParagraphStyle("c", parent=body, fontSize=9, leading=12, alignment=TA_LEFT)
    cellb = ParagraphStyle("cb", parent=cell, fontName="Helvetica-Bold")

    story = []
    # header band
    head = Table([[Paragraph('<font size=17 color="#0f766e"><b>GlucoTrack</b></font><br/>'
                             '<font size=8.5 color="#475569">Diabetes risk screening report</font>', body),
                   Paragraph(f'<para align=right><b>{hospital["name"]}</b><br/>'
                             f'<font size=8.5 color="#475569">{hospital.get("city") or ""}</font></para>', body)]],
                 colWidths=[95 * mm, 79 * mm])
    head.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("LINEBELOW", (0, 0), (-1, 0), 1.2, TEAL),
                              ("BOTTOMPADDING", (0, 0), (-1, -1), 8)]))
    story += [head, Spacer(1, 8)]

    meta = [["Patient reference ID", patient["reference_id"], "Assessment date", _fmt_date(a["assessed_at"])],
            ["Visit", f"{visit_no} of {total_visits}", "Report ID", f"GT-A{a['id']:06d}"],
            ["Recorded by", a.get("created_by_name") or "-", "Model version", a["model_version"]]]
    mt = Table([[Paragraph(f"<font color='#475569'>{r[0]}</font>", cell), Paragraph(f"<b>{r[1]}</b>", cell),
                 Paragraph(f"<font color='#475569'>{r[2]}</font>", cell), Paragraph(f"<b>{r[3]}</b>", cell)] for r in meta],
               colWidths=[36 * mm, 51 * mm, 32 * mm, 55 * mm])
    mt.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), SOFT), ("BOX", (0, 0), (-1, -1), 0.5, LINE),
                            ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4)]))
    story += [mt]

    # result
    pct = round(a["probability"] * 100)
    bc = BAND_COLORS.get(a["risk_band"], INK)
    res = Table([[Paragraph(f'<font size=26 color="{bc.hexval().replace("0x", "#")}"><b>{pct}%</b></font>', body),
                  Paragraph(f'<b>Estimated diabetes risk: <font color="{bc.hexval().replace("0x", "#")}">'
                            f'{a["risk_band"]}</font></b><br/>'
                            f'{_ascii_units(explain(a["probability"], a["risk_band"], a["contributions"]))}', body)]],
                colWidths=[30 * mm, 144 * mm])
    res.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("BOX", (0, 0), (-1, -1), 0.8, bc),
                             ("LEFTPADDING", (0, 0), (-1, -1), 8), ("TOPPADDING", (0, 0), (-1, -1), 8),
                             ("BOTTOMPADDING", (0, 0), (-1, -1), 8)]))
    story += [Paragraph("Screening result", h2), res]
    story.append(Paragraph("Risk bands used by this model: Low below 30%, Moderate 30% to 49%, High 50% and above. "
                           "The percentage is the model's estimated probability, not a measured value.", small))
    if a.get("federated_probability") is not None:
        story.append(Paragraph(f"Cross-check: the federated model from the research project (FedAvg + differential "
                               f"privacy) gives {round(a['federated_probability'] * 100)}% for the same values.", small))

    # inputs + comparison
    story.append(Paragraph("Screening factors" + (" and comparison with the previous visit" if previous else ""), h2))
    contrib = {c["field"]: c for c in a["contributions"]}
    hdr = ["Factor", "Unit", "This visit"] + (["Previous", "Change"] if previous else []) + ["Effect on estimate"]
    data = [[Paragraph(f"<b>{h}</b>", cell) for h in hdr]]
    for k in ORDER:
        label, unit = FIELDS[k][1], _unit(FIELDS[k][2])
        v = a["factors"][k]
        c = contrib[k]
        eff = {"raises": "raises", "lowers": "lowers", "neutral": "little effect"}[c["direction"]]
        rowv = [Paragraph(label, cell), Paragraph(unit, cell), Paragraph(f"<b>{_num(v)}</b>", cell)]
        if previous:
            pv = previous["factors"][k]
            d = v - pv
            rowv += [Paragraph(_num(pv), cell), Paragraph(("+" if d > 0 else "") + (_num(d) if d else "0"), cell)]
        rowv.append(Paragraph(eff, cell))
        data.append(rowv)
    if previous:
        d = (a["probability"] - previous["probability"]) * 100
        data.append([Paragraph("<b>Risk estimate</b>", cellb), Paragraph("%", cell), Paragraph(f"<b>{pct}</b>", cellb),
                     Paragraph(f"{round(previous['probability'] * 100)}", cell),
                     Paragraph(f"{d:+.0f} points", cellb), Paragraph(previous["risk_band"] + " &rarr; " + a["risk_band"], cell)])
    widths = [52 * mm, 18 * mm, 24 * mm] + ([22 * mm, 24 * mm] if previous else []) + [34 * mm]
    if not previous:
        widths = [70 * mm, 24 * mm, 34 * mm, 46 * mm]
    t = Table(data, colWidths=widths, repeatRows=1)
    style = [("LINEBELOW", (0, 0), (-1, 0), 0.8, TEAL), ("LINEBELOW", (0, 1), (-1, -1), 0.3, LINE),
             ("TOPPADDING", (0, 0), (-1, -1), 3.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5),
             ("VALIGN", (0, 0), (-1, -1), "MIDDLE")]
    if previous:
        style.append(("BACKGROUND", (0, -1), (-1, -1), SOFT))
    t.setStyle(TableStyle(style))
    story.append(t)
    if previous:
        story.append(Spacer(1, 3))
        story.append(Paragraph(f"Previous visit: {_fmt_date(previous['assessed_at'])}.", small))
    else:
        story.append(Spacer(1, 3))
        story.append(Paragraph("This is the first screening on record for this patient, so there is no comparison.", small))

    if a.get("warnings"):
        story.append(Paragraph("Reliability notes", h2))
        for w in a["warnings"]:
            story.append(Paragraph("&bull; " + w.replace("µ", "u").replace("²", "2"), body))
    if a.get("notes"):
        story.append(Paragraph("Clinical notes", h2))
        story.append(Paragraph(a["notes"].replace("<", "&lt;"), body))

    disc = Table([[Paragraph("<b>Medical disclaimer.</b> " + DISCLAIMER, small)]], colWidths=[174 * mm])
    disc.setStyle(TableStyle([("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor("#d97706")),
                              ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#fffbeb")),
                              ("LEFTPADDING", (0, 0), (-1, -1), 8), ("TOPPADDING", (0, 0), (-1, -1), 7),
                              ("BOTTOMPADDING", (0, 0), (-1, -1), 7)]))
    story += [Spacer(1, 12), KeepTogether([disc])]

    gen = datetime.now(timezone.utc).strftime("%d %b %Y, %H:%M UTC")

    def footer(canvas, _doc):
        canvas.saveState()
        canvas.setFont("Helvetica", 7.5)
        canvas.setFillColor(MUTED)
        canvas.drawString(18 * mm, 10 * mm, f"Generated {gen} by {generated_by} | Pseudonymous record: no names or "
                                            f"identifiers are stored | Confidential")
        canvas.drawRightString(A4[0] - 18 * mm, 10 * mm, f"Page {_doc.page}")
        canvas.restoreState()

    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    return buf.getvalue()


def _ascii_units(text: str) -> str:
    return text.replace("µU/mL", "uU/mL").replace("kg/m²", "kg/m2")
