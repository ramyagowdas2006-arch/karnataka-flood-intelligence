import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  Languages,
  ShieldAlert,
  Square,
  Play,
} from 'lucide-react';
import { RainfallStation, RiverStation, EarthquakeEvent, DistrictInfo } from '../types';
import { KARNATAKA_DISTRICTS } from '../data/karnatakaDistricts';
import { fetchLiveDistrictWeather } from '../services/backendApi';

interface KaveriAssistantProps {
  rainfallStations: RainfallStation[];
  riverStations: RiverStation[];
  earthquakes: EarthquakeEvent[];
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'kaveri';
  text: string;
  meta?: string;
  lang?: 'en' | 'kn';
}

const DISTRICT_ALIASES: Record<string, string> = {
  davangere: 'Davanagere',
  davanagere: 'Davanagere',
  bangalore: 'Bengaluru Urban',
  bengaluru: 'Bengaluru Urban',
  mysore: 'Mysuru',
  mysuru: 'Mysuru',
  mangalore: 'Dakshina Kannada',
  mangaluru: 'Dakshina Kannada',
  shimoga: 'Shivamogga',
  shivamogga: 'Shivamogga',
  belgaum: 'Belagavi',
  belagavi: 'Belagavi',
  gulbarga: 'Kalaburagi',
  kalaburagi: 'Kalaburagi',
  bijapur: 'Vijayapura',
  vijayapura: 'Vijayapura',
  bellary: 'Ballari',
  ballari: 'Ballari',
  hospet: 'Vijayanagara',
  hosapete: 'Vijayanagara',
  tumkur: 'Tumakuru',
  tumakuru: 'Tumakuru',
  chikmagalur: 'Chikkamagaluru',
  chikkamagaluru: 'Chikkamagaluru',
  hubli: 'Dharwad',
  hubballi: 'Dharwad',
  karwar: 'Uttara Kannada',
  madikeri: 'Kodagu',
  coorg: 'Kodagu',
  chickballapur: 'Chikkaballapura',
  chikkaballapura: 'Chikkaballapura',
};

function findMatchedDistrict(queryLower: string): DistrictInfo | undefined {
  for (const [alias, canonical] of Object.entries(DISTRICT_ALIASES)) {
    if (queryLower.includes(alias)) {
      const found = KARNATAKA_DISTRICTS.find(
        (d) => d.name.toLowerCase() === canonical.toLowerCase()
      );
      if (found) return found;
    }
  }
  return KARNATAKA_DISTRICTS.find(
    (d) =>
      queryLower.includes(d.name.toLowerCase()) ||
      queryLower.includes(d.headquarters.toLowerCase())
  );
}

function toSpokenEnglish(rawText: string): string {
  return rawText
    .replace(/°C/g, ' degrees Celsius')
    .replace(/m³\/s/g, ' cubic meters per second')
    .replace(/km\/h/g, ' kilometers per hour')
    .replace(/mm\/h/g, ' millimeters per hour')
    .replace(/\bmm\b/g, 'millimeters')
    .replace(/\bkm\b/g, 'kilometers')
    .replace(/\bKSDMA\b/g, 'Karnataka State Disaster Management Authority')
    .replace(/\bKSNDMC\b/g, 'Karnataka State Natural Disaster Monitoring Centre')
    .replace(/\bDDMA\b/g, 'District Disaster Management Authority')
    .replace(/\bUSGS\b/g, 'U.S. Geological Survey')
    .replace(/\bCWC\b/g, 'Central Water Commission')
    .replace(/\bN\/A\b/g, 'not available');
}

function pickEnglishVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  return (
    voices.find((v) => v.lang.toLowerCase() === 'en-in') ||
    voices.find((v) => v.lang.toLowerCase() === 'en-gb') ||
    voices.find((v) => v.lang.toLowerCase() === 'en-us') ||
    voices.find((v) => v.lang.toLowerCase().startsWith('en')) ||
    null
  );
}

function pickKannadaVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  return voices.find((v) => v.lang.toLowerCase().startsWith('kn')) || null;
}

export const KaveriAssistant: React.FC<KaveriAssistantProps> = ({
  rainfallStations,
  riverStations,
  earthquakes,
}) => {
  const [language, setLanguage] = useState<'en' | 'kn'>('en');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [listening, setListening] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const speakTimerRef = useRef<number | null>(null);
  const resumeTimerRef = useRef<number | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'kaveri',
      lang: 'en',
      text:
        'Hello! I am KAVERI, your Karnataka Disaster Intelligence assistant. Ask me in English about live district temperatures, Karnataka rainfall, river levels, verified earthquake reports, emergency helpline numbers, or flood safety guidelines.',
      meta: 'Grounded in Open-Meteo live telemetry, USGS seismic feeds & KSDMA/CWC records',
    },
  ]);

  const samplePrompts = [
    { en: "What is today's temperature in Davangere?", kn: 'ದಾವಣಗೆರೆಯಲ್ಲಿ ಇಂದಿನ ತಾಪಮಾನ ಎಷ್ಟು?' },
    { en: 'What is the rainfall in Udupi?', kn: 'ಉಡುಪಿಯಲ್ಲಿ ಮಳೆಯ ಪ್ರಮಾಣ ಎಷ್ಟು?' },
    { en: 'What is the current river condition?', kn: 'ಪ್ರಸ್ತುತ ನದಿ ನೀರಿನ ಮಟ್ಟ ಹೇಗಿದೆ?' },
    { en: 'Are there any verified earthquake reports?', kn: 'ಯಾವುದೇ ದೃಢೀಕೃತ ಭೂಕಂಪ ವರದಿಗಳಿವೆಯೇ?' },
    { en: 'How can I stay safe during floods?', kn: 'ಪ್ರವಾಹದ ಸಮಯದಲ್ಲಿ ಸುರಕ್ಷಿತವಾಗಿರುವುದು ಹೇಗೆ?' },
    { en: 'What are the emergency helpline numbers?', kn: 'ತುರ್ತು ಸಹಾಯವಾಣಿ ಸಂಖ್ಯೆಗಳು ಯಾವುವು?' },
  ];

  // Load browser speech synthesis voices reliably
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;

    const syncVoices = () => {
      const loaded = synth.getVoices();
      if (loaded.length > 0) {
        setVoices(loaded);
      }
    };

    syncVoices();
    synth.addEventListener?.('voiceschanged', syncVoices);

    return () => {
      synth.removeEventListener?.('voiceschanged', syncVoices);
      if (speakTimerRef.current) window.clearTimeout(speakTimerRef.current);
      if (resumeTimerRef.current) window.clearInterval(resumeTimerRef.current);
      try {
        synth.cancel();
      } catch {
        // ignore cleanup errors
      }
    };
  }, []);

  const stopSpeaking = useCallback(() => {
    if (speakTimerRef.current) {
      window.clearTimeout(speakTimerRef.current);
      speakTimerRef.current = null;
    }
    if (resumeTimerRef.current) {
      window.clearInterval(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setSpeakingMsgId(null);
  }, []);

  const speakResponse = useCallback(
    (text: string, langCode: 'en' | 'kn', msgId: string, forceSpeak = false) => {
      if (!forceSpeak && !voiceEnabled) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setVoiceNotice('Browser speech synthesis is not supported in this browser.');
        return;
      }

      const synth = window.speechSynthesis;
      setVoiceNotice(null);
      stopSpeaking();

      const availableVoices = voices.length > 0 ? voices : synth.getVoices();
      const selectedVoice =
        langCode === 'kn' ? pickKannadaVoice(availableVoices) : pickEnglishVoice(availableVoices);

      if (langCode === 'kn' && !selectedVoice) {
        setVoiceNotice(
          'Kannada TTS voice is not installed on this browser/OS. Switch to English for clear spoken output.'
        );
        return;
      }

      const spokenText = langCode === 'en' ? toSpokenEnglish(text) : text;

      // Short delay after cancel() resolves Chromium speechSynthesis drop bug
      speakTimerRef.current = window.setTimeout(() => {
        try {
          const utter = new SpeechSynthesisUtterance(spokenText);
          utter.lang = selectedVoice?.lang || (langCode === 'kn' ? 'kn-IN' : 'en-IN');
          if (selectedVoice) {
            utter.voice = selectedVoice;
          }
          utter.rate = 0.96;
          utter.pitch = 1.0;
          utter.volume = 1.0;

          utter.onstart = () => {
            setSpeakingMsgId(msgId);
            // Keep Chromium alive on longer English answers
            if (resumeTimerRef.current) window.clearInterval(resumeTimerRef.current);
            resumeTimerRef.current = window.setInterval(() => {
              if (synth.speaking && !synth.paused) {
                synth.pause();
                synth.resume();
              }
            }, 9000);
          };

          utter.onend = () => {
            if (resumeTimerRef.current) {
              window.clearInterval(resumeTimerRef.current);
              resumeTimerRef.current = null;
            }
            setSpeakingMsgId(null);
          };

          utter.onerror = (ev) => {
            if (resumeTimerRef.current) {
              window.clearInterval(resumeTimerRef.current);
              resumeTimerRef.current = null;
            }
            setSpeakingMsgId(null);
            if (ev.error !== 'interrupted' && ev.error !== 'canceled') {
              setVoiceNotice(
                `Audio playback notice (${ev.error || 'browser blocked'}). Click the Listen button next to any message to replay.`
              );
            }
          };

          synth.resume();
          synth.speak(utter);
        } catch {
          setSpeakingMsgId(null);
          setVoiceNotice('Unable to trigger speech audio in this browser window.');
        }
      }, 50);
    },
    [stopSpeaking, voiceEnabled, voices]
  );

  const generateGroundedAnswer = async (
    queryText: string
  ): Promise<{ text: string; meta: string; lang: 'en' | 'kn' }> => {
    const q = queryText.toLowerCase();
    const hasKannadaScript = /[\u0C80-\u0CFF]/.test(queryText);
    const replyLang: 'en' | 'kn' = language === 'kn' || hasKannadaScript ? 'kn' : 'en';
    const isKn = replyLang === 'kn';

    // Friendly English greeting / identity check
    if (
      /^(hi|hello|hey|namaskara|good morning|good evening|who are you|help)\b/.test(q) ||
      q.includes('how are you')
    ) {
      return {
        lang: replyLang,
        text: isKn
          ? 'ನಮಸ್ಕಾರ! ನಾನು ಕಾವೇರಿ. ಕರ್ನಾಟಕದ ಹವಾಮಾನ, ಮಳೆ, ನದಿ ಮಟ್ಟ, ಭೂಕಂಪ ವರದಿ ಮತ್ತು ತುರ್ತು ಸಹಾಯವಾಣಿ ಸಂಖ್ಯೆಗಳ ಬಗ್ಗೆ ಕೇಳಿ.'
          : 'Hello! I am KAVERI, speaking in English. I am ready to help with Karnataka district temperatures, rainfall levels, river discharge status, verified earthquake reports, and official emergency helpline numbers.',
        meta: 'KAVERI Voice Assistant · English / Kannada Ready',
      };
    }

    // Emergency helpline numbers
    if (
      q.includes('helpline') ||
      q.includes('help number') ||
      q.includes('emergency') ||
      q.includes('call') ||
      q.includes('contact') ||
      q.includes('ಸಹಾಯವಾಣಿ')
    ) {
      return {
        lang: replyLang,
        text: isKn
          ? 'ತುರ್ತು ಸಹಾಯವಾಣಿ ಸಂಖ್ಯೆಗಳು: ರಾಷ್ಟ್ರೀಯ ತುರ್ತು ಸೇವೆ 112, ರಾಜ್ಯ ವಿಪತ್ತು ಸಹಾಯವಾಣಿ KSDMA 1070, ಜಿಲ್ಲಾ ನಿಯಂತ್ರಣ ಕೊಠಡಿ 1077, ಮತ್ತು ವರುಣ ಮಿತ್ರ 080-67355000.'
          : 'Official 24/7 Karnataka disaster help numbers are: Emergency Response 112, State Disaster Control Room 1070, District Emergency Operations Centre 1077, and KSNDMC Varuna Mitra weather desk at 080-67355000 or 9243345433.',
        meta: 'Verified Official KSDMA & KSNDMC Helplines',
      };
    }

    const matchedDistrict = findMatchedDistrict(q);

    // 1. District temperature / weather lookup via genuine Open-Meteo API
    if (
      matchedDistrict &&
      (q.includes('temp') ||
        q.includes('weather') ||
        q.includes('hot') ||
        q.includes('wind') ||
        q.includes('humidity') ||
        (!q.includes('rain') && !q.includes('river') && !q.includes('flood')) ||
        q.includes('ತಾಪಮಾನ') ||
        q.includes('ಹವಾಮಾನ'))
    ) {
      const live = await fetchLiveDistrictWeather(
        matchedDistrict.name,
        matchedDistrict.lat,
        matchedDistrict.lng
      );
      if (live && live.temperature_c !== null) {
        return {
          lang: replyLang,
          text: isKn
            ? `${matchedDistrict.name} ಜಿಲ್ಲೆಯ ಪ್ರಸ್ತುತ ತಾಪಮಾನ ${live.temperature_c.toFixed(
                1
              )}°C, ತೇವಾಂಶ ${live.humidity_pct ?? 'N/A'}% ಮತ್ತು ಗಾಳಿಯ ವೇಗ ${
                live.wind_speed_kmh ?? 'N/A'
              } km/h ಆಗಿದೆ.`
            : `In ${matchedDistrict.name}, the current air temperature is ${live.temperature_c.toFixed(
                1
              )}°C with ${live.humidity_pct ?? 'N/A'}% relative humidity and wind speed ${
                live.wind_speed_kmh ?? 'N/A'
              } km/h.`,
          meta: `Source: ${live.provider} · Observed: ${live.observed_at}`,
        };
      }
      return {
        lang: replyLang,
        text: `Live temperature telemetry for ${matchedDistrict.name} is currently unavailable because the Open-Meteo request did not succeed.`,
        meta: 'Status: UNAVAILABLE',
      };
    }

    // 2. Rainfall query (supports any Karnataka district or Udupi default)
    if (q.includes('rain') || q.includes('monsoon') || q.includes('ಮಳೆ')) {
      const target = matchedDistrict?.name || 'Udupi';
      const stns = rainfallStations.filter((s) =>
        s.district.toLowerCase().includes(target.toLowerCase())
      );
      if (stns.length > 0) {
        const peak = [...stns].sort(
          (a, b) => (b.rainfall_24h_mm ?? 0) - (a.rainfall_24h_mm ?? 0)
        )[0];
        return {
          lang: replyLang,
          text: isKn
            ? `${target} ಜಿಲ್ಲೆಯ ${peak.station} ಕೇಂದ್ರದಲ್ಲಿ ದಾಖಲಾದ 24 ಗಂಟೆಗಳ ಮಳೆ ${
                peak.rainfall_24h_mm ?? 'ಲಭ್ಯವಿಲ್ಲ'
              } mm (ಹಿಂದಿನ CSV ದತ್ತಾಂಶ).`
            : `In ${target} at the ${peak.station} rain gauge, the recorded 24-hour baseline rainfall is ${
                peak.rainfall_24h_mm ?? 'Unavailable'
              } mm, with ${peak.rainfall_6h_mm ?? 0} mm over 6 hours and ${
                peak.rainfall_1h_mm ?? 0
              } mm in 1 hour.`,
          meta: `Source: KSNDMC Baseline CSV · Snapshot: ${peak.datetime} (HISTORICAL)`,
        };
      }
      return {
        lang: replyLang,
        text: `No dedicated rain gauge baseline record matched ${target}. Across Karnataka, ${rainfallStations.length} KSNDMC baseline stations are indexed on the Monitoring Dashboard.`,
        meta: 'Source: KSNDMC Station Baseline',
      };
    }

    // 3. River condition query
    if (
      q.includes('river') ||
      q.includes('discharge') ||
      q.includes('dam') ||
      q.includes('reservoir') ||
      q.includes('ನದಿ') ||
      q.includes('ನೀರಿನ')
    ) {
      const warning = riverStations.filter(
        (r) => r.discharge_m3s !== null && r.discharge_m3s >= r.warning_level_m3s
      );
      const top = [...riverStations]
        .filter((r) => r.discharge_m3s !== null)
        .sort((a, b) => (b.discharge_m3s ?? 0) - (a.discharge_m3s ?? 0))[0];
      return {
        lang: replyLang,
        text: isKn
          ? `ಒಟ್ಟು ${riverStations.length} ನದಿ ಮಾಪನ ಕೇಂದ್ರಗಳಲ್ಲಿ ${warning.length} ಕೇಂದ್ರಗಳು ಎಚ್ಚರಿಕೆ ಮಟ್ಟಕ್ಕಿಂತ ಹೆಚ್ಚಿವೆ. ಗರಿಷ್ಠ ಹರಿವು ${top?.river} (${top?.station}): ${top?.discharge_m3s} m³/s.`
          : `Out of ${riverStations.length} monitored CWC baseline river gauges across Karnataka, ${warning.length} are above warning stage. Peak recorded discharge is river ${top?.river} at ${top?.station} measuring ${top?.discharge_m3s} m³/s against a warning threshold of ${top?.warning_level_m3s} m³/s.`,
        meta: `Source: CWC Hydrological Baseline CSV · Snapshot: ${top?.datetime || '29 Oct 2026'} (HISTORICAL)`,
      };
    }

    // 4. Earthquake reports & safety
    if (q.includes('earthquake') || q.includes('seismic') || q.includes('tremor') || q.includes('ಭೂಕಂಪ')) {
      if (q.includes('do') || q.includes('safe') || q.includes('ಏನು ಮಾಡಬೇಕು')) {
        return {
          lang: replyLang,
          text: isKn
            ? 'ಭೂಕಂಪದ ಸಮಯದಲ್ಲಿ: ಕೆಳಗೆ ಬಾಗಿ (Drop), ಗಟ್ಟಿಯಾದ ಮೇಜಿನ ಕೆಳಗೆ ಆಶ್ರಯ ಪಡೆಯಿರಿ (Cover) ಮತ್ತು ಕಂಪನ ನಿಲ್ಲುವವರೆಗೆ ಹಿಡಿದುಕೊಳ್ಳಿ (Hold On). ಕಿಟಕಿಗಳು ಮತ್ತು ಲಿಫ್ಟ್‌ಗಳಿಂದ ದೂರವಿರಿ.'
            : 'During an earthquake, follow Drop, Cover, and Hold On: drop onto your hands and knees, cover your head and neck under sturdy furniture away from glass, and hold on until shaking stops. Never use elevators.',
          meta: 'NDMA / KSDMA Verified Earthquake Safety Protocol (Non-prediction system)',
        };
      }
      const nearby = earthquakes.filter((e) => e.distanceKm <= 300);
      const top = nearby[0] || earthquakes[0];
      return {
        lang: replyLang,
        text: top
          ? isKn
            ? `ಕರ್ನಾಟಕದ 300 km ವ್ಯಾಪ್ತಿಯಲ್ಲಿ ${nearby.length} ದೃಢೀಕೃತ ಭೂಕಂಪ ವರದಿಗಳಿವೆ. ಇತ್ತೀಚಿನ ಪ್ರಮುಖ ಘಟನೆ: M${top.magnitude.toFixed(
                1
              )}, ಆಳ ${top.depthKm} km, ${top.place}.`
            : `There are ${nearby.length} verified seismic events within 300 km of Karnataka in the active catalog. The most recent notable event is Magnitude ${top.magnitude.toFixed(
                1
              )} at ${top.depthKm} km depth near ${top.place}. Please note that earthquake prediction is scientifically impossible; only verified detections are reported.`
          : 'No verified earthquake events are currently loaded in the regional catalog.',
        meta: 'Source: USGS FDSNWS Live Feed & NCS Archive',
      };
    }

    // 5. Flood safety guidelines
    if (q.includes('flood') || q.includes('safe') || q.includes('ಪ್ರವಾಹ')) {
      return {
        lang: replyLang,
        text: isKn
          ? 'ಪ್ರವಾಹ ಸುರಕ್ಷತೆ: ವೇಗವಾಗಿ ಹರಿಯುವ ನೀರಿನಲ್ಲಿ ನಡೆಯಬೇಡಿ ಅಥವಾ ವಾಹನ ಚಲಾಯಿಸಬೇಡಿ. ವಿದ್ಯುತ್ ಸಂಪರ್ಕ ಕಡಿತಗೊಳಿಸಿ, ತುರ್ತು ಸಾಮಗ್ರಿ ಸಿದ್ಧವಿಡಿ ಮತ್ತು KSDMA/DDMA ಅಧಿಕೃತ ಸೂಚನೆಗಳನ್ನು ಪಾಲಿಸಿ (ತುರ್ತು ಸಹಾಯವಾಣಿ: 112 / 1070).'
          : 'Flood Safety Guidelines: Never walk or drive through moving floodwater. Turn off main electrical switches if water enters your home, keep drinking water and emergency torches ready, follow district evacuation orders, and call 112 or 1070 for rescue support.',
        meta: 'KSDMA / NDMA Verified Public Safety Advisory',
      };
    }

    return {
      lang: replyLang,
      text: isKn
        ? 'ದಯವಿಟ್ಟು ಜಿಲ್ಲೆಯ ತಾಪಮಾನ (ಉದಾ. ದಾವಣಗೆರೆ), ಉಡುಪಿ ಮಳೆ, ನದಿ ಪರಿಸ್ಥಿತಿ, ಭೂಕಂಪ ವರದಿ ಅಥವಾ ಪ್ರವಾಹ ಸುರಕ್ಷತೆಯ ಬಗ್ಗೆ ಕೇಳಿ.'
        : 'I can help you in English with live Karnataka district temperatures such as Bengaluru, Mysuru, or Davanagere, rainfall in Udupi, river discharge levels, verified earthquake reports, and emergency helpline numbers.',
      meta: 'KAVERI · English & Kannada Environmental Intelligence',
    };
  };

  const handleSubmitQuery = async (queryText: string) => {
    const trimmed = queryText.trim();
    if (!trimmed) return;

    // Synchronously unlock speechSynthesis inside user interaction before any await
    if (voiceEnabled && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.resume();
      } catch {
        // ignore
      }
    }

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');

    const reply = await generateGroundedAnswer(trimmed);
    const msgId = `k-${Date.now()}`;
    const kaveriMsg: ChatMessage = {
      id: msgId,
      sender: 'kaveri',
      text: reply.text,
      meta: reply.meta,
      lang: reply.lang,
    };
    setMessages((prev) => [...prev, kaveriMsg]);
    speakResponse(reply.text, reply.lang, msgId);
  };

  const handleVoiceCapture = () => {
    const SpeechRec =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNotice(
        'Microphone speech recognition requires Chrome or Edge with microphone permissions enabled. You can still type or click any prompt below.'
      );
      return;
    }

    try {
      stopSpeaking();
      const recognition = new SpeechRec();
      recognition.lang = language === 'kn' ? 'kn-IN' : 'en-IN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      setVoiceNotice(null);
      setListening(true);

      recognition.onresult = (event: any) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        setListening(false);
        if (transcript) {
          handleSubmitQuery(transcript);
        }
      };
      recognition.onerror = (ev: any) => {
        setListening(false);
        setVoiceNotice(
          `Microphone capture stopped (${ev?.error || 'permission denied or no speech detected'}).`
        );
      };
      recognition.onend = () => setListening(false);
      recognition.start();
    } catch {
      setListening(false);
      setVoiceNotice('Could not start browser microphone capture.');
    }
  };

  const activeEnglishVoice = pickEnglishVoice(voices);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <section className="bg-[#071710] border border-emerald-900/55 rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-xs font-semibold tracking-[0.16em] text-[#5eead4] uppercase">
            Voice &amp; Environmental Assistant
          </div>
          <h1 className="font-display text-2xl font-bold text-white tracking-tight">
            KAVERI — Karnataka Environmental &amp; Risk Assistant
          </h1>
          <p className="text-xs text-slate-300">
            Speaks in clear English ({activeEnglishVoice ? activeEnglishVoice.name : 'System English TTS'}) or Kannada, grounded in live weather, hydrology, and seismic data.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() =>
              speakResponse(
                'Hello, I am KAVERI, speaking in English. All disaster monitoring channels are active.',
                'en',
                'test-en',
                true
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#04100b] hover:bg-[#0c261b] border border-[#5eead4]/40 text-xs font-semibold text-[#5eead4] cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Test English Voice</span>
          </button>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#04100b] border border-emerald-900/60">
            <Languages className="w-3.5 h-3.5 text-[#5eead4] ml-1.5" />
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                language === 'en' ? 'bg-[#c9a64b] text-[#04100b] font-bold' : 'text-slate-300'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage('kn')}
              className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                language === 'kn' ? 'bg-[#c9a64b] text-[#04100b] font-bold' : 'text-slate-300'
              }`}
            >
              ಕನ್ನಡ
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (voiceEnabled) stopSpeaking();
              setVoiceEnabled((v) => !v);
            }}
            className="p-2 rounded-lg bg-[#04100b] border border-emerald-900/60 text-slate-200 hover:text-white cursor-pointer"
            aria-label={voiceEnabled ? 'Mute voice output' : 'Enable voice output'}
            title={voiceEnabled ? 'Voice readout active' : 'Voice readout muted'}
          >
            {voiceEnabled ? (
              <Volume2 className="w-4 h-4 text-[#5eead4]" />
            ) : (
              <VolumeX className="w-4 h-4 text-slate-400" />
            )}
          </button>

          {speakingMsgId && (
            <button
              type="button"
              onClick={stopSpeaking}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-amber-950/70 border border-amber-400/50 text-xs font-semibold text-amber-200 cursor-pointer"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Stop</span>
            </button>
          )}
        </div>
      </section>

      {voiceNotice && (
        <div className="rounded-xl bg-[#241d09] border border-[#c9a64b]/50 px-4 py-2.5 text-xs text-amber-200">
          {voiceNotice}
        </div>
      )}

      {/* Quick Prompts */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {samplePrompts.map((p) => {
          const label = language === 'kn' ? p.kn : p.en;
          return (
            <button
              key={p.en}
              type="button"
              onClick={() => handleSubmitQuery(label)}
              className="bg-[#071710] border border-emerald-900/55 hover:border-[#5eead4]/55 rounded-xl px-4 py-3 text-left text-xs text-slate-200 hover:text-white transition-colors cursor-pointer"
            >
              {label}
            </button>
          );
        })}
      </section>

      {/* Conversation Console */}
      <section className="bg-[#071710] border border-emerald-900/55 rounded-2xl p-5 space-y-4">
        <div className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
          {messages.map((msg) => {
            const isSpeakingThis = speakingMsgId === msg.id;
            return (
              <div
                key={msg.id}
                className={`p-4 rounded-xl text-xs leading-relaxed space-y-1.5 ${
                  msg.sender === 'user'
                    ? 'bg-[#0b2a1f] border border-[#5eead4]/30 text-white ml-8 sm:ml-20'
                    : 'bg-[#04100b] border border-emerald-900/50 text-slate-200 mr-4 sm:mr-14'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[10px] font-mono text-[#c9a64b] uppercase">
                    {msg.sender === 'user' ? 'Visitor' : 'KAVERI'}
                  </div>

                  {msg.sender === 'kaveri' && (
                    <button
                      type="button"
                      onClick={() =>
                        isSpeakingThis
                          ? stopSpeaking()
                          : speakResponse(msg.text, msg.lang || language, msg.id, true)
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#071710] border border-emerald-900/60 hover:border-[#5eead4]/50 text-[10px] font-mono text-[#5eead4] cursor-pointer"
                    >
                      {isSpeakingThis ? (
                        <>
                          <Square className="w-2.5 h-2.5 fill-current" />
                          <span>Stop Audio</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3 h-3" />
                          <span>Listen</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
                <p>{msg.text}</p>
                {msg.meta && <div className="text-[10px] font-mono text-slate-400">{msg.meta}</div>}
              </div>
            );
          })}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmitQuery(input);
          }}
          className="flex items-center gap-2 pt-2 border-t border-emerald-900/50"
        >
          <button
            type="button"
            onClick={handleVoiceCapture}
            className={`p-3 rounded-xl border cursor-pointer transition-colors ${
              listening
                ? 'bg-red-500/25 border-red-400 text-red-200'
                : 'bg-[#04100b] border-emerald-900/60 text-[#5eead4] hover:border-[#5eead4]/60'
            }`}
            aria-label="Speak to KAVERI"
            title="Speak into microphone"
          >
            {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              language === 'kn'
                ? 'ಕನ್ನಡದಲ್ಲಿ ಅಥವಾ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಪ್ರಶ್ನೆ ಕೇಳಿ...'
                : 'Ask KAVERI in English about district weather, Udupi rain, rivers, earthquakes, or safety...'
            }
            className="flex-1 px-4 py-2.5 rounded-xl bg-[#04100b] border border-emerald-900/60 text-xs text-white focus:outline-none focus:border-[#5eead4]"
          />

          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-[#c9a64b] hover:bg-[#d6b65e] text-[#04100b] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Ask</span>
          </button>
        </form>
      </section>

      <div className="text-[11px] text-slate-400 flex items-center gap-2 px-1">
        <ShieldAlert className="w-3.5 h-3.5 text-[#c9a64b] shrink-0" />
        <span>
          KAVERI strictly quotes verified platform datasets and does not fabricate live forecasts or earthquake predictions.
        </span>
      </div>
    </div>
  );
};
