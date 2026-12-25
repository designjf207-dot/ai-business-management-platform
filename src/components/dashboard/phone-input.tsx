"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2 } from "lucide-react";

const COUNTRY_CODES = [
  { code: "+20", label: "مصر", flag: "🇪🇬" },
  { code: "+966", label: "السعودية", flag: "🇸🇦" },
  { code: "+249", label: "السودان", flag: "🇸🇩" },
  { code: "+971", label: "الإمارات", flag: "🇦🇪" },
  { code: "+965", label: "الكويت", flag: "🇰🇼" },
  { code: "+974", label: "قطر", flag: "🇶🇦" },
  { code: "+962", label: "الأردن", flag: "🇯🇴" },
  { code: "+973", label: "البحرين", flag: "🇧🇭" },
  { code: "+968", label: "عُمان", flag: "🇴🇲" },
  { code: "+964", label: "العراق", flag: "🇮🇶" },
  { code: "+967", label: "اليمن", flag: "🇾🇪" },
  { code: "+963", label: "سوريا", flag: "🇸🇾" },
  { code: "+961", label: "لبنان", flag: "🇱🇧" },
  { code: "+970", label: "فلسطين", flag: "🇵🇸" },
  { code: "+218", label: "ليبيا", flag: "🇱🇾" },
  { code: "+216", label: "تونس", flag: "🇹🇳" },
  { code: "+213", label: "الجزائر", flag: "🇩🇿" },
  { code: "+212", label: "المغرب", flag: "🇲🇦" },
  { code: "+222", label: "موريتانيا", flag: "MR" },
  { code: "+252", label: "الصومال", flag: "🇸🇴" },
  { code: "+90", label: "تركيا", flag: "🇹🇷" },
  { code: "+44", label: "بريطانيا", flag: "🇬🇧" },
  { code: "+49", label: "ألمانيا", flag: "🇩🇪" },
  { code: "+33", label: "فرنسا", flag: "🇫🇷" },
  { code: "+1", label: "أمريكا/كندا", flag: "🇺🇸" },
];

const SORTED_CODES = [...COUNTRY_CODES].sort((a, b) => b.code.length - a.code.length);

export function countryCodeFromTimezone(tz?: string | null): string {
  switch (tz) {
    case "Asia/Riyadh":
      return "+966";
    case "Asia/Dubai":
      return "+971";
    case "Africa/Khartoum":
      return "+249";
    case "Africa/Cairo":
    default:
      return "+20";
  }
}

function toAsciiDigits(input: string): string {
  return input
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0));
}

function parsePhone(raw: string, defaultCode: string): { code: string; local: string; isCustom: boolean } {
  const ascii = toAsciiDigits(raw).trim().replace(/[\s\-().]/g, "");
  if (!ascii) return { code: defaultCode, local: "", isCustom: false };

  const normalized = ascii.startsWith("00") ? `+${ascii.slice(2)}` : ascii;

  if (normalized.startsWith("+")) {
    const match = SORTED_CODES.find((c) => normalized.startsWith(c.code));
    if (match) {
      return {
        code: match.code,
        local: normalized.slice(match.code.length).replace(/^0+/, ""),
        isCustom: false,
      };
    }
    // Preserve unknown international country code safely (custom mode)
    const digits = normalized.slice(1).replace(/[^\d]/g, "");
    return { code: "+", local: digits, isCustom: true };
  }

  // If user entered bare digits starting with a known country code (len >= 11), detect it instead of double-prefixing!
  const digits = normalized.replace(/[^\d]/g, "");
  if (digits.length >= 11 && !digits.startsWith("0")) {
    const match = SORTED_CODES.find((c) => {
      const bare = c.code.slice(1);
      return digits.startsWith(bare) && digits.length - bare.length >= 8;
    });
    if (match) {
      const bare = match.code.slice(1);
      return {
        code: match.code,
        local: digits.slice(bare.length).replace(/^0+/, ""),
        isCustom: false,
      };
    }
  }

  return { code: defaultCode, local: digits.replace(/^0+/, ""), isCustom: false };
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
  const initial = parsePhone(value ?? defaultValue, defaultCountryCode);
  const [countryCode, setCountryCode] = useState(initial.code);
  const [isCustom, setIsCustom] = useState(initial.isCustom);
  const [localNumber, setLocalNumber] = useState(initial.local);

  const controlledParsed =
    value !== undefined ? parsePhone(value, defaultCountryCode) : null;
  const effectiveCode = controlledParsed ? controlledParsed.code : countryCode;
  const effectiveCustom = controlledParsed ? controlledParsed.isCustom : isCustom;
  const effectiveLocal = controlledParsed ? controlledParsed.local : localNumber;

  const asciiLocal = toAsciiDigits(effectiveLocal).replace(/[^\d]/g, "");
  const sanitizedLocal = effectiveCustom ? asciiLocal : asciiLocal.replace(/^0+/, "");
  const fullValue = sanitizedLocal
    ? effectiveCustom
      ? `+${sanitizedLocal}`
      : `${effectiveCode}${sanitizedLocal}`
    : "";
  const totalDigits = fullValue.replace(/[^\d]/g, "").length;
  const isValid = !fullValue || (totalDigits >= 8 && totalDigits <= 15);
  const startsWithZeroHint = !effectiveCustom && toAsciiDigits(effectiveLocal).trim().startsWith("0");

  function emit(nextCode: string, nextCustom: boolean, nextLocal: string) {
    const clean = nextCustom
      ? toAsciiDigits(nextLocal).replace(/[^\d]/g, "")
      : toAsciiDigits(nextLocal).replace(/[^\d]/g, "").replace(/^0+/, "");
    onChange?.(clean ? (nextCustom ? `+${clean}` : `${nextCode}${clean}`) : "");
  }

  function handleCodeChange(val: string) {
    if (val === "CUSTOM") {
      setIsCustom(true);
      setCountryCode("+");
      const currentDigits = fullValue.replace(/[^\d]/g, "");
      setLocalNumber(currentDigits);
      emit("+", true, currentDigits);
      return;
    }
    setIsCustom(false);
    setCountryCode(val);
    emit(val, false, effectiveLocal);
  }

  function handleLocalChange(raw: string) {
    const ascii = toAsciiDigits(raw);
    const stripped = ascii.trim().replace(/[\s\-().]/g, "");

    if (stripped.startsWith("+") || stripped.startsWith("00")) {
      const parsed = parsePhone(stripped, effectiveCustom ? defaultCountryCode : effectiveCode);
      setCountryCode(parsed.code);
      setIsCustom(parsed.isCustom);
      setLocalNumber(parsed.local);
      emit(parsed.code, parsed.isCustom, parsed.local);
      return;
    }

    const digitsOnly = ascii.replace(/[^\d]/g, "");
    if (!effectiveCustom && digitsOnly.length >= 11 && !digitsOnly.startsWith("0")) {
      const parsed = parsePhone(digitsOnly, effectiveCode);
      if (parsed.code !== effectiveCode && !parsed.isCustom) {
        setCountryCode(parsed.code);
        setLocalNumber(parsed.local);
        emit(parsed.code, false, parsed.local);
        return;
      }
    }

    setLocalNumber(digitsOnly);
    emit(effectiveCode, effectiveCustom, digitsOnly);
  }

  return (
    <div className="space-y-1.5">
      <div className="flex gap-2" dir="ltr">
        <select
          aria-label="رمز الدولة"
          value={effectiveCustom ? "CUSTOM" : effectiveCode}
          onChange={(e) => handleCodeChange(e.target.value)}
          className="input w-[148px] shrink-0 px-2.5 text-xs font-semibold"
        >
          {COUNTRY_CODES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.code} {c.label}
            </option>
          ))}
          <option value="CUSTOM">+ رمز دولة آخر</option>
        </select>
        <input
          id={id}
          type="tel"
          inputMode="tel"
          dir="ltr"
          value={effectiveLocal}
          onChange={(e) => handleLocalChange(e.target.value)}
          placeholder={effectiveCustom ? "218912345678" : effectiveCode === "+966" ? "501234567" : effectiveCode === "+249" ? "912345678" : "1134223567"}
          required={required}
          className="input ltr flex-1 font-mono"
        />
      </div>
      <input type="hidden" name={name} value={fullValue} />
      {fullValue && isValid && (
        <p className="flex flex-wrap items-center gap-1.5 text-[10px] text-[#287250]">
          <CheckCircle2 size={12} className="shrink-0" />
          <span>جاهز لواتساب:</span>
          <span className="font-mono font-bold ltr">{fullValue}</span>
          {startsWithZeroHint && (
            <span className="text-[#8a948c]">(أُزيل الصفر الأول تلقائياً)</span>
          )}
        </p>
      )}
      {fullValue && !isValid && (
        <p className="flex items-center gap-1.5 text-[10px] font-medium text-[#b54b3b]">
          <AlertCircle size={12} className="shrink-0" />
          الرقم غير مكتمل أو أطول من اللازم ({fullValue} · {totalDigits} أرقام — المطلوب 8 إلى 15 رقماً)
        </p>
      )}
      {!fullValue && (
        <p className="text-[10px] text-[#929c94]">
          يمكنك الكتابة بأرقام عربية أو إنجليزية أو لصق الرقم كاملاً مع رمز الدولة.
        </p>
      )}
    </div>
  );
}
