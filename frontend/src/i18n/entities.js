import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import i18n, { SUPPORTED_LANG_CODES, getDynamicBundle, saveDynamicTranslations } from './index'
import { translateAPI } from '../api/endpoints'

// Pre-verified agricultural domain dictionary for all 10 curated languages
// Ensures instant, domain-accurate crop, market, season, category, and unit names.
const DOMAIN_MAP = {
  // Crops
  'crop.groundnut': {
    en: 'Groundnut', hi: 'मूंगफली', gu: 'મગફળી', mr: 'भुईमूग', pa: 'ਮੂੰਗਫਲੀ',
    bn: 'চিনাবাদাম', ta: 'நிலக்கடலை', te: 'వేరుశనగ', kn: 'ನೆಲಗಡಲೆ', ml: 'നിലക്കടല',
  },
  'crop.cotton': {
    en: 'Cotton', hi: 'कपास', gu: 'કપાસ', mr: 'कापूस', pa: 'ਕਪਾਹ',
    bn: 'তুলা', ta: 'பருத்தி', te: 'పత్తి', kn: 'ಹತ್ತಿ', ml: 'പരുത്തി',
  },
  'crop.wheat': {
    en: 'Wheat', hi: 'गेहूँ', gu: 'ઘઉં', mr: 'गहू', pa: 'ਕਣਕ',
    bn: 'গম', ta: 'கோதுமை', te: 'గోధుమ', kn: 'ಗೋಧಿ', ml: 'ഗോതമ്പ്',
  },
  'crop.maize': {
    en: 'Maize', hi: 'मक्का', gu: 'મકાઈ', mr: 'मका', pa: 'ਮੱਕੀ',
    bn: 'ভুট্টা', ta: 'மக்காச்சோளம்', te: 'మొక్కజొన్న', kn: 'ಮೆಕ್ಕೆಜೋಳ', ml: 'ചോളം',
  },
  'crop.mustard': {
    en: 'Mustard', hi: 'सरसों', gu: 'સરસવ', mr: 'मोहरी', pa: 'ਸਰ੍ਹੋਂ',
    bn: 'সরিষা', ta: 'கடுகு', te: 'ఆవాలు', kn: 'ಸಾಸಿವೆ', ml: 'കടുക്',
  },
  'crop.bajra': {
    en: 'Bajra', hi: 'बाजरा', gu: 'બાજરી', mr: 'बाजरी', pa: 'ਬਾਜਰਾ',
    bn: 'বাজরা', ta: 'கம்பு', te: 'సజ్జలు', kn: 'ಸಜ್ಜೆ', ml: 'കമ്പ്',
  },
  'crop.paddy': {
    en: 'Paddy', hi: 'धान', gu: 'ડાંગર', mr: 'भात', pa: 'ਝੋਨਾ',
    bn: 'ধান', ta: 'நெல்', te: 'వరి', kn: 'ಭತ್ತ', ml: 'നെല്ല്',
  },
  'crop.cumin': {
    en: 'Cumin', hi: 'जीरा', gu: 'જીરું', mr: 'जिरे', pa: 'ਜੀਰਾ',
    bn: 'জিরা', ta: 'சீரகம்', te: 'జీలకర్ర', kn: 'ಜೀರಿಗೆ', ml: 'ജീരകം',
  },
  'crop.castor': {
    en: 'Castor', hi: 'अरंडी', gu: 'એરંડા', mr: 'एरंड', pa: 'ਅਰਿੰਡ',
    bn: 'রেড়ি', ta: 'ஆமணக்கு', te: 'ఆముదం', kn: 'ಹರಳು', ml: 'ആവണക്ക്',
  },
  'crop.soybean': {
    en: 'Soybean', hi: 'सोयाबीन', gu: 'સોયાબીન', mr: 'सोयाबीन', pa: 'ਸੋਇਆਬੀਨ',
    bn: 'সয়াবিন', ta: 'சோயாபீன்ஸ்', te: 'సోయాబీన్', kn: 'ಸೋಯಾಬೀನ್', ml: 'സോയാബീൻ',
  },
  'crop.sesamum': {
    en: 'Sesamum', hi: 'तिल', gu: 'તલ', mr: 'तीळ', pa: 'ਤਿਲ',
    bn: 'তিল', ta: 'எள்', te: 'నువ్వులు', kn: 'ಎಳ್ಳು', ml: 'എള്ള്',
  },
  'crop.onion': {
    en: 'Onion', hi: 'प्याज', gu: 'ડુંગળી', mr: 'कांदा', pa: 'ਪਿਆਜ਼',
    bn: 'পেঁয়াজ', ta: 'வெங்காயம்', te: 'ఉల్లిపాయ', kn: 'ಈರುಳ್ಳಿ', ml: 'സവാള',
  },
  'crop.potato': {
    en: 'Potato', hi: 'आलू', gu: 'બટાકા', mr: 'बटाटा', pa: 'ਆਲੂ',
    bn: 'আলু', ta: 'உருளைக்கிழங்கு', te: 'బంగాళాదుంప', kn: 'ಆಲೂಗಡ್ಡೆ', ml: 'ഉരുളക്കിഴങ്ങ്',
  },
  'crop.chana': {
    en: 'Chana', hi: 'चना', gu: 'ચણા', mr: 'हरभरा', pa: 'ਛੋਲੇ',
    bn: 'ছোলা', ta: 'கொண்டைக்கடலை', te: 'శనగలు', kn: 'ಕಡಲೆ', ml: 'കടല',
  },
  'crop.tur': {
    en: 'Tur', hi: 'अरहर (तूर)', gu: 'તુવેર', mr: 'तूर', pa: 'ਅਰਹਰ',
    bn: 'অড়হর', ta: 'துவரை', te: 'కందులు', kn: 'ತೊಗರಿ', ml: 'തുവര',
  },

  // Markets, Districts, State
  'market.anand': {
    en: 'Anand', hi: 'आनंद', gu: 'આણંદ', mr: 'आनंद', pa: 'ਆਨੰਦ',
    bn: 'আনন্দ', ta: 'ஆனந்த்', te: 'ఆనంద్', kn: 'ಆನಂದ್', ml: 'ആനന്ദ്',
  },
  'market.rajkot': {
    en: 'Rajkot', hi: 'राजकोट', gu: 'રાજકોટ', mr: 'राजकोट', pa: 'ਰਾਜਕੋਟ',
    bn: 'রাজকোট', ta: 'ராஜ்கோட்', te: 'రాజ్‌కోట్', kn: 'ರಾಜ್‌ಕೋಟ್', ml: 'രാജ്കോട്ട്',
  },
  'market.gondal': {
    en: 'Gondal', hi: 'गोंडल', gu: 'ગોંડલ', mr: 'गोंडल', pa: 'ਗੋਂਡਲ',
    bn: 'গোন্ডল', ta: 'கோண்டல்', te: 'గొండాల్', kn: 'ಗೊಂಡಲ್', ml: 'ഗോണ്ടൽ',
  },
  'market.ahmedabad': {
    en: 'Ahmedabad', hi: 'अहमदाबाद', gu: 'અમદાવાદ', mr: 'अहमदाबाद', pa: 'ਅਹਿਮਦਾਬਾਦ',
    bn: 'আহমেদাবাদ', ta: 'அகமதாபாத்', te: 'అహ్మదాబాద్', kn: 'ಅಹಮದಾಬಾದ್', ml: 'അഹമ്മദാബാദ്',
  },
  'market.unjha': {
    en: 'Unjha', hi: 'उंझा', gu: 'ઊંઝા', mr: 'उंझा', pa: 'ਉਂਝਾ',
    bn: 'উনঝা', ta: 'உன்ஜா', te: 'ఉంఝా', kn: 'ಉಂಜಾ', ml: 'ഉൻഝാ',
  },
  'market.mehsana': {
    en: 'Mehsana', hi: 'मेहसाणा', gu: 'મહેસાણા', mr: 'मेहसाणा', pa: 'ਮੇਹਸਾਣਾ',
    bn: 'মেহসানা', ta: 'மெஹ்சானா', te: 'మెహసానా', kn: 'ಮೆಹಸಾನಾ', ml: 'മെഹ്സാന',
  },
  'market.surat': {
    en: 'Surat', hi: 'सूरत', gu: 'સુરત', mr: 'सूरत', pa: 'ਸੂਰਤ',
    bn: 'সুরাট', ta: 'சூரத்', te: 'సూరత్', kn: 'ಸೂರತ್', ml: 'സൂറത്ത്',
  },
  'market.gujarat': {
    en: 'Gujarat', hi: 'गुजरात', gu: 'ગુજરાત', mr: 'गुजरात', pa: 'ਗੁਜਰਾਤ',
    bn: 'গুজরাট', ta: 'குஜராத்', te: 'గుజరాత్', kn: 'ಗುಜರಾತ್', ml: 'ഗുജറാത്ത്',
  },
  'market.all markets': {
    en: 'All Markets', hi: 'सभी मंडियां', gu: 'બધા બજારો', mr: 'सर्व बाजारपेठा', pa: 'ਸਾਰੀਆਂ ਮੰਡੀਆਂ',
    bn: 'সব বাজার', ta: 'அனைத்து சந்தைகள்', te: 'అన్ని మార్కెట్లు', kn: 'ಎಲ್ಲಾ ಮಾರುಕಟ್ಟೆಗಳು', ml: 'എല്ലാ വിപണികളും',
  },

  // Seasons
  'season.kharif': {
    en: 'Kharif', hi: 'ख़रीफ़', gu: 'ખરીફ', mr: 'खरीप', pa: 'ਸਾਉਣੀ',
    bn: 'খরিফ', ta: 'காரீஃப்', te: 'ఖరీఫ్', kn: 'ಖಾರಿಫ್', ml: 'ഖാരിഫ്',
  },
  'season.rabi': {
    en: 'Rabi', hi: 'रबी', gu: 'રબી', mr: 'रबी', pa: 'ਰਬੀ',
    bn: 'রাবি', ta: 'ரபி', te: 'రబీ', kn: 'ರಬಿ', ml: 'റാബി',
  },
  'season.zaid': {
    en: 'Zaid', hi: 'ज़ायद', gu: 'જાયદ', mr: 'उन्हाळी', pa: 'ਜ਼ਾਇਦ',
    bn: 'জায়েদ', ta: 'சாயித்', te: 'జయాద్', kn: 'ಜೈದ್', ml: 'സെയ്ദ്',
  },

  // Categories
  'category.oilseed': {
    en: 'Oilseed', hi: 'तिलहन', gu: 'તેલીબિયાં', mr: 'तेलबिया', pa: 'ਤੇਲ ਬੀਜ',
    bn: 'তৈলবীজ', ta: 'எண்ணெய்வித்து', te: 'నూనెగింజలు', kn: 'ಎಣ್ಣೆಕಾಳು', ml: 'എണ്ണക്കുരു',
  },
  'category.fiber': {
    en: 'Fiber', hi: 'रेशा', gu: 'રેસા', mr: 'तंतू', pa: 'ਰੇਸ਼ਾ',
    bn: 'তন্তু', ta: 'நார்', te: 'నార', kn: 'ನಾರು', ml: 'നാര്',
  },
  'category.cereal': {
    en: 'Cereal', hi: 'अनाज', gu: 'અનાજ', mr: 'तृणधान्य', pa: 'ਅਨਾਜ',
    bn: 'শস্য', ta: 'தானியம்', te: 'తృణధాన్యం', kn: 'ಧಾನ್ಯ', ml: 'ധാന്യം',
  },
  'category.pulse': {
    en: 'Pulse', hi: 'दलहन', gu: 'કઠોળ', mr: 'कडधान्य', pa: 'ਦਾਲਾਂ',
    bn: 'ডাল', ta: 'பருப்பு', te: 'పప్పుధాన్యం', kn: 'ಬೇಳೆಕಾಳು', ml: 'പയർവർഗ്ഗം',
  },
  'category.spice': {
    en: 'Spice', hi: 'मसाला', gu: 'મસાલા', mr: 'मसाला', pa: 'ਮਸਾਲਾ',
    bn: 'মসলা', ta: 'மசாலா', te: 'మసాలా', kn: 'ಮಸಾಲೆ', ml: 'സുഗന്ധവ്യഞ്ജനം',
  },

  // Units
  'unit.quintal': {
    en: 'quintal', hi: 'क्विंटल', gu: 'ક્વિન્ટલ', mr: 'क्विंटल', pa: 'ਕੁਇੰਟਲ',
    bn: 'কুইন্টাল', ta: 'குவிண்டால்', te: 'క్వింటాల్', kn: 'ಕ್ವಿಂಟಲ್', ml: 'ക്വിന്റൽ',
  },
  'unit.qtl': {
    en: 'qtl', hi: 'क्विंटल', gu: 'ક્વિ.', mr: 'क्विं.', pa: 'ਕੁਇੰ.',
    bn: 'কুই.', ta: 'குவி.', te: 'క్వి.', kn: 'ಕ್ವಿ.', ml: 'ക്വി.',
  },
  'unit.kg': {
    en: 'kg', hi: 'किग्रा', gu: 'કિગ્રા', mr: 'किलो', pa: 'ਕਿਲੋ',
    bn: 'কেজি', ta: 'கிலோ', te: 'కిలో', kn: 'ಕೆಜಿ', ml: 'കിലോ',
  },
  'unit.acre': {
    en: 'acre', hi: 'एकड़', gu: 'એકર', mr: 'एकर', pa: 'ਏਕੜ',
    bn: 'একর', ta: 'ஏக்கர்', te: 'ఎకరం', kn: 'ಎಕರೆ', ml: 'ഏക്കർ',
  },

  // Roles
  'role.farmer': {
    en: 'Farmer', hi: 'किसान', gu: 'ખેડૂત', mr: 'शेतकरी', pa: 'ਕਿਸਾਨ',
    bn: 'কৃষক', ta: 'விவசாயி', te: 'రైతు', kn: 'ರೈತ', ml: 'കർഷകൻ',
  },
  'role.researcher': {
    en: 'Researcher', hi: 'शोधकर्ता', gu: 'સંશોધક', mr: 'संशोधक', pa: 'ਖੋਜਕਾਰ',
    bn: 'গবেষক', ta: 'ஆய்வாளர்', te: 'పరిశోధకుడు', kn: 'ಸಂಶೋಧಕ', ml: 'ഗവേഷകൻ',
  },
  'role.admin': {
    en: 'Admin', hi: 'एडमिन', gu: 'એડમિન', mr: 'प्रशासक', pa: 'ਐਡਮਿਨ',
    bn: 'অ্যাডমিন', ta: 'நிர்வாகி', te: 'అడ్మిన్', kn: 'ನಿರ್ವಾಹಕ', ml: 'അഡ്മിൻ',
  },

  // Months
  'month.january': {
    en: 'January', hi: 'जनवरी', gu: 'જાન્યુઆરી', mr: 'जानेवारी', pa: 'ਜਨਵਰੀ',
    bn: 'জানুয়ারি', ta: 'ஜனவரி', te: 'జనవరి', kn: 'ಜನವರಿ', ml: 'ജനുവരി',
  },
  'month.february': {
    en: 'February', hi: 'फ़रवरी', gu: 'ફેબ્રુઆરી', mr: 'फेब्रुवारी', pa: 'ਫ਼ਰਵਰੀ',
    bn: 'ফেব্রুয়ারি', ta: 'பிப்ரவரி', te: 'ఫిబ్రవరి', kn: 'ಫೆಬ್ರವರಿ', ml: 'ഫെബ്രുവരി',
  },
  'month.march': {
    en: 'March', hi: 'मार्च', gu: 'માર્ચ', mr: 'मार्च', pa: 'ਮਾਰਚ',
    bn: 'মার্চ', ta: 'மார்ச்', te: 'మార్చి', kn: 'ಮಾರ್ಚ್', ml: 'മാർച്ച്',
  },
  'month.april': {
    en: 'April', hi: 'अप्रैल', gu: 'એપ્રિલ', mr: 'एप्रिल', pa: 'ਅਪ੍ਰੈਲ',
    bn: 'এপ্রিল', ta: 'ஏப்ரல்', te: 'ఏప్రిల్', kn: 'ಏಪ್ರಿಲ್', ml: 'ഏപ്രിൽ',
  },
  'month.may': {
    en: 'May', hi: 'मई', gu: 'મે', mr: 'मे', pa: 'ਮਈ',
    bn: 'মে', ta: 'மே', te: 'మే', kn: 'ಮೇ', ml: 'മേയ്',
  },
  'month.june': {
    en: 'June', hi: 'जून', gu: 'જૂન', mr: 'जून', pa: 'ਜੂਨ',
    bn: 'জুন', ta: 'ஜூன்', te: 'జూన్', kn: 'ಜೂನ್', ml: 'ജൂൺ',
  },
  'month.july': {
    en: 'July', hi: 'जुलाई', gu: 'જુલાઈ', mr: 'जुलै', pa: 'ਜੁਲਾਈ',
    bn: 'জুলাই', ta: 'ஜூலை', te: 'జులై', kn: 'ಜುಲೈ', ml: 'ജൂലൈ',
  },
  'month.august': {
    en: 'August', hi: 'अगस्त', gu: 'ઓગસ્ટ', mr: 'ऑगस्ट', pa: 'ਅਗਸਤ',
    bn: 'আগস্ট', ta: 'ஆகஸ்ட்', te: 'ఆగస్టు', kn: 'ಆಗಸ್ಟ್', ml: 'ഓഗസ്റ്റ്',
  },
  'month.september': {
    en: 'September', hi: 'सितंबर', gu: 'સપ્ટેમ્બર', mr: 'सप्टेंबर', pa: 'ਸਤੰਬਰ',
    bn: 'সেপ্টেম্বর', ta: 'செப்டம்பர்', te: 'సెప్టెంబర్', kn: 'ಸೆಪ್ಟೆಂಬರ್', ml: 'സെപ്റ്റംബർ',
  },
  'month.october': {
    en: 'October', hi: 'अक्टूबर', gu: 'ઓક્ટોબર', mr: 'ऑक्टोबर', pa: 'ਅਕਤੂਬਰ',
    bn: 'অক্টোবর', ta: 'அக்டோபர்', te: 'అక్టోబర్', kn: 'ಅಕ್ಟೋಬರ್', ml: 'ഒക്ടോബർ',
  },
  'month.november': {
    en: 'November', hi: 'नवंबर', gu: 'નવેમ્બર', mr: 'नोव्हेंबर', pa: 'ਨਵੰਬਰ',
    bn: 'নভেম্বর', ta: 'நவம்பர்', te: 'నవంబర్', kn: 'ನವೆಂಬರ್', ml: 'നവംബർ',
  },
  'month.december': {
    en: 'December', hi: 'दिसंबर', gu: 'ડિસેમ્બર', mr: 'डिसेंबर', pa: 'ਦਸੰਬਰ',
    bn: 'ডিসেম্বর', ta: 'டிசம்பர்', te: 'డిసెంబర్', kn: 'ಡಿಸೆಂಬರ್', ml: 'ഡിസംബർ',
  },
}

// Micro-batched runtime cache for brand-new admin-added crops/markets & backend insights
const pendingByLang = new Map()
const attemptedDynamic = new Set()
const listeners = new Set()
let flushTimer = null

function notifyListeners() {
  listeners.forEach((cb) => cb())
}

async function flushDynamicQueue() {
  flushTimer = null
  const entries = Array.from(pendingByLang.entries())
  pendingByLang.clear()

  await Promise.all(
    entries.map(async ([lang, textMap]) => {
      if (!SUPPORTED_LANG_CODES.has(lang) || lang === 'en') return
      const payload = Object.fromEntries(textMap.entries())
      if (Object.keys(payload).length === 0) return
      try {
        const res = await translateAPI.batch(lang, payload)
        const tr = res.data?.translations || {}
        saveDynamicTranslations(lang, tr)
        notifyListeners()
      } catch {
        // Already marked attempted to avoid loops
      }
    })
  )
}

function scheduleDynamic(lang, key, rawText) {
  if (!rawText || lang === 'en' || !SUPPORTED_LANG_CODES.has(lang)) return
  const guardKey = `${lang}::${key}`
  if (attemptedDynamic.has(guardKey)) return
  attemptedDynamic.add(guardKey)

  if (!pendingByLang.has(lang)) pendingByLang.set(lang, new Map())
  pendingByLang.get(lang).set(key, rawText)

  if (!flushTimer) {
    flushTimer = setTimeout(flushDynamicQueue, 0)
  }
}

function lookupDomain(prefix, rawValue, lang) {
  if (!rawValue) return ''
  const trimmed = String(rawValue).trim()
  if (!trimmed) return ''
  const norm = trimmed.toLowerCase()
  const entry = DOMAIN_MAP[`${prefix}.${norm}`]
  if (entry) {
    return entry[lang] || entry.en || trimmed
  }
  return null
}

/**
 * React hook returning domain-aware entity translation helpers (`tCrop`, `tMarket`,
 * `tDomain`, `tDynamic`, `formatMonth`) synchronized with the active Indian language.
 */
export function useEntityTranslation() {
  const { i18n: i18nextInst, t } = useTranslation()
  const lang = i18nextInst.language || 'en'
  const [, setVersion] = useState(0)

  useEffect(() => {
    const bump = () => setVersion((v) => v + 1)
    listeners.add(bump)
    return () => listeners.delete(bump)
  }, [])

  const translateDyn = (rawText, prefix = 'dyn') => {
    if (!rawText) return ''
    const clean = String(rawText).trim()
    if (!clean || lang === 'en') return clean

    const dynKey = `${prefix}.${clean}`
    const bundle = getDynamicBundle(lang)
    if (bundle[dynKey]) return bundle[dynKey]

    scheduleDynamic(lang, dynKey, clean)
    return clean
  }

  const tCrop = (cropName) => {
    if (!cropName) return ''
    if (lang === 'en') return cropName
    const hit = lookupDomain('crop', cropName, lang)
    if (hit) return hit
    return translateDyn(cropName, 'dynCrop')
  }

  const tMarket = (marketName) => {
    if (!marketName) return ''
    const clean = String(marketName).trim()
    if (lang === 'en') return clean

    // Handle "<City> APMC" strings gracefully (e.g. Login preview rows)
    const apmcSuffixMatch = clean.match(/^(.+?)\s+APMC$/i)
    if (apmcSuffixMatch) {
      const city = tMarket(apmcSuffixMatch[1])
      return `${city} ${t('markets.apmcTag', 'APMC')}`
    }

    const hit = lookupDomain('market', clean, lang)
    if (hit) return hit
    return translateDyn(clean, 'dynMkt')
  }

  const tDomain = (prefix, value) => {
    if (!value) return ''
    const clean = String(value).trim()
    if (lang === 'en') return clean
    const hit = lookupDomain(prefix, clean, lang)
    if (hit) return hit
    return translateDyn(clean, `dyn_${prefix}`)
  }

  const formatMonthShort = (monthName) => {
    if (!monthName) return ''
    const translated = tDomain('month', monthName)
    // Only slice to 3 chars for pure ASCII Latin scripts so Indic vowel matras never break
    return /^[A-Za-z\s]+$/.test(translated) ? translated.slice(0, 3) : translated
  }

  return {
    lang,
    tCrop,
    tMarket,
    tDomain,
    tDynamic: (text) => translateDyn(text, 'dynTxt'),
    formatMonthShort,
    translateActive: lang !== 'en' && i18n.isInitialized,
  }
}
