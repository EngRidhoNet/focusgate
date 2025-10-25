// Pola sederhana: harus mengandung scheme wildcard + domain + trailing slash pattern
// Contoh valid: *://*.instagram.com/*, *://youtube.com/*, http://example.com/*, https://*.site.tld/*
const SCHEME_WILDCARD = /^(\*|http|https):\/\//i;
export function isValidPattern(input) {
    try {
        const s = input.trim();
        if (!SCHEME_WILDCARD.test(s))
            return false;
        if (!s.includes("://"))
            return false;
        // Wajib ada domain part dan diakhiri dengan /* agar main_frame match kuat
        if (!s.includes("."))
            return false;
        if (!s.endsWith("/*"))
            return false;
        // Hindari spasi/karakter ilegal
        if (/\s/.test(s))
            return false;
        return true;
    }
    catch {
        return false;
    }
}
// Normalisasi sederhana: paksa lowercase & tambah /* jika belum
export function normalizePattern(input) {
    let s = input.trim().toLowerCase();
    if (!s.includes("://"))
        s = "*://" + s;
    if (!s.endsWith("/*")) {
        if (!s.endsWith("/"))
            s += "/";
        s += "*";
    }
    return s;
}
