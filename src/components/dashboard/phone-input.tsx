"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";

const COUNTRY_CODES = [
  { code: "+20", label: "🇪🇬 مصر", iso: "EG" },
  { code: "+966", label: "🇸🇦 السعودية", iso: "SA" },
  { code: "+249", label: "🇸🇩 السودان", iso: "SD" },
  { code: "+971", label: "🇦🇪 الإمارات", iso: "AE" },
  { code: "+965", label: "🇰🇼 الكويت", iso: "KW" },
  { code: "+974", label: "🇶🇦 قطر", iso: "QA" },
  { code: "+962", label: "🇯🇴 الأردن", iso: "JO" },
  { code: "+973", label: "🇧🇭 البحرين", iso: "BH" },
  { code: "+968", label: "🇴🇲 عُمان", iso: "OM" },
  { code: "+964", label: "🇮🇶 العراق", iso: "IQ" },
  { code: "+967", label: "🇾🇪 اليمن", iso: "YE" },
  { code: "+961", label: "🇱🇧 لبنان", iso: "LB" },
  { code: "+212", label: "🇲🇦 المغرب", iso: "MA" },
  { code: "+216", label: "🇹🇳 تونس", iso: "TN" },
  { code: "+213", label: "🇩🇿 الجزائر", iso: "DZ" },
  { code: "+90", label: "🇹🇷 تركيا", iso: "TR" },
  { code: "+44", label: "🇬🇧 بريطانيا", iso: "GB" },
  { code: "+49", label: "🇩🇪 ألمانيا", iso: "DE" },
  { code: "+1", label: "🇺🇸 أمريكا / كندا", iso: "US" },
];

function parseInitialPhone(raw: string, defaultCode = "+20"): { code: string; local: string } {
  const cleaned = raw.trim().replace(/\s+/g, "").replace(/-/g, "");
  if (!cleaned) return { code: defaultCode, local: "" };
  const normalized = cleaned.startsWith("00") ? `+${cleaned.slice(2)}` : cleaned;
  if (normalized.startsWith("+")) {
    const match = [...COUNTRY_CODES]
      .sort((a, b) => b.code.length - a.code.length)
      .find((c) => normalized.startsWith(c.code));
    if (match) {
      return { code: match.code, local: normalized.slice(match.code.length).replace(/^0+/, "") };
    }
    return { code: defaultCode, local: normalized.replace(/[^\d]/g, "") };
  }
  return { code: defaultCode, local: normalized.replace(/[^\d]/g, "").replace(/^0+/, "") };
}

export function PhoneInput({
  name = "phone",
  defaultValue = "",
  value,
  onChange,
  defaultCountryCode = "+20",
  required = false,
  id,
}: {
  name?: string;
  defaultValue?: string;
  value?: string;
  onChange?: (e164: string) => void;
  defaultCountryCode?: string;
  required?: boolean;
  id?: string;
}) {
  const initial = parseInitialPhone(value ?? defaultValue, defaultCountryCode);
  const [countryCode, setCountryCode] = useState(initial.code);
  const [localNumber, setLocalNumber] = useState(initial.local);

  useEffect(() => {
    if (value !== undefined) {
      const parsed = parseInitialPhone(value, defaultCountryCode);
      setCountryCode(parsed.code);
      setLocalNumber(parsed.local);
    }
  }, [value, defaultCountryCode]);

  const sanitizedLocal = localNumber.replace(/[^\d]/g, "").replace(/^0+/, "");
  const fullValue = sanitizedLocal ? `${countryCode}${sanitizedLocal}` : "";
  const isValid = !fullValue || (fullValue.replace(/[^\d]/g, "").length >= 9 && fullValue.replace(/[^\d]/g, "").length <= 15);
  const startsWithZeroHint = localNumber.trim().startsWith("0");

  function handleCodeChange(nextCode: string) {
    setCountryCode(nextCode);
    const nextFull = sanitizedLocal ? `${nextCode}${sanitizedLocal}` : "";
    onChange?.(nextFull);
  }

  function handleLocalChange(raw: string) {
    // Allow pasting full international number directly
    const stripped = raw.trim().replace(/[\s\-()]/g, "");
    if (stripped.startsWith("+") || stripped.startsWith("00")) {
      const parsed = parseInitialPhone(stripped, countryCode);
      setCountryCode(parsed.code);
      setLocalNumber(parsed.local);
      onChange?.(parsed.local ? `${parsed.code}${parsed.local}` : "");
      return;
    }
    const digitsOnly = raw.replace(/[^\d]/g, "");
    setLocalNumber(digitsOnly);
    const clean = digitsOnly.replace(/^0+/, "");
    onChange?.(clean ? `${countryCode}${clean}` : "");
  }

  return (
    <div className="space-y-1.5">
      <div className="flex gap-2" dir="ltr">
        <select
          aria-label="رمز الدولة"
          value={countryCode}
          onChange={(e) => handleCodeChange(e.target.value)}
          className="input w-[132px] shrink-0 px-2 text-xs font-semibold"
        >
          {COUNTRY_CODES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code} {c.label}
            </option>
          ))}
        </select>
        <input
          id={id}
          type="tel"
          inputMode="tel"
          value={localNumber}
          onChange={(e) => handleLocalChange(e.target.value)}
          placeholder="1134223567"
          required={required}
          className="input ltr flex-1"
        />
      </div>
      <input type="hidden" name={name} value={fullValue} />
      {fullValue && isValid && (
        <p className="flex items-center gap-1.5 text-[10px] text-[#287250]">
          <CheckCircle2 size={12} />
          صيغة واتساب الدولية الجاهزة:{" "}
          <span className="font-mono font-bold ltr">{fullValue}</span>
          {startsWithZeroHint && <span className="text-[#8a948c]">(تمت إزالة الصفر الأول تلقائياً)</span>}
        </p>
      )}
      {fullValue && !isValid && (
        <p className="flex items-center gap-1.5 text-[10px] text-[#b54b3b]">
          <AlertCircle size={12} />
          تأكد من عدد أرقام الهاتف مع رمز الدولة ({fullValue})
        </p>
      )}
    </div>
  );
}
