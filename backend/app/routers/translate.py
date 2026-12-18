"""
Translation Router — batched UI translation for English and major Indian languages.
Batches uncached strings into minimal concurrent HTTP calls with in-memory caching.
"""

import asyncio
from typing import Dict, List
import httpx
from fastapi import APIRouter, HTTPException

from app.schemas import LanguageInfo, TranslateBatchRequest, TranslateBatchResponse

router = APIRouter()

SUPPORTED_LANGUAGES: List[LanguageInfo] = [
    LanguageInfo(code="en", name="English", native="English"),
    LanguageInfo(code="hi", name="Hindi", native="हिन्दी"),
    LanguageInfo(code="gu", name="Gujarati", native="ગુજરાતી"),
    LanguageInfo(code="mr", name="Marathi", native="मराठी"),
    LanguageInfo(code="pa", name="Punjabi", native="ਪੰਜਾਬੀ"),
    LanguageInfo(code="bn", name="Bengali", native="বাংলা"),
    LanguageInfo(code="ta", name="Tamil", native="தமிழ்"),
    LanguageInfo(code="te", name="Telugu", native="తెలుగు"),
    LanguageInfo(code="kn", name="Kannada", native="ಕನ್ನಡ"),
    LanguageInfo(code="ml", name="Malayalam", native="മലയാളം"),
]

SUPPORTED_LANG_CODES = {lang.code.lower(): lang.code for lang in SUPPORTED_LANGUAGES}

_TRANSLATION_CACHE: Dict[tuple[str, str], str] = {}

DOMAIN_TRANSLATIONS: Dict[str, Dict[str, str]] = {
    "crop.groundnut": {
        "en": "Groundnut", "hi": "मूंगफली", "gu": "મગફળી", "mr": "भुईमूग", "pa": "ਮੂੰਗਫਲੀ",
        "bn": "চিনাবাদাম", "ta": "நிலக்கடலை", "te": "వేరుశనగ", "kn": "ನೆಲಗಡಲೆ", "ml": "നിലക്കടല",
    },
    "crop.cotton": {
        "en": "Cotton", "hi": "कपास", "gu": "કપાસ", "mr": "कापूस", "pa": "ਕਪਾਹ",
        "bn": "তুলা", "ta": "பருத்தி", "te": "పత్తి", "kn": "ಹತ್ತಿ", "ml": "പരുത്തി",
    },
    "crop.wheat": {
        "en": "Wheat", "hi": "गेहूँ", "gu": "ઘઉં", "mr": "गहू", "pa": "ਕਣਕ",
        "bn": "গম", "ta": "கோதுமை", "te": "గోధుమ", "kn": "ಗೋಧಿ", "ml": "ഗോതമ്പ്",
    },
    "crop.maize": {
        "en": "Maize", "hi": "मक्का", "gu": "મકાઈ", "mr": "मका", "pa": "ਮੱਕੀ",
        "bn": "ভুট্টা", "ta": "மக்காச்சோளம்", "te": "మొక్కజొన్న", "kn": "ಮೆಕ್ಕೆಜೋಳ", "ml": "ചോളം",
    },
    "crop.mustard": {
        "en": "Mustard", "hi": "सरसों", "gu": "સરસવ", "mr": "मोहरी", "pa": "ਸਰ੍ਹੋਂ",
        "bn": "সরিষা", "ta": "கடுகு", "te": "ఆవాలు", "kn": "ಸಾಸಿವೆ", "ml": "കടുക്",
    },
    "crop.bajra": {
        "en": "Bajra", "hi": "बाजरा", "gu": "બાજરી", "mr": "बाजरी", "pa": "ਬਾਜਰਾ",
        "bn": "বাজরা", "ta": "கம்பு", "te": "సజ్జలు", "kn": "ಸಜ್ಜೆ", "ml": "കമ്പ്",
    },
    "crop.paddy": {
        "en": "Paddy", "hi": "धान", "gu": "ડાંગર", "mr": "भात", "pa": "ਝੋਨਾ",
        "bn": "ধান", "ta": "நெல்", "te": "వరి", "kn": "ಭತ್ತ", "ml": "നെല്ല്",
    },
    "market.anand": {
        "en": "Anand", "hi": "आनंद", "gu": "આણંદ", "mr": "आनंद", "pa": "ਆਨੰਦ",
        "bn": "আনন্দ", "ta": "ஆனந்த்", "te": "ఆనంద్", "kn": "ಆನಂದ್", "ml": "ആനന്ദ്",
    },
    "market.rajkot": {
        "en": "Rajkot", "hi": "राजकोट", "gu": "રાજકોટ", "mr": "राजकोट", "pa": "ਰਾਜਕੋਟ",
        "bn": "রাজকোট", "ta": "ராஜ்கோட்", "te": "రాజ్‌కోట్", "kn": "ರಾಜ್‌ಕೋಟ್", "ml": "രാജ്കോട്ട്",
    },
    "market.gondal": {
        "en": "Gondal", "hi": "गोंडल", "gu": "ગોંડલ", "mr": "गोंडल", "pa": "ਗੋਂਡਲ",
        "bn": "গোন্ডল", "ta": "கோண்டல்", "te": "గొండాల్", "kn": "ಗೊಂಡಲ್", "ml": "ഗോണ്ടൽ",
    },
    "market.ahmedabad": {
        "en": "Ahmedabad", "hi": "अहमदाबाद", "gu": "અમદાવાદ", "mr": "अहमदाबाद", "pa": "ਅਹਿਮਦਾਬਾਦ",
        "bn": "আহমেদাবাদ", "ta": "அகமதாபாத்", "te": "అహ్మదాబాద్", "kn": "ಅಹಮದಾಬಾದ್", "ml": "അഹമ്മദാബാദ്",
    },
    "market.unjha": {
        "en": "Unjha", "hi": "उंझा", "gu": "ઊંઝા", "mr": "उंझा", "pa": "ਉਂਝਾ",
        "bn": "উনঝা", "ta": "உன்ஜா", "te": "ఉంఝా", "kn": "ಉಂಜಾ", "ml": "ഉൻഝാ",
    },
    "market.all markets": {
        "en": "All Markets", "hi": "सभी मंडियां", "gu": "બધા બજારો", "mr": "सर्व बाजारपेठा", "pa": "ਸਾਰੀਆਂ ਮੰਡੀਆਂ",
        "bn": "সব বাজার", "ta": "அனைத்து சந்தைகள்", "te": "అన్ని మార్కెట్లు", "kn": "ಎಲ್ಲಾ ಮಾರುಕಟ್ಟೆಗಳು", "ml": "എല്ലാ വിപണികളും",
    },
    "season.kharif": {
        "en": "Kharif", "hi": "ख़रीफ़", "gu": "ખરીફ", "mr": "खरीप", "pa": "ਸਾਉਣੀ",
        "bn": "খরিফ", "ta": "காரீஃப்", "te": "ఖరీఫ్", "kn": "ಖಾರಿಫ್", "ml": "ഖാരിഫ്",
    },
    "season.rabi": {
        "en": "Rabi", "hi": "रबी", "gu": "રબી", "mr": "रबी", "pa": "ਰਬੀ",
        "bn": "রাবি", "ta": "ரபி", "te": "రబీ", "kn": "ರಬಿ", "ml": "റാബി",
    },
    "season.zaid": {
        "en": "Zaid", "hi": "ज़ायद", "gu": "જાયદ", "mr": "उन्हाळी", "pa": "ਜ਼ਾਇਦ",
        "bn": "জায়েদ", "ta": "சாயித்", "te": "జయాద్", "kn": "ಜೈದ್", "ml": "സെയ്ദ്",
    },
    "category.oilseed": {
        "en": "Oilseed", "hi": "तिलहन", "gu": "તેલીબિયાં", "mr": "तेलबिया", "pa": "ਤੇਲ ਬੀਜ",
        "bn": "তৈলবীজ", "ta": "எண்ணெய்வித்து", "te": "నూనెగింజలు", "kn": "ಎಣ್ಣೆಕಾಳು", "ml": "എണ്ണക്കുരു",
    },
    "category.fiber": {
        "en": "Fiber", "hi": "रेशा", "gu": "રેસા", "mr": "तंतू", "pa": "ਰੇਸ਼ਾ",
        "bn": "তন্তু", "ta": "நார்", "te": "నార", "kn": "ನಾರು", "ml": "നാര്",
    },
    "category.cereal": {
        "en": "Cereal", "hi": "अनाज", "gu": "અનાજ", "mr": "तृणधान्य", "pa": "ਅਨਾਜ",
        "bn": "শস্য", "ta": "தானியம்", "te": "తృణధాన్యం", "kn": "ಧಾನ್ಯ", "ml": "ധാന്യം",
    },
    "category.pulse": {
        "en": "Pulse", "hi": "दलहन", "gu": "કઠોળ", "mr": "कडधान्य", "pa": "ਦਾਲਾਂ",
        "bn": "ডাল", "ta": "பருப்பு", "te": "పప్పుధాన్యం", "kn": "ಬೇಳೆಕಾಳು", "ml": "പയർവർഗ്ഗം",
    },
    "category.spice": {
        "en": "Spice", "hi": "मसाला", "gu": "મસાલા", "mr": "मसाला", "pa": "ਮਸਾਲਾ",
        "bn": "মসলা", "ta": "மசாலா", "te": "మసాలా", "kn": "ಮಸಾಲೆ", "ml": "സുഗന്ധവ്യഞ്ജനം",
    },
    "unit.quintal": {
        "en": "quintal", "hi": "क्विंटल", "gu": "ક્વિન્ટલ", "mr": "क्विंटल", "pa": "ਕੁਇੰਟਲ",
        "bn": "কুইন্টাল", "ta": "குவிண்டால்", "te": "క్వింటాల్", "kn": "ಕ್ವಿಂಟಲ್", "ml": "ക്വിന്റൽ",
    },
    "unit.kg": {
        "en": "kg", "hi": "किग्रा", "gu": "કિગ્રા", "mr": "किलो", "pa": "ਕਿਲੋ",
        "bn": "কেজি", "ta": "கிலோ", "te": "కిలో", "kn": "ಕೆಜಿ", "ml": "കിലോ",
    },
    "unit.acre": {
        "en": "acre", "hi": "एकड़", "gu": "એકર", "mr": "एकर", "pa": "ਏਕੜ",
        "bn": "একর", "ta": "ஏக்கர்", "te": "ఎకరం", "kn": "ಎಕರೆ", "ml": "ഏക്കർ",
    },
}


def normalize_lang_code(raw_lang: str | None) -> str:
    code = (raw_lang or "en").strip().lower()
    return SUPPORTED_LANG_CODES.get(code, "en")


def translate_domain_term(prefix: str, value: str | None, target_lang: str) -> str:
    if not value:
        return ""
    clean = str(value).strip()
    if target_lang == "en":
        return clean
    entry = DOMAIN_TRANSLATIONS.get(f"{prefix}.{clean.lower()}")
    if entry and target_lang in entry:
        return entry[target_lang]
    return clean


async def translate_dict(target_lang: str, texts: Dict[str, str]) -> Dict[str, str]:
    """Translate a dictionary using curated domain cache + fast batched Google translation."""
    target = normalize_lang_code(target_lang)
    if target == "en" or not texts:
        return dict(texts)

    result: Dict[str, str] = {}
    uncached_items: List[tuple[str, str]] = []

    for k, v in texts.items():
        if not v:
            result[k] = ""
            continue
        cached = _TRANSLATION_CACHE.get((target, v))
        if cached is not None:
            result[k] = cached
        else:
            uncached_items.append((k, v))

    if uncached_items:
        chunk_size = 25
        chunks = [uncached_items[i:i + chunk_size] for i in range(0, len(uncached_items), chunk_size)]
        async with httpx.AsyncClient() as client:
            translated_chunks = await asyncio.gather(
                *(_translate_chunk(client, [val for _, val in ch], target) for ch in chunks)
            )
        for ch, tr_list in zip(chunks, translated_chunks):
            for (k, _), tr in zip(ch, tr_list):
                result[k] = tr

    return result


@router.get("/languages", response_model=List[LanguageInfo])
def list_languages():
    return SUPPORTED_LANGUAGES


async def _translate_single(client: httpx.AsyncClient, text: str, target_lang: str) -> str:
    cache_key = (target_lang, text)
    if cache_key in _TRANSLATION_CACHE:
        return _TRANSLATION_CACHE[cache_key]
    try:
        resp = await client.get(
            "https://translate.googleapis.com/translate_a/single",
            params={"client": "gtx", "sl": "en", "tl": target_lang, "dt": "t", "q": text},
            timeout=6.0,
        )
        if resp.status_code == 200:
            data = resp.json()
            if isinstance(data, list) and data and isinstance(data[0], list):
                translated = "".join(seg[0] for seg in data[0] if seg and seg[0])
                if translated:
                    _TRANSLATION_CACHE[cache_key] = translated
                    return translated
    except Exception:
        pass
    return text


async def _translate_chunk(client: httpx.AsyncClient, texts: List[str], target_lang: str) -> List[str]:
    """Translate up to ~25 single-line UI phrases in one HTTP call using newline batching."""
    if len(texts) == 1:
        return [await _translate_single(client, texts[0], target_lang)]

    sanitized = [t.replace("\n", " ") for t in texts]
    joined = "\n".join(sanitized)
    try:
        resp = await client.get(
            "https://translate.googleapis.com/translate_a/single",
            params={"client": "gtx", "sl": "en", "tl": target_lang, "dt": "t", "q": joined},
            timeout=8.0,
        )
        if resp.status_code == 200:
            data = resp.json()
            if isinstance(data, list) and data and isinstance(data[0], list):
                full_out = "".join(seg[0] for seg in data[0] if seg and seg[0])
                lines = [line.strip() for line in full_out.split("\n")]
                if len(lines) == len(texts):
                    for src, tr in zip(texts, lines):
                        _TRANSLATION_CACHE[(target_lang, src)] = tr
                    return lines
    except Exception:
        pass

    # Clean concurrent fallback if line count mismatched
    return list(await asyncio.gather(*(_translate_single(client, t, target_lang) for t in texts)))


@router.post("/batch", response_model=TranslateBatchResponse)
async def translate_batch(payload: TranslateBatchRequest):
    """Translate a dictionary of UI strings into one of the supported Indian languages."""
    raw_target = payload.target_lang.strip()
    target = SUPPORTED_LANG_CODES.get(raw_target.lower())
    if not target:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported language '{raw_target}'. Only curated Indian languages and English are supported.",
        )
    if target == "en":
        return TranslateBatchResponse(target_lang="en", translations=payload.texts)

    result = await translate_dict(target, payload.texts)
    return TranslateBatchResponse(target_lang=target, translations=result)
