const LANG_LIST = [
    { code: "en", name: "English",    flag: `<svg viewBox="0 0 24 16"><rect width="24" height="16" fill="#b22234"/><path d="M0 2.4h24M0 5.6h24M0 8.8h24M0 12h24M0 15.2h24" stroke="#fff" stroke-width="1.3"/><rect width="10.5" height="8.6" fill="#3c3b6e"/></svg>` },
    { code: "es", name: "Español",    flag: `<svg viewBox="0 0 24 16"><rect width="24" height="16" fill="#aa151b"/><rect y="4" width="24" height="8" fill="#f1bf00"/></svg>` },
    { code: "fr", name: "Français",   flag: `<svg viewBox="0 0 24 16"><rect width="8" height="16" fill="#0055a4"/><rect x="8" width="8" height="16" fill="#fff"/><rect x="16" width="8" height="16" fill="#ef4135"/></svg>` },
    { code: "de", name: "Deutsch",    flag: `<svg viewBox="0 0 24 16"><rect width="24" height="5.33" fill="#000"/><rect y="5.33" width="24" height="5.34" fill="#dd0000"/><rect y="10.67" width="24" height="5.33" fill="#ffce00"/></svg>` },
    { code: "pt", name: "Português",  flag: `<svg viewBox="0 0 24 16"><rect width="24" height="16" fill="#009b3a"/><polygon points="12,2 21,8 12,14 3,8" fill="#fedf00"/><circle cx="12" cy="8" r="3.2" fill="#002776"/></svg>` },
    { code: "ru", name: "Русский",    flag: `<svg viewBox="0 0 24 16"><rect width="24" height="5.33" fill="#fff"/><rect y="5.33" width="24" height="5.34" fill="#0039a6"/><rect y="10.67" width="24" height="5.33" fill="#d52b1e"/></svg>` },
    { code: "zh", name: "中文",       flag: `<svg viewBox="0 0 24 16"><rect width="24" height="16" fill="#de2910"/><polygon points="4.5,2.5 5.2,4.6 7.4,4.6 5.6,5.9 6.3,8 4.5,6.7 2.7,8 3.4,5.9 1.6,4.6 3.8,4.6" fill="#ffde00"/></svg>` },
    { code: "hi", name: "हिन्दी",     flag: `<svg viewBox="0 0 24 16"><rect width="24" height="5.33" fill="#ff9933"/><rect y="5.33" width="24" height="5.34" fill="#fff"/><rect y="10.67" width="24" height="5.33" fill="#138808"/><circle cx="12" cy="8" r="1.8" fill="none" stroke="#000080" stroke-width="0.9"/></svg>` },
    { code: "ar", name: "العربية",    flag: `<svg viewBox="0 0 24 16"><rect width="24" height="16" fill="#006c35"/><rect x="6" y="7" width="12" height="2" rx="1" fill="#fff"/></svg>` },
    { code: "tr", name: "Türkçe",     flag: `<svg viewBox="0 0 24 16"><rect width="24" height="16" fill="#e30a17"/><circle cx="10" cy="8" r="3.8" fill="#fff"/><circle cx="11.2" cy="8" r="3" fill="#e30a17"/><polygon points="15.5,6.3 16.1,7.6 17.5,7.6 16.4,8.5 16.8,9.8 15.5,9 14.2,9.8 14.6,8.5 13.5,7.6 14.9,7.6" fill="#fff"/></svg>` },
    { code: "vi", name: "Tiếng Việt", flag: `<svg viewBox="0 0 24 16"><rect width="24" height="16" fill="#da251d"/><polygon points="12,3.2 13.3,7.1 17.4,7.1 14.1,9.5 15.3,13.4 12,11 8.7,13.4 9.9,9.5 6.6,7.1 10.7,7.1" fill="#ffff00"/></svg>` }
];

Object.assign(exports, { LANG_LIST });
