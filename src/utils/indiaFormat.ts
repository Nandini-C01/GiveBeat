/**
 * India-first date, time (IST / Asia/Kolkata), currency (INR), phone (+91), and PIN code utilities.
 * Pure TypeScript module safe for both React browser bundle and Node 22 native TypeScript execution.
 */

export const INDIA_TIMEZONE = 'Asia/Kolkata';

const IN_DATE_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: INDIA_TIMEZONE,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});

const IN_TIME_FORMATTER = new Intl.DateTimeFormat('en-IN', {
  timeZone: INDIA_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

const INR_FORMATTER = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});

function parseDateSafe(input: string | Date | number | undefined | null): Date | null {
  if (input === undefined || input === null || input === '') return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  if (typeof input === 'number') {
    const d = new Date(input);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const str = String(input).trim();
  if (!str) return null;
  // Handle YYYY-MM-DD date-only strings deterministically in IST
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const d = new Date(`${str}T00:00:00+05:30`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Formats a date in DD/MM/YYYY using Asia/Kolkata (IST). */
export function formatDateIN(input: string | Date | number | undefined | null): string {
  const d = parseDateSafe(input);
  if (!d) return typeof input === 'string' && input.trim() ? input : '—';
  return IN_DATE_FORMATTER.format(d);
}

/** Formats time in Asia/Kolkata (IST) with explicit IST suffix. */
export function formatTimeIST(input: string | Date | number | undefined | null): string {
  const d = parseDateSafe(input);
  if (!d) return '—';
  return `${IN_TIME_FORMATTER.format(d)} IST`;
}

/** Formats date & time as "DD/MM/YYYY, HH:MM AM/PM IST". */
export function formatDateTimeIST(input: string | Date | number | undefined | null): string {
  const d = parseDateSafe(input);
  if (!d) return '—';
  return `${IN_DATE_FORMATTER.format(d)}, ${IN_TIME_FORMATTER.format(d)} IST`;
}

/** Formats monetary values in Indian Rupees (₹). */
export function formatINR(amount: number): string {
  if (!Number.isFinite(amount)) return '₹0';
  return INR_FORMATTER.format(amount);
}

/**
 * Validates Indian phone numbers (+91 followed by 10 digits starting with 6-9,
 * or 10-digit Indian mobile / STD landline with +91 or 0 prefix).
 */
export function validatePhoneForCountry(
  phone: string,
  country = 'India'
): { valid: boolean; normalized: string; error?: string } {
  const trimmed = phone.trim();
  if (!trimmed) {
    return { valid: false, normalized: '', error: 'Contact phone number is required.' };
  }

  const digits = trimmed.replace(/[^\d]/g, '');

  if (country.trim().toLowerCase() === 'india') {
    // Allow +91XXXXXXXXXX (12 digits starting 91 + [6-9]) or 10-digit [6-9]XXXXXXXXX or STD landline (10-11 digits)
    let local10 = digits;
    if (digits.startsWith('91') && digits.length === 12) {
      local10 = digits.slice(2);
    } else if (digits.startsWith('0') && (digits.length === 11 || digits.length === 12)) {
      local10 = digits.slice(1);
    }

    // Mobile numbers start 6-9 and are 10 digits; institutional landlines (e.g. 080-41128890 -> 8041128890) are 10 digits starting 1-9
    if (/^[6-9]\d{9}$/.test(local10)) {
      return {
        valid: true,
        normalized: `+91 ${local10.slice(0, 5)} ${local10.slice(5)}`,
      };
    }
    if (/^[1-9]\d{9}$/.test(local10)) {
      return {
        valid: true,
        normalized: `+91 ${local10.slice(0, 3)} ${local10.slice(3, 6)} ${local10.slice(6)}`,
      };
    }

    return {
      valid: false,
      normalized: trimmed,
      error: 'Enter a valid Indian +91 phone number (10-digit mobile starting 6–9 or institutional STD number).',
    };
  }

  if (digits.length < 7 || digits.length > 15) {
    return {
      valid: false,
      normalized: trimmed,
      error: 'Enter a valid international contact number (7 to 15 digits).',
    };
  }
  return { valid: true, normalized: trimmed };
}

/** Validates 6-digit Indian PIN code (cannot start with 0). */
export function validateIndianPinCode(
  pin: string
): { valid: boolean; normalized: string; error?: string } {
  const normalized = pin.replace(/\s+/g, '').trim();
  if (!normalized) {
    return {
      valid: false,
      normalized: '',
      error: 'Enter a 6-digit Indian PIN code.',
    };
  }
  if (!/^[1-9][0-9]{5}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Enter a valid 6-digit Indian PIN code (cannot start with 0).',
    };
  }
  return { valid: true, normalized };
}

/** Masks a private phone number for controlled coordinator previews (e.g., +91 98*** **210). */
export function maskPhoneNumber(phone: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.length >= 10) {
    const tail = digits.slice(-3);
    const head = digits.slice(0, digits.length === 12 ? 4 : 2);
    return `+${head.startsWith('91') ? head : `91 ${head}`}*** **${tail}`;
  }
  return 'Hidden (Controlled Request Only)';
}
