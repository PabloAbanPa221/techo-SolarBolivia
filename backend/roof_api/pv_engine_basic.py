"""PV Engine (Informe básico) basado en el código del ingeniero.

Objetivo en el MVP:
  - Reemplazar el cálculo MOCK del frontend por un cálculo realista y trazable.
  - Mantener 0 dependencias pesadas (sin numpy/shapely).

Notas:
  - Este módulo implementa SOLO el "INFORME BÁSICO" (energético + económico).
  - El "DISEÑO TÉCNICO" (arreglos, inversores, cables, etc.) se integra después.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Literal, Optional, Tuple, Any


# =====================
# Constantes (Ingeniero)
# =====================

RHO = 0.23   # kWp/m²
ETA = 0.80   # rendimiento base
R = 0.08     # tasa de descuento
G = 0.005    # degradación anual
N = 25       # años

# Ambientales
FHCI = 1.048     # kg CO2/Wp aprox (fabricación)
FE = 0.54        # kg CO2/kWh (red)
FA_TREE = 0.018  # ton CO2 / árbol / año (referencia simplificada original)
FGA_L = 0.00231  # ton CO2 / litro gasolina equivalente


TARIFF_LIMITS = {
    "Residencial PD R BT": (0.612, 1.27),
    "General 1 PD G BT": (1.524, 1.74),
    "General 2 PD G BT": (1.688, 1.85),
    "General GD G MT": (1.471, 1.66),
    "Industrial PD I BT": (0.779, 1.02),
    "Industrial GD I MT": (0.630, 0.78),
    "Seguridad ciudadana PD SC BT": (0.609, 1.09),
    "Agro PD AG BT": (0.810, 0.96),
    "Comercial 1 PD C BT": (1.524, 1.74),
    "Comercial 2 PD C BT": (1.723, 1.85),
    "Comercial GD C MT": (1.471, 1.66),
    "Vitivinícola PD VT BT": (0.739, 0.97),
    "Vitivinícola GD VT MT": (0.598, 0.74),
    "Especial PD ES BT": (1.449, 1.66),
    "Especial 2 PD ES BT": (1.605, 1.76),
    "Especial GD ES MT": (1.398, 1.58),
    "Estaciones de recarga ER BT": (0.806, 1.72),
    "Estaciones de recarga ER MT": (0.591, 1.26),
    "Comercialización carga lenta CCL": (0.995, 1.95),
    "Comercialización carga semi rápida CCS": (1.060, 2.02),
    "Comercialización carga rápida CCR": (1.275, 2.25),
}

# Categorías rápidas para UX pública
QUICK_CATEGORY_MAP = {
    "residential": "Residencial PD R BT",
    "commercial": "Comercial 1 PD C BT",
    "industrial": "Industrial PD I BT",
}

Tier = Literal["entry", "standard", "premium"]


@dataclass
class BasicReport:
    # Executive
    kwp: float
    annual_kwh: float
    savings_bs_year: float
    estimated_cost_bs: float
    roi_years: Optional[float]
    hsp_annual_used: float

    # Comparativo económico simple para usuario
    equivalent_years_of_current_bill: Optional[float]
    current_bill_annual_bs: float

    # Comparativo económico ampliado
    grid_cost_25y_bs: float
    solar_cost_25y_bs: float
    net_savings_25y_bs: float

    # Engineering/economic extras
    tariff_bs_kwh: float
    tariff_valid: bool
    tariff_note: Optional[str]
    van_bs: float
    tir_pct: Optional[float]
    lcoe_bs_kwh: float

    # Echo
    area_m2: float
    category: str
    tier: str

    # Guidance (UX)
    max_kwp_by_roof: float
    kwp_needed_for_100pct: float
    max_coverage_fraction_by_roof: float
    recommended_coverage_fraction: float
    guidance_note: str
    roof_limit_reached: bool
    required_area_m2: float
    usable_area_m2: float

    # Environmental
    co2_avoided_annual_kg: float
    co2_avoided_25y_kg: float
    carbon_footprint_initial_kg: float
    net_co2_benefit_25y_kg: float
    trees_equivalent: float
    gasoline_equivalent_liters: float


# =====================
# Helpers (Ingeniero)
# =====================

def energia_anual(em_mensual: float) -> float:
    return em_mensual * 12.0


def potencia_nominal(ea: float, hsp: float, f: float, eta: float = ETA) -> float:
    return ea * f / (hsp * eta)


def area_requerida(p_kwp: float, rho: float = RHO) -> float:
    return p_kwp / rho


def potencia_instalable(area_m2: float, rho: float = RHO) -> float:
    return area_m2 * rho


def validar_tarifa(cat: str, tf: float) -> Tuple[bool, Optional[str]]:
    limites = TARIFF_LIMITS.get(cat)
    if limites is None:
        return False, f"No existen límites para '{cat}'"
    tmin, tmax = limites
    if tmin <= tf <= tmax:
        return True, None
    return False, f"Tf={tf:.3f} fuera del rango [{tmin}, {tmax}] para {cat}"


def energia_mensual_generada(p_kwp: float, hsp: float, eta: float = ETA) -> float:
    # hsp: horas/año → divide 12
    return p_kwp * (hsp / 12.0) * eta


def calcular_van(ct: float, flujo_anual: float, r: float = R, n: int = N) -> float:
    vp = -ct
    for t in range(1, n + 1):
        vp += flujo_anual / ((1 + r) ** t)
    return vp


def tir_por_newton(cashflows: list[float], guess: float = 0.1) -> Optional[float]:
    """
    Calcula la TIR por Newton-Raphson de forma robusta.
    Si no converge o encuentra valores numéricamente inestables, devuelve None
    en lugar de romper todo el endpoint.
    """

    def npv(rate: float) -> float:
        total = 0.0
        for t, cf in enumerate(cashflows):
            try:
                denom = (1 + rate) ** t
                if denom == 0:
                    return float("inf")
                total += cf / denom
            except OverflowError:
                return float("inf")
            except ZeroDivisionError:
                return float("inf")
        return total

    def dnpv(rate: float) -> float:
        total = 0.0
        for t, cf in enumerate(cashflows):
            if t == 0:
                continue
            try:
                denom = (1 + rate) ** (t + 1)
                if denom == 0:
                    return float("inf")
                total += -t * cf / denom
            except OverflowError:
                return float("inf")
            except ZeroDivisionError:
                return float("inf")
        return total

    rate = guess

    for _ in range(100):
        # Evita tasas absurdas o cercanas a -1 que rompen la fórmula
        if rate <= -0.9999 or rate > 10:
            return None

        f = npv(rate)
        df = dnpv(rate)

        if not isinstance(f, float) or not isinstance(df, float):
            return None
        if f == float("inf") or df == float("inf"):
            return None
        if abs(df) < 1e-12:
            return None

        new_rate = rate - (f / df)

        if not isinstance(new_rate, float):
            return None
        if abs(new_rate - rate) < 1e-7:
            return new_rate

        rate = new_rate

    return None


def energia_anual_degradada(
    p_kwp: float,
    hsp: float,
    eta: float = ETA,
    g: float = G,
    n: int = N,
) -> list[float]:
    base = p_kwp * hsp * eta
    return [base * ((1 - g) ** (t - 1)) for t in range(1, n + 1)]


def lcoe(ct: float, lista_et: list[float], cs_anual: float, r: float = R) -> float:
    num = ct + sum(cs_anual / ((1 + r) ** t) for t in range(1, len(lista_et) + 1))
    den = sum(et / ((1 + r) ** t) for t, et in enumerate(lista_et, start=1))
    return num / den if den != 0 else float("inf")


def hci(p_kwp: float) -> float:
    # FHCI original está en kg CO2/Wp aprox
    return p_kwp * 1000.0 * FHCI


def co2_ev(et_kwh: float) -> float:
    return et_kwh * FE


def _category_cost_multiplier(category_norm: str) -> float:
    """
    Multiplicador comercial por tipo de cliente.
    Ya no depende de calidad elegida por el usuario.
    """
    if category_norm == "Residencial PD R BT":
        return 1.00
    if category_norm == "Comercial 1 PD C BT":
        return 0.97
    if category_norm == "Industrial PD I BT":
        return 0.94
    return 1.00


def _unit_cost_bs_per_kwp(
    p_kwp: float,
    category_norm: str,
    pricing: Optional[dict[str, Any]] = None,
) -> float:
    """
    Costo unitario Bs/kWp.
    Base por tamaño, con ajuste por categoría.
    """
    if p_kwp < 10:
        fallback = 15292.08
    elif p_kwp < 50:
        fallback = 11526.67
    elif p_kwp < 500:
        fallback = 9493.33
    else:
        fallback = 7813.33

    # Si luego quieres traerlo desde DB por categoría, aquí se amplía.
    base_cost = fallback

    if pricing:
        try:
            category_key = {
                "Residencial PD R BT": "residential",
                "Comercial 1 PD C BT": "commercial",
                "Industrial PD I BT": "industrial",
            }.get(category_norm)

            if category_key:
                if p_kwp < 10:
                    band = "lt10"
                elif p_kwp < 50:
                    band = "lt50"
                elif p_kwp < 500:
                    band = "lt500"
                else:
                    band = "gte500"

                v = pricing.get("categories", {}).get(category_key, {}).get(band)
                if v is not None:
                    base_cost = float(v)
        except Exception:
            pass

    return base_cost * _category_cost_multiplier(category_norm)


def _normalize_category(category: str) -> str:
    """
    Acepta:
      - categoría exacta SETAR
      - categoría rápida pública: residential / commercial / industrial
    """
    key = (category or "").strip()
    lowered = key.lower()

    if lowered in QUICK_CATEGORY_MAP:
        return QUICK_CATEGORY_MAP[lowered]

    if key in TARIFF_LIMITS:
        return key

    if "resid" in lowered:
        return QUICK_CATEGORY_MAP["residential"]
    if "comer" in lowered:
        return QUICK_CATEGORY_MAP["commercial"]
    if "indus" in lowered:
        return QUICK_CATEGORY_MAP["industrial"]

    return QUICK_CATEGORY_MAP["residential"]


def _mid_tariff(cat: str) -> float:
    tmin, tmax = TARIFF_LIMITS.get(cat, (0.9, 1.2))
    return (tmin + tmax) / 2.0


def _safe_tariff_from_bill_and_consumption(
    *,
    bill_bs_month: float,
    consumption_kwh_month: float,
    category_norm: str,
) -> tuple[float, bool, Optional[str]]:
    """
    Calcula tarifa efectiva real = factura / consumo.
    Si sale inválida o fuera de rango, usa fallback medio para evitar resultados absurdos.
    """
    tf_real = bill_bs_month / consumption_kwh_month
    ok, note = validar_tarifa(category_norm, tf_real)

    if tf_real <= 0:
        tf_fallback = _mid_tariff(category_norm)
        return tf_fallback, False, "Tarifa calculada inválida; se usó tarifa media de la categoría."

    if ok:
        return tf_real, True, None

    tf_fallback = _mid_tariff(category_norm)
    merged_note = note or "Tarifa fuera de rango; se usó tarifa media de la categoría."
    return tf_fallback, False, merged_note


def compute_basic_report(
    area_m2: float,
    bill_bs_month: float,
    consumption_kwh_month: float,
    hsp_annual: float,
    category: str,
    coverage_fraction: float = 1.0,
    tier: str = "standard",
    pricing: Optional[dict[str, Any]] = None,
    unit_cost_bs_per_kwp: Optional[float] = None,
) -> dict:
    """Calcula el informe básico usando monto mensual + consumo mensual real."""

    category_norm = _normalize_category(category)

    area_m2 = float(area_m2)
    bill_bs_month = float(bill_bs_month)
    consumption_kwh_month = float(consumption_kwh_month)
    hsp_annual = float(hsp_annual)
    coverage_fraction = float(coverage_fraction)

    if area_m2 <= 0:
        raise ValueError("area_m2 debe ser mayor que 0")
    if consumption_kwh_month <= 0:
        raise ValueError("consumption_kwh_month debe ser mayor que 0")
    if bill_bs_month <= 0:
        raise ValueError("bill_bs_month debe ser mayor que 0")
    if hsp_annual <= 0:
        raise ValueError("hsp_annual debe ser mayor que 0")

    coverage_fraction = max(0.3, min(1.0, coverage_fraction))

    em_kwh_month = consumption_kwh_month

    tf_for_calc, tariff_valid, tariff_note = _safe_tariff_from_bill_and_consumption(
        bill_bs_month=bill_bs_month,
        consumption_kwh_month=em_kwh_month,
        category_norm=category_norm,
    )

    ea_consumo = energia_anual(em_kwh_month)

    p_inst = potencia_instalable(area_m2)

    # Potencia para 100% del consumo
    p_need_100 = potencia_nominal(ea_consumo, hsp_annual, 1.0)

    # Máximo porcentaje que permite el techo
    max_cov_roof = (p_inst / p_need_100) if p_need_100 > 0 else 0.0
    max_cov_roof_capped = max(0.0, min(1.0, max_cov_roof))

    # Porcentaje realmente aplicado al cálculo
    applied_coverage_fraction = min(coverage_fraction, max_cov_roof_capped)

    # Potencia final realmente instalable / aplicada
    p_final = p_need_100 * applied_coverage_fraction
    ar = area_requerida(p_final)

    roof_limit_reached = applied_coverage_fraction < coverage_fraction

    if max_cov_roof_capped <= 0:
        guidance_note = "No se pudo estimar el porcentaje aconsejable."
    elif roof_limit_reached:
        guidance_note = (
            f"Tu techo no alcanza para cubrir el {round(coverage_fraction * 100)}% solicitado. "
            f"Con el área disponible, el sistema puede cubrir aproximadamente hasta "
            f"{round(max_cov_roof_capped * 100)}% de tu consumo."
        )
    elif coverage_fraction >= 0.999:
        guidance_note = "Tu techo sí permite cubrir el 100% del consumo solicitado."
    else:
        guidance_note = (
            f"Se configuró una cobertura del {round(coverage_fraction * 100)}% de tu consumo. "
            f"Tu techo permite hasta aproximadamente {round(max_cov_roof_capped * 100)}%."
        )

    # Inversión
    # Prioridad:
    # 1) costo unitario explícito
    # 2) pricing legacy
    # 3) fallback fijo
    if unit_cost_bs_per_kwp is not None and unit_cost_bs_per_kwp > 0:
        cu = float(unit_cost_bs_per_kwp)
    else:
        if pricing is not None:
            cu = _unit_cost_bs_per_kwp(p_final, category_norm, pricing)
        else:
            cu = 8500.0

    ct = cu * p_final

    eg = energia_mensual_generada(p_final, hsp_annual, ETA)
    ea_gen = eg * 12.0
    am = eg * tf_for_calc
    aa = am * 12.0

    cs = ct * 0.01
    cf_net = aa - cs
    roi_years = (ct / aa) if aa > 0 else None

    current_bill_annual_bs = bill_bs_month * 12.0
    equivalent_years_of_current_bill = (
        ct / current_bill_annual_bs if current_bill_annual_bs > 0 else None
    )

    van = calcular_van(ct, cf_net, r=R, n=N)
    tir = tir_por_newton([-ct] + [cf_net] * N, guess=0.1)
    tir_pct = (tir * 100.0) if tir is not None else None

    lista_et = energia_anual_degradada(p_final, hsp_annual, ETA)
    lcoe_v = lcoe(ct, lista_et, cs, r=R)

    grid_cost_25y = bill_bs_month * 12.0 * N
    solar_cost_25y = ct + (cs * N)
    net_savings_25y = grid_cost_25y - solar_cost_25y

    carbon_footprint_initial = hci(p_final)
    co2_avoided_annual = co2_ev(lista_et[0]) if lista_et else 0.0
    co2_avoided_25y = sum(co2_ev(et) for et in lista_et)
    net_co2_benefit_25y = co2_avoided_25y - carbon_footprint_initial

    trees_equivalent = (
        max(0.0, (net_co2_benefit_25y / 1000.0) / (FA_TREE * N))
        if N > 0 else 0.0
    )

    gasoline_equivalent_liters = (
        max(0.0, (net_co2_benefit_25y / 1000.0) / FGA_L)
        if FGA_L > 0 else 0.0
    )

    rep = BasicReport(
        kwp=round(p_final, 3),
        annual_kwh=round(ea_gen, 2),
        savings_bs_year=round(aa, 2),
        estimated_cost_bs=round(ct, 2),
        roi_years=(round(roi_years, 2) if roi_years is not None else None),
        hsp_annual_used=round(hsp_annual, 2),

        equivalent_years_of_current_bill=(
            round(equivalent_years_of_current_bill, 2)
            if equivalent_years_of_current_bill is not None
            else None
        ),
        current_bill_annual_bs=round(current_bill_annual_bs, 2),
        grid_cost_25y_bs=round(grid_cost_25y, 2),
        solar_cost_25y_bs=round(solar_cost_25y, 2),
        net_savings_25y_bs=round(net_savings_25y, 2),

        tariff_bs_kwh=round(tf_for_calc, 4),
        tariff_valid=tariff_valid,
        tariff_note=tariff_note,
        van_bs=round(van, 2),
        tir_pct=(round(tir_pct, 2) if tir_pct is not None else None),
        lcoe_bs_kwh=round(lcoe_v, 4),

        area_m2=round(area_m2, 2),
        category=category_norm,
        tier="standard",

        max_kwp_by_roof=round(p_inst, 3),
        kwp_needed_for_100pct=round(p_need_100, 3),
        max_coverage_fraction_by_roof=round(max_cov_roof_capped, 3),
        recommended_coverage_fraction=round(applied_coverage_fraction, 3),
        guidance_note=guidance_note,
        roof_limit_reached=roof_limit_reached,
        required_area_m2=round(ar, 2),
        usable_area_m2=round(area_m2, 2),

        co2_avoided_annual_kg=round(co2_avoided_annual, 2),
        co2_avoided_25y_kg=round(co2_avoided_25y, 2),
        carbon_footprint_initial_kg=round(carbon_footprint_initial, 2),
        net_co2_benefit_25y_kg=round(net_co2_benefit_25y, 2),
        trees_equivalent=round(trees_equivalent, 2),
        gasoline_equivalent_liters=round(gasoline_equivalent_liters, 2),
    )

    return asdict(rep)