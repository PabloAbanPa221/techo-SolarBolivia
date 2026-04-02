from __future__ import annotations

"""PDF generator for TechoSolar Bolivia quotes.

Diseño:
- PDF de 2 páginas A4
- Página 1: resumen ejecutivo + entrada + métricas principales + techo
- Página 2: indicadores técnicos/económicos + impacto ambiental + recomendación
- Sin dependencias pesadas (solo ReportLab canvas)
"""

from io import BytesIO
from typing import Optional, Dict, Any

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import cm
from reportlab.lib import colors
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas


BRAND = {
    "primary": colors.HexColor("#0F172A"),   # slate-900
    "accent": colors.HexColor("#F59E0B"),    # amber-500
    "muted": colors.HexColor("#64748B"),     # slate-500
    "bg": colors.HexColor("#F8FAFC"),        # slate-50
    "card": colors.white,
    "border": colors.HexColor("#E2E8F0"),    # slate-200
    "success": colors.HexColor("#059669"),   # emerald-600
    "info": colors.HexColor("#0EA5E9"),      # sky-500
}


def _money(x: Optional[float]) -> str:
    if x is None:
        return "–"
    try:
        return f"{x:,.2f} Bs"
    except Exception:
        return str(x)


def _num(x: Optional[float], nd: int = 2) -> str:
    if x is None:
        return "–"
    try:
        return f"{x:.{nd}f}"
    except Exception:
        return str(x)

def _draw_multiline(
    c: canvas.Canvas,
    text: str,
    x: float,
    y: float,
    max_width: float,
    line_height: float = 12,
    font_name: str = "Helvetica",
    font_size: int = 10,
    color=colors.black,
    max_lines: int = 4,
) -> float:
    """
    Dibuja texto multilínea con corte simple por palabras.
    Retorna la Y final usada.
    """
    if not text:
        return y

    c.saveState()
    c.setFont(font_name, font_size)
    c.setFillColor(color)

    words = str(text).split()
    lines: list[str] = []
    current = ""

    for word in words:
        trial = f"{current} {word}".strip()
        if c.stringWidth(trial, font_name, font_size) <= max_width:
            current = trial
        else:
            if current:
                lines.append(current)
            current = word
            if len(lines) >= max_lines:
                break

    if current and len(lines) < max_lines:
        lines.append(current)

    yy = y
    for line in lines:
        c.drawString(x, yy, line)
        yy -= line_height

    c.restoreState()
    return yy

def _text(x: Any) -> str:
    if x is None:
        return "–"
    s = str(x).strip()
    return s if s else "–"


def _draw_solar_icon(c: canvas.Canvas, x: float, y: float, r: float) -> None:
    c.saveState()
    c.setFillColor(BRAND["accent"])
    c.setStrokeColor(BRAND["accent"])
    c.circle(x, y, r, stroke=0, fill=1)
    c.setLineWidth(1.5)
    for dx, dy in [
        (-1, 0), (1, 0), (0, -1), (0, 1),
        (-0.7, -0.7), (0.7, 0.7), (-0.7, 0.7), (0.7, -0.7)
    ]:
        c.line(x + dx * (r + 2), y + dy * (r + 2), x + dx * (r + 8), y + dy * (r + 8))
    c.restoreState()


def _header(c: canvas.Canvas, w: float, h: float, title: str, subtitle: str, qid: str, created: str) -> None:
    header_h = 3.2 * cm
    c.setFillColor(BRAND["primary"])
    c.rect(0, h - header_h, w, header_h, stroke=0, fill=1)

    _draw_solar_icon(c, 2.0 * cm, h - 1.6 * cm, 0.35 * cm)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(3.0 * cm, h - 1.25 * cm, title)

    c.setFont("Helvetica", 10)
    c.setFillColor(colors.Color(1, 1, 1, alpha=0.85))
    c.drawString(3.0 * cm, h - 1.95 * cm, subtitle)

    c.setFillColor(colors.white)
    c.setFont("Helvetica", 9)
    c.drawRightString(w - 2.0 * cm, h - 1.05 * cm, f"ID: {qid}")
    c.setFillColor(colors.Color(1, 1, 1, alpha=0.85))
    c.drawRightString(w - 2.0 * cm, h - 1.65 * cm, f"Fecha: {created}")


def _footer(c: canvas.Canvas, w: float) -> None:
    c.setFillColor(BRAND["muted"])
    c.setFont("Helvetica", 8)
    c.drawString(
        2.0 * cm,
        1.15 * cm,
        "Nota: Cotización referencial. Valores sujetos a visita técnica, sombras, estructura, equipos y normativa vigente."
    )
    c.drawRightString(w - 2.0 * cm, 1.15 * cm, "TechoSolar Bolivia")


def _card(
    c: canvas.Canvas,
    x: float,
    y: float,
    w: float,
    h: float,
    title: str,
    value: str,
    subtitle: Optional[str] = None,
    value_font: int = 16,
) -> None:
    c.saveState()
    c.setFillColor(BRAND["card"])
    c.setStrokeColor(BRAND["border"])
    c.roundRect(x, y, w, h, 14, stroke=1, fill=1)

    c.setFillColor(BRAND["muted"])
    c.setFont("Helvetica", 9)
    c.drawString(x + 0.6 * cm, y + h - 0.65 * cm, title)

    c.setFillColor(BRAND["primary"])
    c.setFont("Helvetica-Bold", value_font)
    c.drawString(x + 0.6 * cm, y + h - 1.55 * cm, value)

    if subtitle:
        c.setFillColor(BRAND["muted"])
        c.setFont("Helvetica", 8.5)
        c.drawString(x + 0.6 * cm, y + 0.50 * cm, subtitle)

    c.restoreState()


def _section_title(c: canvas.Canvas, x: float, y: float, text: str) -> None:
    c.setFillColor(BRAND["primary"])
    c.setFont("Helvetica-Bold", 11)
    c.drawString(x, y, text)


def _boxed_area(c: canvas.Canvas, x: float, y: float, w: float, h: float, radius: float = 16) -> None:
    c.setFillColor(BRAND["card"])
    c.setStrokeColor(BRAND["border"])
    c.roundRect(x, y, w, h, radius, stroke=1, fill=1)


def _draw_label_value(
    c: canvas.Canvas,
    x: float,
    y: float,
    label: str,
    value: str,
    value_x_offset: float = 4.5 * cm,
) -> None:
    c.setFillColor(BRAND["muted"])
    c.setFont("Helvetica", 10)
    c.drawString(x, y, label)
    c.setFillColor(BRAND["primary"])
    c.setFont("Helvetica-Bold", 10)
    c.drawString(x + value_x_offset, y, value)


def _safe_results_get(results: Optional[Dict[str, Any]], key: str) -> Any:
    if not results:
        return None
    return results.get(key)


def build_quote_pdf(
    *,
    quote: Dict[str, Any],
    results: Optional[Dict[str, Any]] = None,
    roof_png: Optional[bytes] = None,
) -> bytes:
    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    w, h = A4

    # =====================
    # PÁGINA 1
    # =====================
    c.setFillColor(BRAND["bg"])
    c.rect(0, 0, w, h, stroke=0, fill=1)

    # Watermark
    c.saveState()
    c.translate(w / 2, h / 2)
    c.rotate(28)
    c.setFillColor(colors.Color(15 / 255, 23 / 255, 42 / 255, alpha=0.06))
    c.setFont("Helvetica-Bold", 44)
    c.drawCentredString(0, 0, "TechoSolar Bolivia")
    c.setFont("Helvetica", 14)
    c.drawCentredString(0, -20, "Cotización referencial")
    c.restoreState()

    # Header
    header_h = 3.2 * cm
    c.setFillColor(BRAND["primary"])
    c.rect(0, h - header_h, w, header_h, stroke=0, fill=1)

    _draw_solar_icon(c, 2.0 * cm, h - 1.6 * cm, 0.35 * cm)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(3.0 * cm, h - 1.25 * cm, "TechoSolar Bolivia")
    c.setFont("Helvetica", 10)
    c.setFillColor(colors.Color(1, 1, 1, alpha=0.85))
    c.drawString(3.0 * cm, h - 1.95 * cm, "Cotización ejecutiva · Energía solar fotovoltaica")

    qid = str(quote.get("id", ""))
    created = str(quote.get("created_at", ""))[:19].replace("T", " ")
    c.setFillColor(colors.white)
    c.setFont("Helvetica", 9)
    c.drawRightString(w - 2.0 * cm, h - 1.05 * cm, f"ID: {qid}")
    c.setFillColor(colors.Color(1, 1, 1, alpha=0.85))
    c.drawRightString(w - 2.0 * cm, h - 1.65 * cm, f"Fecha: {created}")

    margin_x = 2.0 * cm
    content_w = w - 2 * margin_x
    y_top = h - header_h - 1.2 * cm
    gap = 0.65 * cm

    img_w = 6.2 * cm
    img_h = 6.2 * cm
    img_x = w - margin_x - img_w
    img_y = y_top - img_h

    if roof_png:
        try:
            c.setFillColor(colors.white)
            c.setStrokeColor(BRAND["border"])
            c.roundRect(img_x, img_y, img_w, img_h, 14, stroke=1, fill=1)
            img = ImageReader(BytesIO(roof_png))
            c.drawImage(
                img,
                img_x + 0.35 * cm,
                img_y + 0.35 * cm,
                img_w - 0.7 * cm,
                img_h - 0.7 * cm,
                preserveAspectRatio=True,
                mask="auto",
            )
            c.setFillColor(BRAND["muted"])
            c.setFont("Helvetica", 8)
            c.drawString(img_x + 0.45 * cm, img_y + 0.25 * cm, "Vista del techo (referencial)")
        except Exception:
            roof_png = None

    left_w = content_w
    if roof_png:
        left_w = content_w - (img_w + 1.0 * cm)

    x0 = margin_x
    y_cursor = y_top

    # Solicitante
    applicant_h = 3.25 * cm
    c.setFillColor(BRAND["card"])
    c.setStrokeColor(BRAND["border"])
    c.roundRect(x0, y_cursor - applicant_h, left_w, applicant_h, 14, stroke=1, fill=1)
    c.setFillColor(BRAND["primary"])
    c.setFont("Helvetica-Bold", 11)
    c.drawString(x0 + 0.7 * cm, y_cursor - 0.85 * cm, "Datos del solicitante")
    c.setFont("Helvetica", 10)
    c.setFillColor(BRAND["muted"])
    c.drawString(x0 + 0.7 * cm, y_cursor - 1.55 * cm, f"Nombre: {quote.get('lead_name') or '–'}")
    c.drawString(x0 + 0.7 * cm, y_cursor - 2.15 * cm, f"Teléfono: {quote.get('lead_phone') or '–'}")
    c.drawString(x0 + 0.7 * cm, y_cursor - 2.75 * cm, f"Ciudad: {quote.get('lead_city') or '–'}")
    y_cursor -= applicant_h + gap

    # Entrada
    bill_bs = quote.get("bill_bs_month")
    cons_kwh = quote.get("consumption_kwh_month")
    hsp_used = quote.get("hsp_annual_used")
    if hsp_used is None and results:
        hsp_used = results.get("hsp_annual_used")

    c.setFillColor(BRAND["primary"])
    c.setFont("Helvetica-Bold", 11)
    c.drawString(x0, y_cursor, "Entrada")

    c.setFont("Helvetica", 10)
    c.setFillColor(BRAND["muted"])
    y_cursor -= 0.65 * cm

    c.drawString(x0, y_cursor, "Área techo:")
    c.setFillColor(BRAND["primary"])
    c.setFont("Helvetica-Bold", 10)
    c.drawString(x0 + 4.2 * cm, y_cursor, f"{_num(quote.get('area_m2'), 2)} m²")

    c.setFillColor(BRAND["muted"])
    c.setFont("Helvetica", 10)
    c.drawString(x0 + 8.7 * cm, y_cursor, "Paquete:")
    c.setFillColor(BRAND["primary"])
    c.setFont("Helvetica-Bold", 10)
    c.drawString(x0 + 12.0 * cm, y_cursor, f"{quote.get('tier') or '–'}")

    y_cursor -= 0.6 * cm

    c.setFillColor(BRAND["muted"])
    c.setFont("Helvetica", 10)
    c.drawString(x0, y_cursor, "Monto mensual:")
    c.setFillColor(BRAND["primary"])
    c.setFont("Helvetica-Bold", 10)
    c.drawString(x0 + 4.2 * cm, y_cursor, f"{_money(bill_bs) if bill_bs is not None else '–'}")

    c.setFillColor(BRAND["muted"])
    c.setFont("Helvetica", 10)
    c.drawString(x0 + 8.7 * cm, y_cursor, "Consumo mensual:")
    c.setFillColor(BRAND["primary"])
    c.setFont("Helvetica-Bold", 10)
    c.drawString(x0 + 12.0 * cm, y_cursor, f"{_num(cons_kwh, 2)} kWh" if cons_kwh is not None else "–")

    y_cursor -= 0.6 * cm

    c.setFillColor(BRAND["muted"])
    c.setFont("Helvetica", 10)
    c.drawString(x0, y_cursor, "Cobertura:")
    c.setFillColor(BRAND["primary"])
    c.setFont("Helvetica-Bold", 10)
    c.drawString(x0 + 4.2 * cm, y_cursor, f"{_num((quote.get('coverage_fraction') or 1.0) * 100, 0)}%")

    c.setFillColor(BRAND["muted"])
    c.setFont("Helvetica", 10)
    c.drawString(x0 + 8.7 * cm, y_cursor, "Categoría:")
    c.setFillColor(BRAND["primary"])
    c.setFont("Helvetica-Bold", 10)
    c.drawString(x0 + 12.0 * cm, y_cursor, f"{quote.get('category') or '–'}")

    y_cursor -= 0.6 * cm

    c.setFillColor(BRAND["muted"])
    c.setFont("Helvetica", 10)
    c.drawString(x0, y_cursor, "HSP anual usado:")
    c.setFillColor(BRAND["primary"])
    c.setFont("Helvetica-Bold", 10)
    c.drawString(x0 + 4.2 * cm, y_cursor, f"{_num(hsp_used, 2)} h/año" if hsp_used is not None else "–")

    y_cursor -= 1.0 * cm

    # Cards
    card_h = 2.35 * cm
    card_w = (content_w - gap) / 2
    left_x = margin_x
    right_x = margin_x + card_w + gap
    y_cards = y_cursor - card_h

    if results:
        _card(c, left_x, y_cards, card_w, card_h, "Potencia recomendada", f"{_num(results.get('kwp'), 3)} kWp", "Dimensionado por consumo real")
        _card(c, right_x, y_cards, card_w, card_h, "Energía anual", f"{_num(results.get('annual_kwh'), 0)} kWh", "Producción fotovoltaica estimada")

        y_cards2 = y_cards - (card_h + 0.60 * cm)
        _card(c, left_x, y_cards2, card_w, card_h, "Ahorro anual", _money(results.get("savings_bs_year")), "Según tarifa aplicada")
        _card(c, right_x, y_cards2, card_w, card_h, "Inversión estimada", _money(results.get("estimated_cost_bs")), "Costo referencial del sistema")

        y_exec = y_cards2 - (card_h + 1.2 * cm)
        exec_h = 2.2 * cm
        c.setFillColor(colors.white)
        c.setStrokeColor(BRAND["border"])
        c.roundRect(margin_x, y_exec - exec_h, w - 2 * margin_x, exec_h, 16, stroke=1, fill=1)

        c.setFillColor(colors.HexColor("#0F766E"))
        c.setFont("Helvetica-Bold", 11)
        c.drawString(margin_x + 0.7 * cm, y_exec - 0.75 * cm, "Resumen ejecutivo")

        c.setFillColor(BRAND["primary"])
        c.setFont("Helvetica-Bold", 15)
        c.drawString(
            margin_x + 0.7 * cm,
            y_exec - 1.45 * cm,
            f"Sistema sugerido para cubrir aproximadamente {_num((quote.get('coverage_fraction') or 1.0) * 100, 0)}% de tu demanda."
        )

        c.setFillColor(BRAND["muted"])
        c.setFont("Helvetica", 9)
        c.drawString(
            margin_x + 0.7 * cm,
            y_exec - 1.95 * cm,
            "Los resultados son referenciales y deben validarse con visita técnica, estructura y condiciones reales de instalación.",
        )

    else:
        c.setFillColor(BRAND["primary"])
        c.setFont("Helvetica-Bold", 12)
        c.drawString(margin_x, y_cards, "Resultados")
        c.setFillColor(BRAND["muted"])
        c.setFont("Helvetica", 10)
        c.drawString(margin_x, y_cards - 0.8 * cm, "No hay resultados asociados a esta cotización.")

    c.showPage()

    # =====================
    # PÁGINA 2
    # =====================
    c.setFillColor(BRAND["bg"])
    c.rect(0, 0, w, h, stroke=0, fill=1)

    c.setFillColor(BRAND["primary"])
    c.rect(0, h - header_h, w, header_h, stroke=0, fill=1)

    _draw_solar_icon(c, 2.0 * cm, h - 1.6 * cm, 0.35 * cm)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(3.0 * cm, h - 1.25 * cm, "TechoSolar Bolivia")
    c.setFont("Helvetica", 10)
    c.setFillColor(colors.Color(1, 1, 1, alpha=0.85))
    c.drawString(3.0 * cm, h - 1.95 * cm, "Indicadores técnicos, económicos y ambientales")

    c.setFillColor(colors.white)
    c.setFont("Helvetica", 9)
    c.drawRightString(w - 2.0 * cm, h - 1.05 * cm, f"ID: {qid}")
    c.setFillColor(colors.Color(1, 1, 1, alpha=0.85))
    c.drawRightString(w - 2.0 * cm, h - 1.65 * cm, f"Fecha: {created}")

    y2 = h - header_h - 1.2 * cm

    if results:
        # Indicadores técnicos/económicos
        c.setFillColor(BRAND["primary"])
        c.setFont("Helvetica-Bold", 12)
        c.drawString(margin_x, y2, "Indicadores técnicos y económicos")

        box_h = 5.0 * cm
        y2 -= 0.6 * cm
        c.setFillColor(colors.white)
        c.setStrokeColor(BRAND["border"])
        c.roundRect(margin_x, y2 - box_h, content_w, box_h, 16, stroke=1, fill=1)

        c.setFont("Helvetica", 10)
        c.setFillColor(BRAND["muted"])

        roi = _num(results.get("roi_years"), 2)
        tir = _num(results.get("tir_pct"), 2)
        van = _money(results.get("van_bs"))
        lcoe = _num(results.get("lcoe_bs_kwh"), 4)
        tf = _num(results.get("tariff_bs_kwh"), 3)
        hsp_show = hsp_used

        c.drawString(margin_x + 0.7 * cm, y2 - 0.9 * cm, f"ROI: {roi} años")
        c.drawString(margin_x + 6.3 * cm, y2 - 0.9 * cm, f"TIR: {tir}%")
        c.drawString(margin_x + 11.2 * cm, y2 - 0.9 * cm, f"VAN: {van}")

        c.drawString(margin_x + 0.7 * cm, y2 - 1.8 * cm, f"LCOE: {lcoe} Bs/kWh")
        c.drawString(margin_x + 6.3 * cm, y2 - 1.8 * cm, f"Tarifa usada: {tf} Bs/kWh")
        c.drawString(
            margin_x + 12.0 * cm,
            y2 - 1.8 * cm,
            f"HSP usado: {_num(hsp_show, 2)} h/año" if hsp_show is not None else "HSP usado: –"
        )

        c.drawString(
            margin_x + 0.7 * cm,
            y2 - 2.7 * cm,
            f"Máx. cobertura por techo: {_num((results.get('max_coverage_fraction_by_roof') or 0) * 100, 0)}%"
            if results.get("max_coverage_fraction_by_roof") is not None else "Máx. cobertura por techo: –"
        )
        c.drawString(
            margin_x + 6.3 * cm,
            y2 - 2.7 * cm,
            f"kWp máximos por techo: {_num(results.get('max_kwp_by_roof'), 3)}"
            if results.get("max_kwp_by_roof") is not None else "kWp máximos por techo: –"
        )
        c.drawString(
            margin_x + 12.0 * cm,
            y2 - 2.7 * cm,
            f"kWp para 100%: {_num(results.get('kwp_needed_for_100pct'), 3)}"
            if results.get("kwp_needed_for_100pct") is not None else "kWp para 100%: –"
        )

        note = results.get("guidance_note") or ""
        if note:
            c.setFillColor(BRAND["accent"])
            c.setFont("Helvetica-Bold", 10)
            c.drawString(margin_x + 0.7 * cm, y2 - 3.75 * cm, "Recomendación:")
            _draw_multiline(
                c,
                text=str(note),
                x=margin_x + 3.3 * cm,
                y=y2 - 3.75 * cm,
                max_width=content_w - 4.0 * cm,
                line_height=11,
                font_name="Helvetica",
                font_size=9,
                color=BRAND["primary"],
                max_lines=3,
            )

        # Ambientales
        y3 = y2 - box_h - 1.2 * cm
        c.setFillColor(BRAND["primary"])
        c.setFont("Helvetica-Bold", 12)
        c.drawString(margin_x, y3, "Impacto ambiental estimado")

        env_h = 6.2 * cm
        y3 -= 0.6 * cm
        c.setFillColor(colors.white)
        c.setStrokeColor(BRAND["border"])
        c.roundRect(margin_x, y3 - env_h, content_w, env_h, 16, stroke=1, fill=1)

        c.setFillColor(BRAND["muted"])
        c.setFont("Helvetica", 10)
        c.drawString(margin_x + 0.7 * cm, y3 - 0.9 * cm, f"CO₂ evitado anual: {_num(results.get('co2_avoided_annual_kg'), 2)} kg")
        c.drawString(margin_x + 8.8 * cm, y3 - 0.9 * cm, f"CO₂ evitado 25 años: {_num(results.get('co2_avoided_25y_kg'), 2)} kg")

        c.drawString(margin_x + 0.7 * cm, y3 - 1.8 * cm, f"Huella inicial fabricación: {_num(results.get('carbon_footprint_initial_kg'), 2)} kg")
        c.drawString(margin_x + 8.8 * cm, y3 - 1.8 * cm, f"Beneficio neto 25 años: {_num(results.get('net_co2_benefit_25y_kg'), 2)} kg")

        c.drawString(margin_x + 0.7 * cm, y3 - 2.7 * cm, f"Árboles equivalentes: {_num(results.get('trees_equivalent'), 2)}")
        c.drawString(margin_x + 8.8 * cm, y3 - 2.7 * cm, f"Gasolina equivalente evitada: {_num(results.get('gasoline_equivalent_liters'), 2)} L")

        # Dos tarjetas inferiores más altas
        small_y = y3 - 5.3 * cm
        small_h = 1.9 * cm
        small_w = (content_w - 0.5 * cm) / 2

        c.setFillColor(BRAND["bg"])
        c.setStrokeColor(BRAND["border"])
        c.roundRect(margin_x, small_y, small_w, small_h, 14, stroke=1, fill=1)
        c.roundRect(margin_x + small_w + 0.5 * cm, small_y, small_w, small_h, 14, stroke=1, fill=1)

        c.setFillColor(BRAND["muted"])
        c.setFont("Helvetica", 9)
        c.drawString(margin_x + 0.45 * cm, small_y + 1.35 * cm, "Impacto equivalente")
        c.drawString(margin_x + 0.45 * cm, small_y + 0.75 * cm, "Beneficio ambiental neto")
        c.setFillColor(BRAND["primary"])
        c.setFont("Helvetica-Bold", 13)
        c.drawString(margin_x + 0.45 * cm, small_y + 0.2 * cm, f"{_num(results.get('trees_equivalent'), 2)} árboles")

        rx = margin_x + small_w + 0.5 * cm
        c.setFillColor(BRAND["muted"])
        c.setFont("Helvetica", 9)
        c.drawString(rx + 0.45 * cm, small_y + 1.35 * cm, "Combustible evitado")
        c.drawString(rx + 0.45 * cm, small_y + 0.75 * cm, "Equivalencia referencial")
        c.setFillColor(BRAND["primary"])
        c.setFont("Helvetica-Bold", 13)
        c.drawString(rx + 0.45 * cm, small_y + 0.2 * cm, f"{_num(results.get('gasoline_equivalent_liters'), 2)} L")

    c.setFillColor(BRAND["muted"])
    c.setFont("Helvetica", 8)
    c.drawString(
        margin_x,
        1.2 * cm,
        "Nota: Cotización referencial. Valores sujetos a visita técnica, sombras, estructura, equipos y normativa vigente.",
    )
    c.drawRightString(w - margin_x, 1.2 * cm, "TechoSolar Bolivia")

    c.showPage()
    c.save()
    return buf.getvalue()