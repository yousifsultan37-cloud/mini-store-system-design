const HTML_ESCAPE_MAP = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

// تحويل رموز HTML الخطرة إلى نص عادي غير قابل للتنفيذ في المتصفح
export function sanitizeText(value) {
  if (typeof value !== "string") return "";
  return value.trim().replace(/[&<>"']/g, (char) => HTML_ESCAPE_MAP[char]);
}
