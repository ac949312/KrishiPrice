"""
Export Router — multilingual CSV and HarfBuzz-shaped Noto Sans PDF report generation.
Supports English and all 9 curated Indian languages with UTF-8 BOM CSVs and native script PDFs.
"""

import csv
import io
from datetime import date
from pathlib import Path
from typing import Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response, StreamingResponse
from fpdf import FPDF
from fpdf.enums import XPos, YPos
from fpdf.fonts import FontFace
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.ml.predict import predict_forecast
from app.models import Crop, Market, MarketPrice
from app.routers.profit import _compute_profit
from app.routers.translate import normalize_lang_code, translate_dict, translate_domain_term
from app.schemas import ProfitRequest

router = APIRouter()

FONTS_DIR = Path(__file__).resolve().parent.parent / "fonts"

INDIC_FONT_MAP = {
    "hi": ("NotoSansDevanagari-Regular.ttf", "NotoSansDevanagari-Bold.ttf"),
    "mr": ("NotoSansDevanagari-Regular.ttf", "NotoSansDevanagari-Bold.ttf"),
    "gu": ("NotoSansGujarati-Regular.ttf", "NotoSansGujarati-Bold.ttf"),
    "pa": ("NotoSansGurmukhi-Regular.ttf", "NotoSansGurmukhi-Regular.ttf"),
    "bn": ("NotoSansBengali-Regular.ttf", "NotoSansBengali-Regular.ttf"),
    "ta": ("NotoSansTamil-Regular.ttf", "NotoSansTamil-Regular.ttf"),
    "te": ("NotoSansTelugu-Regular.ttf", "NotoSansTelugu-Regular.ttf"),
    "kn": ("NotoSansKannada-Regular.ttf", "NotoSansKannada-Regular.ttf"),
    "ml": ("NotoSansMalayalam-Regular.ttf", "NotoSansMalayalam-Regular.ttf"),
}


async def _resolve_term(prefix: str, value: Optional[str], lang: str, fallback_dyn: Dict[str, str]) -> str:
    """Resolve crop/market/domain name using verified dictionary first, falling back to batch cache."""
    if not value:
        return ""
    clean = str(value).strip()
    if lang == "en":
        return clean
    direct = translate_domain_term(prefix, clean, lang)
    if direct != clean:
        return direct
    key = f"{prefix}:{clean}"
    if key in fallback_dyn:
        return fallback_dyn[key]
    tr = await translate_dict(lang, {key: clean})
    return tr.get(key, clean)


def _create_pdf(lang: str) -> tuple[FPDF, str]:
    """Initialize A4 FPDF with HarfBuzz shaping and matching Noto Sans + Indic fonts."""
    pdf = FPDF(format="A4", unit="mm")
    pdf.set_auto_page_break(auto=True, margin=16)
    pdf.set_margins(15, 14, 15)
    pdf.set_text_shaping(use_shaping_engine=True)

    noto_reg = FONTS_DIR / "NotoSans-Regular.ttf"
    noto_bold = FONTS_DIR / "NotoSans-Bold.ttf"
    pdf.add_font("Noto", "", str(noto_reg))
    pdf.add_font("Noto", "B", str(noto_bold if noto_bold.exists() else noto_reg))

    primary_family = "Noto"
    if lang in INDIC_FONT_MAP:
        reg_name, bold_name = INDIC_FONT_MAP[lang]
        reg_path = FONTS_DIR / reg_name
        bold_path = FONTS_DIR / bold_name
        if reg_path.exists():
            pdf.add_font("NotoIndic", "", str(reg_path))
            pdf.add_font("NotoIndic", "B", str(bold_path if bold_path.exists() else reg_path))
            primary_family = "NotoIndic"
            pdf.set_fallback_fonts(["Noto"])

    pdf.add_page()
    return pdf, primary_family


def _draw_pdf_header(pdf: FPDF, font_family: str, title: str, subtitle: str) -> None:
    """Draw a clean deep-emerald KrishiPrice banner with a gold accent rule."""
    pdf.set_fill_color(6, 78, 59)  # #064e3b
    pdf.rect(0, 0, 210, 25, style="F")
    pdf.set_fill_color(245, 158, 11)  # #f59e0b amber accent stripe
    pdf.rect(0, 25, 210, 1.2, style="F")

    pdf.set_xy(15, 5)
    pdf.set_text_color(110, 231, 183)
    pdf.set_font("Noto", "B", 8.5)
    pdf.cell(0, 4.5, "KRISHIPRICE  |  APMC INTELLIGENCE", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.set_x(15)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font(font_family, "B", 14)
    pdf.multi_cell(180, 6, title)

    if subtitle:
        pdf.set_x(15)
        pdf.set_text_color(209, 250, 229)
        pdf.set_font(font_family, "", 8.5)
        pdf.cell(0, 4.5, subtitle, new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.set_y(30)
    pdf.set_text_color(15, 23, 42)


def _draw_section_title(pdf: FPDF, font_family: str, title: str) -> None:
    pdf.set_font(font_family, "B", 11)
    pdf.set_text_color(6, 78, 59)
    pdf.cell(0, 6.5, title, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
    pdf.set_text_color(15, 23, 42)


def _draw_disclaimer(pdf: FPDF, font_family: str, title: str, body: str, source_line: str) -> None:
    if pdf.get_y() > 258:
        pdf.add_page()
    pdf.ln(2)
    start_y = pdf.get_y()
    pdf.set_fill_color(255, 251, 235)
    pdf.set_draw_color(252, 211, 77)
    pdf.set_xy(15, start_y)
    pdf.set_font(font_family, "B", 9.2)
    pdf.set_text_color(146, 64, 14)
    pdf.cell(180, 5.5, f"  {title}", border="LTR", fill=True, new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.set_x(15)
    pdf.set_font(font_family, "", 8.2)
    pdf.set_text_color(120, 53, 15)
    pdf.multi_cell(180, 4.2, f"  {body}", border="LBR", fill=True, padding=(0, 2.5, 2, 2.5))

    pdf.ln(2.5)
    pdf.set_font(font_family, "", 8)
    pdf.set_text_color(100, 116, 139)
    pdf.cell(0, 4.5, source_line, new_x=XPos.LMARGIN, new_y=YPos.NEXT)


@router.get("/prices.csv")
async def export_prices_csv(
    crop_id: Optional[int] = None,
    market_id: Optional[int] = None,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    lang: str = Query("en"),
    db: Session = Depends(get_db),
):
    target_lang = normalize_lang_code(lang)

    query = db.query(
        MarketPrice.date,
        Crop.name.label("crop"),
        Market.name.label("market"),
        MarketPrice.min_price,
        MarketPrice.max_price,
        MarketPrice.modal_price,
        MarketPrice.arrival_qty,
        MarketPrice.source,
    ).join(
        Crop, MarketPrice.crop_id == Crop.id
    ).join(
        Market, MarketPrice.market_id == Market.id
    )

    if crop_id:
        query = query.filter(MarketPrice.crop_id == crop_id)
    if market_id:
        query = query.filter(MarketPrice.market_id == market_id)
    if start_date:
        query = query.filter(MarketPrice.date >= start_date)
    if end_date:
        query = query.filter(MarketPrice.date <= end_date)

    rows = query.order_by(MarketPrice.date.desc()).limit(5000).all()

    labels = {
        "h_date": "Date",
        "h_crop": "Crop",
        "h_market": "APMC Market",
        "h_min": "Min Price (Rs/qtl)",
        "h_max": "Max Price (Rs/qtl)",
        "h_modal": "Modal Price (Rs/qtl)",
        "h_arrival": "Arrival Qty (qtl)",
        "h_source": "Source",
    }
    if target_lang != "en":
        distinct_crops = {r.crop for r in rows if r.crop}
        distinct_markets = {r.market for r in rows if r.market}
        to_batch = dict(labels)
        for cname in distinct_crops:
            if translate_domain_term("crop", cname, target_lang) == cname:
                to_batch[f"crop:{cname}"] = cname
        for mname in distinct_markets:
            if translate_domain_term("market", mname, target_lang) == mname:
                to_batch[f"market:{mname}"] = mname
        tr = await translate_dict(target_lang, to_batch)
        labels = {k: tr.get(k, v) for k, v in labels.items()}
        crop_map = {c: translate_domain_term("crop", c, target_lang) for c in distinct_crops}
        for c in distinct_crops:
            if crop_map[c] == c and f"crop:{c}" in tr:
                crop_map[c] = tr[f"crop:{c}"]
        market_map = {m: translate_domain_term("market", m, target_lang) for m in distinct_markets}
        for m in distinct_markets:
            if market_map[m] == m and f"market:{m}" in tr:
                market_map[m] = tr[f"market:{m}"]
    else:
        crop_map = {}
        market_map = {}

    output = io.StringIO()
    if target_lang != "en":
        output.write("\ufeff")  # UTF-8 BOM for Microsoft Excel compatibility with Indian scripts

    writer = csv.writer(output)
    writer.writerow([
        labels["h_date"], labels["h_crop"], labels["h_market"],
        labels["h_min"], labels["h_max"], labels["h_modal"],
        labels["h_arrival"], labels["h_source"],
    ])

    for row in rows:
        writer.writerow([
            row.date,
            crop_map.get(row.crop, row.crop),
            market_map.get(row.market, row.market),
            row.min_price,
            row.max_price,
            row.modal_price,
            row.arrival_qty or "",
            row.source,
        ])

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f"attachment; filename=krishiprice_prices_{target_lang}.csv"},
    )


@router.get("/analytics.csv")
async def export_analytics_csv(
    crop_id: int = Query(...),
    lang: str = Query("en"),
    db: Session = Depends(get_db),
):
    target_lang = normalize_lang_code(lang)

    results = db.query(
        Market.name.label("market"),
        func.avg(MarketPrice.modal_price).label("avg_price"),
        func.min(MarketPrice.modal_price).label("min_price"),
        func.max(MarketPrice.modal_price).label("max_price"),
        func.count(MarketPrice.id).label("record_count"),
    ).join(
        Market, MarketPrice.market_id == Market.id
    ).filter(
        MarketPrice.crop_id == crop_id,
    ).group_by(Market.name).order_by(func.avg(MarketPrice.modal_price).desc()).all()

    crop = db.query(Crop).filter(Crop.id == crop_id).first()
    crop_name_raw = crop.name if crop else "Unknown"

    labels = {
        "title": "Market Comparison Report",
        "h_market": "APMC Market",
        "h_avg": "Avg Price (Rs/qtl)",
        "h_min": "Min Price (Rs/qtl)",
        "h_max": "Max Price (Rs/qtl)",
        "h_count": "Record Count",
    }

    if target_lang != "en":
        to_batch = dict(labels)
        if translate_domain_term("crop", crop_name_raw, target_lang) == crop_name_raw:
            to_batch["crop_title"] = crop_name_raw
        for r in results:
            if translate_domain_term("market", r.market, target_lang) == r.market:
                to_batch[f"market:{r.market}"] = r.market
        tr = await translate_dict(target_lang, to_batch)
        labels = {k: tr.get(k, v) for k, v in labels.items()}
        crop_label = translate_domain_term("crop", crop_name_raw, target_lang)
        if crop_label == crop_name_raw and "crop_title" in tr:
            crop_label = tr["crop_title"]
        market_map = {}
        for r in results:
            m_tr = translate_domain_term("market", r.market, target_lang)
            market_map[r.market] = tr.get(f"market:{r.market}", m_tr) if m_tr == r.market else m_tr
    else:
        crop_label = crop_name_raw
        market_map = {}

    output = io.StringIO()
    if target_lang != "en":
        output.write("\ufeff")

    writer = csv.writer(output)
    writer.writerow([f"{labels['title']} - {crop_label}"])
    writer.writerow([labels["h_market"], labels["h_avg"], labels["h_min"], labels["h_max"], labels["h_count"]])
    for r in results:
        writer.writerow([
            market_map.get(r.market, r.market),
            round(float(r.avg_price), 2),
            float(r.min_price),
            float(r.max_price),
            int(r.record_count),
        ])

    output.seek(0)
    return StreamingResponse(
        iter([output.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f"attachment; filename=krishiprice_analytics_{crop_name_raw.lower()}_{target_lang}.csv"},
    )


@router.get("/report.pdf")
async def export_report_pdf(
    crop_id: int = Query(...),
    market_id: Optional[int] = Query(None),
    lang: str = Query("en"),
    include_forecast: bool = Query(False),
    horizon_days: int = Query(30, ge=7, le=90),
    db: Session = Depends(get_db),
):
    """Generate a localized agricultural analysis (and optional ML forecast) PDF report."""
    target_lang = normalize_lang_code(lang)
    crop = db.query(Crop).filter(Crop.id == crop_id).first()
    if not crop:
        raise HTTPException(status_code=404, detail="Crop not found")

    query = db.query(MarketPrice).filter(MarketPrice.crop_id == crop_id)
    if market_id:
        query = query.filter(MarketPrice.market_id == market_id)

    prices = query.order_by(MarketPrice.date).all()

    raw_market_name = "All Markets"
    if market_id:
        market = db.query(Market).filter(Market.id == market_id).first()
        raw_market_name = market.name if market else "Unknown"

    if prices:
        modal_prices = [p.modal_price for p in prices]
        avg_price = sum(modal_prices) / len(modal_prices)
        min_price = min(modal_prices)
        max_price = max(modal_prices)
        latest_price = prices[-1].modal_price
        first_price = prices[0].modal_price
        change_pct = ((latest_price - first_price) / first_price * 100) if first_price > 0 else 0
        record_count = len(prices)
        start_str, end_str = str(prices[0].date), str(prices[-1].date)
    else:
        avg_price = min_price = max_price = latest_price = change_pct = 0
        record_count = 0
        start_str = end_str = ""

    comp_rows = db.query(
        Market.name,
        func.avg(MarketPrice.modal_price),
        func.min(MarketPrice.modal_price),
        func.max(MarketPrice.modal_price),
        func.count(MarketPrice.id),
    ).join(Market, MarketPrice.market_id == Market.id).filter(
        MarketPrice.crop_id == crop_id
    ).group_by(Market.name).order_by(func.avg(MarketPrice.modal_price).desc()).all()

    forecast_result = None
    if include_forecast and market_id:
        fc = predict_forecast(db, crop_id, market_id, horizon_days, force_retrain=False)
        if "error" not in fc:
            forecast_result = fc

    texts = {
        "doc_title": "Agricultural Market Analysis Report",
        "summary_heading": "Price Analysis Summary",
        "crop": "Crop",
        "market_scope": "Market Scope",
        "date_range": "Date Range",
        "to_word": "to",
        "no_data": "No data available",
        "total_obs": "Total Observations",
        "avg_modal": "Average Modal Price",
        "min_modal": "Minimum Modal Price",
        "max_modal": "Maximum Modal Price",
        "latest_price": "Latest Recorded Price",
        "period_change": "Overall Period Change",
        "comp_heading": "Market-Wise Historical Price Comparison",
        "col_market": "APMC Market",
        "col_avg": "Avg Price",
        "col_min": "Min Price",
        "col_max": "Max Price",
        "col_records": "Records",
        "fc_heading": "ML Price Forecast Summary (Random Forest)",
        "fc_horizon": "Forecast Horizon",
        "fc_days": "Days",
        "fc_first": "Day 1 Prediction",
        "fc_end": "End of Horizon",
        "fc_avg": "Horizon Average",
        "fc_accuracy": "Holdout Accuracy (MAPE)",
        "disclaimer_title": "Disclaimer",
        "disclaimer_body": (
            "This report is generated from historical market data. Market prices fluctuate, "
            "and historical trends do not guarantee future prices. ML forecasts are estimates, "
            "not guaranteed predictions. Profit calculations depend on user-entered assumptions. "
            "This system is a decision-support tool, not professional financial or agricultural advice."
        ),
        "source_label": "Data Source: AGMARKNET (data.gov.in)",
        "generated_label": "Generated",
    }

    dyn_batch: Dict[str, str] = {}
    if target_lang != "en":
        to_batch = dict(texts)
        if translate_domain_term("crop", crop.name, target_lang) == crop.name:
            to_batch[f"crop:{crop.name}"] = crop.name
        if crop.category and translate_domain_term("category", crop.category, target_lang) == crop.category:
            to_batch[f"category:{crop.category}"] = crop.category
        if crop.season and translate_domain_term("season", crop.season, target_lang) == crop.season:
            to_batch[f"season:{crop.season}"] = crop.season
        if translate_domain_term("market", raw_market_name, target_lang) == raw_market_name:
            to_batch[f"market:{raw_market_name}"] = raw_market_name
        for r in comp_rows:
            if translate_domain_term("market", r[0], target_lang) == r[0]:
                to_batch[f"market:{r[0]}"] = r[0]
        tr = await translate_dict(target_lang, to_batch)
        texts = {k: tr.get(k, v) for k, v in texts.items()}
        dyn_batch = tr

    crop_disp = await _resolve_term("crop", crop.name, target_lang, dyn_batch)
    cat_disp = await _resolve_term("category", crop.category, target_lang, dyn_batch) if crop.category else ""
    season_disp = await _resolve_term("season", crop.season, target_lang, dyn_batch) if crop.season else ""
    market_disp = await _resolve_term("market", raw_market_name, target_lang, dyn_batch)
    unit_disp = translate_domain_term("unit", "quintal", target_lang)

    meta_parts = [p for p in [cat_disp, season_disp] if p]
    crop_full = f"{crop_disp} ({', '.join(meta_parts)})" if meta_parts else crop_disp
    date_range_str = f"{start_str} – {end_str}" if prices else texts["no_data"]

    pdf, font_family = _create_pdf(target_lang)
    _draw_pdf_header(
        pdf,
        font_family,
        texts["doc_title"],
        f"{crop_disp}  |  {market_disp}  |  {date.today()}",
    )

    _draw_section_title(pdf, font_family, texts["summary_heading"])

    label_style = FontFace(emphasis="BOLD", color=(6, 95, 70), fill_color=(236, 253, 245))
    val_style = FontFace(color=(15, 23, 42), fill_color=(255, 255, 255))

    summary_rows = [
        (texts["crop"], crop_full),
        (texts["market_scope"], market_disp),
        (texts["date_range"], date_range_str),
        (texts["total_obs"], f"{record_count:,}"),
        (texts["avg_modal"], f"₹{avg_price:,.2f} / {unit_disp}"),
        (texts["min_modal"], f"₹{min_price:,.2f} / {unit_disp}"),
        (texts["max_modal"], f"₹{max_price:,.2f} / {unit_disp}"),
        (texts["latest_price"], f"₹{latest_price:,.2f} / {unit_disp}"),
        (texts["period_change"], f"{change_pct:+.2f}%"),
    ]

    pdf.set_font(font_family, "", 9)
    pdf.set_draw_color(203, 213, 225)
    with pdf.table(col_widths=(62, 118), first_row_as_headings=False, line_height=5.1, padding=(1.2, 2.8, 1.2, 2.8)) as tbl:
        for k, v in summary_rows:
            row = tbl.row()
            row.cell(k, style=label_style)
            row.cell(v, style=val_style)

    if forecast_result and forecast_result.get("forecast"):
        pdf.ln(3)
        _draw_section_title(pdf, font_family, texts["fc_heading"])
        pts = forecast_result["forecast"]
        fc_avg = sum(p["price"] for p in pts) / len(pts)
        mape = forecast_result.get("metrics", {}).get("mape", 0)
        fc_rows = [
            (texts["fc_horizon"], f"{horizon_days} {texts['fc_days']}"),
            (texts["fc_first"], f"₹{pts[0]['price']:,.2f} / {unit_disp}"),
            (texts["fc_end"], f"₹{pts[-1]['price']:,.2f} / {unit_disp}"),
            (texts["fc_avg"], f"₹{fc_avg:,.2f} / {unit_disp}"),
            (texts["fc_accuracy"], f"{mape}%"),
        ]
        pdf.set_font(font_family, "", 9)
        with pdf.table(col_widths=(62, 118), first_row_as_headings=False, line_height=5.1, padding=(1.2, 2.8, 1.2, 2.8)) as tbl:
            for k, v in fc_rows:
                row = tbl.row()
                row.cell(k, style=label_style)
                row.cell(v, style=val_style)

    if comp_rows:
        pdf.ln(3)
        _draw_section_title(pdf, font_family, texts["comp_heading"])
        head_style = FontFace(emphasis="BOLD", color=(255, 255, 255), fill_color=(6, 95, 70))
        zebra_style = FontFace(color=(15, 23, 42), fill_color=(248, 250, 252))

        pdf.set_font(font_family, "", 8.6)
        with pdf.table(
            col_widths=(48, 34, 34, 34, 30),
            text_align=("LEFT", "RIGHT", "RIGHT", "RIGHT", "RIGHT"),
            headings_style=head_style,
            line_height=5.0,
            padding=(1.2, 2.5, 1.2, 2.5),
        ) as tbl:
            hdr = tbl.row()
            hdr.cell(texts["col_market"])
            hdr.cell(texts["col_avg"])
            hdr.cell(texts["col_min"])
            hdr.cell(texts["col_max"])
            hdr.cell(texts["col_records"])

            for idx, r in enumerate(comp_rows):
                m_disp = await _resolve_term("market", r[0], target_lang, dyn_batch)
                rstyle = zebra_style if idx % 2 else val_style
                row = tbl.row()
                row.cell(m_disp, style=rstyle)
                row.cell(f"₹{float(r[1]):,.2f}", style=rstyle)
                row.cell(f"₹{float(r[2]):,.2f}", style=rstyle)
                row.cell(f"₹{float(r[3]):,.2f}", style=rstyle)
                row.cell(f"{int(r[4]):,}", style=rstyle)

    _draw_disclaimer(
        pdf,
        font_family,
        texts["disclaimer_title"],
        texts["disclaimer_body"],
        f"{texts['source_label']}   |   {texts['generated_label']}: {date.today()}",
    )

    pdf_bytes = bytes(pdf.output())
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=krishiprice_report_{crop.name.lower()}_{target_lang}.pdf"},
    )


@router.post("/profit-report.pdf")
async def export_profit_report_pdf(
    payload: ProfitRequest,
    lang: str = Query("en"),
    db: Session = Depends(get_db),
):
    """Generate a localized Farm Profit Plan & Break-Even PDF report in the farmer's language."""
    target_lang = normalize_lang_code(lang)
    computed = _compute_profit(payload, db)

    texts = {
        "doc_title": "Farm Profit & Break-Even Report",
        "summary_heading": "Economic Summary",
        "crop": "Crop",
        "market_scope": "Target APMC Market",
        "area_label": "Cultivated Area",
        "production_label": "Expected Production",
        "price_source": "Selling Price Source",
        "applied_price": "Selling Price Applied",
        "total_cost": "Total Production Cost",
        "expected_rev": "Expected Revenue",
        "net_profit": "Net Farm Profit",
        "roi_label": "Return on Investment (ROI)",
        "break_even": "Break-Even Selling Price",
        "cost_per_kg": "Production Cost per kg",
        "profit_per_acre": "Net Profit per acre",
        "status_label": "Margin Safety",
        "profitable": "Profitable above break-even",
        "below_even": "Below break-even",
        "costs_heading": "Input Cost Details",
        "col_category": "Expense Category",
        "col_amount": "Amount (₹)",
        "seed": "Seed",
        "fertilizer": "Fertilizer",
        "pesticide": "Pesticide",
        "labour": "Labour",
        "irrigation": "Irrigation",
        "machinery": "Machinery",
        "transportation": "Transport",
        "miscellaneous": "Misc",
        "disclaimer_title": "Note for Farmers",
        "disclaimer_body": (
            "Profit and break-even figures depend directly on your entered farm yield, "
            "input expenses, and chosen APMC rate or ML forecast estimate. Always verify "
            "live daily mandi quotes at your local APMC yard before final dispatch."
        ),
        "source_label": "Farm Economics Engine · AGMARKNET (data.gov.in)",
        "generated_label": "Generated",
    }

    dyn_batch: Dict[str, str] = {}
    if target_lang != "en":
        to_batch = dict(texts)
        if computed.crop_name and translate_domain_term("crop", computed.crop_name, target_lang) == computed.crop_name:
            to_batch[f"crop:{computed.crop_name}"] = computed.crop_name
        if computed.market_name and translate_domain_term("market", computed.market_name, target_lang) == computed.market_name:
            to_batch[f"market:{computed.market_name}"] = computed.market_name
        if computed.price_source:
            to_batch[f"ps:{computed.price_source}"] = computed.price_source
        tr = await translate_dict(target_lang, to_batch)
        texts = {k: tr.get(k, v) for k, v in texts.items()}
        dyn_batch = tr

    crop_disp = await _resolve_term("crop", computed.crop_name, target_lang, dyn_batch)
    market_disp = await _resolve_term("market", computed.market_name, target_lang, dyn_batch)
    unit_disp = translate_domain_term("unit", computed.production_unit, target_lang)
    kg_disp = translate_domain_term("unit", "kg", target_lang)
    acre_disp = translate_domain_term("unit", "acre", target_lang)
    price_src_disp = dyn_batch.get(f"ps:{computed.price_source}", computed.price_source)

    pdf, font_family = _create_pdf(target_lang)
    _draw_pdf_header(
        pdf,
        font_family,
        texts["doc_title"],
        f"{crop_disp}  |  {market_disp}  |  {date.today()}",
    )

    _draw_section_title(pdf, font_family, texts["summary_heading"])
    pdf.ln(1)

    label_style = FontFace(emphasis="BOLD", color=(6, 95, 70), fill_color=(236, 253, 245))
    val_style = FontFace(color=(15, 23, 42), fill_color=(255, 255, 255))

    summary_rows = [
        (texts["crop"], crop_disp),
        (texts["market_scope"], market_disp),
        (texts["area_label"], f"{payload.area} {acre_disp}" if payload.area else "—"),
        (texts["production_label"], f"{computed.expected_production:,.2f} {unit_disp}"),
        (texts["price_source"], str(price_src_disp)),
        (texts["applied_price"], f"₹{computed.selling_price:,.2f} / {unit_disp}"),
        (texts["total_cost"], f"₹{computed.total_cost:,.2f}"),
        (texts["expected_rev"], f"₹{computed.revenue:,.2f}"),
        (texts["net_profit"], f"₹{computed.profit:,.2f}"),
        (texts["roi_label"], f"{computed.roi:+.2f}%"),
        (texts["break_even"], f"₹{computed.break_even_price:,.2f} / {unit_disp}"),
        (texts["cost_per_kg"], f"₹{computed.cost_per_kg:,.2f} / {kg_disp}"),
        (texts["status_label"], texts["profitable"] if computed.selling_price > computed.break_even_price else texts["below_even"]),
    ]
    if computed.profit_per_acre is not None:
        summary_rows.append((texts["profit_per_acre"], f"₹{computed.profit_per_acre:,.2f} / {acre_disp}"))

    pdf.set_font(font_family, "", 9)
    pdf.set_draw_color(203, 213, 225)
    with pdf.table(col_widths=(68, 112), first_row_as_headings=False, line_height=5.0, padding=(1.2, 2.8, 1.2, 2.8)) as tbl:
        for k, v in summary_rows:
            row = tbl.row()
            row.cell(k, style=label_style)
            row.cell(v, style=val_style)

    pdf.ln(3)
    _draw_section_title(pdf, font_family, texts["costs_heading"])

    head_style = FontFace(emphasis="BOLD", color=(255, 255, 255), fill_color=(6, 95, 70))
    zebra_style = FontFace(color=(15, 23, 42), fill_color=(248, 250, 252))

    pdf.set_font(font_family, "", 8.8)
    with pdf.table(
        col_widths=(115, 65),
        text_align=("LEFT", "RIGHT"),
        headings_style=head_style,
        line_height=4.8,
        padding=(1.2, 2.8, 1.2, 2.8),
    ) as tbl:
        hdr = tbl.row()
        hdr.cell(texts["col_category"])
        hdr.cell(texts["col_amount"])
        for idx, (ckey, amt) in enumerate(computed.cost_breakdown.items()):
            rstyle = zebra_style if idx % 2 else val_style
            row = tbl.row()
            row.cell(texts.get(ckey, ckey.title()), style=rstyle)
            row.cell(f"₹{amt:,.2f}", style=rstyle)

    _draw_disclaimer(
        pdf,
        font_family,
        texts["disclaimer_title"],
        texts["disclaimer_body"],
        f"KrishiPrice {texts['source_label']}   |   {texts['generated_label']}: {date.today()}",
    )

    pdf_bytes = bytes(pdf.output())
    safe_crop = (computed.crop_name or "crop").lower().replace(" ", "_")
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=krishiprice_profit_plan_{safe_crop}_{target_lang}.pdf"},
    )
