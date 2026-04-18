from __future__ import annotations

"""PDF generator for TechoSolar Bolivia quotes.

Diseño:
- PDF A4 de 2 páginas
- Página 1: portada ejecutiva + solicitante + resumen + vista del techo
- Página 2: indicadores técnicos/económicos + impacto ambiental + recomendación
- Layout robusto para evitar superposición de textos
- Usa ReportLab canvas sin dependencias pesadas
"""

from io import BytesIO
from typing import Optional, Dict, Any, List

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
    "danger": colors.HexColor("#DC2626"),
    "soft_amber": colors.HexColor("#FFF7ED"),
    "soft_blue": colors.HexColor("#EFF6FF"),
    "soft_green": colors.HexColor("#ECFDF5"),
    "soft_slate": colors.HexColor("#F1F5F9"),
}


# =========================================================
# FORMAT HELPERS
# =========================================================

def _money(x: Optional[float]) -> str:
    if x is None:
        return "–"
    try:
        x = float(x)
        if abs(x) >= 1_000_000:
            return f"Bs {x / 1_000_000:.1f}M"
        if abs(x) >= 10_000:
            return f"Bs {x:,.0f}"
        return f"Bs {x:,.2f}"
    except Exception:
        return str(x)


def _num(x: Optional[float], nd: int = 2) -> str:
    if x is None:
        return "–"
    try:
        return f"{float(x):.{nd}f}"
    except Exception:
        return str(x)


def _intish(x: Optional[float]) -> str:
    if x is None:
        return "–"
    try:
        x = float(x)
        if abs(x) >= 1_000_000:
            return f"{x / 1_000_000:.1f}M"
        return f"{round(x):,}"
    except Exception:
        return str(x)


def _text(x: Any) -> str:
    if x is None:
        return "–"
    s = str(x).strip()
    return s if s else "–"


def _safe_city(quote: Dict[str, Any]) -> str:
    return _text(
        quote.get("lead_city")
        or quote.get("city")
        or quote.get("location")
        or quote.get("lead_location")
    )


def _safe_results_get(results: Optional[Dict[str, Any]], key: str) -> Any:
    if not results:
        return None
    return results.get(key)


# =========================================================
# TEXT LAYOUT
# =========================================================

def _wrap_lines(
    c: canvas.Canvas,
    text: str,
    max_width: float,
    font_name: str,
    font_size: int,
) -> List[str]:
    if not text:
        return []

    words = str(text).split()
    if not words:
        return []

    lines: List[str] = []
    current = ""

    for word in words:
        trial = f"{current} {word}".strip()
        if c.stringWidth(trial, font_name, font_size) <= max_width:
            current = trial
        else:
            if current:
                lines.append(current)
            current = word

    if current:
        lines.append(current)

    return lines


def _fit_text_single_line(
    c: canvas.Canvas,
    text: str,
    max_width: float,
    font_name: str,
    start_font_size: int,
    min_font_size: int = 8,
) -> int:
    size = start_font_size
    while size > min_font_size and c.stringWidth(text, font_name, size) > max_width:
        size -= 1
    return size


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
    ellipsis: bool = True,
) -> float:
    if not text:
        return y

    c.saveState()
    c.setFont(font_name, font_size)
    c.setFillColor(color)

    lines = _wrap_lines(c, text, max_width, font_name, font_size)

    if max_lines and len(lines) > max_lines:
        lines = lines[:max_lines]
        if ellipsis and lines:
            last = lines[-1]
            while last and c.stringWidth(last + "…", font_name, font_size) > max_width:
                last = last[:-1]
            lines[-1] = (last.rstrip() + "…") if last else "…"

    yy = y
    for line in lines:
        c.drawString(x, yy, line)
        yy -= line_height

    c.restoreState()
    return yy


# =========================================================
# SIMPLE ICONS
# =========================================================

def _draw_solar_icon(c: canvas.Canvas, x: float, y: float, r: float) -> None:
    c.saveState()
    c.setFillColor(BRAND["accent"])
    c.setStrokeColor(BRAND["accent"])
    c.circle(x, y, r, stroke=0, fill=1)
    c.setLineWidth(1.2)

    rays = [
        (-1, 0), (1, 0), (0, -1), (0, 1),
        (-0.75, -0.75), (0.75, 0.75), (-0.75, 0.75), (0.75, -0.75),
    ]
    for dx, dy in rays:
        c.line(
            x + dx * (r + 2),
            y + dy * (r + 2),
            x + dx * (r + 7),
            y + dy * (r + 7),
        )
    c.restoreState()


def _draw_money_icon(c: canvas.Canvas, x: float, y: float, size: float) -> None:
    c.saveState()
    c.setStrokeColor(BRAND["success"])
    c.setFillColor(BRAND["soft_green"])
    c.roundRect(x, y - size, size * 1.3, size, 4, stroke=1, fill=1)
    c.setFillColor(BRAND["success"])
    c.setFont("Helvetica-Bold", max(8, int(size * 0.42)))
    c.drawCentredString(x + (size * 1.3) / 2, y - size * 0.68, "$")
    c.restoreState()


def _draw_leaf_icon(c: canvas.Canvas, x: float, y: float, size: float) -> None:
    c.saveState()
    c.setStrokeColor(BRAND["success"])
    c.setFillColor(BRAND["soft_green"])
    c.ellipse(x, y - size, x + size * 0.9, y, stroke=1, fill=1)
    c.line(x + size * 0.15, y - size * 0.75, x + size * 0.72, y - size * 0.25)
    c.restoreState()


def _draw_chart_icon(c: canvas.Canvas, x: float, y: float, size: float) -> None:
    c.saveState()
    c.setStrokeColor(BRAND["info"])
    c.setLineWidth(1.5)
    c.line(x, y, x, y - size)
    c.line(x, y - size, x + size, y - size)
    c.line(
        x + size * 0.1, y - size * 0.8,
        x + size * 0.38, y - size * 0.55,
    )
    c.line(
        x + size * 0.38, y - size * 0.55,
        x + size * 0.62, y - size * 0.66,
    )
    c.line(
        x + size * 0.62, y - size * 0.66,
        x + size * 0.88, y - size * 0.22,
    )
    c.restoreState()


# =========================================================
# DRAW HELPERS
# =========================================================

def _page_bg(c: canvas.Canvas, w: float, h: float) -> None:
    c.setFillColor(BRAND["bg"])
    c.rect(0, 0, w, h, stroke=0, fill=1)


def _watermark(c: canvas.Canvas, w: float, h: float) -> None:
    c.saveState()
    c.translate(w / 2, h / 2)
    c.rotate(28)
    c.setFillColor(colors.Color(15 / 255, 23 / 255, 42 / 255, alpha=0.05))
    c.setFont("Helvetica-Bold", 42)
    c.drawCentredString(0, 0, "TechoSolar Bolivia")
    c.setFont("Helvetica", 14)
    c.drawCentredString(0, -22, "Cotización referencial")
    c.restoreState()


def _header(c: canvas.Canvas, w: float, h: float, title: str, subtitle: str, qid: str, created: str) -> None:
    header_h = 3.2 * cm
    c.setFillColor(BRAND["primary"])
    c.rect(0, h - header_h, w, header_h, stroke=0, fill=1)

    _draw_solar_icon(c, 2.0 * cm, h - 1.6 * cm, 0.35 * cm)

    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 16)
    c.drawString(3.0 * cm, h - 1.20 * cm, title)

    c.setFillColor(colors.Color(1, 1, 1, alpha=0.88))
    c.setFont("Helvetica", 10)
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
        1.1 * cm,
        "Nota: Cotización referencial. Sujeta a visita técnica, estructura, sombras, equipos y normativa aplicable.",
    )
    c.drawRightString(w - 2.0 * cm, 1.1 * cm, "TechoSolar Bolivia")


def _boxed_area(c: canvas.Canvas, x: float, y: float, w: float, h: float, radius: float = 14) -> None:
    c.setFillColor(BRAND["card"])
    c.setStrokeColor(BRAND["border"])
    c.roundRect(x, y, w, h, radius, stroke=1, fill=1)


def _section_title(c: canvas.Canvas, x: float, y: float, text: str) -> None:
    c.setFillColor(BRAND["primary"])
    c.setFont("Helvetica-Bold", 12)
    c.drawString(x, y, text)


def _draw_info_row(
    c: canvas.Canvas,
    x: float,
    y: float,
    label: str,
    value: str,
    value_x: float,
    max_value_width: Optional[float] = None,
) -> None:
    c.setFillColor(BRAND["muted"])
    c.setFont("Helvetica", 9.5)
    c.drawString(x, y, label)

    c.setFillColor(BRAND["primary"])
    font_size = 9.5
    if max_value_width:
        font_size = _fit_text_single_line(
            c,
            value,
            max_value_width,
            "Helvetica-Bold",
            9,
            7,
        )
    c.setFont("Helvetica-Bold", font_size)
    c.drawString(x + value_x, y, value)


def _metric_card(
    c: canvas.Canvas,
    x: float,
    y: float,
    w: float,
    h: float,
    title: str,
    value: str,
    subtitle: Optional[str] = None,
    icon: str = "solar",
    accent_color=BRAND["accent"],
    fill_color=colors.white,
    value_font_size: int = 17,
) -> None:
    c.saveState()

    c.setFillColor(fill_color)
    c.setStrokeColor(BRAND["border"])
    c.roundRect(x, y, w, h, 14, stroke=1, fill=1)

    icon_box = 0.85 * cm
    icon_x = x + 0.55 * cm
    icon_y = y + h - 0.55 * cm

    if icon == "money":
        _draw_money_icon(c, icon_x, icon_y, icon_box * 0.85)
    elif icon == "leaf":
        _draw_leaf_icon(c, icon_x, icon_y, icon_box * 0.85)
    elif icon == "chart":
        _draw_chart_icon(c, icon_x + 1, icon_y - 1, icon_box * 0.75)
    else:
        _draw_solar_icon(c, icon_x + icon_box * 0.45, icon_y - icon_box * 0.45, 0.16 * cm)

    text_x = x + 1.65 * cm
    text_w = w - (text_x - x) - 0.55 * cm

    c.setFillColor(BRAND["muted"])
    c.setFont("Helvetica", 9)
    c.drawString(text_x, y + h - 0.70 * cm, title)

    fitted_value_size = _fit_text_single_line(
        c,
        value,
        text_w,
        "Helvetica-Bold",
        value_font_size,
        min_font_size=11,
    )

    value_top = y + h - 1.55 * cm
    _draw_multiline(
        c,
        text=value,
        x=text_x,
        y=value_top,
        max_width=text_w,
        line_height=fitted_value_size + 2,
        font_name="Helvetica-Bold",
        font_size=fitted_value_size,
        color=BRAND["primary"],
        max_lines=2,
        ellipsis=True,
    )

    if subtitle:
        c.setFillColor(BRAND["muted"])
        c.setFont("Helvetica", 8.5)
        _draw_multiline(
            c,
            text=subtitle,
            x=text_x,
            y=y + 0.58 * cm,
            max_width=text_w,
            line_height=9.5,
            font_name="Helvetica",
            font_size=8,
            color=BRAND["muted"],
            max_lines=2,
            ellipsis=True,
        )

    c.restoreState()


def _draw_roof_panel(
    c: canvas.Canvas,
    x: float,
    y: float,
    w: float,
    h: float,
    roof_png: Optional[bytes],
) -> None:
    _boxed_area(c, x, y, w, h, 14)

    c.setFillColor(BRAND["primary"])
    c.setFont("Helvetica-Bold", 11)
    c.drawString(x + 0.55 * cm, y + h - 0.75 * cm, "Vista del techo analizado")

    c.setFillColor(BRAND["muted"])
    c.setFont("Helvetica", 8.5)
    _draw_multiline(
        c,
        "Imagen referencial usada en la cotización. Puede incluir el polígono del área seleccionada.",
        x=x + 0.55 * cm,
        y=y + h - 1.18 * cm,
        max_width=w - 1.1 * cm,
        line_height=10,
        font_name="Helvetica",
        font_size=8,
        color=BRAND["muted"],
        max_lines=2,
    )

    img_box_x = x + 0.45 * cm
    img_box_y = y + 0.45 * cm
    img_box_w = w - 0.9 * cm
    img_box_h = h - 2.55 * cm

    c.setFillColor(BRAND["soft_slate"])
    c.setStrokeColor(BRAND["border"])
    c.roundRect(img_box_x, img_box_y, img_box_w, img_box_h, 10, stroke=1, fill=1)

    if roof_png:
        try:
            img = ImageReader(BytesIO(roof_png))
            c.drawImage(
                img,
                img_box_x + 0.15 * cm,
                img_box_y + 0.15 * cm,
                img_box_w - 0.30 * cm,
                img_box_h - 0.30 * cm,
                preserveAspectRatio=True,
                anchor="c",
                mask="auto",
            )
        except Exception:
            c.setFillColor(BRAND["muted"])
            c.setFont("Helvetica", 9)
            c.drawCentredString(
                img_box_x + img_box_w / 2,
                img_box_y + img_box_h / 2,
                "No se pudo renderizar la imagen del techo.",
            )
    else:
        c.setFillColor(BRAND["muted"])
        c.setFont("Helvetica", 9)
        c.drawCentredString(
            img_box_x + img_box_w / 2,
            img_box_y + img_box_h / 2,
            "No hay imagen del techo disponible.",
        )


def _draw_recommendation_box(
    c: canvas.Canvas,
    x: float,
    y: float,
    w: float,
    h: float,
    text: str,
) -> None:
    c.setFillColor(BRAND["soft_amber"])
    c.setStrokeColor(BRAND["border"])
    c.roundRect(x, y, w, h, 14, stroke=1, fill=1)

    c.setFillColor(BRAND["accent"])
    c.setFont("Helvetica-Bold", 10)
    c.drawString(x + 0.55 * cm, y + h - 0.75 * cm, "Recomendación técnica")

    _draw_multiline(
        c,
        text=text or "Validar en visita técnica sombras, estructura, orientación, puntos eléctricos y configuración final del sistema.",
        x=x + 0.55 * cm,
        y=y + h - 1.40 * cm,
        max_width=w - 1.1 * cm,
        line_height=12,
        font_name="Helvetica",
        font_size=9,
        color=BRAND["primary"],
        max_lines=6,
        ellipsis=True,
    )


# =========================================================
# MAIN PDF
# =========================================================

def build_quote_pdf(
    *,
    quote: Dict[str, Any],
    results: Optional[Dict[str, Any]] = None,
    roof_png: Optional[bytes] = None,
) -> bytes:
    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=A4)
    w, h = A4

    qid = _text(quote.get("id"))
    created = _text(str(quote.get("created_at", ""))[:19].replace("T", " "))

    margin_x = 1.8 * cm
    content_w = w - 2 * margin_x
    header_h = 3.2 * cm
    gap = 0.5 * cm

    # =====================================================
    # PAGE 1
    # =====================================================
    _page_bg(c, w, h)
    _watermark(c, w, h)
    _header(
        c,
        w,
        h,
        "TechoSolar Bolivia",
        "Cotización ejecutiva · Energía solar fotovoltaica",
        qid,
        created,
    )

    y_top = h - header_h - 0.8 * cm

    left_w = 10.4 * cm
    right_w = content_w - left_w - gap
    left_x = margin_x
    right_x = left_x + left_w + gap

    applicant_h = 3.4 * cm
    _boxed_area(c, left_x, y_top - applicant_h, left_w, applicant_h, 14)

    c.setFillColor(BRAND["primary"])
    c.setFont("Helvetica-Bold", 11)
    c.drawString(left_x + 0.55 * cm, y_top - 0.75 * cm, "Datos del solicitante")

    _draw_info_row(
        c, left_x + 0.55 * cm, y_top - 1.45 * cm,
        "Nombre", _text(quote.get("lead_name")), 3.2 * cm,
        max_value_width=left_w - 4.0 * cm
    )
    _draw_info_row(
        c, left_x + 0.55 * cm, y_top - 2.05 * cm,
        "Teléfono", _text(quote.get("lead_phone")), 3.2 * cm,
        max_value_width=left_w - 4.0 * cm
    )
    city_value = _safe_city(quote)

    _draw_info_row(
        c, left_x + 0.55 * cm, y_top - 2.65 * cm,
        "Ciudad", city_value, 3.2 * cm,
        max_value_width=left_w - 4.0 * cm
    )

    roof_h = 8.8 * cm
    _draw_roof_panel(c, right_x, y_top - roof_h, right_w, roof_h, roof_png)

    inputs_y_top = y_top - applicant_h - gap
    inputs_h = 4.6 * cm
    _boxed_area(c, left_x, inputs_y_top - inputs_h, left_w, inputs_h, 14)

    c.setFillColor(BRAND["primary"])
    c.setFont("Helvetica-Bold", 11)
    c.drawString(left_x + 0.55 * cm, inputs_y_top - 0.75 * cm, "Datos de entrada")

    bill_bs = quote.get("bill_bs_month")
    cons_kwh = quote.get("consumption_kwh_month")
    hsp_used = quote.get("hsp_annual_used")
    if hsp_used is None and results:
        hsp_used = results.get("hsp_annual_used")

    _draw_info_row(
        c, left_x + 0.55 * cm, inputs_y_top - 1.45 * cm,
        "Área de techo", f"{_num(quote.get('area_m2'), 2)} m²", 4.2 * cm,
        max_value_width=left_w - 5.0 * cm
    )
    _draw_info_row(
        c, left_x + 0.55 * cm, inputs_y_top - 2.05 * cm,
        "Monto mensual", _money(bill_bs) if bill_bs is not None else "–", 4.2 * cm,
        max_value_width=left_w - 5.0 * cm
    )
    _draw_info_row(
        c, left_x + 0.55 * cm, inputs_y_top - 2.65 * cm,
        "Consumo mensual", f"{_num(cons_kwh, 2)} kWh" if cons_kwh is not None else "–", 4.2 * cm,
        max_value_width=left_w - 5.0 * cm
    )
    _draw_info_row(
        c, left_x + 0.55 * cm, inputs_y_top - 3.25 * cm,
        "Cobertura", f"{_num((quote.get('coverage_fraction') or 1.0) * 100, 0)} %", 4.2 * cm,
        max_value_width=left_w - 5.0 * cm
    )

    cat_hsp_value = (
        f"{_text(quote.get('category'))} · {_num(hsp_used, 2)} h/año"
        if hsp_used is not None else _text(quote.get("category"))
    )
    _draw_info_row(
        c, left_x + 0.55 * cm, inputs_y_top - 3.85 * cm,
        "Categoría / HSP", cat_hsp_value, 4.2 * cm,
        max_value_width=left_w - 5.0 * cm
    )

    metrics_y_top = inputs_y_top - inputs_h - gap
    card_h = 2.95 * cm
    half_w = (content_w - gap) / 2

    if results:
        _metric_card(
            c,
            margin_x,
            metrics_y_top - card_h,
            half_w,
            card_h,
            "Potencia recomendada",
            f"{_num(results.get('kwp'), 3)} kWp",
            "Dimensionado según consumo y techo disponible",
            icon="solar",
            value_font_size=17,
        )
        _metric_card(
            c,
            margin_x + half_w + gap,
            metrics_y_top - card_h,
            half_w,
            card_h,
            "Producción anual",
            f"{_intish(results.get('annual_kwh'))} kWh",
            "Generación estimada del sistema",
            icon="chart",
            value_font_size=17,
        )

        metrics_y2 = metrics_y_top - card_h - gap

        _metric_card(
            c,
            margin_x,
            metrics_y2 - card_h,
            half_w,
            card_h,
            "Ahorro anual",
            _money(results.get("savings_bs_year")),
            "Estimado bajo la tarifa aplicada",
            icon="money",
            value_font_size=17,
        )
        _metric_card(
            c,
            margin_x + half_w + gap,
            metrics_y2 - card_h,
            half_w,
            card_h,
            "Inversión estimada",
            _money(results.get("estimated_cost_bs")),
            "Costo referencial sujeto a validación técnica",
            icon="money",
            value_font_size=17,
        )

        summary_y = metrics_y2 - card_h - gap
        summary_h = 3.25 * cm
        _boxed_area(c, margin_x, summary_y - summary_h, content_w, summary_h, 14)

        c.setFillColor(BRAND["success"])
        c.setFont("Helvetica-Bold", 10)
        c.drawString(margin_x + 0.55 * cm, summary_y - 0.70 * cm, "Resumen ejecutivo")

        executive_text = (
            f"Se recomienda un sistema fotovoltaico de aproximadamente "
            f"{_num(results.get('kwp'), 3)} kWp, con una producción anual estimada de "
            f"{_intish(results.get('annual_kwh'))} kWh, capaz de cubrir alrededor de "
            f"{_num((quote.get('coverage_fraction') or 1.0) * 100, 0)}% de la demanda analizada."
        )

        _draw_multiline(
            c,
            text=executive_text,
            x=margin_x + 0.55 * cm,
            y=summary_y - 1.35 * cm,
            max_width=content_w - 1.1 * cm,
            line_height=13,
            font_name="Helvetica-Bold",
            font_size=11,
            color=BRAND["primary"],
            max_lines=3,
        )

        c.setFillColor(BRAND["muted"])
        c.setFont("Helvetica", 8.5)
        _draw_multiline(
            c,
            "Resultados referenciales. Deben validarse con visita técnica, estructura, sombras, equipos y condiciones reales del sitio.",
            x=margin_x + 0.55 * cm,
            y=summary_y - 2.55 * cm,
            max_width=content_w - 1.1 * cm,
            line_height=10,
            font_name="Helvetica",
            font_size=8.5,
            color=BRAND["muted"],
            max_lines=2,
        )
    else:
        _boxed_area(c, margin_x, metrics_y_top - 3.0 * cm, content_w, 3.0 * cm, 14)
        c.setFillColor(BRAND["primary"])
        c.setFont("Helvetica-Bold", 11)
        c.drawString(margin_x + 0.55 * cm, metrics_y_top - 0.85 * cm, "Resultados no disponibles")
        c.setFillColor(BRAND["muted"])
        c.setFont("Helvetica", 9.5)
        c.drawString(
            margin_x + 0.55 * cm,
            metrics_y_top - 1.60 * cm,
            "Esta cotización no tiene resultados técnicos asociados.",
        )

    _footer(c, w)
    c.showPage()

    # =====================================================
    # PAGE 2
    # =====================================================
    _page_bg(c, w, h)
    _header(
        c,
        w,
        h,
        "TechoSolar Bolivia",
        "Indicadores técnicos, económicos y ambientales",
        qid,
        created,
    )

    y2_top = h - header_h - 0.9 * cm

    if results:
        _section_title(c, margin_x, y2_top, "Indicadores técnicos y económicos")
        box1_y = y2_top - 0.45 * cm
        box1_h = 6.0 * cm
        _boxed_area(c, margin_x, box1_y - box1_h, content_w, box1_h, 14)

        row1_y = box1_y - 0.95 * cm
        row2_y = box1_y - 1.95 * cm
        row3_y = box1_y - 2.95 * cm

        col1 = margin_x + 0.60 * cm
        col2 = margin_x + 6.9 * cm
        col3 = margin_x + 13.1 * cm

        _draw_info_row(c, col1, row1_y, "ROI", f"{_num(results.get('roi_years'), 2)} años", 2.3 * cm, max_value_width=3.4 * cm)
        _draw_info_row(c, col2, row1_y, "TIR", f"{_num(results.get('tir_pct'), 2)} %", 2.0 * cm, max_value_width=3.0 * cm)
        _draw_info_row(c, col3, row1_y, "VAN", _money(results.get('van_bs')), 2.0 * cm, max_value_width=3.0 * cm)

        _draw_info_row(c, col1, row2_y, "LCOE", f"{_num(results.get('lcoe_bs_kwh'), 4)} Bs/kWh", 2.3 * cm, max_value_width=3.4 * cm)
        _draw_info_row(c, col2, row2_y, "Tarifa", f"{_num(results.get('tariff_bs_kwh'), 3)} Bs/kWh", 2.0 * cm, max_value_width=3.0 * cm)
        _draw_info_row(c, col3, row2_y, "HSP", f"{_num(hsp_used, 2)} h/año" if hsp_used is not None else "–", 2.0 * cm, max_value_width=3.0 * cm)

        _draw_info_row(
            c,
            col1,
            row3_y,
            "Máx. cobertura",
            f"{_num((results.get('max_coverage_fraction_by_roof') or 0) * 100, 0)} %" if results.get("max_coverage_fraction_by_roof") is not None else "–",
            3.0 * cm,
            max_value_width=2.7 * cm,
        )
        _draw_info_row(
            c,
            col2,
            row3_y,
            "kWp máximos",
            f"{_num(results.get('max_kwp_by_roof'), 3)}",
            2.7 * cm,
            max_value_width=2.4 * cm,
        )
        _draw_info_row(
            c,
            col3,
            row3_y,
            "kWp para 100%",
            f"{_num(results.get('kwp_needed_for_100pct'), 3)}",
            3.0 * cm,
            max_value_width=2.7 * cm,
        )

        econ_cards_y = box1_y - box1_h - 0.55 * cm
        econ_card_h = 2.9 * cm
        econ_card_w = (content_w - 2 * gap) / 3

        _metric_card(
            c,
            margin_x,
            econ_cards_y - econ_card_h,
            econ_card_w,
            econ_card_h,
            "Costo red 25 años",
            _money(results.get("grid_cost_25y_bs")),
            "Continuar con suministro tradicional",
            icon="money",
            value_font_size=15,
        )
        _metric_card(
            c,
            margin_x + econ_card_w + gap,
            econ_cards_y - econ_card_h,
            econ_card_w,
            econ_card_h,
            "Costo solar 25 años",
            _money(results.get("solar_cost_25y_bs")),
            "Inversión y operación estimada",
            icon="money",
            value_font_size=15,
        )
        _metric_card(
            c,
            margin_x + 2 * (econ_card_w + gap),
            econ_cards_y - econ_card_h,
            econ_card_w,
            econ_card_h,
            "Ahorro neto 25 años",
            _money(results.get("net_savings_25y_bs")),
            "Comparativo económico acumulado",
            icon="chart",
            value_font_size=15,
        )

        env_title_y = econ_cards_y - econ_card_h - 0.80 * cm
        _section_title(c, margin_x, env_title_y, "Impacto ambiental estimado")

        env_box_y = env_title_y - 0.45 * cm
        env_box_h = 6.2 * cm
        _boxed_area(c, margin_x, env_box_y - env_box_h, content_w, env_box_h, 14)

        env_row1 = env_box_y - 0.95 * cm
        env_row2 = env_box_y - 1.95 * cm

        _draw_info_row(c, col1, env_row1, "CO₂ anual", f"{_num(results.get('co2_avoided_annual_kg'), 2)} kg", 2.5 * cm, max_value_width=3.2 * cm)
        _draw_info_row(c, col2, env_row1, "CO₂ 25 años", f"{_num(results.get('co2_avoided_25y_kg'), 2)} kg", 2.6 * cm, max_value_width=3.1 * cm)
        _draw_info_row(c, col3, env_row1, "Beneficio neto", f"{_num(results.get('net_co2_benefit_25y_kg'), 2)} kg", 2.7 * cm, max_value_width=3.0 * cm)

        _draw_info_row(c, col1, env_row2, "Huella inicial", f"{_num(results.get('carbon_footprint_initial_kg'), 2)} kg", 2.7 * cm, max_value_width=3.0 * cm)
        _draw_info_row(c, col2, env_row2, "Árboles eq.", f"{_num(results.get('trees_equivalent'), 2)}", 2.4 * cm, max_value_width=3.2 * cm)
        _draw_info_row(c, col3, env_row2, "Gasolina evitada", f"{_num(results.get('gasoline_equivalent_liters'), 2)} L", 3.1 * cm, max_value_width=2.6 * cm)

        rec_y = env_box_y - env_box_h - 0.60 * cm
        rec_h = 3.6 * cm
        guidance_note = results.get("guidance_note")
        if not guidance_note:
            guidance_note = (
                "Se recomienda validar en visita técnica la estructura del techo, "
                "presencia de sombras, orientación, punto de conexión eléctrica y "
                "disposición final de equipos antes de la instalación definitiva."
            )

        _draw_recommendation_box(
            c,
            margin_x,
            rec_y - rec_h,
            content_w,
            rec_h,
            guidance_note,
        )
    else:
        _boxed_area(c, margin_x, y2_top - 3.2 * cm, content_w, 3.2 * cm, 14)
        c.setFillColor(BRAND["primary"])
        c.setFont("Helvetica-Bold", 11)
        c.drawString(margin_x + 0.55 * cm, y2_top - 0.90 * cm, "No hay indicadores disponibles")
        c.setFillColor(BRAND["muted"])
        c.setFont("Helvetica", 9.5)
        c.drawString(
            margin_x + 0.55 * cm,
            y2_top - 1.70 * cm,
            "No se encontraron resultados técnicos o económicos para esta cotización.",
        )

    _footer(c, w)
    c.showPage()
    c.save()
    return buf.getvalue()